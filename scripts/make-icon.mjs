// Generates public/apple-touch-icon.png (180x180) with no dependencies: felt square, gold ring, ivory card.
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const N = 180;
const px = Buffer.alloc(N * N * 4);
const set = (x, y, [r, g, b]) => { const i = (y * N + x) * 4; px[i] = r; px[i + 1] = g; px[i + 2] = b; px[i + 3] = 255; };
const FELT = [11, 59, 43], DARK = [5, 26, 19], GOLD = [201, 164, 76], IVORY = [250, 248, 242], RED = [185, 28, 28];
for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
  const d = Math.hypot(x - 90, y - 80) / 120;
  const t = Math.min(1, d);
  set(x, y, FELT.map((v, k) => Math.round(v * (1 - t) + DARK[k] * t)));
  const ring = Math.max(Math.abs(x - 90), Math.abs(y - 90));
  if (ring >= 74 && ring <= 78) set(x, y, GOLD);
  // card
  if (x >= 58 && x <= 122 && y >= 42 && y <= 134) set(x, y, IVORY);
  // diamond suit in the card
  if (Math.abs(x - 90) / 22 + Math.abs(y - 88) / 30 <= 1) set(x, y, RED);
}
const raw = Buffer.alloc((N * 4 + 1) * N);
for (let y = 0; y < N; y++) { raw[y * (N * 4 + 1)] = 0; px.copy(raw, y * (N * 4 + 1) + 1, y * N * 4, (y + 1) * N * 4); }
const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (buf) => { let c = 0xffffffff; for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(N, 0); ihdr.writeUInt32BE(N, 4); ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
writeFileSync(new URL('../public/apple-touch-icon.png', import.meta.url), png);
console.log('wrote public/apple-touch-icon.png', png.length, 'bytes');
