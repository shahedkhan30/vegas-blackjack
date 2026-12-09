import { cardValue, describeHand, handTotal, isPair, upcardLabel } from '../engine/hand';
import { fmtUsd } from '../engine/money';
import type { Card, Cents, LeakCategory, PlayerMove, Rules } from '../engine/types';
import { movePastTense, moveLabel, recommendedMove } from './basicStrategy';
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

function evDollarLine(leakCents: Cents, betCents: Cents): string {
  if (leakCents <= 0) return `Razor-thin on this ${fmtUsd(betCents)} bet, but the 6-deck chart is the tiebreaker.`;
  return `House took ~${fmtUsd(leakCents)} in expected value on this ${fmtUsd(betCents)} bet.`;
}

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

function reasonFor(optimal: PlayerMove, chosen: PlayerMove, cards: readonly Card[], up: Card, rules: Rules): string {
  const t = handTotal(cards);
  const bust = dealerBustProbability(up, rules.hitSoft17);
  const cls = upcardClass(up);
  const upL = upcardLabel(up);
  const pairV = isPair(cards) ? cardValue(cards[0].rank) : 0;
  switch (optimal) {
    case 'hit':
      if (t.soft) return `Hitting can't bust you: the Ace drops to 1 if needed. Soft ${t.total} rarely wins as-is here.`;
      if (t.total <= 11) return `You can't bust with one card. Take it.`;
      if (cls === 'Power Card')
        return `Dealer will usually make 17-21. Standing on ${t.total} only wins if the dealer busts (~${pct(bust)}).`;
      return `Dealer busts only ~${pct(bust)} from a ${upL}. Hard ${t.total} still needs a card here.`;
    case 'stand':
      if (pairV === 10) return `20 already wins most of the time. Never break it up.`;
      if (cls === 'Bust Card' || (cls === 'Weak Card' && t.total >= 13))
        return `Dealer busts ~${pct(bust)} from a ${upL}. Let the dealer take the bust risk.`;
      if (t.soft) return `Soft ${t.total} is a made hand against a ${upL}. Drawing gives back more than it gains.`;
      return `${t.total} is a made hand here. ${chosen === 'double' || chosen === 'split' ? 'More money on it is a gift to the house.' : 'Drawing risks more than it gains.'}`;
    case 'double':
      if (t.soft) return `Soft hand, weak dealer card: zero bust risk on one card and the dealer busts ~${pct(bust)}. Press it.`;
      return `You're the favorite with one card to come. Get more money out while you're ahead.`;
    case 'split':
      if (pairV === 8) return `16 is the worst total in blackjack. Two hands starting with 8 lose far less.`;
      if (pairV === 1) return `Two hands starting from 11 are big favorites. Always split Aces.`;
      if (pairV === 9) return `18 loses to the dealer's likely 19-20. Two hands from 9 win more.`;
      return `Two hands starting from ${pairV} beat one weak ${t.total} against a ${upL}.`;
    case 'surrender': {
      return `Best play still loses big here long-run. Surrender caps the loss at 50% of your bet.`;
    }
  }
}

function anchorLine(up: Card, rules: Rules, reason: string): string {
  const cls = upcardClass(up);
  const bust = dealerBustProbability(up, rules.hitSoft17);
  return `Dealer shows ${upcardLabel(up)} (${cls}, ~${pct(bust)} bust). ${reason}`;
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
    const tcText = `${tc >= 0 ? '+' : ''}${tc.toFixed(1)}`;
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
        verdict: `You ${movePastTense(chosen)} on ${handLabel} → Count says: ${moveLabel(index.move)}`,
        anchor: `Dealer shows ${upLabel} and True Count is ${tcText}. ${index.label.replace('I18: ', 'Index play: ')}. A ten-rich shoe makes your hit card likelier to bust you.`,
        evLine: leakCents > 0 ? evDollarLine(leakCents, betCents) : 'Index play (Illustrious 18). Basic strategy alone would hit.',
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
        sharp = { text: `Sharp play: +${fmtUsd(savedCents)} EV saved vs common error`, savedCents };
      }
    }
    return { correct: true, chosenLabel: moveLabel(chosen), optimalLabel: moveLabel(optimal), leakCents: 0, category: null, copy: null, sharp, handLabel, upLabel };
  }
  const leak = Math.max(0, moveEV(evCtx, optimal) - moveEV(evCtx, chosen));
  const leakCents = Math.round(leak * betCents);
  const category = categorize(optimal, chosen, cards, up);
  const copy: CoachCopy = {
    verdict: `You ${movePastTense(chosen)} on ${handLabel} → Optimal: ${moveLabel(optimal)}`,
    anchor: anchorLine(up, rules, reasonFor(optimal, chosen, cards, up, rules)),
    evLine: evDollarLine(leakCents, betCents),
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
        ? { text: `Sharp play: declined ${name} (+${fmtUsd(edgeCents)} EV vs taking it)`, savedCents: edgeCents }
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
        verdict: `You took ${name} → Optimal: DECLINE`,
        anchor: `Dealer shows A. Insurance pays 2:1 on a ~2.25:1 shot (~7.4% house edge).${input.evenMoney ? ' Even Money is the same bet in disguise.' : ''}`,
        evLine: `House took ~${fmtUsd(edgeCents)} in expected value on this ${fmtUsd(input.betCents)} bet.`,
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
      verdict: `You declined ${name} → Count says: TAKE IT`,
      anchor: `Dealer shows A and True Count is +${input.trueCount.toFixed(1)}. At TC ≥ +3 the shoe is ten-rich enough that insurance flips positive.`,
      evLine: `Index play (Illustrious 18 #1). Basic strategy alone would decline.`,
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
      verdict: `You raised to ${fmtUsd(input.newBetCents)} right after a ${fmtUsd(-input.lastNetCents)} loss → Optimal: FLAT BET`,
      anchor: `The shoe has no memory. Chasing losses only raises risk of ruin: $10K is just 10 max bets.`,
      evLine: `Extra house edge on the raise: ~${fmtUsd(leakCents)} this hand at ${input.rules.houseEdgePct}% edge.`,
    },
  };
}
