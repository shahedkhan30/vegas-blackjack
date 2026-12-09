import { fmtUsd } from './money';
import type { Cents, Rules, RulesetId } from './types';

export const STARTING_BANKROLL_CENTS: Cents = 1_000_000;
export const MIN_BET_CENTS: Cents = 25_000;
export const MAX_BET_CENTS: Cents = 100_000;
export const BET_STEP_CENTS: Cents = 5_000;

export const RULESETS: Record<RulesetId, Rules> = {
  highLimit: {
    id: 'highLimit',
    name: 'High-limit',
    // Wynn/Encore high-limit 6-deck shoe ($500 min, sometimes $100 when slow): S17, DAS, late surrender.
    short: 'Stands on all 17s · surrender',
    decks: 6,
    penetration: 0.75,
    hitSoft17: false,
    blackjackPays: { num: 3, den: 2 },
    doubleAfterSplit: true,
    lateSurrender: true,
    maxHands: 4,
    houseEdgePct: 0.28,
    feltArc: 'BLACKJACK PAYS 3 TO 2  •  DEALER STANDS ON ALL 17s  •  INSURANCE PAYS 2 TO 1',
  },
  mainFloor: {
    id: 'mainFloor',
    name: 'Main floor',
    // Wynn/Encore main-floor 6-deck shoe ($100 min): H17, DAS, late surrender.
    short: 'Hits soft 17 · surrender',
    decks: 6,
    penetration: 0.75,
    hitSoft17: true,
    blackjackPays: { num: 3, den: 2 },
    doubleAfterSplit: true,
    lateSurrender: true,
    maxHands: 4,
    houseEdgePct: 0.53,
    feltArc: 'BLACKJACK PAYS 3 TO 2  •  DEALER HITS SOFT 17  •  INSURANCE PAYS 2 TO 1',
  },
  sixFive: {
    id: 'sixFive',
    name: '6:5 Tourist Trap',
    short: '6:5 · hits soft 17',
    decks: 6,
    penetration: 0.75,
    hitSoft17: true,
    blackjackPays: { num: 6, den: 5 },
    doubleAfterSplit: true,
    lateSurrender: false,
    maxHands: 4,
    houseEdgePct: 2.0,
    feltArc: 'BLACKJACK PAYS 6 TO 5  •  DEALER HITS SOFT 17  •  INSURANCE PAYS 2 TO 1',
  },
};

/** Tables offered in Settings. The 6:5 ruleset stays in the engine (old saves, tests) but is no longer offered. */
export const RULESET_IDS: readonly RulesetId[] = ['highLimit', 'mainFloor'];

/** Natural payout, rounded down to the cent like a casino rounding down to chips. */
export function blackjackWinCents(betCents: Cents, rules: Rules): Cents {
  return Math.floor((betCents * rules.blackjackPays.num) / rules.blackjackPays.den);
}

/** True on 3:2 tables. Even Money exists only there: a 6:5 natural vs an Ace gets plain insurance. */
export function paysThreeToTwo(rules: Rules): boolean {
  return rules.blackjackPays.num * 2 === rules.blackjackPays.den * 3;
}

/** Label for the max-bet preset: "Max $1K", or the real cap when cash is under $1,000. */
export function maxPresetLabel(maxAffordableCents: Cents): string {
  if (maxAffordableCents >= MAX_BET_CENTS) return 'Max $1K';
  return `Max $${(maxAffordableCents / 100).toLocaleString('en-US')}`;
}

/**
 * A bet is valid when:
 *  - cash >= $250: a $50 multiple in [$250, $1,000] and <= cash;
 *  - 0 < cash < $250: exactly the remaining stack (ALL-IN), so a short stack never soft-locks.
 */
export function isValidBet(betCents: Cents, cashCents: Cents): boolean {
  if (!Number.isInteger(betCents) || !Number.isInteger(cashCents)) return false;
  if (cashCents <= 0) return false;
  if (cashCents < MIN_BET_CENTS) return betCents === cashCents;
  return (
    betCents % BET_STEP_CENTS === 0 &&
    betCents >= MIN_BET_CENTS &&
    betCents <= MAX_BET_CENTS &&
    betCents <= cashCents
  );
}

export function isShortStack(cashCents: Cents): boolean {
  return cashCents > 0 && cashCents < MIN_BET_CENTS;
}

/** Amber warning when a full-size bet leaves too little behind to double or split it. */
export function reserveNote(cashCents: Cents, betCents: Cents): string | null {
  if (isShortStack(cashCents) || !isValidBet(betCents, cashCents)) return null;
  const left = cashCents - betCents;
  if (left >= betCents) return null;
  return `Leaves ${fmtUsd(left)}: won't cover a double or split`;
}

/** Closest valid bet to `desired` for the given cash (0 when broke, the whole stack when short). */
export function normalizeBet(desired: Cents, cashCents: Cents): Cents {
  if (cashCents <= 0) return 0;
  if (cashCents < MIN_BET_CENTS) return cashCents;
  const maxAffordable = Math.min(MAX_BET_CENTS, Math.floor(cashCents / BET_STEP_CENTS) * BET_STEP_CENTS);
  const stepped = Math.round(desired / BET_STEP_CENTS) * BET_STEP_CENTS;
  return Math.min(maxAffordable, Math.max(MIN_BET_CENTS, stepped));
}
