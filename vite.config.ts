import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { serviceWorkerSource } from './src/offline/serviceWorker';
// @ts-expect-error qrcode-terminal ships no types
import qrcode from 'qrcode-terminal';

const PORT = 3421;

function lanAddresses(): string[] {
  const out: string[] = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const ni of list ?? []) {
      if (ni.family === 'IPv4' && !ni.internal) out.push(ni.address);
    }
  }
  return out;
}

/** Prints the LAN URL and a terminal QR code so a phone on the same Wi-Fi can open the table. */
function phoneQr(): Plugin {
  return {
    name: 'phone-qr',
    configureServer(server) {
      server.httpServer?.once('listening', () => {
        setTimeout(() => {
          const ips = lanAddresses();
          const port = server.config.server.port ?? PORT;
          console.log(`\n  Local:  http://localhost:${port}`);
          if (ips.length === 0) {
            console.log('  No LAN address found. Connect this Mac to Wi-Fi to play from your phone.\n');
            return;
          }
          for (const ip of ips) console.log(`  Phone:  http://${ip}:${port}`);
          console.log('\n  Scan with your iPhone camera (same Wi-Fi):\n');
          qrcode.generate(`http://${ips[0]}:${port}`, { small: true });
        }, 50);
      });
    },
  };
}

/** Every file in a folder, as forward-slash paths relative to it. */
function listFiles(dir: string, prefix = ''): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? listFiles(path.join(dir, e.name), `${prefix}${e.name}/`) : [`${prefix}${e.name}`],
  );
}

/** Writes dist/sw.js: saves every built file on the phone so the trainer opens with no signal. */
function offlineWorker(): Plugin {
  let outDir = 'dist';
  return {
    name: 'offline-worker',
    apply: 'build',
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      const files = listFiles(outDir)
        .filter((f) => f !== 'sw.js' && !f.endsWith('.map'))
        .sort();
      const hash = createHash('sha256');
      for (const f of files) hash.update(f).update(readFileSync(path.join(outDir, f)));
      writeFileSync(path.join(outDir, 'sw.js'), serviceWorkerSource(files, hash.digest('hex').slice(0, 12)));
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), phoneQr(), offlineWorker()],
  server: { host: '0.0.0.0', port: PORT, strictPort: true },
  preview: { host: '0.0.0.0', port: PORT, strictPort: true },
});
