/**
 * Offline play. At build time the Vite plugin in vite.config.ts lists every file in dist/ and writes
 * sw.js from this template. The first online visit saves the whole game on the phone; after that it
 * opens with no connection. A new deploy changes the file list, so the browser installs the new
 * worker in the background and the next launch gets the new version. Saved games live in
 * localStorage and are never touched.
 */
export const CACHE_PREFIX = 'vegas21-';

export function serviceWorkerSource(files: readonly string[], version: string): string {
  return `// Generated at build time by src/offline/serviceWorker.ts. Do not edit.
const CACHE = ${JSON.stringify(CACHE_PREFIX + version)};
const FILES = ${JSON.stringify(files.map((f) => './' + f))};

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      // 'reload' skips the HTTP cache, so a fresh deploy never mixes old and new files.
      .then((cache) => cache.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith(${JSON.stringify(CACHE_PREFIX)}) && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  if (req.mode === 'navigate') {
    // Opening the app: the saved page first, so it starts instantly with or without a signal.
    event.respondWith(
      caches
        .open(CACHE)
        .then((cache) => cache.match('./index.html'))
        .then((hit) => hit || fetch(req)),
    );
    return;
  }
  // Saved copy first. Anything fetched online gets saved too, so the offline copy heals itself.
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then(
      (hit) =>
        hit ||
        fetch(req).then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((cache) => cache.put(req, copy));
          }
          return res;
        }),
    ),
  );
});
`;
}
