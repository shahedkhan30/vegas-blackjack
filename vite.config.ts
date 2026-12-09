import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import os from 'node:os';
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

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), phoneQr()],
  server: { host: '0.0.0.0', port: PORT, strictPort: true },
  preview: { host: '0.0.0.0', port: PORT, strictPort: true },
});
