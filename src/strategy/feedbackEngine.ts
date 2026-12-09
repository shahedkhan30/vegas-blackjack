import { cardValue, describeHand, handTotal, isPair, upcardLabel } from '../engine/hand';
import { fmtUsd } from '../engine/money';
import type { Card, Cents, LeakCategory, PlayerMove, Rules } from '../engine/types';
import { moveLabel, recommendedMove } from './basicStrategy';
import { dealerBustProbability, INSURANCE_HOUSE_EDGE, moveEV } from './evCalculator';
import { indexPlay } from './indexPlays';

export interface CoachCopy {
  verdict: string;
  anchor: string;
  evLine: string;
}

export interface Evaluation {
  correct: boolean;
  chosenLabel: string;
  optimalLabel: string;
  leakCents: Cents;
  category: LeakCategory | null;
  copy: CoachCopy | null;
  sharp: { text: string; savedCents: Cents } | null;
  handLabel: string;
  upLabel: string;
}

export interface MoveEvalInput {
  cards: readonly Card[];
  up: Card;
  rules: Rules;
  canDouble: boolean;
  canSplit: boolean;
  canSurrender: boolean;
  chosen: PlayerMove;
  betCents: Cents;
  /** Set only when the Pro Count HUD is on: enables the I18 index plays the HUD displays. */
  trueCount?: number | null;
}

export type UpcardClass = 'Bust Card' | 'Weak Card' | 'Power Card';

export function upcardClass(up: Card): UpcardClass {
  const v = cardValue(up.rank);
  if (v >= 4 && v <= 6) return 'Bust Card';
  if (v === 2 || v === 3) return 'Weak Card';
  return 'Power Card';
}

const pct = (p: number) => `${Math.round(p * 100)}%`;

/**
 * Moves within this much EV (fraction of the bet) of the chart play are coin flips: 16 v 10 stand
 * vs hit is 0.06%. They are not graded as mistakes. 15 v 10 hit vs surrender (0.4%) still is.
 */
export const NEAR_TIE_EV = 0.003;

/** Coach copy is three short pieces: "HIT, not stand" / one-line reason / "Cost $12". */
function verdictLine(optimal: PlayerMove, chosen: PlayerMove): string {
  return `${moveLabel(optimal)}, not ${moveLabel(chosen).toLowerCase()}`;
}

/** Whole dollars from $10 up ("$15"), cents below ("$0.60"). */
function fmtCost(cents: Cents): string {
  return fmtUsd(cents >= 1000 ? Math.round(cents / 100) * 100 : cents);
}

function costLine(leakCents: Cents): string {
  return leakCents > 0 ? `Cost ${fmtCost(leakCents)}` : 'Close call';
}

const signed = (n: number) => `${n >= 0 ? '+' : ''}${n.toFixed(1)}`;

/** The "play your own total" instinct most players default to; used to price sharp plays. */
export function instinctMove(cards: readonly Card[]): PlayerMove {
  const t = handTotal(cards);
  if (t.soft) return t.total >= 18 ? 'stand' : 'hit';
  return t.total >= 15 ? 'stand' : 'hit';
}

export function categorize(optimal: PlayerMove, chosen: PlayerMove, cards: readonly Card[], up: Card): LeakCategory {
  if (optimal === 'surrender') return 'Missed Surrender';
  if (optimal === 'split') return 'Split Avoidance';
  if (optimal === 'double') return 'Under-Doubling';
  const t = handTotal(cards);
  if (t.soft && !isPair(cards)) return 'Soft Hand Trap';
  if (chosen === 'stand' || chosen === 'surrender') return 'Bust Fear';
  const v = cardValue(up.rank);
  // Drew to a stiff the dealer was likely to bust against.
  if (optimal === 'stand' && chosen === 'hit' && v >= 2 && v <= 6) return 'Ignoring Dealer Bust Card';
  // Hit/doubled/split a hand the chart stands on (17 v A, 10,10 v 10), or doubled/split where a plain hit was right.
  return 'Overplaying the Hand';
}

/** One short line (about 45 characters max), anchored on the dealer's upcard where it matters. */
function reasonFor(optimal: PlayerMove, chosen: PlayerMove, cards: readonly Card[], up: Card, rules: Rules): string {
  const t = handTotal(cards);
  const bust = pct(dealerBustProbability(up, rules.hitSoft17));
  const cls = upcardClass(up);
  const upL = upcardLabel(up);
  const pairV = isPair(cards) ? cardValue(cards[0].rank) : 0;
  switch (optimal) {
    case 'hit':
      if (chosen === 'double') return `Dealer ${upL} is too strong to double into.`;
      if (chosen === 'split') return `Two ${pairV}s make two weak hands here.`;
      if (chosen === 'surrender') return `This hand is worth playing out.`;
      if (t.soft) return `Soft ${t.total} can't bust on one card.`;
      if (t.total <= 11) return `${t.total} can't bust. Take a card.`;
      if (cls === 'Power Card') return `Dealer ${upL} makes 17+ most of the time.`;
      return `Dealer busts only ${bust} from a ${upL}.`;
    case 'stand':
      if (pairV === 10) return `20 wins. Never split tens.`;
      if (cls === 'Bust Card' || (cls === 'Weak Card' && t.total >= 13)) return `Dealer busts ${bust} from a ${upL}. Let them.`;
      if (chosen === 'double' || chosen === 'split') return `Don't put more money on this hand.`;
      return `${t.soft ? 'Soft ' : ''}${t.total} is good enough vs a ${upL}.`;
    case 'double':
      if (t.soft) return `Can't bust, and dealer ${upL} is weak.`;
      return `You're ahead with one card to come.`;
    case 'split':
      if (pairV === 8) return `16 is the worst hand. Two 8s lose less.`;
      if (pairV === 1) return `Always split Aces.`;
      return `Two ${pairV}s beat one ${t.total} vs a ${upL}.`;
    case 'surrender':
      return `This loses long-run. Keep half your bet.`;
  }
}

export function evaluateMove(input: MoveEvalInput): Evaluation {
  const { cards, up, rules, chosen, betCents } = input;
  const optimal = recommendedMove(input);
  const evCtx = { cards, up, h17: rules.hitSoft17, das: rules.doubleAfterSplit };
  const handLabel = describeHand(cards);
  const upLabel = upcardLabel(up);
  const tc = input.trueCount;
  const index = tc === null || tc === undefined ? null : indexPlay(input, tc);
  if (index && tc !== null && tc !== undefined) {
    // Count deviation shown on the HUD: grade against it so the HUD and the coach never disagree.
    if (chosen === index.move) {
      return { correct: true, chosenLabel: moveLabel(chosen), optimalLabel: moveLabel(index.move), leakCents: 0, category: null, copy: null, sharp: null, handLabel, upLabel };
    }
    // Infinite-deck EV can't price a count edge, so only a move that is also worse than basic (HIT) costs $.
    const leak = chosen === optimal ? 0 : Math.max(0, moveEV(evCtx, optimal) - moveEV(evCtx, chosen));
    const leakCents = Math.round(leak * betCents);
    const at = index.minTrueCount > 0 ? `+${index.minTrueCount}` : String(index.minTrueCount);
    return {
      correct: false,
      chosenLabel: moveLabel(chosen),
      optimalLabel: moveLabel(index.move),
      leakCents,
      category: chosen === optimal ? 'Missed Count Index' : categorize(optimal, chosen, cards, up),
      sharp: null,
      handLabel,
      upLabel,
      copy: {
        verdict: verdictLine(index.move, chosen),
        anchor: `Count is ${signed(tc)}: stand here at ${at} or higher.`,
        evLine: leakCents > 0 ? costLine(leakCents) : 'Count play',
      },
    };
  }
  if (chosen === optimal) {
    let sharp: Evaluation['sharp'] = null;
    const t = handTotal(cards);
    const tough = optimal === 'double' || optimal === 'split' || optimal === 'surrender' || (t.soft && optimal === 'hit' && t.total === 18);
    const instinct = instinctMove(cards);
    if (tough && instinct !== optimal) {
      const savedUnits = moveEV(evCtx, optimal) - moveEV(evCtx, instinct);
      const savedCents = Math.round(savedUnits * betCents);
      if (savedUnits >= 0.02 && savedCents >= 500) {
        sharp = { text: `Sharp play · saved ${fmtCost(savedCents)}`, savedCents };
      }
    }
    return { correct: true, chosenLabel: moveLabel(chosen), optimalLabel: moveLabel(optimal), leakCents: 0, category: null, copy: null, sharp, handLabel, upLabel };
  }
  const leak = Math.max(0, moveEV(evCtx, optimal) - moveEV(evCtx, chosen));
  if (leak < NEAR_TIE_EV) {
    // A coin flip (e.g. 16 v 10, stand vs hit): fine either way, so no coach card and no penalty.
    return { correct: true, chosenLabel: moveLabel(chosen), optimalLabel: moveLabel(optimal), leakCents: 0, category: null, copy: null, sharp: null, handLabel, upLabel };
  }
  const leakCents = Math.round(leak * betCents);
  const category = categorize(optimal, chosen, cards, up);
  const copy: CoachCopy = {
    verdict: verdictLine(optimal, chosen),
    anchor: reasonFor(optimal, chosen, cards, up, rules),
    evLine: costLine(leakCents),
  };
  return { correct: false, chosenLabel: moveLabel(chosen), optimalLabel: moveLabel(optimal), leakCents, category, copy, sharp: null, handLabel, upLabel };
}

export interface InsuranceEvalInput {
  /** Player holds a natural, so the offer is Even Money. */
  evenMoney: boolean;
  took: boolean;
  betCents: Cents;
  insuranceCents: Cents;
  /** Pro Count HUD on: insurance becomes correct at True Count >= +3 (Illustrious 18 #1). */
  proCount: boolean;
  trueCount: number;
  /** False when the stack can't cover the insurance stake: declining is then forced, never a mistake. Default true. */
  canTake?: boolean;
  /** Player holds a natural on a 6:5 table (plain insurance, no Even Money). */
  playerNatural?: boolean;
}

export function insuranceIsCorrect(proCount: boolean, trueCount: number): boolean {
  return proCount && trueCount >= 3;
}

export function evaluateInsurance(input: InsuranceEvalInput): Evaluation {
  const canTake = input.canTake !== false;
  const shouldTake = canTake && insuranceIsCorrect(input.proCount, input.trueCount);
  const name = input.evenMoney ? 'Even Money' : 'Insurance';
  const stake = input.evenMoney ? Math.floor(input.betCents / 2) : input.insuranceCents;
  const edgeCents = Math.round(stake * INSURANCE_HOUSE_EDGE);
  const chosenLabel = input.took ? name.toUpperCase() : 'DECLINE';
  const optimalLabel = shouldTake ? name.toUpperCase() : 'DECLINE';
  const natural = input.evenMoney || !!input.playerNatural;
  const base = { chosenLabel, optimalLabel, handLabel: natural ? 'Blackjack' : 'Insurance offer', upLabel: 'A' };
  if (!canTake && !input.took) return { ...base, correct: true, leakCents: 0, category: null, copy: null, sharp: null };
  if (input.took === shouldTake) {
    const sharp =
      !input.took && edgeCents >= 500
        ? { text: `Sharp play · saved ${fmtCost(edgeCents)}`, savedCents: edgeCents }
        : null;
    return { ...base, correct: true, leakCents: 0, category: null, copy: null, sharp };
  }
  if (input.took) {
    return {
      ...base,
      correct: false,
      leakCents: edgeCents,
      category: 'Insurance / Even Money Trap',
      sharp: null,
      copy: {
        verdict: `DECLINE, not ${name.toLowerCase()}`,
        anchor: input.evenMoney ? 'Even money is insurance in disguise.' : 'Insurance is a side bet with a 7% house edge.',
        evLine: costLine(edgeCents),
      },
    };
  }
  return {
    ...base,
    correct: false,
    leakCents: 0,
    category: 'Insurance / Even Money Trap',
    sharp: null,
    copy: {
      verdict: `${name.toUpperCase()}, not decline`,
      anchor: `Count is ${signed(input.trueCount)}: take it at +3 or higher.`,
      evLine: 'Count play',
    },
  };
}

export interface TiltInput {
  prevBetCents: Cents;
  newBetCents: Cents;
  lastNetCents: Cents | null;
  rules: Rules;
  /** Short-stack ALL-IN bets are forced, never tilt. */
  forced: boolean;
  /** Pro Count HUD on: raising into a positive count (TC >= +2) is a bet ramp, not tilt. */
  proCount?: boolean;
  trueCount?: number;
}

export const BET_RAMP_TRUE_COUNT = 2;

/** Flags any raise right after a losing round (Martingale-style chase). */
export function evaluateTilt(input: TiltInput): Evaluation | null {
  if (input.forced || input.lastNetCents === null || input.lastNetCents >= 0) return null;
  if (input.proCount && (input.trueCount ?? 0) >= BET_RAMP_TRUE_COUNT) return null;
  if (input.newBetCents <= input.prevBetCents) return null;
  const raise = input.newBetCents - input.prevBetCents;
  const leakCents = Math.round((raise * input.rules.houseEdgePct) / 100);
  return {
    correct: false,
    chosenLabel: `RAISE TO ${fmtUsd(input.newBetCents)}`,
    optimalLabel: `FLAT ${fmtUsd(input.prevBetCents)}`,
    leakCents,
    category: 'Tilt Bet Jump',
    sharp: null,
    handLabel: 'Bet sizing',
    upLabel: '-',
    copy: {
      verdict: 'SAME BET, not a raise',
      anchor: `Raising after a loss chases it. The shoe has no memory.`,
      evLine: costLine(leakCents),
    },
  };
}
