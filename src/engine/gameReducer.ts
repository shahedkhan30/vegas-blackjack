import { evaluateInsurance, evaluateMove, evaluateTilt, type Evaluation } from '../strategy/feedbackEngine';
import { handTotal, isNatural, isPair } from './hand';
import {
  blackjackWinCents,
  isValidBet,
  MAX_BET_CENTS,
  MIN_BET_CENTS,
  normalizeBet,
  paysThreeToTwo,
  RULESETS,
  STARTING_BANKROLL_CENTS,
  BET_STEP_CENTS,
} from './rules';
import { decksRemaining, draw, newShoe, runningCount } from './shoe';
import {
  LEAK_CATEGORIES,
  type Card,
  type Cents,
  type CoachCard,
  type GameAction,
  type GameState,
  type LeakCategory,
  type LeakStat,
  type PlayerHand,
  type PlayerMove,
  type Rules,
  type RulesetId,
  type Settings,
  type Stats,
} from './types';

export const STATE_VERSION = 1;
export const MAX_LOG = 200;

export function defaultSettings(): Settings {
  return {
    trainingMode: 'hard',
    coachTiming: 'playThrough',
    shotClock: false,
    shotClockSeconds: 10,
    showTotals: false,
    proCountHud: false,
    sound: true,
    peekStrategy: false,
  };
}

export function emptyLeaks(): Record<LeakCategory, LeakStat> {
  const out = {} as Record<LeakCategory, LeakStat>;
  for (const c of LEAK_CATEGORIES) out[c] = { count: 0, cents: 0 };
  return out;
}

export function emptyStats(): Stats {
  return {
    roundsPlayed: 0,
    handsPlayed: 0,
    decisions: 0,
    correct: 0,
    mistakeTaxCents: 0,
    netCents: 0,
    totalWageredCents: 0,
    leaks: emptyLeaks(),
    sixFiveTaxCents: 0,
    resets: 0,
    overTimeDecisions: 0,
    sharpPlays: 0,
  };
}

export function createInitialState(
  entropy: readonly number[],
  overrides: { cashCents?: Cents; rulesId?: RulesetId } = {},
): GameState {
  const rulesId = overrides.rulesId ?? 'highLimit';
  const rules = RULESETS[rulesId];
  const cash = overrides.cashCents ?? STARTING_BANKROLL_CENTS;
  return {
    version: STATE_VERSION,
    seq: 0,
    rulesId,
    phase: 'betting',
    cashCents: cash,
    betCents: normalizeBet(MIN_BET_CENTS, cash),
    lastBetCents: MIN_BET_CENTS,
    shoe: newShoe(rules.decks, rules.penetration, entropy, 1),
    dealer: [],
    holeRevealed: false,
    hands: [],
    activeHand: 0,
    round: null,
    roundCounter: 0,
    settings: defaultSettings(),
    stats: emptyStats(),
    drill: { attempts: 0, correct: 0, leakCents: 0 },
    coach: null,
    sharp: null,
    log: [],
    lastRoundNetCents: null,
    lastExpiredSeq: -1,
    shoeSummary: null,
    nextId: 1,
  };
}

// ---------------------------------------------------------------------------
// Selectors (pure)
// ---------------------------------------------------------------------------

export function rulesOf(state: GameState): Rules {
  return RULESETS[state.rulesId];
}

export function roundActive(state: GameState): boolean {
  return state.round !== null && !state.round.complete;
}

/** Money on the felt: unsettled box wagers plus an unresolved insurance stake. */
export function activeWagerCents(state: GameState): Cents {
  if (!roundActive(state)) return 0;
  let sum = 0;
  for (const h of state.hands) if (h.netCents === null) sum += h.betCents;
  const ins = state.round!.insurance;
  if (ins.takenCents > 0 && !ins.decided) sum += ins.takenCents;
  return sum;
}

/** Reset is legal only with $0 in the rack, $0 on the felt, between rounds. */
export function canResetBankroll(state: GameState): boolean {
  return state.cashCents === 0 && activeWagerCents(state) === 0 && state.phase === 'betting';
}

export function hiddenHoleCard(state: GameState): Card | null {
  return state.dealer.length >= 2 && !state.holeRevealed ? state.dealer[1] : null;
}

export function currentRunningCount(state: GameState): number {
  return runningCount(state.shoe.cards, state.shoe.next, hiddenHoleCard(state), state.shoe.burn);
}

export function currentTrueCount(state: GameState): number {
  const decks = Math.max(0.5, decksRemaining(state.shoe));
  return currentRunningCount(state) / decks;
}

/** What the dealer reveal has put on screen so far (from useDealerReveal). */
export interface RevealView {
  shownCount: number;
  holeShown: boolean;
}

export interface TableView {
  /** Cards drawn from the shoe that the player has seen dealt (hole card included, face down). */
  dealtCount: number;
  runningCount: number;
  trueCount: number;
  decksLeft: number;
}

/**
 * Shoe meter and count HUD as the player can see them. The reducer settles the dealer's turn
 * instantly, so mid-reveal the shoe already holds dealer hit cards that are not on screen yet,
 * and the hole card may still be face down even though state.holeRevealed is true.
 */
export function tableView(state: GameState, view: RevealView): TableView {
  const unshownDraws = Math.max(0, state.dealer.length - Math.max(2, view.shownCount));
  const dealtCount = Math.max(0, state.shoe.next - unshownDraws);
  const hole = state.dealer.length >= 2 && (!state.holeRevealed || !view.holeShown) ? state.dealer[1] : null;
  const rc = runningCount(state.shoe.cards, dealtCount, hole, state.shoe.burn);
  const decksLeft = Math.max(0, state.shoe.cards.length - dealtCount) / 52;
  return { dealtCount, runningCount: rc, trueCount: rc / Math.max(0.5, decksLeft), decksLeft };
}

export interface InsuranceOffer {
  /** 3:2 natural vs Ace: the offer is Even Money (1:1 now). */
  evenMoney: boolean;
  /** Player holds a natural (on 6:5 the offer is plain insurance). */
  playerNatural: boolean;
  insuranceCents: Cents;
  /** The stack can cover the stake (Even Money costs nothing up front). */
  affordable: boolean;
}

export function insuranceOffer(state: GameState): InsuranceOffer {
  const hand = state.hands[0];
  const playerNatural = !!hand && isNatural(hand.cards);
  const evenMoney = playerNatural && paysThreeToTwo(rulesOf(state));
  const insuranceCents = hand ? Math.floor(hand.betCents / 2) : 0;
  const affordable = evenMoney || (insuranceCents > 0 && state.cashCents >= insuranceCents);
  return { evenMoney, playerNatural, insuranceCents, affordable };
}

export interface Avail {
  ok: boolean;
  reason?: string;
}

export interface MoveAvailability {
  hit: Avail;
  stand: Avail;
  double: Avail;
  split: Avail;
  surrender: Avail;
}

const NO: Avail = { ok: false };

function money(c: Cents): string {
  const d = c / 100;
  return `$${Number.isInteger(d) ? d.toLocaleString('en-US') : d.toFixed(2)}`;
}

export function availableMoves(state: GameState): MoveAvailability {
  if (state.phase !== 'playing') return { hit: NO, stand: NO, double: NO, split: NO, surrender: NO };
  const rules = rulesOf(state);
  const hand = state.hands[state.activeHand];
  if (!hand || hand.done) return { hit: NO, stand: NO, double: NO, split: NO, surrender: NO };
  const twoCards = hand.cards.length === 2;
  const short = state.cashCents < hand.betCents;
  const need = `Need ${money(hand.betCents)}`;

  let double: Avail = { ok: true };
  if (!twoCards) double = { ok: false, reason: '2 cards only' };
  else if (hand.splitAces) double = { ok: false, reason: 'Split Aces' };
  else if (hand.fromSplit && !rules.doubleAfterSplit) double = { ok: false, reason: 'No DAS' };
  else if (short) double = { ok: false, reason: need };

  let split: Avail = { ok: true };
  if (!twoCards || !isPair(hand.cards)) split = { ok: false, reason: 'Not a pair' };
  else if (hand.splitAces) split = { ok: false, reason: 'No resplit Aces' };
  else if (state.hands.length >= rules.maxHands) split = { ok: false, reason: `Max ${rules.maxHands} hands` };
  else if (short) split = { ok: false, reason: need };

  let surrender: Avail = { ok: true };
  if (!rules.lateSurrender) surrender = { ok: false, reason: 'Not offered' };
  else if (hand.fromSplit || state.hands.length > 1) surrender = { ok: false, reason: 'After split' };
  else if (!twoCards) surrender = { ok: false, reason: 'First 2 cards' };

  return { hit: { ok: true }, stand: { ok: true }, double, split, surrender };
}

// ---------------------------------------------------------------------------
// Reducer
// ---------------------------------------------------------------------------

export function gameReducer(state: GameState, action: GameAction): GameState {
  switch (action.type) {
    case 'SET_BET':
      return setBet(state, action.betCents);
    case 'DEAL':
      return deal(state, action.seq, action.entropy);
    case 'INSURANCE':
      return insurance(state, action.seq, action.take);
    case 'MOVE':
      return move(state, action.seq, action.move);
    case 'DISMISS_COACH':
      return state.coach ? { ...state, coach: null } : state;
    case 'UPDATE_SETTINGS':
      return { ...state, settings: sanitizeSettings({ ...state.settings, ...action.patch }) };
    case 'SET_RULES':
      if (state.phase !== 'betting' || roundActive(state) || !(action.rulesId in RULESETS)) return state;
      return state.rulesId === action.rulesId ? state : { ...state, rulesId: action.rulesId };
    case 'RESET_BANKROLL':
      return resetBankroll(state, action.entropy);
    case 'CLEAR_STATS':
      return { ...state, stats: { ...emptyStats(), resets: state.stats.resets }, log: [], drill: { attempts: 0, correct: 0, leakCents: 0 } };
    case 'SHOT_CLOCK_EXPIRED':
      if (action.seq !== state.seq || state.lastExpiredSeq === state.seq) return state;
      if (state.phase !== 'playing' && state.phase !== 'insurance') return state;
      return { ...state, lastExpiredSeq: state.seq, stats: { ...state.stats, overTimeDecisions: state.stats.overTimeDecisions + 1 } };
    case 'DRILL_RESULT':
      return {
        ...state,
        drill: {
          attempts: state.drill.attempts + 1,
          correct: state.drill.correct + (action.correct ? 1 : 0),
          leakCents: state.drill.leakCents + Math.max(0, Math.round(action.leakCents) || 0),
        },
      };
    default:
      return state;
  }
}

export function sanitizeSettings(s: Settings): Settings {
  const d = defaultSettings();
  return {
    trainingMode: s.trainingMode === 'guided' ? 'guided' : 'hard',
    coachTiming: s.coachTiming === 'blockCorrect' ? 'blockCorrect' : 'playThrough',
    shotClock: typeof s.shotClock === 'boolean' ? s.shotClock : d.shotClock,
    shotClockSeconds: Number.isFinite(s.shotClockSeconds) ? Math.min(30, Math.max(5, Math.round(s.shotClockSeconds))) : d.shotClockSeconds,
    // New key: older saves (which only had hideTotals) start with totals off, the new default.
    showTotals: typeof s.showTotals === 'boolean' ? s.showTotals : d.showTotals,
    proCountHud: typeof s.proCountHud === 'boolean' ? s.proCountHud : d.proCountHud,
    sound: typeof s.sound === 'boolean' ? s.sound : d.sound,
    peekStrategy: typeof s.peekStrategy === 'boolean' ? s.peekStrategy : d.peekStrategy,
  };
}

function setBet(state: GameState, bet: Cents): GameState {
  if (state.phase !== 'betting' || roundActive(state)) return state;
  if (!Number.isInteger(bet) || bet < 0) return state;
  const cash = state.cashCents;
  if (cash < MIN_BET_CENTS) {
    // Short stack (or $0): the only legal bet is the whole stack, so the felt can't be cleared into a soft-lock.
    if (bet !== cash) return state;
  } else if (bet % BET_STEP_CENTS !== 0 || bet > MAX_BET_CENTS || bet > cash) {
    return state;
  }
  return bet === state.betCents ? state : { ...state, betCents: bet };
}

function resetBankroll(state: GameState, entropy: readonly number[]): GameState {
  if (!canResetBankroll(state)) return state;
  const rules = rulesOf(state);
  return {
    ...state,
    seq: state.seq + 1,
    cashCents: STARTING_BANKROLL_CENTS,
    betCents: MIN_BET_CENTS,
    lastBetCents: MIN_BET_CENTS,
    hands: [],
    dealer: [],
    holeRevealed: false,
    activeHand: 0,
    round: null,
    coach: null,
    sharp: null,
    lastRoundNetCents: null,
    shoeSummary: null,
    shoe: newShoe(rules.decks, rules.penetration, entropy, state.shoe.shuffleNo + 1),
    stats: { ...state.stats, resets: state.stats.resets + 1 },
  };
}

function newHand(cards: Card[], betCents: Cents, fromSplit = false, splitAces = false): PlayerHand {
  return { cards, betCents, doubled: false, fromSplit, splitAces, done: false, surrendered: false, outcome: null, netCents: null };
}

function withHand(state: GameState, index: number, hand: PlayerHand): GameState {
  const hands = state.hands.slice();
  hands[index] = hand;
  return { ...state, hands };
}

function drawInto(state: GameState): [Card, GameState] {
  const [card, shoe] = draw(state.shoe);
  return [card, { ...state, shoe }];
}

function deal(state: GameState, seq: number, entropy: readonly number[]): GameState {
  if (state.phase !== 'betting' || roundActive(state) || seq !== state.seq) return state;
  const bet = state.betCents;
  if (!isValidBet(bet, state.cashCents)) return state;
  const rules = rulesOf(state);

  let s: GameState = { ...state, coach: null, sharp: null, shoeSummary: null };
  const reshuffle = state.shoe.next >= state.shoe.cutAt || state.shoe.cards.length - state.shoe.next < 30;
  // The count the bet was sized on: the previous round is fully exposed; a reshuffle starts at 0.
  const betTrueCount = reshuffle ? 0 : currentTrueCount(state);
  if (reshuffle) {
    s.shoeSummary = { shuffleNo: state.shoe.shuffleNo, finalRunningCount: runningCount(state.shoe.cards, state.shoe.next, null, state.shoe.burn) };
    s.shoe = newShoe(rules.decks, rules.penetration, entropy, state.shoe.shuffleNo + 1);
  }
  // Casino order: player, dealer up, player, dealer hole.
  const [p1, s1] = drawInto(s);
  const [d1, s2] = drawInto(s1);
  const [p2, s3] = drawInto(s2);
  const [d2, s4] = drawInto(s3);
  s = s4;

  const roundId = state.roundCounter + 1;
  s = {
    ...s,
    seq: state.seq + 1,
    phase: 'playing',
    cashCents: state.cashCents - bet,
    hands: [newHand([p1, p2], bet)],
    dealer: [d1, d2],
    holeRevealed: false,
    activeHand: 0,
    roundCounter: roundId,
    round: {
      id: roundId,
      complete: false,
      startCashCents: state.cashCents,
      initialBetCents: bet,
      insurance: { offered: false, decided: false, evenMoney: false, takenCents: 0, netCents: 0 },
      dealerPeeked: false,
      dealerBlackjack: false,
      netCents: 0,
      blockedSpot: null,
    },
  };

  const tilt = evaluateTilt({
    prevBetCents: state.lastBetCents,
    newBetCents: bet,
    lastNetCents: state.lastRoundNetCents,
    rules,
    forced: state.cashCents < MIN_BET_CENTS,
    proCount: state.settings.proCountHud,
    trueCount: betTrueCount,
  });
  if (tilt) s = recordLeakOnly(s, tilt);

  return openRound(s);
}

/** After the deal: insurance offer on an Ace, immediate peek on a ten, naturals pay at once. */
function openRound(s: GameState): GameState {
  const up = s.dealer[0];
  const playerBJ = isNatural(s.hands[0].cards);
  // Ace up: offer insurance only if the player can actually take it (Even Money is always takeable).
  // A stack that can't cover the half-bet stake skips straight to the peek, so the spot can never lock.
  if (up.rank === 1 && insuranceOffer(s).affordable) {
    return { ...s, phase: 'insurance', round: { ...s.round!, insurance: { ...s.round!.insurance, offered: true } } };
  }
  if (up.rank === 1 || up.rank >= 10) {
    const dealerBJ = isNatural(s.dealer);
    s = { ...s, round: { ...s.round!, dealerPeeked: true, dealerBlackjack: dealerBJ } };
    if (dealerBJ) return settleAgainstDealerBlackjack(s);
  }
  if (playerBJ) return payNatural(s);
  return s;
}

function settleAgainstDealerBlackjack(s: GameState): GameState {
  const hand = s.hands[0];
  const playerBJ = isNatural(hand.cards);
  if (playerBJ) {
    s = withHand(s, 0, { ...hand, done: true, outcome: 'push', netCents: 0 });
    s = { ...s, cashCents: s.cashCents + hand.betCents };
  } else {
    s = withHand(s, 0, { ...hand, done: true, outcome: 'lose', netCents: -hand.betCents });
  }
  return completeRound(s);
}

function payNatural(s: GameState): GameState {
  const rules = rulesOf(s);
  const hand = s.hands[0];
  const win = blackjackWinCents(hand.betCents, rules);
  s = withHand(s, 0, { ...hand, done: true, outcome: 'blackjack', netCents: win });
  s = { ...s, cashCents: s.cashCents + hand.betCents + win };
  if (rules.blackjackPays.num * 2 !== rules.blackjackPays.den * 3) {
    const fair = Math.floor((hand.betCents * 3) / 2);
    s = { ...s, stats: { ...s.stats, sixFiveTaxCents: s.stats.sixFiveTaxCents + (fair - win) } };
  }
  return completeRound(s);
}

function insurance(state: GameState, seq: number, take: boolean): GameState {
  if (state.phase !== 'insurance' || seq !== state.seq || !roundActive(state)) return state;
  const hand = state.hands[0];
  const bet = hand.betCents;
  const offer = insuranceOffer(state);
  const insCents = offer.insuranceCents;
  if (take && !offer.affordable) return state;

  const ev = evaluateInsurance({
    evenMoney: offer.evenMoney,
    playerNatural: offer.playerNatural,
    took: take,
    betCents: bet,
    insuranceCents: insCents,
    proCount: state.settings.proCountHud,
    trueCount: currentTrueCount(state),
    canTake: offer.affordable,
  });
  const rec = recordDecision(state, ev, spotKey(state), true);
  if (rec.blocked) return rec.state;
  let s = { ...rec.state, seq: state.seq + 1 };

  const dealerBJ = isNatural(s.dealer);
  const round = s.round!;
  const ins = { ...round.insurance, decided: true, evenMoney: offer.evenMoney && take, takenCents: take && !offer.evenMoney ? insCents : 0 };
  s = { ...s, round: { ...round, dealerPeeked: true, dealerBlackjack: dealerBJ, insurance: ins } };

  if (offer.evenMoney) {
    if (take) {
      s = withHand(s, 0, { ...hand, done: true, outcome: 'evenMoney', netCents: bet });
      s = { ...s, cashCents: s.cashCents + 2 * bet };
      return completeRound(s);
    }
    return dealerBJ ? settleAgainstDealerBlackjack(s) : payNatural(s);
  }

  // Plain insurance, including a 6:5 natural (no Even Money there): the side bet settles first,
  // then the natural pushes a dealer blackjack or is paid 6:5.
  let cash = s.cashCents;
  let insNet = 0;
  if (take) {
    cash -= insCents;
    insNet = -insCents;
    if (dealerBJ) {
      cash += insCents * 3; // stake back + 2:1
      insNet = 2 * insCents;
    }
  }
  s = { ...s, cashCents: cash, round: { ...s.round!, insurance: { ...s.round!.insurance, netCents: insNet } } };
  if (dealerBJ) return settleAgainstDealerBlackjack(s);
  if (offer.playerNatural) return payNatural(s);
  return { ...s, phase: 'playing' };
}

function spotKey(state: GameState): string {
  const h = state.hands[state.activeHand];
  return `${state.round?.id ?? 0}:${state.phase}:${state.activeHand}:${h ? h.cards.length : 0}:${state.hands.length}`;
}

function addLeak(stats: Stats, category: LeakCategory, cents: Cents): Stats {
  const prev = stats.leaks[category] ?? { count: 0, cents: 0 };
  return {
    ...stats,
    mistakeTaxCents: stats.mistakeTaxCents + cents,
    leaks: { ...stats.leaks, [category]: { count: prev.count + 1, cents: prev.cents + cents } },
  };
}

function coachFrom(state: GameState, ev: Evaluation, blocked: boolean, ringUpcard: boolean): CoachCard {
  return {
    id: state.nextId,
    verdict: ev.copy!.verdict,
    anchor: ev.copy!.anchor,
    evLine: ev.copy!.evLine,
    leakCents: ev.leakCents,
    category: ev.category!,
    blocked,
    ringUpcard,
  };
}

function logEntry(state: GameState, ev: Evaluation, betCents: Cents) {
  return {
    id: state.nextId,
    roundId: state.round?.id ?? 0,
    hand: ev.handLabel,
    dealerUp: ev.upLabel,
    chosen: ev.chosenLabel,
    optimal: ev.optimalLabel,
    leakCents: ev.leakCents,
    betCents,
    category: ev.category!,
  };
}

/** Tilt bets: tracked as a leak + coach card, not as a graded decision. */
function recordLeakOnly(state: GameState, ev: Evaluation): GameState {
  return {
    ...state,
    stats: addLeak(state.stats, ev.category!, ev.leakCents),
    log: [logEntry(state, ev, state.round?.initialBetCents ?? 0), ...state.log].slice(0, MAX_LOG),
    coach: coachFrom(state, ev, false, false),
    nextId: state.nextId + 1,
  };
}

/**
 * Grade a decision. In Block & Correct mode a wrong move is recorded once and NOT executed;
 * the retry at the same spot is not graded again.
 */
function recordDecision(state: GameState, ev: Evaluation, key: string, isInsurance = false): { state: GameState; blocked: boolean } {
  const block = state.settings.coachTiming === 'blockCorrect';
  const already = state.round?.blockedSpot === key;
  let stats = state.stats;
  let log = state.log;
  let nextId = state.nextId;
  const bet = isInsurance ? state.hands[0].betCents : state.hands[state.activeHand].betCents;
  if (!ev.correct) {
    if (!already) {
      stats = addLeak({ ...stats, decisions: stats.decisions + 1 }, ev.category!, ev.leakCents);
      log = [logEntry(state, ev, bet), ...log].slice(0, MAX_LOG);
    }
    const coach = coachFrom(state, ev, block, true);
    nextId += 1;
    if (block) {
      return {
        state: { ...state, seq: state.seq + 1, stats, log, coach, nextId, sharp: null, round: { ...state.round!, blockedSpot: key } },
        blocked: true,
      };
    }
    return { state: { ...state, stats, log, coach, nextId, sharp: null }, blocked: false };
  }
  let sharp = null;
  if (!already) {
    stats = { ...stats, decisions: stats.decisions + 1, correct: stats.correct + 1 };
    if (ev.sharp) {
      sharp = { id: nextId, text: ev.sharp.text };
      nextId += 1;
      stats = { ...stats, sharpPlays: stats.sharpPlays + 1 };
    }
  }
  // A sharp pill replaces any earlier coach card (e.g. a Tilt card from the deal) so they never stack.
  const coach = state.coach?.blocked || sharp ? null : state.coach;
  return { state: { ...state, stats, log, coach, sharp, nextId }, blocked: false };
}

function move(state: GameState, seq: number, m: PlayerMove): GameState {
  if (state.phase !== 'playing' || seq !== state.seq || !roundActive(state)) return state;
  const avail = availableMoves(state);
  if (!avail[m]?.ok) return state;
  const rules = rulesOf(state);
  const idx = state.activeHand;
  const hand = state.hands[idx];

  const ev = evaluateMove({
    cards: hand.cards,
    up: state.dealer[0],
    rules,
    canDouble: avail.double.ok,
    canSplit: avail.split.ok,
    canSurrender: avail.surrender.ok,
    chosen: m,
    betCents: hand.betCents,
    trueCount: state.settings.proCountHud ? currentTrueCount(state) : null,
  });
  const rec = recordDecision(state, ev, spotKey(state));
  if (rec.blocked) return rec.state;
  let s: GameState = { ...rec.state, seq: state.seq + 1 };

  switch (m) {
    case 'hit': {
      const [card, s1] = drawInto(s);
      const cards = [...hand.cards, card];
      s = withHand(s1, idx, { ...hand, cards, done: handTotal(cards).total >= 21 });
      break;
    }
    case 'stand':
      s = withHand(s, idx, { ...hand, done: true });
      break;
    case 'double': {
      const [card, s1] = drawInto({ ...s, cashCents: s.cashCents - hand.betCents });
      s = withHand(s1, idx, { ...hand, cards: [...hand.cards, card], betCents: hand.betCents * 2, doubled: true, done: true });
      break;
    }
    case 'split': {
      const [c1, c2] = hand.cards;
      const aces = c1.rank === 1;
      s = { ...s, cashCents: s.cashCents - hand.betCents };
      let left = newHand([c1], hand.betCents, true, aces);
      let right = newHand([c2], hand.betCents, true, aces);
      const [n1, sA] = drawInto(s);
      s = sA;
      left = { ...left, cards: [c1, n1] };
      if (aces) {
        const [n2, sB] = drawInto(s);
        s = sB;
        left = { ...left, done: true };
        right = { ...right, cards: [c2, n2], done: true };
      } else {
        left = { ...left, done: handTotal(left.cards).total >= 21 };
      }
      const hands = [...s.hands.slice(0, idx), left, right, ...s.hands.slice(idx + 1)];
      s = { ...s, hands };
      break;
    }
    case 'surrender': {
      const refund = Math.floor(hand.betCents / 2);
      s = { ...s, cashCents: s.cashCents + refund };
      s = withHand(s, idx, { ...hand, done: true, surrendered: true, outcome: 'surrender', netCents: refund - hand.betCents });
      break;
    }
  }
  return advance(s);
}

/** Move to the next unfinished box (dealing a split hand its second card), or play the dealer. */
function advance(state: GameState): GameState {
  let s = state;
  for (let guard = 0; guard < 64; guard++) {
    const h = s.hands[s.activeHand];
    if (!h.done) {
      if (h.cards.length === 1) {
        const [card, s1] = drawInto(s);
        const cards = [...h.cards, card];
        s = withHand(s1, s.activeHand, { ...h, cards, done: h.splitAces || handTotal(cards).total >= 21 });
        continue;
      }
      return s;
    }
    if (s.activeHand + 1 < s.hands.length) {
      s = { ...s, activeHand: s.activeHand + 1 };
      continue;
    }
    return dealerPlay(s);
  }
  return dealerPlay(s);
}

export function dealerShouldHit(cards: readonly Card[], hitSoft17: boolean): boolean {
  const t = handTotal(cards);
  return t.total < 17 || (t.total === 17 && t.soft && hitSoft17);
}

function dealerPlay(state: GameState): GameState {
  const rules = rulesOf(state);
  let s: GameState = { ...state, holeRevealed: true };
  const live = s.hands.some((h) => !h.surrendered && handTotal(h.cards).total <= 21);
  if (live) {
    let dealer = s.dealer;
    while (dealerShouldHit(dealer, rules.hitSoft17)) {
      const [card, s1] = drawInto(s);
      s = s1;
      dealer = [...dealer, card];
    }
    s = { ...s, dealer };
  }
  const d = handTotal(s.dealer).total;
  let cash = s.cashCents;
  const hands = s.hands.map((h): PlayerHand => {
    if (h.netCents !== null) return h; // surrendered
    const p = handTotal(h.cards).total;
    if (p > 21) return { ...h, done: true, outcome: 'bust', netCents: -h.betCents };
    if (d > 21 || p > d) {
      cash += 2 * h.betCents;
      return { ...h, done: true, outcome: 'win', netCents: h.betCents };
    }
    if (p === d) {
      cash += h.betCents;
      return { ...h, done: true, outcome: 'push', netCents: 0 };
    }
    return { ...h, done: true, outcome: 'lose', netCents: -h.betCents };
  });
  return completeRound({ ...s, hands, cashCents: cash });
}

function completeRound(state: GameState): GameState {
  const round = state.round!;
  const handNet = state.hands.reduce((a, h) => a + (h.netCents ?? 0), 0);
  const net = handNet + round.insurance.netCents;
  const wagered = state.hands.reduce((a, h) => a + h.betCents, 0) + round.insurance.takenCents;
  return {
    ...state,
    phase: 'betting',
    holeRevealed: true,
    round: { ...round, complete: true, netCents: net, insurance: { ...round.insurance, decided: true } },
    stats: {
      ...state.stats,
      roundsPlayed: state.stats.roundsPlayed + 1,
      handsPlayed: state.stats.handsPlayed + state.hands.length,
      netCents: state.stats.netCents + net,
      totalWageredCents: state.stats.totalWageredCents + wagered,
    },
    lastRoundNetCents: net,
    lastBetCents: round.initialBetCents,
    betCents: normalizeBet(round.initialBetCents, state.cashCents),
  };
}
