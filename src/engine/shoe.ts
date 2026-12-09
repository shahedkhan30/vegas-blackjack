import type { Card, Rank, Shoe, Suit } from './types';

const SUITS: readonly Suit[] = ['S', 'H', 'D', 'C'];

export function buildDecks(decks: number): Card[] {
  const cards: Card[] = [];
  for (let d = 0; d < decks; d++) {
    for (const suit of SUITS) {
      for (let r = 1; r <= 13; r++) cards.push({ rank: r as Rank, suit });
    }
  }
  return cards;
}

/** Returns uniformly distributed uint32 values. */
export type Rng = () => number;

function rotl(x: number, k: number): number {
  return ((x << k) | (x >>> (32 - k))) >>> 0;
}

/** xoshiro128** seeded from 4 x uint32 of entropy (from crypto.getRandomValues in the app). */
export function xoshiro128ss(seed: readonly number[]): Rng {
  let a = (seed[0] ?? 0) >>> 0;
  let b = (seed[1] ?? 0) >>> 0;
  let c = (seed[2] ?? 0) >>> 0;
  let d = (seed[3] ?? 0) >>> 0;
  if ((a | b | c | d) === 0) {
    a = 0x9e3779b9;
    b = 0x243f6a88;
    c = 0xb7e15162;
    d = 0x85a308d3;
  }
  return () => {
    const result = Math.imul(rotl(Math.imul(b, 5) >>> 0, 7), 9) >>> 0;
    const t = (b << 9) >>> 0;
    c = (c ^ a) >>> 0;
    d = (d ^ b) >>> 0;
    b = (b ^ c) >>> 0;
    a = (a ^ d) >>> 0;
    c = (c ^ t) >>> 0;
    d = rotl(d, 11);
    return result;
  };
}

/** Unbiased integer in [0, n) by rejection sampling. */
export function randomInt(rng: Rng, n: number): number {
  const limit = Math.floor(0x100000000 / n) * n;
  let x = rng();
  while (x >= limit) x = rng();
  return x % n;
}

/** Fisher-Yates shuffle; returns a new array. */
export function shuffle<T>(items: readonly T[], rng: Rng): T[] {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = randomInt(rng, i + 1);
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}

/** Deterministic 4-word entropy for tests and simulations (splitmix32). */
export function seededEntropy(seed: number): number[] {
  let s = seed >>> 0;
  const out: number[] = [];
  for (let i = 0; i < 4; i++) {
    s = (s + 0x9e3779b9) >>> 0;
    let z = s;
    z = Math.imul(z ^ (z >>> 16), 0x85ebca6b);
    z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35);
    out.push((z ^ (z >>> 16)) >>> 0);
  }
  return out;
}

/** CSPRNG entropy. crypto.getRandomValues works on plain-HTTP LAN origins (crypto.subtle does not). */
export function cryptoEntropy(): number[] {
  const arr = new Uint32Array(4);
  globalThis.crypto.getRandomValues(arr);
  return Array.from(arr);
}

export function newShoe(decks: number, penetration: number, entropy: readonly number[], shuffleNo: number): Shoe {
  const cards = shuffle(buildDecks(decks), xoshiro128ss(entropy));
  return { cards, next: 0, cutAt: Math.round(decks * 52 * penetration), shuffleNo };
}

/** Draw the next card. If the shoe is ever exhausted mid-round (practically unreachable at 75% penetration), a fresh shoe is built deterministically. */
export function draw(shoe: Shoe): [Card, Shoe] {
  if (shoe.next >= shoe.cards.length) {
    const decks = Math.max(1, Math.round(shoe.cards.length / 52));
    const fresh = newShoe(decks, shoe.cutAt / Math.max(1, shoe.cards.length), seededEntropy(shoe.shuffleNo * 7919 + shoe.next), shoe.shuffleNo + 1);
    return [fresh.cards[0], { ...fresh, next: 1 }];
  }
  return [shoe.cards[shoe.next], { ...shoe, next: shoe.next + 1 }];
}

/** Hi-Lo tag: 2-6 = +1, 7-9 = 0, 10-K and A = -1. */
export function hiLo(card: Card): number {
  if (card.rank >= 2 && card.rank <= 6) return 1;
  if (card.rank >= 7 && card.rank <= 9) return 0;
  return -1;
}

export function runningCount(cards: readonly Card[], dealtCount: number, hidden?: Card | null): number {
  let rc = 0;
  for (let i = 0; i < dealtCount && i < cards.length; i++) rc += hiLo(cards[i]);
  if (hidden) rc -= hiLo(hidden);
  return rc;
}

export function decksRemaining(shoe: Shoe): number {
  return Math.max(0, shoe.cards.length - shoe.next) / 52;
}
