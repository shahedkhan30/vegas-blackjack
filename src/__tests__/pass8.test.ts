/**
 * Pass 8: "Learn the game" as picture tiles, true to Wynn and Encore tables; hand totals off by
 * default with more air under the cards.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { defaultSettings, sanitizeSettings } from '../engine/gameReducer';
import { RULESETS } from '../engine/rules';
import type { Settings } from '../engine/types';
import { basics, cheatCodes, tableGuide } from '../strategy/lessons';

const src = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const HL = RULESETS.highLimit;
const MF = RULESETS.mainFloor;

describe('tables match Wynn and Encore 6-deck shoes', () => {
  it('High-limit stands on all 17s; Main floor hits soft 17; both offer surrender and pay 3 to 2', () => {
    expect(HL.hitSoft17).toBe(false);
    expect(MF.hitSoft17).toBe(true);
    for (const r of [HL, MF]) {
      expect(r.lateSurrender).toBe(true);
      expect(r.decks).toBe(6);
      expect(r.blackjackPays).toEqual({ num: 3, den: 2 });
      expect(r.doubleAfterSplit).toBe(true);
    }
    expect(HL.short).toBe('Stands on all 17s · surrender');
    expect(MF.short).toBe('Hits soft 17 · surrender');
    expect(MF.houseEdgePct).toBeGreaterThan(HL.houseEdgePct);
  });

  it('the table guide says which to pick, marks the one you practice on, and tells you to read the felt', () => {
    for (const r of [HL, MF]) {
      const g = tableGuide(r);
      expect(g.sub).toBe('Wynn and Encore');
      const [high, floor, felt] = g.codes;
      expect(high.rule).toMatch(/High-limit/);
      expect(high.pic?.print).toMatch(/STANDS\s+ON ALL 17s/);
      expect(floor.rule).toMatch(/Main floor/);
      expect(floor.pic?.print).toMatch(/HITS\s+SOFT 17/);
      for (const t of [high, floor]) expect(t.pic?.pills?.[0].label).toBe('SURRENDER OK');
      expect(high.current).toBe(r.id === 'highLimit');
      expect(floor.current).toBe(r.id === 'mainFloor');
      expect(felt.because).toMatch(/Walk away from 6 to 5/);
      expect(g.note).toMatch(/felt and the sign/);
    }
  });

  it('surrender is spelled out per table: when, and how', () => {
    const giveUps = (r: typeof HL) => cheatCodes(r).find((s) => s.title === 'Give up')!.codes.map((c) => c.rule);
    expect(giveUps(HL)).toEqual(['Give up 16 against a 9, 10 or Ace.', 'Give up 15 against a 10.', 'How to surrender.']);
    expect(giveUps(MF)).toEqual([
      'Give up 16 against a 9, 10 or Ace.',
      'Give up 15 against a 10 or Ace.',
      'Give up 17 against an Ace.',
      'Give up two 8s against an Ace.',
      'How to surrender.',
    ]);
    // The Always tiles admit the main-floor exceptions instead of saying "always" and being wrong.
    const always = cheatCodes(MF).find((s) => s.title === 'Always')!.codes;
    expect(always[0].because).toMatch(/give up two 8s against an Ace/);
    expect(always[1].because).toMatch(/give up 17 against an Ace/);
    const alwaysHL = cheatCodes(HL).find((s) => s.title === 'Always')!.codes;
    expect(alwaysHL[0].because).not.toMatch(/exception/);
  });

  it('the dealer tile matches the table: stops on soft 17 at High-limit, hits it on the Main floor', () => {
    expect(basics(HL)[3].pic?.pills?.[0].label).toBe('SOFT 17 · STOPS');
    expect(basics(MF)[3].pic?.pills?.[0].label).toBe('SOFT 17 · HITS');
  });
});

describe('picture tiles', () => {
  it('every basic and every cheat code has a picture', () => {
    for (const r of [HL, MF]) {
      for (const l of basics(r)) expect(l.pic, l.rule).toBeTruthy();
      for (const s of cheatCodes(r)) for (const c of s.codes) expect(c.pic, c.rule).toBeTruthy();
      for (const c of tableGuide(r).codes) expect(c.pic, c.rule).toBeTruthy();
    }
  });
  it('two tiles a row, three for the Never traps, the big secret across the top', () => {
    const secs = cheatCodes(HL);
    expect(secs[0].title).toBe('The big secret');
    expect(secs[0].cols).toBe(1);
    expect(secs.find((s) => s.title === 'Never')!.cols).toBe(3);
    for (const s of secs.filter((x) => !['The big secret', 'Never'].includes(x.title))) expect(s.cols, s.title).toBe(2);
    expect(secs.map((s) => s.label ?? s.title)).toEqual(['The big secret', 'Always', '12 to 16', 'Surrender', 'Ace hands', 'Pairs', 'Never']);
  });
  it('the sheet renders tiles, with the table banner on Cheat codes', () => {
    const learn = src('components/LearnDrawer.tsx');
    const tiles = src('components/LearnTiles.tsx');
    expect(learn).toMatch(/<TileSection section=\{tableGuide\(rules\)\} \/>/);
    expect(learn).toMatch(/<TableBanner rules=\{rules\} \/>/);
    expect(learn).toMatch(/rules\.hitSoft17 \? 'HITS SOFT 17' : 'STANDS ON ALL 17s'/);
    expect(tiles).toMatch(/cols === 3 \? 'grid-cols-3' : cols === 2 \? 'grid-cols-2'/);
  });
  it('no jargon in the table guide either', () => {
    const text = [HL, MF].flatMap((r) => tableGuide(r).codes.flatMap((c) => [c.rule, c.because])).join('\n');
    expect(text).not.toMatch(/\b(EV|S17|H17|DAS|basic strategy|true count|expected value|stiff|index)\b/i);
  });
});

describe('hand totals', () => {
  it('are off by default, and old saves start with them off', () => {
    expect(defaultSettings().showTotals).toBe(false);
    const old = { ...defaultSettings(), hideTotals: false } as unknown as Settings;
    delete (old as Partial<Settings>).showTotals;
    expect(sanitizeSettings(old).showTotals).toBe(false);
    expect(sanitizeSettings({ ...defaultSettings(), showTotals: true }).showTotals).toBe(true);
  });
  it('have an on/off switch in Settings, apart from the Hi-Lo count', () => {
    const s = src('components/SettingsDrawer.tsx');
    expect(s).toMatch(/<Toggle label="Hand totals" [^>]*checked=\{s\.showTotals\}/);
    expect(s).toMatch(/<Toggle label="Hi-Lo count" /);
    expect(s).not.toMatch(/Hide hand totals/);
  });
  it('sit 8px under the cards (4px lower than before), dealer and player alike', () => {
    const t = src('components/Table.tsx');
    expect(t).toMatch(/<div className="mt-2 flex h-5 items-center gap-1\.5 whitespace-nowrap">\n\s+\{state\.dealer\.length > 0 && showTotals && \(/);
    expect(t).toMatch(/<div className="mt-2 flex h-5 items-center">\{total\}<\/div>/);
    expect(t).toMatch(/<div className="mt-2 flex h-5 items-center gap-1 whitespace-nowrap">\n\s+\{total\}/);
    expect(t).not.toMatch(/hideTotals/);
    // The empty spot while betting is as tall as a dealt hand, so the bet circle holds still.
    expect(t).toMatch(/const HAND_EXTRA = 60;/);
  });
});
