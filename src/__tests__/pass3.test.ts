/**
 * Pass 3 (Shahed, Dec 8): shorter coach copy, a shoe run like a Vegas dealer runs it, "Tax" renamed,
 * coin-flip decisions no longer graded as mistakes.
 */
import { describe, expect, it } from 'vitest';
import { createInitialState, currentRunningCount, tableView } from '../engine/gameReducer';
import { RULESETS } from '../engine/rules';
import { seededEntropy } from '../engine/shoe';
import type { PlayerMove } from '../engine/types';
import { evaluateInsurance, evaluateMove, evaluateTilt, NEAR_TIE_EV } from '../strategy/feedbackEngine';
import { loadState, saveState, type KeyValueStore } from '../storage/persistence';
import { halfDeckLabel } from '../ui/layout';
import { c, cards, deal, rigged } from './helpers';

const S17 = RULESETS.highLimit;
const H17 = RULESETS.mainFloor;
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10'];
const MOVES: PlayerMove[] = ['hit', 'stand', 'double', 'split', 'surrender'];
const VERDICT = /^[A-Z][A-Z ]*, not [a-z ]+$/;

function memStore(): KeyValueStore {
  const data = new Map<string, string>();
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) };
}

describe('Vegas shoe', () => {
  it('a fresh shoe burns one card, and the count never sees it', () => {
    const s = createInitialState(seededEntropy(3));
    expect(s.shoe.burn).toBe(1);
    expect(s.shoe.next).toBe(1);
    const tenOnTop = { ...s, shoe: { ...s.shoe, cards: [c('10'), ...s.shoe.cards.slice(1)] } };
    expect(currentRunningCount(tenOnTop)).toBe(0);
    const view = tableView(tenOnTop, { shownCount: 0, holeShown: false });
    expect(view.runningCount).toBe(0);
    expect(view.dealtCount).toBe(1); // the burn card is out of the shoe
  });

  it('deals after the burn card; only visible cards count', () => {
    let s = rigged(['K', '10', '6', '9', '10']);
    s = { ...s, shoe: { ...s.shoe, next: 1, burn: 1 } };
    const d = deal(s);
    expect(d.hands[0].cards.map((x) => x.rank)).toEqual([10, 9]);
    expect(d.dealer[0].rank).toBe(6);
    expect(currentRunningCount(d)).toBe(0); // 10 (-1), 6 (+1), 9 (0); burned K and hole 10 unseen
  });

  it('cut card sits about 1.5 decks from the back, at a different spot each shoe', () => {
    const cuts = Array.from({ length: 200 }, (_, i) => createInitialState(seededEntropy(i + 1)).shoe.cutAt);
    expect(Math.min(...cuts)).toBeGreaterThanOrEqual(221);
    expect(Math.max(...cuts)).toBeLessThanOrEqual(247);
    const avgFromBack = cuts.reduce((a, x) => a + (312 - x), 0) / cuts.length / 52;
    expect(avgFromBack).toBeGreaterThan(1.35);
    expect(avgFromBack).toBeLessThan(1.65);
  });

  it('saves from before the burn card still load', () => {
    const store = memStore();
    const s = createInitialState(seededEntropy(4));
    const { burn: _burn, ...oldShoe } = s.shoe;
    saveState(store, { ...s, shoe: oldShoe as typeof s.shoe });
    const { state, status } = loadState(store, seededEntropy(5));
    expect(status).toBe('restored');
    expect(state.shoe.burn).toBe(0);
  });

  it('meter reads in half decks, like a dealer eyeballing the shoe', () => {
    expect(halfDeckLabel(312)).toBe('6');
    expect(halfDeckLabel(234)).toBe('4½');
    expect(halfDeckLabel(219)).toBe('4');
    expect(halfDeckLabel(13)).toBe('½');
    expect(halfDeckLabel(0)).toBe('0');
  });
});

describe('Coach copy is short', () => {
  it('every graded mistake reads "MOVE, not move" + one line under 48 chars + "Cost $X"', () => {
    let graded = 0;
    for (const rules of [S17, H17, RULESETS.sixFive]) {
      for (let i = 0; i < RANKS.length; i++) {
        for (let j = i; j < RANKS.length; j++) {
          for (const up of RANKS) {
            for (const chosen of MOVES) {
              const pair = i === j;
              if (chosen === 'split' && !pair) continue;
              if (chosen === 'surrender' && !rules.lateSurrender) continue;
              const ev = evaluateMove({ cards: cards(RANKS[i], RANKS[j]), up: c(up), rules, canDouble: true, canSplit: pair, canSurrender: rules.lateSurrender, chosen, betCents: 25000 });
              if (ev.correct) continue;
              graded++;
              const where = `${RANKS[i]},${RANKS[j]} v ${up} ${chosen}`;
              expect(ev.copy!.verdict, where).toMatch(VERDICT);
              expect(ev.copy!.anchor.length, `${where}: ${ev.copy!.anchor}`).toBeLessThanOrEqual(48);
              expect(ev.copy!.evLine, where).toMatch(/^Cost \$[\d,.]+$/);
            }
          }
        }
      }
    }
    expect(graded).toBeGreaterThan(1000);
  });

  it('index plays, insurance and tilt use the same short format', () => {
    const idx = evaluateMove({ cards: cards('10', '6'), up: c('10'), rules: H17, canDouble: true, canSplit: false, canSurrender: false, chosen: 'hit', betCents: 25000, trueCount: 1.2 });
    expect(idx.copy!.verdict).toBe('STAND, not hit');
    expect(idx.copy!.anchor).toBe('Count is +1.2: stand here at 0 or higher.');
    const ins = evaluateInsurance({ evenMoney: false, took: true, proCount: false, trueCount: 0, betCents: 25000, insuranceCents: 12500 });
    expect(ins.copy!.verdict).toBe('DECLINE, not insurance');
    expect(ins.copy!.evLine).toMatch(/^Cost \$/);
    const em = evaluateInsurance({ evenMoney: true, took: true, proCount: false, trueCount: 0, betCents: 25000, insuranceCents: 12500 });
    expect(em.copy!.verdict).toBe('DECLINE, not even money');
    const tilt = evaluateTilt({ rules: H17, prevBetCents: 25000, newBetCents: 50000, lastNetCents: -25000, forced: false });
    expect(tilt!.copy!.verdict).toMatch(VERDICT);
    expect(tilt!.copy!.anchor.length).toBeLessThanOrEqual(60);
  });

  it('sharp play text is short', () => {
    const ev = evaluateMove({ cards: cards('8', '8'), up: c('10'), rules: S17, canDouble: true, canSplit: true, canSurrender: true, chosen: 'split', betCents: 25000 });
    expect(ev.sharp!.text).toMatch(/^Sharp play · saved \$[\d,]+$/);
  });

  it('table rules use plain words, not placard codes', () => {
    for (const r of Object.values(RULESETS)) expect(r.short).not.toMatch(/\b(S17|H17|DAS|LS)\b/);
  });
});

describe('Coin flips are not mistakes', () => {
  it('standing on a 3-card 16 v 10 (0.06% worse than hitting) is fine', () => {
    const ev = evaluateMove({ cards: cards('10', '2', '4'), up: c('10'), rules: H17, canDouble: false, canSplit: false, canSurrender: false, chosen: 'stand', betCents: 25000 });
    expect(ev.correct).toBe(true);
    expect(ev.copy).toBeNull();
    expect(ev.leakCents).toBe(0);
  });

  it('15 v 10: hitting instead of surrendering (0.44%) is still graded', () => {
    expect(NEAR_TIE_EV).toBeLessThan(0.0044);
    const ev = evaluateMove({ cards: cards('10', '5'), up: c('10'), rules: S17, canDouble: true, canSplit: false, canSurrender: true, chosen: 'hit', betCents: 25000 });
    expect(ev.correct).toBe(false);
    expect(ev.category).toBe('Missed Surrender');
    expect(ev.copy!.verdict).toBe('SURRENDER, not hit');
  });
});
