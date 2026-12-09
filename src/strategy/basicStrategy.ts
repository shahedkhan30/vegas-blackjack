import { cardValue, handTotal, isPair } from '../engine/hand';
import type { Card, PlayerMove, Rules } from '../engine/types';

/**
 * Verified 6-deck basic strategy (authoritative; see vegas_blackjack_plan.md section 4).
 * H = Hit, S = Stand, Dh/Ds = Double else Hit/Stand, Rh/Rs/Rp = Surrender else Hit/Stand/Split,
 * P = Split, Ph = Split if DAS else Hit.
 */
export type Code = 'H' | 'S' | 'Dh' | 'Ds' | 'Rh' | 'Rs' | 'Rp' | 'P' | 'Ph';

/** Dealer upcard columns: 2,3,4,5,6,7,8,9,10,A */
export const UPCARD_COLUMNS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'A'] as const;

const row = (s: string): Code[] => s.trim().split(/\s+/) as Code[];

/** Hard totals 8..17 (<=8 hits, >=17 per row 17, 18+ stands). S17 base. */
const HARD_S17: Record<number, Code[]> = {
  8: row('H  H  H  H  H  H  H  H  H  H'),
  9: row('H  Dh Dh Dh Dh H  H  H  H  H'),
  10: row('Dh Dh Dh Dh Dh Dh Dh Dh H  H'),
  11: row('Dh Dh Dh Dh Dh Dh Dh Dh Dh H'),
  12: row('H  H  S  S  S  H  H  H  H  H'),
  13: row('S  S  S  S  S  H  H  H  H  H'),
  14: row('S  S  S  S  S  H  H  H  H  H'),
  15: row('S  S  S  S  S  H  H  H  Rh H'),
  16: row('S  S  S  S  S  H  H  Rh Rh Rh'),
  17: row('S  S  S  S  S  S  S  S  S  S'),
};

/** Soft totals 13..19 (soft 12 = A,A unsplittable hits; soft 20-21 stand). S17 base. */
const SOFT_S17: Record<number, Code[]> = {
  13: row('H  H  H  Dh Dh H  H  H  H  H'),
  14: row('H  H  H  Dh Dh H  H  H  H  H'),
  15: row('H  H  Dh Dh Dh H  H  H  H  H'),
  16: row('H  H  Dh Dh Dh H  H  H  H  H'),
  17: row('H  Dh Dh Dh Dh H  H  H  H  H'),
  18: row('S  Ds Ds Ds Ds S  S  H  H  H'),
  19: row('S  S  S  S  S  S  S  S  S  S'),
};

/** Pairs keyed by card value (1 = Aces). S17 base, DAS rows use Ph. */
const PAIRS_S17: Record<number, Code[]> = {
  2: row('Ph Ph P  P  P  P  H  H  H  H'),
  3: row('Ph Ph P  P  P  P  H  H  H  H'),
  4: row('H  H  H  Ph Ph H  H  H  H  H'),
  5: row('Dh Dh Dh Dh Dh Dh Dh Dh H  H'),
  6: row('Ph P  P  P  P  H  H  H  H  H'),
  7: row('P  P  P  P  P  P  H  H  H  H'),
  8: row('P  P  P  P  P  P  P  P  P  P'),
  9: row('P  P  P  P  P  S  P  P  S  S'),
  10: row('S  S  S  S  S  S  S  S  S  S'),
  1: row('P  P  P  P  P  P  P  P  P  P'),
};

function cloneTable(t: Record<number, Code[]>): Record<number, Code[]> {
  const out: Record<number, Code[]> = {};
  for (const k of Object.keys(t)) out[Number(k)] = t[Number(k)].slice();
  return out;
}

const COL_A = 9;
const COL_2 = 0;
const COL_6 = 4;

/** H17 differences, flagged "S17 / H17" in the plan. */
const HARD_H17 = cloneTable(HARD_S17);
HARD_H17[11][COL_A] = 'Dh';
HARD_H17[15][COL_A] = 'Rh';
HARD_H17[17][COL_A] = 'Rs';
const SOFT_H17 = cloneTable(SOFT_S17);
SOFT_H17[18][COL_2] = 'Ds';
SOFT_H17[19][COL_6] = 'Ds';
const PAIRS_H17 = cloneTable(PAIRS_S17);
PAIRS_H17[8][COL_A] = 'Rp';

export interface StrategyTables {
  hard: Record<number, Code[]>;
  soft: Record<number, Code[]>;
  pairs: Record<number, Code[]>;
}

export function tablesFor(hitSoft17: boolean): StrategyTables {
  return hitSoft17
    ? { hard: HARD_H17, soft: SOFT_H17, pairs: PAIRS_H17 }
    : { hard: HARD_S17, soft: SOFT_S17, pairs: PAIRS_S17 };
}

/** Column index for a dealer upcard (Ace = last column). */
export function upcardColumn(up: Card): number {
  const v = cardValue(up.rank);
  return v === 1 ? COL_A : v - 2;
}

export function hardCode(total: number, col: number, t: StrategyTables): Code {
  if (total <= 8) return 'H';
  if (total >= 18) return 'S';
  return t.hard[total][col];
}

export function softCode(total: number, col: number, t: StrategyTables): Code {
  if (total <= 12) return 'H'; // A,A that cannot be split
  if (total >= 20) return 'S';
  return t.soft[total][col];
}

export function pairCode(pairValue: number, col: number, t: StrategyTables): Code {
  return t.pairs[pairValue][col];
}

export interface StrategyContext {
  cards: readonly Card[];
  up: Card;
  rules: Rules;
  /** Double is legal now: 2 cards, enough cash, DAS if post-split, not split Aces. */
  canDouble: boolean;
  /** Split is legal now: a pair, < max hands, enough cash. */
  canSplit: boolean;
  /** Late surrender is legal now: LS rules, first 2 cards, no split. */
  canSurrender: boolean;
}

/** The raw matrix code for the hand (pair table for 2-card pairs, else soft/hard). */
export function lookupCode(ctx: StrategyContext): Code {
  const t = tablesFor(ctx.rules.hitSoft17);
  const col = upcardColumn(ctx.up);
  if (isPair(ctx.cards)) return pairCode(cardValue(ctx.cards[0].rank), col, t);
  const ht = handTotal(ctx.cards);
  return ht.soft ? softCode(ht.total, col, t) : hardCode(ht.total, col, t);
}

/** Code for the hand evaluated as a total (used when a pair cannot or should not be split). */
function totalCode(ctx: StrategyContext): Code {
  const t = tablesFor(ctx.rules.hitSoft17);
  const col = upcardColumn(ctx.up);
  const ht = handTotal(ctx.cards);
  return ht.soft ? softCode(ht.total, col, t) : hardCode(ht.total, col, t);
}

/** Resolve a non-pair code with availability fallbacks. */
function resolveTotalCode(code: Code, ctx: StrategyContext): PlayerMove {
  switch (code) {
    case 'H':
      return 'hit';
    case 'S':
      return 'stand';
    case 'Dh':
      return ctx.canDouble ? 'double' : 'hit';
    case 'Ds':
      return ctx.canDouble ? 'double' : 'stand';
    case 'Rh':
      return ctx.canSurrender ? 'surrender' : 'hit';
    case 'Rs':
      return ctx.canSurrender ? 'surrender' : 'stand';
    default:
      // P / Ph / Rp never appear in hard/soft tables.
      return 'hit';
  }
}

/**
 * The basic-strategy move for this spot, after fallbacks:
 *  Dh->H, Ds->S, Rh->H, Rs->S, Rp->P->(hard total), P->(total), Ph->P only with DAS, else H.
 */
export function recommendedMove(ctx: StrategyContext): PlayerMove {
  const code = lookupCode(ctx);
  if (!isPair(ctx.cards)) return resolveTotalCode(code, ctx);
  switch (code) {
    case 'P':
      return ctx.canSplit ? 'split' : resolveTotalCode(totalCode(ctx), ctx);
    case 'Ph':
      return ctx.canSplit && ctx.rules.doubleAfterSplit ? 'split' : 'hit';
    case 'Rp':
      if (ctx.canSurrender) return 'surrender';
      if (ctx.canSplit) return 'split';
      return resolveTotalCode(totalCode(ctx), ctx);
    default:
      return resolveTotalCode(code, ctx);
  }
}

export function moveLabel(m: PlayerMove): string {
  return m === 'hit' ? 'HIT' : m === 'stand' ? 'STAND' : m === 'double' ? 'DOUBLE' : m === 'split' ? 'SPLIT' : 'SURRENDER';
}

export function movePastTense(m: PlayerMove): string {
  return m === 'hit' ? 'Hit' : m === 'stand' ? 'Stood' : m === 'double' ? 'Doubled' : m === 'split' ? 'Split' : 'Surrendered';
}
