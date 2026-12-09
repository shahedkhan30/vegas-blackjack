// Pure domain types. No React or DOM imports anywhere under src/engine or src/strategy.

export type Suit = 'S' | 'H' | 'D' | 'C';
/** 1 = Ace, 2-10 pips, 11 = J, 12 = Q, 13 = K */
export type Rank = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13;

export interface Card {
  readonly rank: Rank;
  readonly suit: Suit;
}

/** All money is integer US cents. */
export type Cents = number;

export type RulesetId = 'highLimit' | 'mainFloor' | 'sixFive';

export interface Rules {
  id: RulesetId;
  name: string;
  short: string;
  decks: number;
  /** Fraction of the shoe dealt before the cut card (0.75 = 75%). */
  penetration: number;
  hitSoft17: boolean;
  /** Natural payout as a ratio, e.g. 3:2 or 6:5. */
  blackjackPays: { num: number; den: number };
  doubleAfterSplit: boolean;
  lateSurrender: boolean;
  /** Total boxes allowed after splitting (4 = split up to 3 times). */
  maxHands: number;
  /** Approximate optimal-play house edge, in percent. */
  houseEdgePct: number;
  feltArc: string;
}

export interface Shoe {
  cards: readonly Card[];
  /** Index of the next card to deal. Cards before it have been dealt. */
  next: number;
  /** Reshuffle before the next round once next >= cutAt (the cut card came out during the last round). */
  cutAt: number;
  shuffleNo: number;
  /** Cards burned face down after the shuffle (Vegas: 1). They leave play unseen, so the count skips them. */
  burn: number;
}

export type PlayerMove = 'hit' | 'stand' | 'double' | 'split' | 'surrender';

export type Outcome = 'blackjack' | 'win' | 'push' | 'lose' | 'bust' | 'surrender' | 'evenMoney';

export interface PlayerHand {
  cards: Card[];
  /** Current wager on this box, including any double. */
  betCents: Cents;
  doubled: boolean;
  fromSplit: boolean;
  splitAces: boolean;
  done: boolean;
  surrendered: boolean;
  outcome: Outcome | null;
  /** Net result once settled (winnings positive, losses negative). */
  netCents: Cents | null;
}

/** Round flow. The dealer's turn resolves inside the reducer, so there is no separate dealer phase. */
export type Phase = 'betting' | 'insurance' | 'playing';

export type LeakCategory =
  | 'Soft Hand Trap'
  | 'Bust Fear'
  | 'Under-Doubling'
  | 'Split Avoidance'
  | 'Insurance / Even Money Trap'
  | 'Ignoring Dealer Bust Card'
  | 'Missed Surrender'
  | 'Overplaying the Hand'
  | 'Missed Count Index'
  | 'Tilt Bet Jump';

export const LEAK_CATEGORIES: readonly LeakCategory[] = [
  'Soft Hand Trap',
  'Bust Fear',
  'Under-Doubling',
  'Split Avoidance',
  'Insurance / Even Money Trap',
  'Ignoring Dealer Bust Card',
  'Missed Surrender',
  'Overplaying the Hand',
  'Missed Count Index',
  'Tilt Bet Jump',
];

export interface LeakStat {
  count: number;
  cents: Cents;
}

export interface Stats {
  roundsPlayed: number;
  handsPlayed: number;
  /** Graded decisions (moves + insurance). Tilt bets are tracked as leaks, not decisions. */
  decisions: number;
  correct: number;
  mistakeTaxCents: Cents;
  netCents: Cents;
  totalWageredCents: Cents;
  leaks: Record<LeakCategory, LeakStat>;
  sixFiveTaxCents: Cents;
  resets: number;
  overTimeDecisions: number;
  sharpPlays: number;
}

export interface DrillStats {
  attempts: number;
  correct: number;
  leakCents: Cents;
}

export interface MistakeEntry {
  id: number;
  roundId: number;
  hand: string;
  dealerUp: string;
  chosen: string;
  optimal: string;
  leakCents: Cents;
  betCents: Cents;
  category: LeakCategory;
}

export interface CoachCard {
  id: number;
  verdict: string;
  anchor: string;
  evLine: string;
  leakCents: Cents;
  category: LeakCategory;
  /** Block & Correct mode: the move did not execute; replay the right one. */
  blocked: boolean;
  /** Ring the dealer upcard (false for tilt-bet cards raised at the deal). */
  ringUpcard: boolean;
}

export interface SharpPill {
  id: number;
  text: string;
}

export interface InsuranceState {
  offered: boolean;
  decided: boolean;
  evenMoney: boolean;
  takenCents: Cents;
  netCents: Cents;
}

export interface RoundState {
  id: number;
  complete: boolean;
  /** Cash in the rack before this round's bet left it. */
  startCashCents: Cents;
  initialBetCents: Cents;
  insurance: InsuranceState;
  dealerPeeked: boolean;
  dealerBlackjack: boolean;
  netCents: Cents;
  /** Spot already graded as a mistake in Block & Correct mode (so the retry is not double-counted). */
  blockedSpot: string | null;
}

export type TrainingMode = 'hard' | 'guided';
export type CoachTiming = 'playThrough' | 'blockCorrect';

export interface Settings {
  trainingMode: TrainingMode;
  coachTiming: CoachTiming;
  shotClock: boolean;
  shotClockSeconds: number;
  /** The total pill under each hand. Off by default: count your own cards, like at the casino. */
  showTotals: boolean;
  proCountHud: boolean;
  sound: boolean;
  peekStrategy: boolean;
}

export interface ShoeSummary {
  shuffleNo: number;
  finalRunningCount: number;
}

export interface GameState {
  version: number;
  /** Increments on every accepted round transition; round actions must echo it (duplicate-tap guard). */
  seq: number;
  rulesId: RulesetId;
  phase: Phase;
  /** Chips in the rack (not on the felt). */
  cashCents: Cents;
  /** Bet selected for the next deal. May be 0 or below minimum while building; DEAL validates. */
  betCents: Cents;
  lastBetCents: Cents;
  shoe: Shoe;
  dealer: Card[];
  holeRevealed: boolean;
  hands: PlayerHand[];
  activeHand: number;
  round: RoundState | null;
  roundCounter: number;
  settings: Settings;
  stats: Stats;
  drill: DrillStats;
  coach: CoachCard | null;
  sharp: SharpPill | null;
  log: MistakeEntry[];
  lastRoundNetCents: Cents | null;
  lastExpiredSeq: number;
  shoeSummary: ShoeSummary | null;
  nextId: number;
}

export type GameAction =
  | { type: 'SET_BET'; betCents: Cents }
  | { type: 'DEAL'; seq: number; entropy: readonly number[] }
  | { type: 'INSURANCE'; seq: number; take: boolean }
  | { type: 'MOVE'; seq: number; move: PlayerMove }
  | { type: 'DISMISS_COACH' }
  | { type: 'UPDATE_SETTINGS'; patch: Partial<Settings> }
  | { type: 'SET_RULES'; rulesId: RulesetId }
  | { type: 'RESET_BANKROLL'; entropy: readonly number[] }
  | { type: 'CLEAR_STATS' }
  | { type: 'SHOT_CLOCK_EXPIRED'; seq: number }
  | { type: 'DRILL_RESULT'; correct: boolean; leakCents: Cents };
