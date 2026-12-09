import { describe, expect, it } from 'vitest';
import { availableMoves, canResetBankroll, createInitialState, gameReducer } from '../engine/gameReducer';
import { BET_STEP_CENTS, MAX_BET_CENTS, MIN_BET_CENTS, RULESETS } from '../engine/rules';
import { randomInt, seededEntropy, xoshiro128ss } from '../engine/shoe';
import type { GameState, RulesetId } from '../engine/types';
import { recommendedMove } from '../strategy/basicStrategy';

interface SimResult {
  rounds: number;
  resets: number;
  netCents: number;
  initialWageredCents: number;
  edgePct: number;
  shuffles: number;
}

/**
 * Plays `rounds` complete rounds through the real reducer with a perfect basic-strategy bot.
 * Asserts on every round: money conserved to the cent, integer cash, no stuck phase.
 */
function simulate(rulesId: RulesetId, rounds: number, seed: number, flatBet: boolean): SimResult {
  const rng = xoshiro128ss(seededEntropy(seed));
  let s: GameState = createInitialState(seededEntropy(seed + 1), { rulesId });
  let net = 0;
  let wagered = 0;
  let resets = 0;
  let entropyCounter = seed * 1000;
  const rules = RULESETS[rulesId];
  for (let r = 0; r < rounds; r++) {
    if (s.cashCents === 0) {
      expect(canResetBankroll(s)).toBe(true);
      s = gameReducer(s, { type: 'RESET_BANKROLL', entropy: seededEntropy(++entropyCounter) });
      resets++;
    }
    // Choose a bet (flat $250, or random valid size to exercise all paths incl. short-stack ALL-IN).
    if (s.cashCents >= MIN_BET_CENTS) {
      const max = Math.min(MAX_BET_CENTS, Math.floor(s.cashCents / BET_STEP_CENTS) * BET_STEP_CENTS);
      const steps = (max - MIN_BET_CENTS) / BET_STEP_CENTS;
      const bet = flatBet ? MIN_BET_CENTS : MIN_BET_CENTS + randomInt(rng, steps + 1) * BET_STEP_CENTS;
      s = gameReducer(s, { type: 'SET_BET', betCents: bet });
    }
    const startCash = s.cashCents;
    const betBefore = s.betCents;
    const dealt = gameReducer(s, { type: 'DEAL', seq: s.seq, entropy: seededEntropy(++entropyCounter) });
    if (dealt === s) throw new Error(`DEAL rejected at round ${r}: cash ${s.cashCents} bet ${s.betCents}`);
    s = dealt;
    let guard = 0;
    while (s.round && !s.round.complete) {
      if (++guard > 50) throw new Error(`stuck in phase ${s.phase} at round ${r}`);
      let next: GameState;
      if (s.phase === 'insurance') {
        next = gameReducer(s, { type: 'INSURANCE', seq: s.seq, take: false });
      } else if (s.phase === 'playing') {
        const av = availableMoves(s);
        const h = s.hands[s.activeHand];
        const m = recommendedMove({ cards: h.cards, up: s.dealer[0], rules, canDouble: av.double.ok, canSplit: av.split.ok, canSurrender: av.surrender.ok });
        next = gameReducer(s, { type: 'MOVE', seq: s.seq, move: m });
      } else {
        throw new Error(`unhandled phase ${s.phase} with live round at ${r}`);
      }
      if (next === s) throw new Error(`action rejected in ${s.phase} at round ${r}`);
      s = next;
      expect(Number.isInteger(s.cashCents) && s.cashCents >= 0).toBe(true);
    }
    // Conservation: cash after - cash before = sum(hand settlements) + insurance.
    const handSum = s.hands.reduce((a, h) => a + (h.netCents ?? NaN), 0);
    expect(s.round!.netCents).toBe(handSum + s.round!.insurance.netCents);
    expect(s.cashCents - startCash).toBe(s.round!.netCents);
    expect(s.phase).toBe('betting');
    net += s.round!.netCents;
    wagered += betBefore;
  }
  // Whole-session conservation, including resets.
  expect(s.cashCents).toBe(1_000_000 + net + resets * 1_000_000);
  return { rounds, resets, netCents: net, initialWageredCents: wagered, edgePct: (-net / wagered) * 100, shuffles: s.shoe.shuffleNo };
}

describe('10,000-hand seeded simulation (perfect basic strategy bot)', () => {
  const cases: [RulesetId, number][] = [
    ['highLimit', 0.28],
    ['mainFloor', 0.64],
    ['sixFive', 2.0],
  ];
  for (const [id, expected] of cases) {
    it(`${id}: zero penny drift, no stuck phases, edge within statistical band of ~${expected}%`, () => {
      const res = simulate(id, 10_000, 2026 + expected * 100, false);
      expect(res.shuffles).toBeGreaterThan(100);
      // SD per round with variable bets is ~1.15-1.3 units; 10k rounds gives ~1.2% standard error.
      // A 4-sigma band is the tightest honest check at this sample size (see long-run test for convergence).
      expect(Math.abs(res.edgePct - expected)).toBeLessThan(5);
    });
  }

  it('flat-bet run also exercises the bankroll reset + short-stack path without soft-locking', () => {
    const res = simulate('sixFive', 10_000, 7, true);
    expect(res.rounds).toBe(10_000);
  });
});

/** Long-run convergence. Opt in: SIM_ROUNDS=400000 npm test */
const LONG = Number(process.env.SIM_ROUNDS ?? 0);
describe.skipIf(!LONG)('long-run house-edge convergence', () => {
  for (const [id, expected] of [
    ['highLimit', 0.28],
    ['mainFloor', 0.64],
    ['sixFive', 2.0],
  ] as const) {
    it(`${id} converges toward ~${expected}%`, () => {
      const res = simulate(id, LONG, 99, true);
      const se = (1.15 / Math.sqrt(LONG)) * 100;
      process.stderr.write(`SIMRESULT ${id}: edge ${res.edgePct.toFixed(3)}% over ${LONG} rounds (SE ${se.toFixed(3)}%)\n`);
      expect(Math.abs(res.edgePct - expected)).toBeLessThan(4 * se + 0.15);
    }, 600_000);
  }
});
