/**
 * Design-engineering pass (Emil Kowalski's rules): motion stays on transform/opacity, strong ease-out
 * curves, no overshoot on per-hand UI, sheets exit faster than they enter, every control has press
 * feedback, and reduced motion keeps fades but drops movement.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync(new URL('../index.css', import.meta.url), 'utf8');
const dir = new URL('../components/', import.meta.url);
const components = Object.fromEntries(readdirSync(dir).filter((f) => f.endsWith('.tsx')).map((f) => [f, readFileSync(new URL(f, dir), 'utf8')]));
const app = readFileSync(new URL('../App.tsx', import.meta.url), 'utf8');

function rule(selector: string): string {
  const i = css.indexOf(`${selector} {`);
  expect(i, selector).toBeGreaterThanOrEqual(0);
  return css.slice(i, css.indexOf('}', i));
}

const ms = (s: string) => Number(/(\d+)ms/.exec(s)?.[1]);

describe('motion', () => {
  it('never uses ease-in or a bare "transition: all"', () => {
    expect(css).not.toMatch(/(animation|transition)[^;{}]*\bease-in\b(?!-out)/);
    expect(css).not.toMatch(/transition:\s*all/);
  });

  it('pop-in starts at 95% with no overshoot curve', () => {
    const kf = css.slice(css.indexOf('@keyframes pop-in'), css.indexOf('.pop-in {'));
    expect(kf).toContain('scale(0.95)');
    expect(rule('.pop-in')).toContain('var(--ease-out)');
    expect(css).not.toMatch(/cubic-bezier\([^)]*1\.[1-9][^)]*\)/); // no y > 1 overshoot anywhere
  });

  it('nothing loops forever; the upcard glow pulses twice on opacity only', () => {
    expect(css).not.toMatch(/infinite/);
    expect(css).toMatch(/upcard-glow 1\.1s var\(--ease-in-out\) 200ms 2;/);
    const glow = css.slice(css.indexOf('@keyframes upcard-glow'), css.indexOf('.active-hand-ring'));
    expect(glow).not.toMatch(/box-shadow/);
  });

  it('sheets enter on the drawer curve and exit faster', () => {
    const enter = rule('.sheet-panel');
    const exit = rule(".sheet-panel[data-state='closed']");
    expect(enter).toContain('var(--ease-drawer)');
    expect(ms(exit)).toBeLessThan(ms(enter));
    expect(components['Sheet.tsx']).toMatch(/SHEET_EXIT_MS = 200/);
  });

  it('the insurance panel rises from the footer instead of dropping from above', () => {
    expect(components['InsuranceModal.tsx']).toContain('slide-up');
    expect(components['InsuranceModal.tsx']).not.toContain('slide-down');
  });

  it('bars and meters animate transform, never width (no layout per frame)', () => {
    for (const [f, src] of Object.entries(components)) {
      expect(src, f).not.toMatch(/transition-\[width\]|transition: 'width/);
    }
  });

  it('reduced motion covers every animation class', () => {
    const reduced = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'));
    for (const cls of ['.deal-in', '.pop-in', '.slide-down', '.slide-up', '.peek-wiggle', '.toast-life', '.sheet-panel', '.press', '.upcard-ring::after']) {
      expect(reduced, cls).toContain(cls);
    }
  });
});

describe('press feedback', () => {
  it('every primary control scales on press', () => {
    expect(rule('.press:active:not(:disabled)')).toContain('scale(0.97)');
    for (const f of ['ActionBar.tsx', 'BetControls.tsx', 'InsuranceModal.tsx', 'DrillDrawer.tsx', 'TopHud.tsx', 'Sheet.tsx', 'Table.tsx']) {
      expect(components[f], f).toMatch(/\bpress(-icon)?\b/);
    }
  });

  it('no stray Tailwind press scales left to drift out of sync', () => {
    for (const [f, src] of Object.entries(components)) expect(src, f).not.toMatch(/active:scale-/);
  });
});

describe('toast', () => {
  it('lives on the felt, under the printed rules (never on them), and fades out instead of vanishing', () => {
    expect(app).not.toMatch(/top-14 z-50/);
    expect(components['Table.tsx']).toMatch(/coachVisible \? 'bottom-1' : 'top-\[calc\(var\(--print-h\)\+6px\)\]'}`}>\s*<div key={toast} role="status" className="toast-life/);
    const kf = css.slice(css.indexOf('@keyframes toast-life'), css.indexOf('.toast-life {'));
    expect(kf).toMatch(/100% \{\s*opacity: 0/);
  });
});
