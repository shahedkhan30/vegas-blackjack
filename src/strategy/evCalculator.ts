import { cardValue, handTotal } from '../engine/hand';
import type { Card, PlayerMove } from '../engine/types';

/**
 * Memoized infinite-deck EV solver, used only to price mistakes in dollars.
 * The 6-deck matrix in basicStrategy.ts always decides the optimal move;
 * this module answers "how much did the chosen move cost vs the matrix move".
 *
 * EVs are in units of the hand's current bet (before any double), with the dealer
 * conditioned on not holding blackjack (US peek happens before any player decision).
 */

/** P(next card value v), v = 1 (Ace) .. 10. */
const P: readonly number[] = [0, 1 / 13, 1 / 13, 1 / 13, 1 / 13, 1 / 13, 1 / 13, 1 / 13, 1 / 13, 1 / 13, 4 / 13];

/** Dealer final distribution: [17, 18, 19, 20, 21, bust]. */
export type DealerDist = readonly [number, number, number, number, number, number];

const BUST = 5;

function bestTotal(hard: number, hasAce: boolean): number {
  return hasAce && hard + 10 <= 21 ? hard + 10 : hard;
}

function makeDealerFrom(h17: boolean) {
  const memo = new Map<number, number[]>();
  const from = (hard: number, hasAce: boolean): number[] => {
    const key = hard * 2 + (hasAce ? 1 : 0);
    const hit = memo.get(key);
    if (hit) return hit;
    const soft = hasAce && hard + 10 <= 21;
    const best = soft ? hard + 10 : hard;
    let out: number[];
    if (best > 21) {
      out = [0, 0, 0, 0, 0, 1];
    } else if (best >= 17 && !(best === 17 && soft && h17)) {
      out = [0, 0, 0, 0, 0, 0];
      out[best - 17] = 1;
    } else {
      out = [0, 0, 0, 0, 0, 0];
      for (let v = 1; v <= 10; v++) {
        const sub = from(hard + v, hasAce || v === 1);
        for (let i = 0; i < 6; i++) out[i] += P[v] * sub[i];
      }
    }
    memo.set(key, out);
    return out;
  };
  return from;
}

const dealerFromS17 = makeDealerFrom(false);
const dealerFromH17 = makeDealerFrom(true);
const distMemo = new Map<string, DealerDist>();

/** Dealer outcome distribution for an upcard value (1 = Ace .. 10), optionally conditioned on no blackjack. */
export function dealerDistribution(upValue: number, h17: boolean, peeked = true): DealerDist {
  const key = `${upValue}|${h17}|${peeked}`;
  const cached = distMemo.get(key);
  if (cached) return cached;
  const from = h17 ? dealerFromH17 : dealerFromS17;
  const out = [0, 0, 0, 0, 0, 0];
  let weight = 0;
  for (let hole = 1; hole <= 10; hole++) {
    const bj = (upValue === 1 && hole === 10) || (upValue === 10 && hole === 1);
    if (peeked && bj) continue;
    const w = P[hole];
    weight += w;
    const sub = bj ? [0, 0, 0, 0, 1, 0] : from(upValue + hole, upValue === 1 || hole === 1);
    for (let i = 0; i < 6; i++) out[i] += w * sub[i];
  }
  for (let i = 0; i < 6; i++) out[i] /= weight;
  const d = out as unknown as DealerDist;
  distMemo.set(key, d);
  return d;
}

export function dealerBustProbability(up: Card, h17: boolean): number {
  return dealerDistribution(cardValue(up.rank), h17)[BUST];
}

/** EV of standing on `total` against a dealer distribution. */
export function standEV(total: number, d: DealerDist): number {
  if (total > 21) return -1;
  let ev = d[BUST];
  for (let t = 17; t <= 21; t++) {
    const p = d[t - 17];
    if (total > t) ev += p;
    else if (total < t) ev -= p;
  }
  return ev;
}

interface Solver {
  stand: (hard: number, hasAce: boolean) => number;
  /** Hit once, then play hit/stand optimally. */
  hit: (hard: number, hasAce: boolean) => number;
  /** Best of hit/stand from this state. */
  best: (hard: number, hasAce: boolean) => number;
  double: (hard: number, hasAce: boolean) => number;
  split: (pairValue: number, das: boolean) => number;
}

const solvers = new Map<string, Solver>();

function solverFor(upValue: number, h17: boolean): Solver {
  const key = `${upValue}|${h17}`;
  const cached = solvers.get(key);
  if (cached) return cached;
  const d = dealerDistribution(upValue, h17);
  const bestMemo = new Map<number, number>();
  const stand = (hard: number, hasAce: boolean) => standEV(bestTotal(hard, hasAce), d);
  const hit = (hard: number, hasAce: boolean): number => {
    let ev = 0;
    for (let v = 1; v <= 10; v++) {
      const nh = hard + v;
      const na = hasAce || v === 1;
      ev += P[v] * (bestTotal(nh, na) > 21 ? -1 : best(nh, na));
    }
    return ev;
  };
  const best = (hard: number, hasAce: boolean): number => {
    const k = hard * 2 + (hasAce ? 1 : 0);
    const m = bestMemo.get(k);
    if (m !== undefined) return m;
    const s = stand(hard, hasAce);
    const r = bestTotal(hard, hasAce) >= 21 ? s : Math.max(s, hit(hard, hasAce));
    bestMemo.set(k, r);
    return r;
  };
  const double = (hard: number, hasAce: boolean): number => {
    let ev = 0;
    for (let v = 1; v <= 10; v++) ev += P[v] * standEV(bestTotal(hard + v, hasAce || v === 1), d);
    return 2 * ev;
  };
  const split = (pairValue: number, das: boolean): number => {
    // Each split hand starts from one card. Split Aces take exactly one card and stand.
    // Resplits are ignored (a small, conservative approximation).
    let one = 0;
    for (let v = 1; v <= 10; v++) {
      const hard = pairValue + v;
      const hasAce = pairValue === 1 || v === 1;
      if (pairValue === 1) {
        one += P[v] * stand(hard, hasAce);
      } else {
        let b = best(hard, hasAce);
        if (das) b = Math.max(b, double(hard, hasAce));
        one += P[v] * b;
      }
    }
    return 2 * one;
  };
  const s: Solver = { stand, hit, best, double, split };
  solvers.set(key, s);
  return s;
}

export interface EvContext {
  cards: readonly Card[];
  up: Card;
  h17: boolean;
  das: boolean;
}

/** EV (in units of the current hand bet) of taking `move` now and playing hit/stand optimally after. */
export function moveEV(ctx: EvContext, move: PlayerMove): number {
  const s = solverFor(cardValue(ctx.up.rank), ctx.h17);
  const { hard } = handTotal(ctx.cards);
  const hasAce = ctx.cards.some((c) => c.rank === 1);
  switch (move) {
    case 'stand':
      return s.stand(hard, hasAce);
    case 'hit':
      return s.hit(hard, hasAce);
    case 'double':
      return s.double(hard, hasAce);
    case 'surrender':
      return -0.5;
    case 'split':
      return s.split(cardValue(ctx.cards[0].rank), ctx.das);
  }
}

/** Expected value lost by choosing `chosen` instead of `optimal`, in bet units (never negative). */
export function leakUnits(ctx: EvContext, chosen: PlayerMove, optimal: PlayerMove): number {
  if (chosen === optimal) return 0;
  return Math.max(0, moveEV(ctx, optimal) - moveEV(ctx, chosen));
}

/** 6-deck insurance carries roughly a 7.4% house edge on the insurance stake. */
export const INSURANCE_HOUSE_EDGE = 0.074;
