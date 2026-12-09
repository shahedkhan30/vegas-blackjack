/**
 * Pass 5: screen-by-screen flow audit (captured in Paper, page "Live app · Audit (before)").
 * Each test pins one fix so the bug can't come back.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { insuranceIsCorrect } from '../strategy/feedbackEngine';
import { indexPlay } from '../strategy/indexPlays';
import { fanWidth, handsLayout, PLAYER_ZONE_PADDING, SLOT_INNER_PAD } from '../ui/layout';
import { c } from './helpers';
import { RULESETS } from '../engine/rules';

const src = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const table = src('components/Table.tsx');

describe('table', () => {
  it('split boxes are sized to the real player zone (felt mx-3 + zone px-3), so they stay on the felt', () => {
    expect(PLAYER_ZONE_PADDING).toBe(48);
    for (const vw of [375, 390, 430]) {
      for (let hands = 2; hands <= 4; hands++) {
        const L = handsLayout(vw, hands, 60);
        expect(hands * L.slotW + (hands - 1) * 4).toBeLessThanOrEqual(Math.min(430, vw) - 48);
        expect(fanWidth(L, 3, true)).toBeLessThanOrEqual(L.slotW - SLOT_INNER_PAD);
      }
    }
  });

  it('the bet circle shows everything at risk (doubles, splits) through the dealer turn', () => {
    expect(table).toMatch(/const live = round && \(!round\.complete \|\| !settled\)/);
    expect(table).toMatch(/state\.hands\.reduce\(\(a, h\) => a \+ h\.betCents, 0\)/);
  });

  it('result tags use plain words, and a bust hand keeps its number', () => {
    expect(table).not.toMatch(/`BJ |`SURR |`EVEN /);
    expect(table).toMatch(/`Blackjack \$\{/);
    expect(table).toMatch(/`Bust \$\{fmtUsd\(n\)\}`/);
    expect(table).toMatch(/handTotal\(hand\.cards\)\.total > 21 \? handTotal\(hand\.cards\)\.total/);
  });

  it('a push says the bet came back', () => {
    expect(table).toMatch(/'Bet back'/);
    expect(table).not.toMatch(/'Round'/);
  });

  it('table messages never sit on the printed rules; the sharp-play pill sits by the hand', () => {
    expect(table).not.toMatch(/absolute inset-x-0 top-1 z-30/);
    expect(table).toMatch(/top-\[calc\(var\(--print-h\)\+6px\)\]/);
    expect(table).toMatch(/absolute inset-x-0 bottom-1 z-30 flex justify-center">\s*<div className="pop-in rounded-full border border-emerald/);
  });

  it('tapping the felt lowers the bet like the − button (never to an undealable $200)', () => {
    expect(src('App.tsx')).toMatch(/state\.betCents > MIN_BET_CENTS \? Math\.max\(MIN_BET_CENTS, state\.betCents - BET_STEP_CENTS\) : 0/);
  });

  it('count plays read in plain words', () => {
    const ctx = { cards: [c('10'), c('6')], up: c('10'), rules: RULESETS.mainFloor, canDouble: false, canSplit: false, canSurrender: false };
    expect(indexPlay(ctx, 1)?.label).toBe('Count 0+: stand 16 vs 10');
    expect(table + src('strategy/indexPlays.ts') + src('App.tsx')).not.toMatch(/I18:|TC ≥|ended RC/);
  });
});

describe('flow', () => {
  it('$0 bankroll resets right on the table, no trip to Settings', () => {
    const bet = src('components/BetControls.tsx');
    expect(bet).toMatch(/RESET TO \{fmtUsd\(STARTING_BANKROLL_CENTS\)\}/);
    expect(bet).not.toMatch(/OPEN SETTINGS/);
  });

  it('guided insurance puts "Best move" on the choice the coach grades as right', () => {
    expect(insuranceIsCorrect(false, 5)).toBe(false);
    expect(insuranceIsCorrect(true, 3)).toBe(true);
    const modal = src('components/InsuranceModal.tsx');
    expect(modal).toMatch(/insuranceIsCorrect\(state\.settings\.proCountHud, currentTrueCount\(state\)\)/);
    expect(modal).not.toMatch(/No insurance/);
  });

  it('the shot clock keeps running under a play-through coach card (pauses only when the move is blocked)', () => {
    expect(src('App.tsx')).toMatch(/!!state\.coach\?\.blocked \|\| sheet !== null/);
  });

  it('a locked cheat sheet says why instead of silently greying out', () => {
    expect(src('App.tsx')).toMatch(/Cheat sheet opens between hands in Hard mode\./);
  });

  it('the header hides accuracy until the first decision', () => {
    expect(src('components/TopHud.tsx')).toMatch(/\{st\.decisions > 0 && \(/);
  });
});

describe('sheets and copy', () => {
  it('sheets are modal: aria-modal, Escape closes, focus moves in, app behind is inert', () => {
    const sheet = src('components/Sheet.tsx');
    expect(sheet).toMatch(/aria-modal="true"/);
    expect(sheet).toMatch(/e\.key === 'Escape'/);
    expect(sheet).toMatch(/closeBtn\.current\?\.focus/);
    expect(src('App.tsx')).toMatch(/inert=\{sheet !== null\}/);
  });

  it('scorecard speaks plainly, in whole dollars with a real minus sign', () => {
    const score = src('components/ScorecardDrawer.tsx');
    expect(score).not.toMatch(/P&L"|expected \$ you gave/);
    expect(score).toMatch(/`−\$\{fmtUsd/);
  });

  it('drill buttons match the table casing; only HIT and STAND are all caps', () => {
    const drill = src('components/LearnDrawer.tsx');
    expect(drill).toMatch(/double: 'Double'/);
    expect(drill).not.toMatch(/'DECLINE'|'EVEN MONEY'|NEXT HAND/);
  });

  it('move pills fit a 375px row even when they show what they need', () => {
    const bar = src('components/ActionBar.tsx');
    expect(bar).toMatch(/pl-3 pr-4/);
    expect(bar).toMatch(/\{a\.ok && <Icon \/>\}/);
    expect(bar).toMatch(/ring-gold-ink/);
  });
});
