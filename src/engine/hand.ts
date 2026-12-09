import type { Card, Rank, Suit } from './types';

/** Blackjack value with Ace = 1 (soft handling is in handTotal). */
export function cardValue(rank: Rank): number {
  if (rank === 1) return 1;
  return rank >= 10 ? 10 : rank;
}

export interface HandTotal {
  /** Best total: an Ace counts 11 only if that keeps the hand <= 21. */
  total: number;
  /** True only when an Ace is currently counted as 11. */
  soft: boolean;
  /** Total with every Ace counted as 1. */
  hard: number;
}

export function handTotal(cards: readonly Card[]): HandTotal {
  let hard = 0;
  let aces = 0;
  for (const c of cards) {
    hard += cardValue(c.rank);
    if (c.rank === 1) aces++;
  }
  const soft = aces > 0 && hard + 10 <= 21;
  return { total: soft ? hard + 10 : hard, soft, hard };
}

/** A natural is exactly two cards totalling 21 on an unsplit hand. A+10 after a split is a plain 21. */
export function isNatural(cards: readonly Card[], fromSplit = false): boolean {
  return !fromSplit && cards.length === 2 && handTotal(cards).total === 21;
}

/** Any two cards of equal value (10-K pair with each other, matching Vegas rules). */
export function isPair(cards: readonly Card[]): boolean {
  return cards.length === 2 && cardValue(cards[0].rank) === cardValue(cards[1].rank);
}

export function rankLabel(rank: Rank): string {
  switch (rank) {
    case 1:
      return 'A';
    case 11:
      return 'J';
    case 12:
      return 'Q';
    case 13:
      return 'K';
    default:
      return String(rank);
  }
}

/** Upcard label used in copy: "A", "10" (for any ten-value), "2".."9". */
export function upcardLabel(card: Card): string {
  if (card.rank === 1) return 'A';
  return String(cardValue(card.rank));
}

export function suitGlyph(suit: Suit): string {
  return suit === 'S' ? '♠' : suit === 'H' ? '♥' : suit === 'D' ? '♦' : '♣';
}

export function isRed(suit: Suit): boolean {
  return suit === 'H' || suit === 'D';
}

/** "Pair of 8s", "Soft 18", "Hard 16" for coach copy. */
export function describeHand(cards: readonly Card[], allowPair = true): string {
  if (allowPair && isPair(cards)) {
    const v = cardValue(cards[0].rank);
    if (v === 1) return 'Pair of Aces';
    if (v === 10) return 'Pair of 10s';
    return `Pair of ${v}s`;
  }
  const t = handTotal(cards);
  return `${t.soft ? 'Soft' : 'Hard'} ${t.total}`;
}

/** Total pill text: soft 18 is "8 / 18" while the hand is live; a finished hand shows its final "18". */
export function totalLabel(cards: readonly Card[], final = false): string {
  const t = handTotal(cards);
  if (t.total > 21) return 'BUST';
  if (t.soft && t.total !== 21 && !final) return `${t.total - 10} / ${t.total}`;
  return String(t.total);
}
