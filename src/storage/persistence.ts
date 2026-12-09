import { createInitialState, defaultSettings, emptyLeaks, emptyStats, sanitizeSettings, STATE_VERSION } from '../engine/gameReducer';
import { isValidBet, MIN_BET_CENTS, normalizeBet, RULESET_IDS, RULESETS } from '../engine/rules';
import { LEAK_CATEGORIES, type Card, type GameState, type PlayerHand } from '../engine/types';

export const STORAGE_KEY = 'vegas-blackjack:state';

/** Minimal Storage surface so this module stays DOM-free and testable. */
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface LoadResult {
  state: GameState;
  /** 'fresh' = nothing saved, 'restored' = saved state loaded, 'recovered' = saved state was corrupt and replaced. */
  status: 'fresh' | 'restored' | 'recovered';
}

const isInt = (x: unknown): x is number => typeof x === 'number' && Number.isInteger(x);
const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);

function isCard(x: unknown): x is Card {
  return isObj(x) && isInt(x.rank) && x.rank >= 1 && x.rank <= 13 && (x.suit === 'S' || x.suit === 'H' || x.suit === 'D' || x.suit === 'C');
}

function isHand(x: unknown): x is PlayerHand {
  return (
    isObj(x) &&
    Array.isArray(x.cards) &&
    x.cards.every(isCard) &&
    isInt(x.betCents) &&
    x.betCents > 0 &&
    typeof x.done === 'boolean' &&
    typeof x.fromSplit === 'boolean' &&
    typeof x.splitAces === 'boolean' &&
    typeof x.surrendered === 'boolean' &&
    typeof x.doubled === 'boolean' &&
    (x.netCents === null || isInt(x.netCents))
  );
}

/** Structural validation. Anything that fails is treated as corrupt. */
export function validateState(x: unknown): x is GameState {
  if (!isObj(x)) return false;
  if (x.version !== STATE_VERSION) return false;
  if (!isInt(x.seq) || !isInt(x.cashCents) || x.cashCents < 0 || !isInt(x.betCents) || x.betCents < 0) return false;
  if (!isInt(x.lastBetCents)) return false;
  if (typeof x.rulesId !== 'string' || !(x.rulesId in RULESETS)) return false;
  if (x.phase !== 'betting' && x.phase !== 'insurance' && x.phase !== 'playing') return false;
  const shoe = x.shoe;
  if (!isObj(shoe) || !Array.isArray(shoe.cards) || shoe.cards.length !== 312 || !shoe.cards.every(isCard)) return false;
  if (!isInt(shoe.next) || shoe.next < 0 || shoe.next > shoe.cards.length || !isInt(shoe.shuffleNo)) return false;
  if (!isInt(shoe.cutAt) || shoe.cutAt <= 0 || shoe.cutAt > shoe.cards.length) return false;
  // Saves from before the burn card have no `burn` (normalize fills 0).
  if (shoe.burn !== undefined && (!isInt(shoe.burn) || shoe.burn < 0 || shoe.burn > shoe.next)) return false;
  if (!Array.isArray(x.dealer) || !x.dealer.every(isCard)) return false;
  if (!Array.isArray(x.hands) || !x.hands.every(isHand) || x.hands.length > 4) return false;
  if (!isInt(x.activeHand) || x.activeHand < 0) return false;
  if (typeof x.holeRevealed !== 'boolean') return false;
  if (x.round !== null) {
    const r = x.round;
    if (!isObj(r) || typeof r.complete !== 'boolean' || !isInt(r.id) || !isInt(r.startCashCents)) return false;
    if (!isInt(r.initialBetCents) || r.initialBetCents < 0 || !isInt(r.netCents)) return false;
    if (typeof r.dealerPeeked !== 'boolean' || typeof r.dealerBlackjack !== 'boolean') return false;
    const ins = r.insurance;
    if (!isObj(ins) || typeof ins.offered !== 'boolean' || typeof ins.decided !== 'boolean' || typeof ins.evenMoney !== 'boolean') return false;
    if (!isInt(ins.takenCents) || ins.takenCents < 0 || !isInt(ins.netCents)) return false;
    // A settled round only ever rests in the betting phase; anything else would leave every button dead.
    if (r.complete && x.phase !== 'betting') return false;
    if (!r.complete) {
      // A live round must have cards and a valid active box.
      if (x.hands.length === 0 || x.dealer.length < 2 || x.activeHand >= x.hands.length) return false;
      if (x.phase === 'betting') return false;
    }
  } else if (x.phase !== 'betting') {
    return false;
  }
  if (!isObj(x.settings) || !isObj(x.stats)) return false;
  return true;
}

/**
 * Between rounds the bet must be one the bet controls can deal. Older saves could hold a short
 * stack with a $0 bet (a soft-lock); a short stack's only bet is its whole stack.
 */
function healBet(s: GameState): GameState {
  if (s.phase !== 'betting' || (s.round && !s.round.complete)) return s;
  const cash = s.cashCents;
  let bet = s.betCents;
  if (cash < MIN_BET_CENTS) bet = cash;
  else if (bet !== 0 && !isValidBet(bet, cash)) bet = normalizeBet(bet, cash);
  return bet === s.betCents ? s : { ...s, betCents: bet };
}

/** Fill fields added after a save was written, without trusting unknown keys. */
function normalize(s: GameState): GameState {
  return healBet(normalizeFields(s));
}

function normalizeFields(s: GameState): GameState {
  const stats = { ...emptyStats(), ...s.stats };
  const leaks = emptyLeaks();
  for (const c of LEAK_CATEGORIES) {
    const l = (s.stats?.leaks as Record<string, unknown> | undefined)?.[c];
    if (isObj(l) && isInt(l.count) && typeof l.cents === 'number') leaks[c] = { count: l.count, cents: l.cents };
  }
  // 6:5 is no longer offered: an old 6:5 save moves to the main floor between rounds.
  const live = !!s.round && !s.round.complete;
  const rulesId = RULESET_IDS.includes(s.rulesId) || live ? s.rulesId : 'mainFloor';
  return {
    ...s,
    rulesId,
    shoe: { ...s.shoe, burn: isInt(s.shoe.burn) ? s.shoe.burn : 0 },
    settings: sanitizeSettings({ ...defaultSettings(), ...s.settings }),
    stats: { ...stats, leaks },
    drill: isObj(s.drill) ? { attempts: s.drill.attempts | 0, correct: s.drill.correct | 0, leakCents: s.drill.leakCents | 0 } : { attempts: 0, correct: 0, leakCents: 0 },
    log: Array.isArray(s.log) ? s.log.slice(0, 200) : [],
    coach: s.coach ?? null,
    sharp: null,
    lastRoundNetCents: s.lastRoundNetCents ?? null,
    lastExpiredSeq: isInt(s.lastExpiredSeq) ? s.lastExpiredSeq : -1,
    shoeSummary: null,
    nextId: isInt(s.nextId) ? s.nextId : 1,
    roundCounter: isInt(s.roundCounter) ? s.roundCounter : 0,
  };
}

export function serialize(state: GameState): string {
  return JSON.stringify(state);
}

export function loadState(store: KeyValueStore | null | undefined, entropy: readonly number[]): LoadResult {
  if (!store) return { state: createInitialState(entropy), status: 'fresh' };
  let raw: string | null = null;
  try {
    raw = store.getItem(STORAGE_KEY);
  } catch {
    return { state: createInitialState(entropy), status: 'fresh' };
  }
  if (raw === null) return { state: createInitialState(entropy), status: 'fresh' };
  try {
    const parsed: unknown = JSON.parse(raw);
    if (validateState(parsed)) return { state: normalize(parsed), status: 'restored' };
  } catch {
    // fall through to recovery
  }
  return { state: createInitialState(entropy), status: 'recovered' };
}

/** Synchronous save so a reload can never land on an older state. Returns false if storage is unavailable or full. */
export function saveState(store: KeyValueStore | null | undefined, state: GameState): boolean {
  if (!store) return false;
  try {
    store.setItem(STORAGE_KEY, serialize(state));
    return true;
  } catch {
    return false;
  }
}
