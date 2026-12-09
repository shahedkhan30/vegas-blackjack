/**
 * Pass 6: header spacing, a felt that never moves, shoe pill padding, and "Learn the game".
 * The lesson tests check every cheat code against the strategy chart the coach grades with.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { RULESETS } from '../engine/rules';
import type { PlayerMove, Rules } from '../engine/types';
import { basics, bestMove, cheatCodes, insuranceLesson, lessonFor } from '../strategy/lessons';
import { c } from './helpers';

const src = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const TABLES: [string, Rules][] = [
  ['High-limit', RULESETS.highLimit],
  ['Main floor', RULESETS.mainFloor],
];
const UPS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'A'];
const label = (v: number) => (v === 1 ? 'A' : String(v));
/** Upcard value with Ace as 11, for "beats the dealer's card". */
const upHigh = (u: string) => (u === 'A' ? 11 : Number(u));

/** Two different cards (no pair, no Ace) making a hard total. */
function hardHands(total: number): [string, string][] {
  const out: [string, string][] = [];
  for (let a = 2; a <= 10; a++) {
    const b = total - a;
    if (b > a && b <= 10) out.push([String(a), String(b)]);
  }
  return out;
}

/** The move a lesson's headline tells you to make. */
function moveInRule(rule: string): PlayerMove {
  if (/Give up/.test(rule)) return 'surrender';
  if (/^Never split 10s/.test(rule)) return 'stand';
  if (/^Never split 5s\. Double/.test(rule)) return 'double';
  if (/^Never split 5s\. Just hit/.test(rule)) return 'hit';
  if (/^(Always split|Split)/.test(rule)) return 'split';
  if (/^(Always double|Double)/.test(rule)) return 'double';
  if (/just hit|Just hit|^Hit|Always hit|Never stand/.test(rule)) return 'hit';
  if (/[Ss]tand/.test(rule)) return 'stand';
  throw new Error(`no move in "${rule}"`);
}

describe('Learn the game: lessons match the chart', () => {
  for (const [name, rules] of TABLES) {
    it(`${name}: every two-card hand's cheat code names the move the coach grades as right`, () => {
      for (let a = 1; a <= 10; a++) {
        for (let b = a; b <= 10; b++) {
          for (const u of UPS) {
            const cards = [c(label(a)), c(label(b))];
            const up = c(u);
            const lesson = lessonFor(cards, up, rules);
            expect(moveInRule(lesson.rule), `${label(a)},${label(b)} vs ${u}: ${lesson.rule}`).toBe(bestMove(cards, up, rules));
            expect(lesson.because.length).toBeLessThan(120);
          }
        }
      }
    });

    it(`${name}: the "Your total" cheat codes are true for every hand they cover`, () => {
      const move = (h: [string, string], u: string) => bestMove(h.map(c), c(u), rules);
      for (const u of UPS) {
        // Double 10 or 11 when it beats the dealer's card (Main floor: always double 11).
        for (const h of hardHands(10)) expect(move(h, u) === 'double', `10 vs ${u}`).toBe(upHigh(u) < 10);
        for (const h of hardHands(11)) expect(move(h, u) === 'double', `11 vs ${u}`).toBe(rules.hitSoft17 ? true : upHigh(u) < 11);
        // Double 9 only against 3 to 6.
        for (const h of hardHands(9)) expect(move(h, u) === 'double', `9 vs ${u}`).toBe(['3', '4', '5', '6'].includes(u));
        // Always hit 8 or less; always stand on 17 or more.
        for (const t of [5, 6, 7, 8]) for (const h of hardHands(t)) expect(move(h, u)).toBe('hit');
        // Hits-soft-17 tables with surrender also give up 17 against an Ace.
        const giveUp17 = rules.hitSoft17 && rules.lateSurrender && u === 'A';
        for (const h of hardHands(17)) expect(move(h, u), `17 vs ${u}`).toBe(giveUp17 ? 'surrender' : 'stand');
        for (const t of [18, 19]) for (const h of hardHands(t)) expect(move(h, u)).toBe('stand');
        // Stand on 12 only against 4-6; stand on 13-16 against 2-6; against 7+ hit (or give up).
        for (const h of hardHands(12)) expect(move(h, u) === 'stand', `12 vs ${u}`).toBe(['4', '5', '6'].includes(u));
        for (const t of [13, 14, 15, 16]) {
          for (const h of hardHands(t)) {
            const m = move(h, u);
            if (upHigh(u) <= 6) expect(m, `${t} vs ${u}`).toBe('stand');
            else expect(['hit', 'surrender'], `${t} vs ${u}`).toContain(m);
          }
        }
      }
      // Give up 16 against 9, 10, Ace and 15 against 10 (only where surrender is offered).
      for (const u of UPS) {
        for (const h of hardHands(16)) expect(move(h, u) === 'surrender', `16 vs ${u}`).toBe(rules.lateSurrender && ['9', '10', 'A'].includes(u));
        const fifteen = rules.hitSoft17 ? ['10', 'A'] : ['10'];
        for (const h of hardHands(15)) expect(move(h, u) === 'surrender', `15 vs ${u}`).toBe(rules.lateSurrender && fifteen.includes(u));
      }
    });

    it(`${name}: the Ace-hand and pair cheat codes are true`, () => {
      const move = (a: string, b: string, u: string) => bestMove([c(a), c(b)], c(u), rules);
      for (const u of UPS) {
        for (const x of ['2', '3', '4', '5', '6']) expect(move('A', x, u), `A,${x} vs ${u}`).not.toBe('stand');
        if (['5', '6'].includes(u)) for (const x of ['2', '3', '4', '5', '6', '7']) expect(move('A', x, u), `A,${x} vs ${u}`).toBe('double');
        if (['9', '10', 'A'].includes(u)) expect(move('A', '7', u)).toBe('hit');
        expect(move('A', '9', u)).toBe('stand');
        expect(move('A', '8', u)).toBe(rules.hitSoft17 && u === '6' ? 'double' : 'stand');
        expect(move('A', 'A', u)).toBe('split');
        // Hits-soft-17 tables with surrender: give up two 8s against an Ace.
        expect(move('8', '8', u)).toBe(rules.hitSoft17 && rules.lateSurrender && u === 'A' ? 'surrender' : 'split');
        expect(move('10', '10', u)).toBe('stand');
        expect(move('5', '5', u)).not.toBe('split');
        const v = upHigh(u);
        for (const p of ['2', '3', '7']) expect(move(p, p, u) === 'split', `${p}s vs ${u}`).toBe(v <= 7);
        expect(move('6', '6', u) === 'split', `6s vs ${u}`).toBe(v <= 6);
        expect(move('4', '4', u) === 'split', `4s vs ${u}`).toBe(v === 5 || v === 6);
        expect(move('9', '9', u) === 'stand', `9s vs ${u}`).toBe(['7', '10', 'A'].includes(u));
      }
    });
  }

  it('reads like a teacher: no strategy jargon anywhere a player reads', () => {
    const text: string[] = [];
    for (const [, rules] of TABLES) {
      for (const l of basics(rules)) text.push(l.rule, l.because);
      for (const sec of cheatCodes(rules)) {
        text.push(sec.title, sec.note ?? '');
        for (const code of sec.codes) text.push(code.rule, code.because);
      }
      for (let a = 1; a <= 10; a++) for (let b = a; b <= 10; b++) for (const u of UPS) {
        const l = lessonFor([c(label(a)), c(label(b))], c(u), rules);
        text.push(l.rule, l.because);
      }
    }
    for (const ev of [true, false]) text.push(insuranceLesson(ev).rule, insuranceLesson(ev).because);
    const all = text.join('\n');
    expect(all).not.toMatch(/\b(EV|S17|H17|DAS|basic strategy|true count|expected value|stiff|index)\b/i);
    expect(all).toMatch(/Pretend the dealer's face-down card is a 10/);
  });
});

describe('Learn the game: the sheet', () => {
  const learn = src('components/LearnDrawer.tsx');
  const hud = src('components/TopHud.tsx');
  it('is called Learn the game everywhere, with Basics, Cheat codes and Practice', () => {
    expect(learn).toMatch(/title="Learn the game"/);
    expect(hud).toMatch(/aria-label="Learn the game"/);
    for (const t of ['Basics', 'Cheat codes', 'Practice']) expect(learn).toContain(`label: '${t}'`);
    expect(learn + hud).not.toMatch(/Tough/);
  });
  it('every practice answer shows its cheat code with a "Because"', () => {
    expect(learn).toMatch(/<CodeCard code=\{lesson\} label="Cheat code" \/>/);
    expect(learn).toMatch(/>Because<\/span>/);
  });
});

describe('header and felt', () => {
  const hud = src('components/TopHud.tsx');
  const app = src('App.tsx');
  const css = src('index.css');
  const table = src('components/Table.tsx');
  it('accuracy and mistake cost share one line (the Bankroll label row)', () => {
    expect(hud).not.toMatch(/flex-col gap-1 whitespace-nowrap/);
    expect(hud).toMatch(/Bankroll\n\s+\{st\.decisions > 0/);
  });
  it('leaves room under the bankroll before the rail', () => {
    expect(hud).toMatch(/<header className="[^"]*\bpb-4\b/);
    expect(table).toMatch(/felt felt-table relative mx-3 mb-3 mt-2/);
  });
  it('the footer is one fixed height, so the felt never moves between bet, play, dealer and result', () => {
    expect(app).toMatch(/<footer data-clock=\{[^}]+\} className="foot /);
    expect(app).not.toMatch(/min-h-\[128px\]/);
    expect(css).toMatch(/\.foot \{\s*height: 132px;\s*\}\s*\.foot\[data-clock\] \{\s*height: 160px;/);
    expect(css).toMatch(/max-height: 700px\) \{\s*\.foot \{\s*height: 114px;\s*\}\s*\.foot\[data-clock\] \{\s*height: 140px;/);
  });
  it('layout A only: the full-page felt variation is gone', () => {
    expect(app).not.toMatch(/fullFelt|data-felt|felt=full/);
    expect(css).not.toMatch(/data-felt/);
  });
  it('the chips lie on the felt along its curve, in place of your cards, while the bet can change', () => {
    const bet = src('components/BetControls.tsx');
    expect(bet).not.toMatch(/<Chip /);
    expect(table).toMatch(/function ChipArc/);
    expect(table).toMatch(/const RACK = \[5000, 10000, 25000, 50000\]/);
    // Each chip turns to follow the felt's bottom curve, mirrored left to right.
    expect(table).toMatch(/rotate\(\$\{deg\.toFixed\(1\)\}deg\)/);
    // Same height as the cards, so the bet circle above never shifts.
    expect(table).toMatch(/if \(empty\) return <div style=\{\{ height: h \+ HAND_EXTRA \}\} aria-hidden \/>/);
    expect(app).toMatch(/bettingEditable && chipsOnFelt\(state\.cashCents\)/);
  });
  it("HIT and STAND stay in place, dimmed, during the dealer's turn", () => {
    expect(app).toMatch(/<ActionBar avail=\{avail\} onMove=\{\(\) => \{\}\}.* waiting \/>/);
    expect(src('components/ActionBar.tsx')).toMatch(/disabled=\{waiting \|\| !avail\.hit\.ok\}/);
  });
  it('the shoe pill sits well inside the gold pinstripe', () => {
    expect(table).toMatch(/flex-none px-5 pt-\[18px\]/);
    expect(table).toMatch(/short:inset-x-5 short:top-3\.5/);
    // The dealer's cards start well below the pill, not right under it.
    expect(table).toMatch(/mt-4 flex flex-col items-center short:mt-1/);
  });
});

describe('dimmed top-bar icons', () => {
  const hud = src('components/TopHud.tsx');
  it('turn solid light grey, not see-through ink', () => {
    // See-through ink darkens wherever two strokes cross (the cheat-sheet grid looked patchy).
    expect(src('index.css')).toMatch(/--color-dim: #c4c4be;/);
    const btn = hud.match(/const iconBtn = [\s\S]*?;\n/)?.[0] ?? '';
    expect(btn).not.toMatch(/text-on-page\/\d+/);
    expect(hud).not.toMatch(/cheatDisabled \? 'text-on-page\//);
    expect(hud).toMatch(/\$\{dim \? 'text-dim' : 'text-on-page'\}/);
    expect(hud).toMatch(/disabled:text-dim/);
    expect(hud).toMatch(/className=\{iconBtn\(cheatDisabled\)\}/);
  });
});
