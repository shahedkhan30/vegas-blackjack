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
    expect(html).toMatch(/theme-color" content="#F2F2F0"/);
    expect(JSON.parse(root('public/manifest.webmanifest')).display).toBe('standalone');
  });
});
