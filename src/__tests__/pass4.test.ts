/**
 * Pass 4 (light Vegas felt, D70/D71): only High-limit and Main floor are offered, old 6:5 saves move
 * to the main floor, settings titles are sentence case, and Double/Split/Surrender sit above HIT/STAND.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createInitialState } from '../engine/gameReducer';
import { RULESET_IDS, RULESETS } from '../engine/rules';
import { seededEntropy } from '../engine/shoe';
import { loadState, saveState, type KeyValueStore } from '../storage/persistence';
import { deal } from './helpers';

const src = (f: string) => readFileSync(new URL(`../components/${f}`, import.meta.url), 'utf8');

function memoryStore(): KeyValueStore {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) };
}

describe('tables', () => {
  it('offers only High-limit and Main floor', () => {
    expect(RULESET_IDS).toEqual(['highLimit', 'mainFloor']);
    expect(RULESETS.highLimit.name).toBe('High-limit');
    expect(RULESETS.mainFloor.name).toBe('Main floor');
  });

  it('moves a saved 6:5 table to the main floor between rounds', () => {
    const store = memoryStore();
    saveState(store, createInitialState(seededEntropy(3), { rulesId: 'sixFive' }));
    expect(loadState(store, seededEntropy(4)).state.rulesId).toBe('mainFloor');
  });

  it('never switches rules under a live 6:5 hand', () => {
    const store = memoryStore();
    const live = deal(createInitialState(seededEntropy(5), { rulesId: 'sixFive' }));
    expect(live.round?.complete).toBe(false);
    saveState(store, live);
    expect(loadState(store, seededEntropy(6)).state.rulesId).toBe('sixFive');
  });
});

describe('settings copy', () => {
  it('section titles are sentence case, never all caps', () => {
    const settings = src('SettingsDrawer.tsx');
    const titles = [...settings.matchAll(/<Section title="([^"]+)"/g)].map((m) => m[1]);
    expect(titles.length).toBeGreaterThan(3);
    for (const t of titles) {
      expect(t, t).not.toBe(t.toUpperCase());
      expect(t.slice(1), t).toBe(t.slice(1).toLowerCase());
    }
    const section = settings.slice(settings.indexOf('function Section'));
    expect(section).not.toMatch(/uppercase/);
  });
});

describe('action bar', () => {
  it('puts Double / Split / Surrender above HIT and STAND', () => {
    const bar = src('ActionBar.tsx');
    expect(bar.indexOf("label: 'Double'")).toBeGreaterThan(0);
    expect(bar.indexOf('{shown.map(')).toBeLessThan(bar.indexOf("onMove('hit')"));
  });
});
