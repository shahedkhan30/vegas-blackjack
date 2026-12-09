/** Pass 9: the trainer opens with no signal once it has been opened online. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CACHE_PREFIX, serviceWorkerSource } from '../offline/serviceWorker';

const root = (f: string) => readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8');

describe('offline play', () => {
  const sw = serviceWorkerSource(['index.html', 'assets/index-abc.js', 'icon.svg'], 'v123');

  it('the worker is valid JavaScript that saves every built file under a versioned cache', () => {
    expect(() => new Function(sw)).not.toThrow();
    expect(sw).toContain(`const CACHE = "${CACHE_PREFIX}v123";`);
    expect(sw).toContain('const FILES = ["./index.html","./assets/index-abc.js","./icon.svg"];');
    expect(sw).toMatch(/cache: 'reload'/);
  });

  it('opens from the saved copy, and drops old copies after a new deploy', () => {
    expect(sw).toMatch(/req\.mode === 'navigate'[\s\S]*cache\.match\('\.\/index\.html'\)/);
    expect(sw).toMatch(/k\.startsWith\("vegas21-"\) && k !== CACHE/);
    expect(sw).toMatch(/self\.skipWaiting\(\)/);
    expect(sw).toMatch(/self\.clients\.claim\(\)/);
  });

  it('leaves other sites and non-GET requests alone', () => {
    expect(sw).toMatch(/req\.method !== 'GET' \|\| new URL\(req\.url\)\.origin !== self\.location\.origin\) return;/);
  });

  it('is built into dist and registered only in the deployed build', () => {
    expect(root('vite.config.ts')).toMatch(/plugins: \[react\(\), tailwindcss\(\), phoneQr\(\), offlineWorker\(\)\]/);
    expect(root('vite.config.ts')).toMatch(/writeFileSync\(path\.join\(outDir, 'sw\.js'\)/);
    expect(root('src/main.tsx')).toMatch(/import\.meta\.env\.PROD && 'serviceWorker' in navigator/);
    expect(root('src/main.tsx')).toMatch(/register\('\.\/sw\.js'\)/);
  });

  it('the home-screen app uses the light page colors with a readable status bar', () => {
    const html = root('index.html');
    expect(html).toMatch(/apple-mobile-web-app-status-bar-style" content="default"/);
    expect(html).toMatch(/theme-color" content="#FFFFFF"/);
    expect(JSON.parse(root('public/manifest.webmanifest')).display).toBe('standalone');
  });
});

describe('one white from the status bar down', () => {
  const css = root('src/index.css');
  it('the page, html and body share one white; iOS paints the status bar strip with it', () => {
    expect(css).toMatch(/--color-page: #ffffff;/);
    expect(css).toMatch(/html,\nbody \{\n  margin: 0;\n[^}]*background: var\(--color-page\);/);
    // The grey surround only frames the app on a desktop-width window.
    expect(css).toMatch(/@media \(min-width: 431px\) \{[^@]*html,\n  body \{\n    background: #e6e6e3;/);
    expect(JSON.parse(root('public/manifest.webmanifest')).theme_color).toBe('#FFFFFF');
  });
  it('sheets keep a soft grey so their white cards stand out', () => {
    expect(css).toMatch(/--color-sheet: #f2f2f0;/);
    expect(root('src/components/Sheet.tsx')).toMatch(/rounded-t-\[28px\] bg-sheet/);
  });
});

describe('app icon', () => {
  it('felt-and-cards PNGs for the home screen, the manifest and the browser tab', () => {
    const html = root('index.html');
    expect(html).toMatch(/<link rel="apple-touch-icon" href="\.\/apple-touch-icon\.png" \/>/);
    expect(html).toMatch(/<link rel="icon" type="image\/png" sizes="32x32" href="\.\/favicon-32\.png" \/>/);
    expect(html).not.toMatch(/icon\.svg/);
    const icons = JSON.parse(root('public/manifest.webmanifest')).icons.map((i: { sizes: string }) => i.sizes);
    expect(icons).toEqual(['180x180', '192x192', '512x512']);
    // PNG width is bytes 16-19 of the IHDR chunk.
    const width = (f: string) => readFileSync(new URL(`../../public/${f}`, import.meta.url)).readUInt32BE(16);
    expect([width('apple-touch-icon.png'), width('icon-192.png'), width('icon-512.png'), width('favicon-32.png')]).toEqual([180, 192, 512, 32]);
  });
});
