import { evaluateInsurance, evaluateMove, type Evaluation } from '../strategy/feedbackEngine';
import { describeHand, isNatural, isPair } from './hand';
import { MIN_BET_CENTS, paysThreeToTwo } from './rules';
import { randomInt, type Rng } from './shoe';
import type { Card, PlayerMove, Rank, Rules, Suit } from './types';

/**
 * Tough Hands Drill: one-decision reps on high-error Vegas spots.
 * Fully isolated from the bankroll (graded at a notional $250 bet).
 */
export type DrillKind = 'soft' | 'stiff' | 'pair' | 'double' | 'insurance';

export interface DrillSpot {
  id: number;
  kind: DrillKind;
  cards: Card[];
  up: Card;
}

export type DrillChoice = PlayerMove | 'insurance' | 'decline';

const SUITS: readonly Suit[] = ['S', 'H', 'D', 'C'];

function card(rng: Rng, value: number): Card {
  const suit = SUITS[randomInt(rng, 4)];
  if (value === 10) return { rank: (10 + randomInt(rng, 4)) as Rank, suit };
  if (value === 1 || value === 11) return { rank: 1, suit };
  return { rank: value as Rank, suit };
}

/** Upcard value 2..10 or 1 (Ace), weighted like a real shoe (tens 4x). */
function upValue(rng: Rng): number {
  const r = randomInt(rng, 13) + 1;
  return r >= 10 ? 10 : r;
}

/** Two different-value cards (2-10) making a hard total. */
function hardTwo(rng: Rng, total: number): [number, number] {
  const options: [number, number][] = [];
  for (let a = 2; a <= 10; a++) {
    const b = total - a;
    if (b >= 2 && b <= 10 && a !== b) options.push([a, b]);
  }
  return options[randomInt(rng, options.length)];
}

const WEIGHTS: readonly [DrillKind, number][] = [
  ['soft', 25],
  ['stiff', 25],
  ['pair', 25],
  ['double', 15],
  ['insurance', 10],
];

export function generateDrillSpot(rng: Rng, id: number): DrillSpot {
  let roll = randomInt(rng, 100);
  let kind: DrillKind = 'soft';
  for (const [k, w] of WEIGHTS) {
    if (roll < w) {
      kind = k;
      break;
    }
    roll -= w;
  }
  let values: [number, number];
  let up = upValue(rng);
  switch (kind) {
    case 'soft':
      values = [1, 2 + randomInt(rng, 7)]; // A,2 .. A,8 (soft 13-19)
      break;
    case 'stiff':
      values = hardTwo(rng, 12 + randomInt(rng, 5));
      break;
    case 'pair': {
      const v = 1 + randomInt(rng, 10);
      values = [v, v];
      break;
    }
    case 'double':
      values = hardTwo(rng, 9 + randomInt(rng, 3));
      break;
    case 'insurance': {
      up = 1;
      // ~1 in 4 insurance reps is an Even Money offer.
      values = randomInt(rng, 4) === 0 ? [1, 10] : hardTwo(rng, 12 + randomInt(rng, 8));
      break;
    }
  }
  const cards = [card(rng, values[0]), card(rng, values[1])];
  if (randomInt(rng, 2) === 1) cards.reverse();
  return { id, kind, cards, up: card(rng, up) };
}

/** Prompt under the drill cards. Respects True Felt (hideTotals): no hand total printed. */
export function drillPrompt(spot: DrillSpot, rules: Rules, hideTotals: boolean): string {
  if (spot.kind === 'insurance') {
    if (!isNatural(spot.cards)) return 'Insurance?';
    return paysThreeToTwo(rules) ? 'Even Money?' : 'Blackjack (pays 6:5). Insurance?';
  }
  const up = spot.up.rank === 1 ? 'A' : String(Math.min(10, spot.up.rank));
  return hideTotals ? `Your move vs ${up}` : `${describeHand(spot.cards)} vs ${up}`;
}

export function drillChoices(spot: DrillSpot, rules: Rules): DrillChoice[] {
  if (spot.kind === 'insurance') return ['decline', 'insurance'];
  const out: DrillChoice[] = ['hit', 'stand', 'double'];
  if (isPair(spot.cards)) out.push('split');
  if (rules.lateSurrender) out.push('surrender');
  return out;
}

export function gradeDrill(spot: DrillSpot, choice: DrillChoice, rules: Rules): Evaluation {
  if (spot.kind === 'insurance') {
    const natural = isNatural(spot.cards);
    return evaluateInsurance({
      // 6:5 tables never offer Even Money: a natural there faces plain insurance.
      evenMoney: natural && paysThreeToTwo(rules),
      playerNatural: natural,
      took: choice === 'insurance',
      betCents: MIN_BET_CENTS,
      insuranceCents: MIN_BET_CENTS / 2,
      proCount: false,
      trueCount: 0,
    });
  }
  return evaluateMove({
    cards: spot.cards,
    up: spot.up,
    rules,
    canDouble: true,
    canSplit: isPair(spot.cards),
    canSurrender: rules.lateSurrender,
    chosen: choice as PlayerMove,
    betCents: MIN_BET_CENTS,
  });
}
