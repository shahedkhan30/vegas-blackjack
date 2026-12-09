import { describe, expect, it } from 'vitest';
import { availableMoves, canResetBankroll, gameReducer } from '../engine/gameReducer';
import { handTotal, isNatural, isPair, totalLabel } from '../engine/hand';
import { buildDecks, newShoe, randomInt, seededEntropy, shuffle, xoshiro128ss } from '../engine/shoe';
import { act, cards, conserved, deal, insure, rigged } from './helpers';

describe('hand evaluation', () => {
  it('multi-Ace soft/hard transitions', () => {
    expect(handTotal(cards('A', 'A', '9'))).toEqual({ total: 21, soft: true, hard: 11 });
    expect(handTotal(cards('A', '5', 'A'))).toEqual({ total: 17, soft: true, hard: 7 });
    expect(handTotal(cards('A', '5', '9'))).toEqual({ total: 15, soft: false, hard: 15 });
    expect(handTotal(cards('A', 'A', 'A', 'A'))).toEqual({ total: 14, soft: true, hard: 4 });
    expect(handTotal(cards('A', '6', '10'))).toEqual({ total: 17, soft: false, hard: 17 });
    expect(totalLabel(cards('A', '7'))).toBe('8 / 18');
    expect(totalLabel(cards('A', '10'))).toBe('21');
    expect(totalLabel(cards('10', '6', '9'))).toBe('BUST');
  });
  it('naturals and pairs', () => {
    expect(isNatural(cards('A', 'K'))).toBe(true);
    expect(isNatural(cards('A', 'K'), true)).toBe(false); // split A+10 is a plain 21
    expect(isNatural(cards('7', '7', '7'))).toBe(false);
    expect(isPair(cards('10', 'K'))).toBe(true);
    expect(isPair(cards('J', 'Q'))).toBe(true);
    expect(isPair(cards('9', '10'))).toBe(false);
  });
});

describe('shoe', () => {
  it('6 decks, 312 cards, one burn card, cut card ~1.5 decks from the back (75% +/- a quarter deck)', () => {
    const s = newShoe(6, 0.75, seededEntropy(1), 1);
    expect(s.cards.length).toBe(312);
    expect(s.burn).toBe(1);
    expect(s.next).toBe(1);
    const cuts = new Set<number>();
    for (let seed = 1; seed <= 300; seed++) {
      const cut = newShoe(6, 0.75, seededEntropy(seed), 1).cutAt;
      expect(cut).toBeGreaterThanOrEqual(221);
      expect(cut).toBeLessThanOrEqual(247);
      cuts.add(cut);
    }
    expect(cuts.size).toBeGreaterThan(15); // placed by hand: not the same spot every shoe
    const counts = new Map<number, number>();
    for (const c of s.cards) counts.set(c.rank, (counts.get(c.rank) ?? 0) + 1);
    for (let r = 1; r <= 13; r++) expect(counts.get(r)).toBe(24);
  });
  it('seeded shuffles are deterministic and differ by seed', () => {
    const a = shuffle(buildDecks(6), xoshiro128ss(seededEntropy(5)));
    const b = shuffle(buildDecks(6), xoshiro128ss(seededEntropy(5)));
    const c = shuffle(buildDecks(6), xoshiro128ss(seededEntropy(6)));
    expect(a).toEqual(b);
    expect(a).not.toEqual(c);
  });
  it('randomInt is unbiased enough (chi-square sanity)', () => {
    const rng = xoshiro128ss(seededEntropy(42));
    const bins = new Array(13).fill(0);
    const n = 130000;
    for (let i = 0; i < n; i++) bins[randomInt(rng, 13)]++;
    const exp = n / 13;
    const chi = bins.reduce((a, o) => a + ((o - exp) ** 2) / exp, 0);
    expect(chi).toBeLessThan(40); // df=12, p~0.0001 critical ~ 36-40
  });
});

describe('dealing and peek', () => {
  it('Dealer Ace: insurance offered BEFORE peek; dealer BJ -> insurance pays 2:1, main loses', () => {
    let s = deal(rigged(['10', 'A', '7', 'K']));
    expect(s.phase).toBe('insurance');
    expect(s.round!.dealerPeeked).toBe(false);
    const cashBefore = s.cashCents; // 1,000,000 - 25,000
    s = insure(s, true);
    expect(s.round!.complete).toBe(true);
    expect(s.round!.dealerBlackjack).toBe(true);
    expect(s.hands[0].outcome).toBe('lose');
    expect(s.round!.insurance.netCents).toBe(25000); // $125 at 2:1
    expect(s.cashCents).toBe(cashBefore - 12500 + 37500);
    expect(s.round!.netCents).toBe(0); // insurance offsets the main bet exactly
    expect(conserved(s)).toBe(true);
  });
  it('Dealer Ace, no BJ: insurance lost, play continues', () => {
    let s = deal(rigged(['10', 'A', '6', '9']));
    s = insure(s, true);
    expect(s.phase).toBe('playing');
    expect(s.round!.insurance.netCents).toBe(-12500);
    expect(s.cashCents).toBe(1_000_000 - 25000 - 12500);
  });
  it('Even money pays 1:1 and ends the round; declining vs dealer BJ pushes', () => {
    let s = insure(deal(rigged(['A', 'A', 'K', '9'])), true);
    expect(s.hands[0].outcome).toBe('evenMoney');
    expect(s.round!.netCents).toBe(25000);
    expect(conserved(s)).toBe(true);
    s = insure(deal(rigged(['A', 'A', 'K', 'Q'])), false);
    expect(s.hands[0].outcome).toBe('push');
    expect(s.round!.netCents).toBe(0);
    s = insure(deal(rigged(['A', 'A', 'K', '9'])), false);
    expect(s.hands[0].outcome).toBe('blackjack');
    expect(s.round!.netCents).toBe(37500);
  });
  it('Dealer 10-value: immediate peek, no insurance; dealer BJ settles at once', () => {
    let s = deal(rigged(['9', 'K', '9', 'A']));
    expect(s.phase).toBe('betting');
    expect(s.round!.insurance.offered).toBe(false);
    expect(s.round!.dealerPeeked).toBe(true);
    expect(s.hands[0].outcome).toBe('lose');
    expect(s.round!.netCents).toBe(-25000);
    s = deal(rigged(['A', 'Q', 'J', 'A']));
    expect(s.hands[0].outcome).toBe('push');
    s = deal(rigged(['9', 'Q', '9', '8']));
    expect(s.phase).toBe('playing');
    expect(s.round!.dealerPeeked).toBe(true);
  });
  it('player natural vs non-ten/non-ace pays 3:2 immediately ($250 -> $375)', () => {
    const s = deal(rigged(['A', '6', 'K', '10']));
    expect(s.hands[0].outcome).toBe('blackjack');
    expect(s.hands[0].netCents).toBe(37500);
    expect(conserved(s)).toBe(true);
  });
  it('6:5 pays $300 on $250 and tracks the $75 6:5 tax', () => {
    const s = deal(rigged(['A', '6', 'K', '10'], { rulesId: 'sixFive' }));
    expect(s.hands[0].netCents).toBe(30000);
    expect(s.stats.sixFiveTaxCents).toBe(7500);
  });
});

describe('player moves', () => {
  it('S17 dealer stands on soft 17; H17 dealer hits it', () => {
    let r = act(deal(rigged(['10', '6', '8', 'A', '5'])), 'stand');
    expect(r.dealer.length).toBe(2); // 6,A = soft 17 stands
    expect(r.hands[0].outcome).toBe('win');
    r = act(deal(rigged(['10', '6', '8', 'A', '5'], { rulesId: 'mainFloor' })), 'stand');
    expect(r.dealer.length).toBeGreaterThan(2); // hits soft 17
    expect(handTotal(r.dealer).total).toBeGreaterThanOrEqual(17);
    expect(conserved(r)).toBe(true);
  });
  it('double takes exactly one card and doubles the wager', () => {
    let s = deal(rigged(['6', '5', '5', '10', '10', '7']));
    s = act(s, 'double');
    expect(s.hands[0].cards.length).toBe(3);
    expect(s.hands[0].betCents).toBe(50000);
    expect(s.round!.complete).toBe(true);
    expect(s.hands[0].outcome).toBe('win'); // 21 vs dealer 5,10,7 = 22
    expect(s.round!.netCents).toBe(50000);
    expect(conserved(s)).toBe(true);
  });
  it('surrender returns half immediately ($250 -> $125 back)', () => {
    let s = deal(rigged(['10', '10', '6', '7']));
    s = act(s, 'surrender');
    expect(s.hands[0].outcome).toBe('surrender');
    expect(s.round!.netCents).toBe(-12500);
    expect(s.dealer.length).toBe(2); // dealer does not draw when no live hands
    expect(conserved(s)).toBe(true);
  });
  it('split Aces: one card each, auto-stand, A+10 pays 1:1 not 3:2', () => {
    let s = deal(rigged(['A', '6', 'A', '10', 'K', '9', '10']));
    expect(availableMoves(s).split.ok).toBe(true);
    s = act(s, 'split');
    expect(s.hands.length).toBe(2);
    expect(s.hands[0].cards.length).toBe(2);
    expect(s.hands[1].cards.length).toBe(2);
    expect(s.round!.complete).toBe(true); // both auto-stood; dealer 6,10,10 busts
    expect(s.hands[0].outcome).toBe('win');
    expect(s.hands[0].netCents).toBe(25000); // A+K after split = 21 paid 1:1
    expect(conserved(s)).toBe(true);
  });
  it('4-way split: resplits to the 4-hand cap, DAS on one box, bust/21/push mix', () => {
    // P: 8,8 ; D up 6, hole 10 ; draws: 8 (L1 -> resplit), 8 (resplit again), 3 (h1: 8,3 -> double gets 10 = 21), ...
    let s = deal(rigged(['8', '6', '8', '10', '8', '8', '3', '10', '8', '2', '10', '9', '10', '4']));
    s = act(s, 'split'); // hands: [8,8] [8]
    expect(s.hands.length).toBe(2);
    s = act(s, 'split'); // [8,8][8][8]
    expect(s.hands.length).toBe(3);
    s = act(s, 'split'); // [8,3][8][8][8] -> 4 hands
    expect(s.hands.length).toBe(4);
    expect(s.hands[0].cards.map((c) => c.rank)).toEqual([8, 3]);
    s = act(s, 'double'); // 8,3 + 10 = 21 (DAS)
    expect(s.hands[0].doubled).toBe(true);
    // hand 2 gets 8 -> pair again, but cap reached: split must be unavailable
    expect(s.activeHand).toBe(1);
    expect(availableMoves(s).split.ok).toBe(false);
    expect(availableMoves(s).split.reason).toBe('Max 4 hands');
    s = act(s, 'stand'); // 8,8 = 16
    s = act(s, 'hit'); // hand 3: 8,2 -> hit 10 = 20
    expect(handTotal(s.hands[2].cards).total).toBe(20);
    s = act(s, 'stand');
    expect(s.activeHand).toBe(3);
    s = act(s, 'hit'); // hand 4: 8,9 = 17 -> hit 10 bust; dealer 16 + 4 = 20
    expect(s.round!.complete).toBe(true);
    expect(s.hands.map((h) => h.outcome)).toEqual(['win', 'lose', 'push', 'bust']);
    expect(conserved(s)).toBe(true);
  });
  it('split 10-values (J+Q) is allowed', () => {
    const s = deal(rigged(['J', '6', 'Q', '10', '5', '5']));
    expect(availableMoves(s).split.ok).toBe(true);
  });
  it('rejects duplicate dispatches (stale seq) and wrong-phase actions', () => {
    let s = deal(rigged(['10', '7', '2', '10', '3', '4', '5']));
    const seq = s.seq;
    const once = gameReducer(s, { type: 'MOVE', seq, move: 'hit' });
    const twice = gameReducer(once, { type: 'MOVE', seq, move: 'hit' }); // second tap from the same render
    expect(twice).toBe(once);
    expect(gameReducer(s, { type: 'INSURANCE', seq, take: true })).toBe(s);
    expect(gameReducer(s, { type: 'DEAL', seq, entropy: [1, 2, 3, 4] })).toBe(s);
    s = act(once, 'stand');
    expect(gameReducer(s, { type: 'MOVE', seq: s.seq, move: 'hit' })).toBe(s);
  });
  it('cut card passed mid-hand: hand finishes, reshuffle before next deal', () => {
    let s = deal(rigged(['10', '7', '9', '10']));
    s = { ...s, shoe: { ...s.shoe, cutAt: 3 } }; // cut card already passed during this hand
    s = act(s, 'stand');
    expect(s.round!.complete).toBe(true);
    expect(s.shoe.shuffleNo).toBe(1);
    const next = deal(s);
    expect(next.shoe.shuffleNo).toBe(2);
    expect(next.shoe.next).toBe(5); // burn card + 4 dealt
    expect(next.shoe.burn).toBe(1);
    expect(next.shoeSummary?.shuffleNo).toBe(1);
  });
  it('blocked mistake in Block & Correct mode does not execute and is graded once', () => {
    let s = deal(rigged(['10', '10', '6', '7', '5']));
    s = gameReducer(s, { type: 'UPDATE_SETTINGS', patch: { coachTiming: 'blockCorrect' } });
    const before = s.hands[0].cards.length;
    s = act(s, 'hit'); // 16 vs 10 -> optimal surrender
    expect(s.coach?.blocked).toBe(true);
    expect(s.hands[0].cards.length).toBe(before);
    expect(s.stats.decisions).toBe(1);
    s = act(s, 'stand'); // still wrong, not re-graded
    expect(s.stats.decisions).toBe(1);
    expect(s.stats.leaks['Missed Surrender'].count).toBe(1);
    s = act(s, 'surrender');
    expect(s.coach).toBeNull();
    expect(s.stats.decisions).toBe(1);
    expect(s.stats.correct).toBe(0);
    expect(s.round!.complete).toBe(true);
  });
  it('play-through mistake executes and leaves a coach card + mistake tax', () => {
    let s = deal(rigged(['A', '10', '7', '7', '2']));
    s = act(s, 'stand'); // soft 18 vs 10 -> hit
    expect(s.coach?.verdict).toBe('HIT, not stand');
    expect(s.coach?.category).toBe('Soft Hand Trap');
    expect(s.stats.mistakeTaxCents).toBeGreaterThan(0);
    expect(s.log[0].category).toBe('Soft Hand Trap');
    expect(canResetBankroll(s)).toBe(false);
  });
});

