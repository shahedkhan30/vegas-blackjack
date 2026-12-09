import { describe, expect, it } from 'vitest';
import { activeWagerCents, availableMoves, canResetBankroll, createInitialState, gameReducer } from '../engine/gameReducer';
import { isValidBet, normalizeBet } from '../engine/rules';
import { seededEntropy } from '../engine/shoe';
import type { GameState } from '../engine/types';
import { loadState, saveState, STORAGE_KEY, type KeyValueStore } from '../storage/persistence';
import { act, conserved, deal, rigged } from './helpers';

const reset = (s: GameState) => gameReducer(s, { type: 'RESET_BANKROLL', entropy: seededEntropy(99) });
const setBet = (s: GameState, betCents: number) => gameReducer(s, { type: 'SET_BET', betCents });

function memStore(): KeyValueStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) };
}

describe('starting bankroll and bet limits', () => {
  it('starts at $10,000 in integer cents with a $250 bet', () => {
    const s = createInitialState(seededEntropy(1));
    expect(s.cashCents).toBe(1_000_000);
    expect(s.betCents).toBe(25_000);
    expect(s.phase).toBe('betting');
  });
  it('accepts $250-$1,000 in $50 steps only', () => {
    expect(isValidBet(25000, 1_000_000)).toBe(true);
    expect(isValidBet(30000, 1_000_000)).toBe(true);
    expect(isValidBet(100000, 1_000_000)).toBe(true);
    expect(isValidBet(20000, 1_000_000)).toBe(false);
    expect(isValidBet(105000, 1_000_000)).toBe(false);
    expect(isValidBet(27500, 1_000_000)).toBe(false);
    expect(isValidBet(25000.5, 1_000_000)).toBe(false);
    expect(isValidBet(50000, 40000)).toBe(false); // more than cash
  });
  it('SET_BET rejects out-of-range bets and DEAL rejects an invalid bet', () => {
    const s = createInitialState(seededEntropy(1));
    expect(setBet(s, 105000)).toBe(s);
    expect(setBet(s, 27500)).toBe(s);
    expect(setBet(s, -5000)).toBe(s);
    const below = setBet(s, 20000); // building chips below min is allowed...
    expect(below.betCents).toBe(20000);
    expect(deal(below)).toBe(below); // ...but cannot be dealt
    const forced = { ...s, betCents: 150000 }; // forged state
    expect(deal(forced)).toBe(forced);
  });
});

describe('reset lock ($0 only)', () => {
  it('rejects reset with cash > 0 (direct dispatch)', () => {
    const s = createInitialState(seededEntropy(1));
    expect(canResetBankroll(s)).toBe(false);
    expect(reset(s)).toBe(s);
    const low = createInitialState(seededEntropy(1), { cashCents: 2500 });
    expect(reset(low)).toBe(low);
  });
  it('rejects reset mid-hand when the entire stack is on the felt (cash === 0)', () => {
    let s = rigged(['10', '10', '6', '7'], { cashCents: 25000 });
    s = deal(s);
    expect(s.cashCents).toBe(0);
    expect(activeWagerCents(s)).toBe(25000);
    expect(s.phase).toBe('playing');
    expect(canResetBankroll(s)).toBe(false);
    expect(reset(s)).toBe(s);
  });
  it('allows reset at exactly $0 between rounds, restoring $10,000', () => {
    let s = rigged(['10', '10', '6', '7'], { cashCents: 25000 });
    s = act(deal(s), 'stand'); // 16 vs 17 loses
    expect(s.cashCents).toBe(0);
    expect(s.phase).toBe('betting');
    expect(canResetBankroll(s)).toBe(true);
    const r = reset(s);
    expect(r.cashCents).toBe(1_000_000);
    expect(r.stats.resets).toBe(1);
    expect(r.betCents).toBe(25000);
  });
});

describe('short stack ($0 < cash < $250) never soft-locks', () => {
  it('$250 surrender leaves $125; ALL-IN $125 is the only legal bet; losing unlocks reset', () => {
    let s = rigged(['10', '10', '6', '7', '10', '7', '9', '10'], { cashCents: 25000 });
    s = act(deal(s), 'surrender');
    expect(s.cashCents).toBe(12500);
    expect(conserved(s)).toBe(true);
    expect(s.betCents).toBe(12500); // auto-set to ALL-IN
    expect(isValidBet(25000, 12500)).toBe(false);
    expect(isValidBet(12500, 12500)).toBe(true);
    expect(setBet(s, 25000)).toBe(s);
    expect(setBet(s, 5000)).toBe(s);
    // Next hand: 10,9 = 19 vs 7,10 = 17 -> wins $125 -> $250, back in normal play
    s = act(deal(s), 'stand');
    expect(s.cashCents).toBe(25000);
    expect(s.betCents).toBe(25000);
  });
  it('3:2 BJ on a short ALL-IN stays whole cents; losing the ALL-IN reaches $0 and unlocks reset', () => {
    let s = rigged(['A', '6', 'K', '10'], { cashCents: 12500 });
    s = deal(s);
    expect(s.hands[0].netCents).toBe(18750); // $187.50
    expect(s.cashCents).toBe(31250);
    s = rigged(['10', '10', '6', '7'], { cashCents: 12500 });
    s = act(deal(s), 'stand');
    expect(s.cashCents).toBe(0);
    expect(canResetBankroll(s)).toBe(true);
  });
  it('odd short-stack surrender rounds down to the cent and still conserves money', () => {
    let s = rigged(['10', '10', '6', '7'], { cashCents: 9375 });
    s = act(deal(s), 'surrender');
    expect(s.cashCents).toBe(4687);
    expect(conserved(s)).toBe(true);
  });
  it('normalizeBet clamps to what the stack allows', () => {
    expect(normalizeBet(100000, 27500)).toBe(25000);
    expect(normalizeBet(100000, 12500)).toBe(12500);
    expect(normalizeBet(25000, 0)).toBe(0);
    expect(normalizeBet(65000, 1_000_000)).toBe(65000);
  });
});

describe('double / split need matching cash', () => {
  it('disables double and split with a cash-needed reason when cash < hand bet', () => {
    let s = rigged(['8', '6', '8', '10'], { cashCents: 40000 });
    s = deal(s);
    expect(s.cashCents).toBe(15000);
    const av = availableMoves(s);
    expect(av.double).toEqual({ ok: false, reason: 'Need $250' });
    expect(av.split).toEqual({ ok: false, reason: 'Need $250' });
    expect(act(s, 'double')).toBe(s);
    expect(act(s, 'split')).toBe(s);
  });
  it('$1,000 bet doubles to $2,000 and splits into $1,000 boxes', () => {
    let s = rigged(['8', '6', '8', '10', '3', '2', '9'], { betCents: 100000 });
    s = act(deal(s), 'split');
    expect(s.hands.map((h) => h.betCents)).toEqual([100000, 100000]);
    s = act(s, 'double'); // 8,3 vs 6 -> double
    expect(s.hands[0].betCents).toBe(200000);
  });
});

describe('persistence', () => {
  it('restores the exact live hand after reload (no reload-scumming)', () => {
    const store = memStore();
    let s = deal(rigged(['10', '10', '6', '7', '5']));
    saveState(store, s);
    const { state, status } = loadState(store, seededEntropy(123));
    expect(status).toBe('restored');
    expect(state.hands).toEqual(s.hands);
    expect(state.dealer).toEqual(s.dealer);
    expect(state.cashCents).toBe(s.cashCents);
    expect(state.shoe.next).toBe(s.shoe.next);
    // The next card after reload is the same card it would have been.
    s = act(s, 'hit');
    const r = act(state, 'hit');
    expect(r.hands[0].cards).toEqual(s.hands[0].cards);
  });
  it('recovers from corrupt or tampered storage with a fresh $10,000 state', () => {
    const store = memStore();
    store.setItem(STORAGE_KEY, '{not json');
    expect(loadState(store, seededEntropy(1)).status).toBe('recovered');
    const s = createInitialState(seededEntropy(1));
    store.setItem(STORAGE_KEY, JSON.stringify({ ...s, cashCents: -5 }));
    expect(loadState(store, seededEntropy(1)).status).toBe('recovered');
    store.setItem(STORAGE_KEY, JSON.stringify({ ...s, version: 999 }));
    expect(loadState(store, seededEntropy(1)).status).toBe('recovered');
    store.setItem(STORAGE_KEY, JSON.stringify({ ...s, phase: 'playing', round: null }));
    expect(loadState(store, seededEntropy(1)).status).toBe('recovered');
  });
  it('fresh when nothing is saved; survives a throwing store', () => {
    expect(loadState(memStore(), seededEntropy(1)).status).toBe('fresh');
    const bad: KeyValueStore = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('full'); }, removeItem: () => {} };
    expect(loadState(bad, seededEntropy(1)).state.cashCents).toBe(1_000_000);
    expect(saveState(bad, createInitialState(seededEntropy(1)))).toBe(false);
  });
});
