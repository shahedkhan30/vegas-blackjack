/**
 * Pass 2 regressions: one test (or more) per defect from the Pass 1 reviews
 * (Salt Summit M181, Coral Lighthouse M180). IDs below refer to M181 numbering.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { drillPrompt, gradeDrill, type DrillSpot } from '../engine/drill';
import { canResetBankroll, gameReducer, insuranceOffer, tableView } from '../engine/gameReducer';
import { totalLabel } from '../engine/hand';
import { fmtShort } from '../engine/money';
import { blackjackWinCents, isValidBet, maxPresetLabel, RULESETS, reserveNote } from '../engine/rules';
import { seededEntropy } from '../engine/shoe';
import type { GameState, RulesetId, Settings } from '../engine/types';
import { evaluateInsurance, evaluateMove, evaluateTilt } from '../strategy/feedbackEngine';
import { indexPlay } from '../strategy/indexPlays';
import { loadState, saveState, STORAGE_KEY, type KeyValueStore } from '../storage/persistence';
import { cardOffset, fanWidth, handsLayout, SLOT_INNER_PAD } from '../ui/layout';
import { act, c, cards, conserved, deal, insure, rigged } from './helpers';

const S17 = RULESETS.highLimit;
const H17 = RULESETS.mainFloor;
const SIX_FIVE = RULESETS.sixFive;

/** Low cards already dealt from the shoe push the Hi-Lo count up: 30 of them is TC ~ +5. */
const LOW = (n: number) => Array.from({ length: n }, (_, i) => String(2 + (i % 5)));

/** A shoe where `prefix` has already been dealt and `order` comes next. */
function primed(prefix: string[], order: string[], opts: { cashCents?: number; rulesId?: RulesetId; betCents?: number } = {}, settings: Partial<Settings> = {}): GameState {
  const s = rigged([...prefix, ...order], opts);
  return { ...s, shoe: { ...s.shoe, next: prefix.length }, settings: { ...s.settings, ...settings } };
}

const setBet = (s: GameState, betCents: number) => gameReducer(s, { type: 'SET_BET', betCents });

function memStore(): KeyValueStore {
  const data = new Map<string, string>();
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) };
}

describe('P0-1: insurance the player cannot afford never locks the hand', () => {
  const pro = { proCountHud: true, coachTiming: 'blockCorrect' as const };

  it('all-in vs Ace at TC >= +3 in Block & Correct skips the offer and stays playable', () => {
    let s = primed(LOW(30), ['10', 'A', '8', '9'], { cashCents: 25000 }, pro);
    s = deal(s);
    expect(s.cashCents).toBe(0);
    expect(s.phase).toBe('playing'); // no insurance phase to get stuck in
    expect(s.round!.insurance.offered).toBe(false);
    expect(s.round!.dealerPeeked).toBe(true);
    expect(s.coach).toBeNull();
    expect(s.stats.decisions).toBe(0); // nothing graded for a forced spot
    s = act(s, 'stand');
    expect(s.round!.complete).toBe(true);
    expect(conserved(s)).toBe(true);
  });

  it('a dealer blackjack behind the Ace settles at once when insurance is unaffordable', () => {
    const s = deal(primed(LOW(30), ['10', 'A', '8', 'K'], { cashCents: 25000 }, pro));
    expect(s.round!.complete).toBe(true);
    expect(s.hands[0].outcome).toBe('lose');
    expect(canResetBankroll(s)).toBe(true);
  });

  it('offers insurance exactly when the stake (half the bet) is covered', () => {
    const short = deal(rigged(['10', 'A', '8', '9'], { cashCents: 37400, betCents: 25000 }));
    expect(short.phase).toBe('playing'); // $124 left < $125 stake
    const covered = deal(rigged(['10', 'A', '8', '9'], { cashCents: 37500, betCents: 25000 }));
    expect(covered.phase).toBe('insurance');
    expect(insuranceOffer(covered).affordable).toBe(true);
  });

  it('declining an unaffordable insurance is never graded as a mistake', () => {
    const ev = evaluateInsurance({ evenMoney: false, took: false, betCents: 25000, insuranceCents: 12500, proCount: true, trueCount: 4, canTake: false });
    expect(ev.correct).toBe(true);
    expect(ev.sharp).toBeNull();
  });
});

describe('P0-2: a short stack can never clear its bet into a soft-lock', () => {
  it('SET_BET(0) is rejected with $50 left; only ALL-IN is legal', () => {
    const s = createShort(5000);
    expect(setBet(s, 0).betCents).toBe(5000);
    expect(setBet(s, 2500).betCents).toBe(5000);
    expect(isValidBet(setBet(s, 0).betCents, 5000)).toBe(true);
  });

  it('a settled round that leaves a short stack sets the bet to that stack', () => {
    // $300 cash, $250 bet, lose -> $50 left.
    let s = deal(rigged(['10', '10', '6', '10'], { cashCents: 30000, betCents: 25000 }));
    s = act(s, 'stand');
    expect(s.cashCents).toBe(5000);
    expect(s.betCents).toBe(5000);
    s = deal(s);
    expect(s.round!.initialBetCents).toBe(5000);
  });

  it('an older save holding a $0 bet on a short stack loads healed', () => {
    const store = memStore();
    const s = createShort(5000);
    saveState(store, { ...s, betCents: 0 });
    const { state, status } = loadState(store, seededEntropy(2));
    expect(status).toBe('restored');
    expect(state.betCents).toBe(5000);
    expect(isValidBet(state.betCents, state.cashCents)).toBe(true);
  });
});

function createShort(cash: number): GameState {
  return rigged([], { cashCents: cash });
}

describe('P0-3: mid-reveal view never shows cards the dealer has not flipped', () => {
  // Player 10,10 stands; dealer 6 up, 5 hole (11), draws 6 -> 17.
  const settledRound = () => act(deal(rigged(['10', '6', '10', '5', '6'])), 'stand');

  it('settles in state while the reveal is pending', () => {
    const s = settledRound();
    expect(s.round!.complete).toBe(true);
    expect(s.dealer.length).toBe(3);
    expect(s.shoe.next).toBe(5);
  });

  it('shoe meter and count exclude the face-down hole card and undealt dealer hits', () => {
    const s = settledRound();
    const before = tableView(s, { shownCount: 2, holeShown: false });
    expect(before.dealtCount).toBe(4); // hole card is on the felt, the 6 is not yet
    expect(before.runningCount).toBe(-1); // 10, 6, 10 visible
    const holeUp = tableView(s, { shownCount: 2, holeShown: true });
    expect(holeUp.runningCount).toBe(0); // + the 5
    const done = tableView(s, { shownCount: 3, holeShown: true });
    expect(done.dealtCount).toBe(5);
    expect(done.runningCount).toBe(1); // + the 6
  });

  it('matches the live-hand count before the reveal', () => {
    const s = deal(rigged(['10', '6', '10', '5', '6']));
    const v = tableView(s, { shownCount: 2, holeShown: false });
    expect(v.dealtCount).toBe(4);
    expect(v.runningCount).toBe(-1);
  });
});

describe('P1-4: 6:5 tables offer plain insurance, never Even Money', () => {
  it('natural vs Ace on 6:5 is an insurance offer, and declining pays 6:5', () => {
    let s = deal(rigged(['A', 'A', 'K', '9'], { rulesId: 'sixFive' }));
    expect(s.phase).toBe('insurance');
    const offer = insuranceOffer(s);
    expect(offer.evenMoney).toBe(false);
    expect(offer.playerNatural).toBe(true);
    s = insure(s, false);
    expect(s.hands[0].outcome).toBe('blackjack');
    expect(s.round!.netCents).toBe(30000);
    expect(s.stats.sixFiveTaxCents).toBe(7500);
    expect(conserved(s)).toBe(true);
  });

  it('taking insurance on a 6:5 natural costs the half-bet stake, then pays 6:5', () => {
    const s = insure(deal(rigged(['A', 'A', 'K', '9'], { rulesId: 'sixFive' })), true);
    expect(s.round!.insurance.takenCents).toBe(12500);
    expect(s.round!.insurance.evenMoney).toBe(false);
    expect(s.round!.netCents).toBe(30000 - 12500);
    expect(s.stats.leaks['Insurance / Even Money Trap'].count).toBe(1);
    expect(conserved(s)).toBe(true);
  });

  it('6:5 natural + insurance vs dealer blackjack: push plus 2:1', () => {
    const s = insure(deal(rigged(['A', 'A', 'K', 'K'], { rulesId: 'sixFive' })), true);
    expect(s.hands[0].outcome).toBe('push');
    expect(s.round!.netCents).toBe(25000);
    expect(conserved(s)).toBe(true);
  });

  it('3:2 tables still offer Even Money at 1:1', () => {
    const s0 = deal(rigged(['A', 'A', 'K', '9']));
    expect(insuranceOffer(s0).evenMoney).toBe(true);
    const s = insure(s0, true);
    expect(s.hands[0].outcome).toBe('evenMoney');
    expect(s.round!.netCents).toBe(25000);
  });

  it('modal and drill use the table payout ($300 on $250 at 6:5)', () => {
    expect(blackjackWinCents(25000, SIX_FIVE)).toBe(30000);
    const spot: DrillSpot = { id: 1, kind: 'insurance', cards: cards('A', 'K'), up: c('A') };
    expect(drillPrompt(spot, SIX_FIVE, false)).toBe('Blackjack (pays 6:5). Insurance?');
    expect(drillPrompt(spot, S17, false)).toBe('Even money?');
    expect(gradeDrill(spot, 'insurance', SIX_FIVE).chosenLabel).toBe('INSURANCE');
    expect(gradeDrill(spot, 'insurance', S17).chosenLabel).toBe('EVEN MONEY');
  });
});

describe('P1-5: count HUD index plays and coach grading agree', () => {
  const ctx = (hand: string[], up: string, canSurrender: boolean, rules = S17) => ({
    cards: cards(...hand),
    up: c(up),
    rules,
    canDouble: hand.length === 2,
    canSplit: hand.length === 2 && hand[0] === hand[1],
    canSurrender,
  });

  it('12 v 3 at TC >= +2: Stand is correct, Hit is a count miss', () => {
    expect(indexPlay(ctx(['10', '2'], '3', false), 3.8)?.move).toBe('stand');
    const stand = evaluateMove({ ...ctx(['10', '2'], '3', false), chosen: 'stand', betCents: 25000, trueCount: 3.8 });
    expect(stand.correct).toBe(true);
    const hit = evaluateMove({ ...ctx(['10', '2'], '3', false), chosen: 'hit', betCents: 25000, trueCount: 3.8 });
    expect(hit.correct).toBe(false);
    expect(hit.category).toBe('Missed Count Index');
    expect(hit.copy!.verdict).toBe('STAND, not hit');
    // Without the HUD the chart rules: 12 v 3 hits.
    expect(evaluateMove({ ...ctx(['10', '2'], '3', false), chosen: 'stand', betCents: 25000 }).correct).toBe(false);
    expect(indexPlay(ctx(['10', '2'], '3', false), 1.9)).toBeNull();
  });

  it('16 v 10 index never overrides an available surrender or an 8,8 split', () => {
    expect(indexPlay(ctx(['10', '6'], '10', true), 0)).toBeNull(); // LS: surrender beats stand
    expect(indexPlay(ctx(['10', '6'], '10', false, H17), 0)?.label).toBe('Count 0+: stand 16 vs 10');
    expect(indexPlay(ctx(['10', '4', '2'], '10', false), 0.5)?.move).toBe('stand');
    expect(indexPlay(ctx(['8', '8'], '10', false, H17), 2)).toBeNull();
    expect(indexPlay(ctx(['10', '6'], '10', false, H17), -0.4)).toBeNull();
  });

  it('15 v 10 stands only at TC >= +4 and only without surrender', () => {
    expect(indexPlay(ctx(['10', '5'], '10', false, H17), 4.2)?.move).toBe('stand');
    expect(indexPlay(ctx(['10', '5'], '10', false, H17), 3.9)).toBeNull();
    expect(indexPlay(ctx(['10', '5'], '10', true), 6)).toBeNull();
  });

  it('reducer grades the HUD index play as correct when the HUD is on', () => {
    const order = ['10', '3', '2', '10'];
    const on = act(deal(primed(LOW(20), order, {}, { proCountHud: true })), 'stand');
    expect(on.stats.decisions).toBe(1);
    expect(on.stats.correct).toBe(1);
    const off = act(deal(primed(LOW(20), order)), 'stand');
    expect(off.stats.correct).toBe(0);
  });

  it('raising into TC >= +2 with the HUD on is a bet ramp, not tilt', () => {
    const base = { lastRoundNetCents: -25000, lastBetCents: 25000 };
    const on = deal({ ...primed(LOW(20), ['10', '7', '9', '10'], { betCents: 50000 }, { proCountHud: true }), ...base });
    expect(on.coach).toBeNull();
    expect(on.stats.leaks['Tilt Bet Jump'].count).toBe(0);
    const off = deal({ ...primed(LOW(20), ['10', '7', '9', '10'], { betCents: 50000 }), ...base });
    expect(off.coach?.category).toBe('Tilt Bet Jump');
    expect(evaluateTilt({ prevBetCents: 25000, newBetCents: 50000, lastNetCents: -25000, rules: S17, forced: false, proCount: true, trueCount: 1.9 })).not.toBeNull();
  });
});

describe('P1-6: felt background keeps its emerald spotlight', () => {
  it('noise dots and gradients live in one background-image stack', () => {
    const css = readFileSync(new URL('../index.css', import.meta.url), 'utf8');
    expect(css).not.toMatch(/\.felt-noise/);
    const felt = css.match(/\.felt \{([^}]*)\}/)?.[1] ?? '';
    expect((felt.match(/radial-gradient/g) ?? []).length).toBe(3);
  });
});

describe('P1-7: split boxes fit at every phone width', () => {
  it('player zone uses the real viewport width', () => {
    // Felt mx-3 + player zone px-3 on each side (48px): split boxes stay on the felt.
    expect(handsLayout(360, 1, 58).avail).toBe(312);
    expect(handsLayout(375, 1, 60).avail).toBe(327);
    expect(handsLayout(430, 1, 68).avail).toBe(382);
  });

  it('fanned cards stay inside the padded box for 1-4 hands, up to 8 cards', () => {
    for (const vw of [320, 360, 375, 390, 414, 430]) {
      const baseW = Math.round(Math.max(44, Math.min(68, vw * 0.16)));
      for (let hands = 1; hands <= 4; hands++) {
        const L = handsLayout(vw, hands, baseW);
        expect(hands * L.slotW + (hands - 1) * 4).toBeLessThanOrEqual(L.avail);
        for (let n = 1; n <= 8; n++) {
          expect(fanWidth(L, n, hands > 1)).toBeLessThanOrEqual(L.slotW - SLOT_INNER_PAD);
          expect(cardOffset(L, n, hands > 1)).toBeGreaterThanOrEqual(0);
        }
      }
    }
  });
});

describe('P1-8/P1-9/P1-10 and P2 polish', () => {
  it('shot clock expiry is still recorded during the insurance phase (now visible in the modal)', () => {
    const s = deal(rigged(['10', 'A', '8', '9']));
    expect(s.phase).toBe('insurance');
    const t = gameReducer(s, { type: 'SHOT_CLOCK_EXPIRED', seq: s.seq });
    expect(t.stats.overTimeDecisions).toBe(1);
  });

  it('max preset shows the real cap under $1,000', () => {
    expect(maxPresetLabel(100000)).toBe('Max $1K');
    expect(maxPresetLabel(70000)).toBe('Max $700');
    expect(maxPresetLabel(95000)).toBe('Max $950');
  });

  it('rejects saves with a settled round outside betting, a bad cut card, or malformed round fields', () => {
    const store = memStore();
    const settled = act(deal(rigged(['10', '10', '6', '10'])), 'stand');
    expect(settled.round!.complete).toBe(true);
    const bad: GameState[] = [
      { ...settled, phase: 'playing' },
      { ...settled, shoe: { ...settled.shoe, cutAt: 0 } },
      { ...settled, round: { ...settled.round!, insurance: { ...settled.round!.insurance, takenCents: -1 } } },
      { ...settled, round: { ...settled.round!, initialBetCents: 'x' as unknown as number } },
    ];
    for (const s of bad) {
      store.setItem(STORAGE_KEY, JSON.stringify(s));
      expect(loadState(store, seededEntropy(1)).status).toBe('recovered');
    }
    const noHole = JSON.parse(JSON.stringify(settled));
    delete noHole.holeRevealed;
    store.setItem(STORAGE_KEY, JSON.stringify(noHole));
    expect(loadState(store, seededEntropy(1)).status).toBe('recovered');
    saveState(store, settled);
    expect(loadState(store, seededEntropy(1)).status).toBe('restored');
  });

  it('P2-11: overplaying a made hand vs 7-A is not tagged as a bust-card leak', () => {
    const cat = (hand: string[], up: string, chosen: 'hit' | 'split' | 'double', rules = H17) =>
      evaluateMove({ cards: cards(...hand), up: c(up), rules, canDouble: true, canSplit: hand[0] === hand[1], canSurrender: false, chosen, betCents: 25000 }).category;
    expect(cat(['10', '7'], 'A', 'hit', S17)).toBe('Overplaying the Hand');
    expect(cat(['10', 'K'], '10', 'split')).toBe('Overplaying the Hand');
    expect(cat(['10', '3'], '2', 'hit')).toBe('Ignoring Dealer Bust Card');
  });

  it('P2-12: compact money puts the sign before the dollar', () => {
    expect(fmtShort(-150000)).toBe('-$1.5K');
    expect(fmtShort(200000)).toBe('$2K');
    expect(fmtShort(-25000)).toBe('-$250');
  });

  it('P2-13: finished hands show the final total, live hands the soft pair', () => {
    expect(totalLabel(cards('A', '3', '5'))).toBe('9 / 19');
    expect(totalLabel(cards('A', '3', '5'), true)).toBe('19');
    expect(totalLabel(cards('10', '6', '9'), true)).toBe('BUST');
  });

  it('P2-14: a sharp pill clears an earlier coach card instead of stacking on it', () => {
    // Tilt card at the deal, then a sharp double (11 v 6).
    const s0 = deal({ ...rigged(['6', '6', '5', '10', '9'], { betCents: 50000 }), lastRoundNetCents: -25000, lastBetCents: 25000 });
    expect(s0.coach?.category).toBe('Tilt Bet Jump');
    const s = act(s0, 'double');
    expect(s.sharp).not.toBeNull();
    expect(s.coach).toBeNull();
  });

  it('P2-15: warns when a bet leaves too little to double or split', () => {
    expect(reserveNote(150000, 100000)).toBe("Leaves $500: won't cover a double or split");
    expect(reserveNote(300000, 100000)).toBeNull();
    expect(reserveNote(20000, 20000)).toBeNull(); // short stack: ALL-IN has its own copy
  });

  it('P2-16: with hand totals off, the drill prompt hides the hand total', () => {
    const spot: DrillSpot = { id: 1, kind: 'soft', cards: cards('A', '7'), up: c('9') };
    expect(drillPrompt(spot, S17, true)).toBe('Soft 18 vs 9');
    expect(drillPrompt(spot, S17, false)).toBe('Your move vs 9');
  });
});
