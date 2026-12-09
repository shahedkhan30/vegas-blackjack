import { createInitialState, gameReducer } from '../engine/gameReducer';
import { buildDecks, seededEntropy } from '../engine/shoe';
import type { Card, GameState, PlayerMove, Rank, RulesetId, Suit } from '../engine/types';

/** Parse "A", "10", "K", "7" into a card (suit cycles so cards are distinct objects). */
let suitIdx = 0;
const SUITS: Suit[] = ['S', 'H', 'D', 'C'];
export function c(label: string): Card {
  const map: Record<string, Rank> = { A: 1, J: 11, Q: 12, K: 13 };
  const rank = (map[label] ?? Number(label)) as Rank;
  if (!(rank >= 1 && rank <= 13)) throw new Error(`bad card ${label}`);
  suitIdx = (suitIdx + 1) % 4;
  return { rank, suit: SUITS[suitIdx] };
}
export const cards = (...labels: string[]) => labels.map(c);

/**
 * State whose shoe deals `order` first. Deal order is: player, dealer up, player, dealer hole, then draws.
 */
export function rigged(
  order: string[],
  opts: { cashCents?: number; rulesId?: RulesetId; betCents?: number; seed?: number } = {},
): GameState {
  const s = createInitialState(seededEntropy(opts.seed ?? 1), { cashCents: opts.cashCents, rulesId: opts.rulesId });
  const stacked = [...order.map(c), ...buildDecks(6)].slice(0, 312);
  // Rigged shoes deal from card 0 with no burn card so tests read in deal order.
  const withShoe: GameState = { ...s, shoe: { ...s.shoe, cards: stacked, next: 0, burn: 0 } };
  return opts.betCents !== undefined ? { ...withShoe, betCents: opts.betCents } : withShoe;
}

export function deal(s: GameState, seed = 7): GameState {
  return gameReducer(s, { type: 'DEAL', seq: s.seq, entropy: seededEntropy(seed) });
}

export function act(s: GameState, move: PlayerMove): GameState {
  return gameReducer(s, { type: 'MOVE', seq: s.seq, move });
}

export function insure(s: GameState, take: boolean): GameState {
  return gameReducer(s, { type: 'INSURANCE', seq: s.seq, take });
}

/** Round conservation: cash after - cash before the bet === round net. */
export function conserved(s: GameState): boolean {
  return s.round !== null && s.round.complete && s.cashCents - s.round.startCashCents === s.round.netCents;
}
