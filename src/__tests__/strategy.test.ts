import { describe, expect, it } from 'vitest';
import { RULESETS } from '../engine/rules';
import type { Card, PlayerMove, Rules } from '../engine/types';
import { lookupCode, recommendedMove, type Code } from '../strategy/basicStrategy';
import { dealerDistribution, leakUnits, moveEV } from '../strategy/evCalculator';
import { evaluateInsurance, evaluateMove, evaluateTilt } from '../strategy/feedbackEngine';
import { c, cards } from './helpers';

const UPS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'A'];
const S17 = RULESETS.highLimit;
const H17 = RULESETS.mainFloor;
/** An H17 table without surrender (neither Wynn/Encore shoe; still a rule the engine must handle). */
const H17_NO_LS: Rules = { ...H17, lateSurrender: false };

/** Independent transcription of the plan's verified matrices ("S17/H17" cells split explicitly). */
const parse = (s: string) => s.trim().split(/\s+/);
const HARD: Record<number, { s17: string[]; h17: string[] }> = {};
const SOFT: Record<number, { s17: string[]; h17: string[] }> = {};
const PAIR: Record<string, { s17: string[]; h17: string[] }> = {};
function both(table: Record<string | number, { s17: string[]; h17: string[] }>, key: string | number, s17: string, h17?: string) {
  table[key] = { s17: parse(s17), h17: parse(h17 ?? s17) };
}
for (const t of [5, 6, 7, 8]) both(HARD, t, 'H H H H H H H H H H');
both(HARD, 9, 'H Dh Dh Dh Dh H H H H H');
both(HARD, 10, 'Dh Dh Dh Dh Dh Dh Dh Dh H H');
both(HARD, 11, 'Dh Dh Dh Dh Dh Dh Dh Dh Dh H', 'Dh Dh Dh Dh Dh Dh Dh Dh Dh Dh');
both(HARD, 12, 'H H S S S H H H H H');
both(HARD, 13, 'S S S S S H H H H H');
both(HARD, 14, 'S S S S S H H H H H');
both(HARD, 15, 'S S S S S H H H Rh H', 'S S S S S H H H Rh Rh');
both(HARD, 16, 'S S S S S H H Rh Rh Rh');
both(HARD, 17, 'S S S S S S S S S S', 'S S S S S S S S S Rs');
for (const t of [18, 19, 20, 21]) both(HARD, t, 'S S S S S S S S S S');
both(SOFT, 13, 'H H H Dh Dh H H H H H');
both(SOFT, 14, 'H H H Dh Dh H H H H H');
both(SOFT, 15, 'H H Dh Dh Dh H H H H H');
both(SOFT, 16, 'H H Dh Dh Dh H H H H H');
both(SOFT, 17, 'H Dh Dh Dh Dh H H H H H');
both(SOFT, 18, 'S Ds Ds Ds Ds S S H H H', 'Ds Ds Ds Ds Ds S S H H H');
both(SOFT, 19, 'S S S S S S S S S S', 'S S S S Ds S S S S S');
both(SOFT, 20, 'S S S S S S S S S S');
both(SOFT, 21, 'S S S S S S S S S S');
both(PAIR, '2', 'Ph Ph P P P P H H H H');
both(PAIR, '3', 'Ph Ph P P P P H H H H');
both(PAIR, '4', 'H H H Ph Ph H H H H H');
both(PAIR, '5', 'Dh Dh Dh Dh Dh Dh Dh Dh H H');
both(PAIR, '6', 'Ph P P P P H H H H H');
both(PAIR, '7', 'P P P P P P H H H H');
both(PAIR, '8', 'P P P P P P P P P P', 'P P P P P P P P P Rp');
both(PAIR, '9', 'P P P P P S P P S S');
both(PAIR, '10', 'S S S S S S S S S S');
both(PAIR, 'A', 'P P P P P P P P P P');

/** Non-pair, ace-free hard hand for a total (3 cards when no 2-card combo exists). */
function hardHand(total: number): Card[] {
  for (let a = 2; a <= 10; a++) {
    const b = total - a;
    if (b >= 2 && b <= 10 && a !== b) return cards(String(a), String(b));
  }
  if (total === 20) return cards('10', '6', '4');
  if (total === 21) return cards('10', '5', '6');
  throw new Error(`no hard hand for ${total}`);
}
const softHand = (total: number) => cards('A', String(total - 11));
const ctx = (hand: Card[], up: string, rules: Rules, over: Partial<{ canDouble: boolean; canSplit: boolean; canSurrender: boolean }> = {}) => ({
  cards: hand,
  up: c(up),
  rules,
  canDouble: hand.length === 2,
  canSplit: hand.length === 2,
  canSurrender: rules.lateSurrender && hand.length === 2,
  ...over,
});

describe('basic strategy matrix: every cell, S17 and H17', () => {
  for (const [label, rules, key] of [
    ['S17', S17, 's17'],
    ['H17', H17, 'h17'],
  ] as const) {
    it(`${label} hard totals 5-21`, () => {
      for (const total of Object.keys(HARD).map(Number)) {
        UPS.forEach((up, i) => {
          expect(lookupCode(ctx(hardHand(total), up, rules)), `hard ${total} vs ${up}`).toBe(HARD[total][key][i] as Code);
        });
      }
    });
    it(`${label} soft totals 13-21`, () => {
      for (const total of Object.keys(SOFT).map(Number)) {
        UPS.forEach((up, i) => {
          expect(lookupCode(ctx(softHand(total), up, rules)), `soft ${total} vs ${up}`).toBe(SOFT[total][key][i] as Code);
        });
      }
    });
    it(`${label} pairs`, () => {
      for (const p of Object.keys(PAIR)) {
        UPS.forEach((up, i) => {
          expect(lookupCode(ctx(cards(p, p), up, rules)), `${p},${p} vs ${up}`).toBe(PAIR[p][key][i] as Code);
        });
      }
    });
  }

  it('ten-value pairs (J,Q / 10,K) use the 10,10 row', () => {
    expect(lookupCode(ctx(cards('J', 'Q'), '6', S17))).toBe('S');
    expect(lookupCode(ctx(cards('10', 'K'), 'A', H17))).toBe('S');
  });
});

describe('fallback precedence', () => {
  it('Ds -> Stand: 3-card soft 18 (A,2,5) vs 6 stands, never hits', () => {
    expect(recommendedMove(ctx(cards('A', '2', '5'), '6', S17))).toBe('stand');
    expect(recommendedMove(ctx(cards('A', '7'), '6', S17))).toBe('double');
  });
  it('Ds -> Stand when cash is short for the double', () => {
    expect(recommendedMove(ctx(cards('A', '7'), '4', S17, { canDouble: false }))).toBe('stand');
  });
  it('Dh -> Hit: 3-card 11 and short-cash 11', () => {
    expect(recommendedMove(ctx(cards('2', '4', '5'), '6', S17))).toBe('hit');
    expect(recommendedMove(ctx(cards('5', '6'), '6', S17, { canDouble: false }))).toBe('hit');
  });
  it('Rh -> Hit: 16 vs 10 with 3 cards, after split, or with no surrender', () => {
    expect(recommendedMove(ctx(cards('10', '6'), '10', S17))).toBe('surrender');
    expect(recommendedMove(ctx(cards('10', '2', '4'), '10', S17))).toBe('hit');
    expect(recommendedMove(ctx(cards('10', '6'), '10', S17, { canSurrender: false }))).toBe('hit');
    expect(recommendedMove(ctx(cards('10', '6'), '10', H17_NO_LS))).toBe('hit'); // an H17 table with no surrender
    expect(recommendedMove(ctx(cards('10', '6'), '10', H17))).toBe('surrender'); // Main floor offers surrender
  });
  it('Rs -> Stand: H17 17 vs A without surrender', () => {
    const rulesLS: Rules = { ...H17, lateSurrender: true };
    expect(recommendedMove(ctx(cards('10', '7'), 'A', rulesLS))).toBe('surrender');
    expect(recommendedMove(ctx(cards('10', '7'), 'A', H17_NO_LS))).toBe('stand');
    expect(recommendedMove(ctx(cards('10', '4', '3'), 'A', rulesLS))).toBe('stand');
  });
  it('Rp -> P -> hard total: 8,8 vs A (H17 + LS)', () => {
    const rulesLS: Rules = { ...H17, lateSurrender: true };
    expect(recommendedMove(ctx(cards('8', '8'), 'A', rulesLS))).toBe('surrender');
    expect(recommendedMove(ctx(cards('8', '8'), 'A', rulesLS, { canSurrender: false }))).toBe('split');
    // 5th 8 at the 4-hand cap, post-split: hard 16 vs A -> Rh -> no surrender -> Hit
    expect(recommendedMove(ctx(cards('8', '8'), 'A', rulesLS, { canSurrender: false, canSplit: false }))).toBe('hit');
    expect(recommendedMove(ctx(cards('8', '8'), 'A', H17_NO_LS))).toBe('split'); // no surrender: split
  });
  it('P -> total when split is unavailable', () => {
    expect(recommendedMove(ctx(cards('9', '9'), '2', S17, { canSplit: false }))).toBe('stand'); // hard 18
    expect(recommendedMove(ctx(cards('A', 'A'), '6', S17, { canSplit: false }))).toBe('hit'); // soft 12
    expect(recommendedMove(ctx(cards('6', '6'), '4', S17, { canSplit: false }))).toBe('stand'); // hard 12 vs 4
    expect(recommendedMove(ctx(cards('7', '7'), '7', S17, { canSplit: false }))).toBe('hit'); // hard 14 vs 7
    expect(recommendedMove(ctx(cards('8', '8'), '10', S17, { canSplit: false }))).toBe('surrender'); // hard 16 vs 10 Rh
    expect(recommendedMove(ctx(cards('8', '8'), '10', S17, { canSplit: false, canSurrender: false }))).toBe('hit');
  });
  it('Ph -> Split only with DAS, else Hit', () => {
    expect(recommendedMove(ctx(cards('2', '2'), '2', S17))).toBe('split');
    const noDas: Rules = { ...S17, doubleAfterSplit: false };
    expect(recommendedMove(ctx(cards('2', '2'), '2', noDas))).toBe('hit');
    expect(recommendedMove(ctx(cards('4', '4'), '5', noDas))).toBe('hit');
    expect(recommendedMove(ctx(cards('6', '6'), '2', S17, { canSplit: false }))).toBe('hit');
  });
  it('5,5 plays as hard 10 and never splits', () => {
    expect(recommendedMove(ctx(cards('5', '5'), '9', S17))).toBe('double');
    expect(recommendedMove(ctx(cards('5', '5'), '10', S17))).toBe('hit');
  });
  it('multi-card soft hands use soft rows (A,2,4 = soft 17 vs 3 -> double unavailable -> hit)', () => {
    expect(recommendedMove(ctx(cards('A', '2', '4'), '3', S17))).toBe('hit');
    expect(recommendedMove(ctx(cards('A', '5', '9'), '10', S17))).toBe('hit'); // hard 15 vs 10, 3 cards
  });
});

describe('EV calculator (infinite-deck DP)', () => {
  it('dealer bust probabilities match published infinite-deck S17 values (no peek)', () => {
    const bust = (v: number) => dealerDistribution(v, false, false)[5];
    expect(bust(2)).toBeCloseTo(0.3536, 3);
    expect(bust(4)).toBeCloseTo(0.3945, 3);
    expect(bust(5)).toBeCloseTo(0.4164, 3);
    expect(bust(6)).toBeCloseTo(0.4232, 3);
    expect(bust(7)).toBeCloseTo(0.2623, 3);
    expect(bust(10)).toBeCloseTo(0.2121, 3);
    expect(bust(1)).toBeCloseTo(0.1153, 3);
    // H17 raises dealer bust from a 6 (soft 17 keeps drawing).
    expect(dealerDistribution(6, true, false)[5]).toBeGreaterThan(bust(6));
  });
  it('distributions sum to 1', () => {
    for (const h17 of [false, true]) for (let v = 1; v <= 10; v++) {
      const d = dealerDistribution(v, h17);
      expect(d.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 10);
    }
  });
  it('known spots: 16 vs 10 hit and stand are both ~-0.54; 11 vs 6 double ~ +0.67', () => {
    const e = (hand: Card[], up: string, m: PlayerMove) => moveEV({ cards: hand, up: c(up), h17: false, das: true }, m);
    expect(e(cards('10', '6'), '10', 'stand')).toBeCloseTo(-0.54, 1);
    expect(e(cards('10', '6'), '10', 'hit')).toBeCloseTo(-0.54, 1);
    expect(e(cards('6', '5'), '6', 'double')).toBeGreaterThan(0.6);
    expect(e(cards('10', '10'), '6', 'stand')).toBeGreaterThan(0.6);
    expect(e(cards('8', '8'), '10', 'split')).toBeGreaterThan(e(cards('8', '8'), '10', 'stand'));
  });
  it('agrees with the 6-deck matrix on at least 97% of cells (boundary cells may differ)', () => {
    let agree = 0;
    let total = 0;
    const misses: string[] = [];
    for (const rules of [S17, H17]) {
      const hands: Card[][] = [];
      for (let t = 5; t <= 19; t++) hands.push(hardHand(t));
      for (let t = 13; t <= 20; t++) hands.push(softHand(t));
      for (const p of ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'A']) hands.push(cards(p, p));
      for (const hand of hands) for (const up of UPS) {
        const x = ctx(hand, up, rules);
        const matrix = recommendedMove(x);
        const evc = { cards: hand, up: c(up), h17: rules.hitSoft17, das: true };
        const options: PlayerMove[] = ['hit', 'stand', 'double'];
        if (hand.length === 2 && hand[0].rank === hand[1].rank) options.push('split');
        if (x.canSurrender) options.push('surrender');
        const best = options.reduce((a, b) => (moveEV(evc, b) > moveEV(evc, a) ? b : a));
        total++;
        if (best === matrix || leakUnits(evc, best, matrix) === 0 || moveEV(evc, best) - moveEV(evc, matrix) < 0.005) agree++;
        else misses.push(`${rules.id} ${hand.map((h) => h.rank).join(',')} v ${up}: matrix ${matrix}, dp ${best}`);
      }
    }
    expect(agree / total, misses.join('\n')).toBeGreaterThanOrEqual(0.97);
  });
});

describe('feedback engine', () => {
  it('prices a wrong stand on soft 18 vs 10 and tags it Soft Hand Trap', () => {
    const ev = evaluateMove({ cards: cards('A', '7'), up: c('10'), rules: S17, canDouble: true, canSplit: false, canSurrender: true, chosen: 'stand', betCents: 25000 });
    expect(ev.correct).toBe(false);
    expect(ev.category).toBe('Soft Hand Trap');
    expect(ev.copy?.verdict).toBe('HIT, not stand');
    expect(ev.copy?.anchor).toBe("Soft 18 can't bust on one card.");
    expect(ev.leakCents).toBeGreaterThan(0);
  });
  it('tags categories', () => {
    const m = (h: string[], up: string, chosen: PlayerMove) =>
      evaluateMove({ cards: cards(...h), up: c(up), rules: S17, canDouble: true, canSplit: h[0] === h[1], canSurrender: true, chosen, betCents: 25000 }).category;
    expect(m(['10', '6'], '10', 'hit')).toBe('Missed Surrender');
    expect(m(['8', '8'], '10', 'stand')).toBe('Split Avoidance');
    expect(m(['6', '5'], '6', 'hit')).toBe('Under-Doubling');
    expect(m(['10', '3'], '5', 'hit')).toBe('Ignoring Dealer Bust Card');
    expect(m(['10', '6'], '7', 'stand')).toBe('Bust Fear');
  });
  it('sharp play on split 8,8 vs 10', () => {
    const ev = evaluateMove({ cards: cards('8', '8'), up: c('10'), rules: S17, canDouble: true, canSplit: true, canSurrender: true, chosen: 'split', betCents: 25000 });
    expect(ev.correct).toBe(true);
    expect(ev.sharp?.text).toMatch(/^Sharp play · saved \$\d+/);
  });
  it('insurance and even money are traps unless Pro Count TC >= +3', () => {
    const base = { betCents: 25000, insuranceCents: 12500, proCount: false, trueCount: 0 };
    const took = evaluateInsurance({ ...base, evenMoney: false, took: true });
    expect(took.correct).toBe(false);
    expect(took.category).toBe('Insurance / Even Money Trap');
    expect(took.leakCents).toBe(Math.round(12500 * 0.074));
    expect(evaluateInsurance({ ...base, evenMoney: true, took: true }).correct).toBe(false);
    expect(evaluateInsurance({ ...base, evenMoney: true, took: false }).correct).toBe(true);
    expect(evaluateInsurance({ ...base, evenMoney: false, took: true, proCount: true, trueCount: 3.2 }).correct).toBe(true);
  });
  it('tilt: raise after a loss is flagged; flat or forced all-in is not', () => {
    expect(evaluateTilt({ prevBetCents: 25000, newBetCents: 100000, lastNetCents: -25000, rules: S17, forced: false })?.category).toBe('Tilt Bet Jump');
    expect(evaluateTilt({ prevBetCents: 25000, newBetCents: 25000, lastNetCents: -25000, rules: S17, forced: false })).toBeNull();
    expect(evaluateTilt({ prevBetCents: 25000, newBetCents: 50000, lastNetCents: 25000, rules: S17, forced: false })).toBeNull();
    expect(evaluateTilt({ prevBetCents: 10000, newBetCents: 12500, lastNetCents: -10000, rules: S17, forced: true })).toBeNull();
  });
});
