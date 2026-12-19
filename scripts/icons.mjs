// Desenha os ícones do Dogy em apps/client/public/icons. Uso: node scripts/icons.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { crc32, deflateSync } from 'node:zlib';

const out = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../apps/client/public/icons');
const BACKGROUND = { radius: 116, color: '#0f766e' };
// elipses numa área de 512: centro, raios, inclinação em graus e cor
const SHAPES = [
  { cx: 256, cy: 262, rx: 128, ry: 136, color: '#ffffff' },
  { cx: 126, cy: 250, rx: 50, ry: 112, turn: 16, color: '#8fded4' },
  { cx: 386, cy: 250, rx: 50, ry: 112, turn: -16, color: '#8fded4' },
  { cx: 256, cy: 338, rx: 78, ry: 58, color: '#d9f3ef' },
  { cx: 206, cy: 238, rx: 18, ry: 21, color: '#0b3b37' },
  { cx: 306, cy: 238, rx: 18, ry: 21, color: '#0b3b37' },
  { cx: 256, cy: 312, rx: 34, ry: 23, color: '#0b3b37' },
];

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

function colorAt(x, y) {
  const r = BACKGROUND.radius;
  const dx = Math.max(r - x, x - (512 - r), 0);
  const dy = Math.max(r - y, y - (512 - r), 0);
  if (dx * dx + dy * dy > r * r) return null;
  let color = BACKGROUND.color;
  for (const { cx, cy, rx, ry, turn = 0, color: fill } of SHAPES) {
    const a = (-turn * Math.PI) / 180;
    const u = (x - cx) * Math.cos(a) - (y - cy) * Math.sin(a);
    const v = (x - cx) * Math.sin(a) + (y - cy) * Math.cos(a);
    if ((u / rx) ** 2 + (v / ry) ** 2 <= 1) color = fill;
  }
  return rgb(color);
}

function png(size) {
  const samples = size < 64 ? 12 : 4;
  const rows = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const sum = [0, 0, 0];
      let hits = 0;
      for (let i = 0; i < samples * samples; i++) {
        const sx = x + ((i % samples) + 0.5) / samples;
        const sy = y + (Math.floor(i / samples) + 0.5) / samples;
        const color = colorAt((sx * 512) / size, (sy * 512) / size);
        if (!color) continue;
        hits++;
        color.forEach((value, channel) => (sum[channel] += value));
      }
      const at = y * (size * 4 + 1) + 1 + x * 4;
      sum.forEach((value, channel) => (rows[at + channel] = hits ? Math.round(value / hits) : 0));
      rows[at + 3] = Math.round((255 * hits) / (samples * samples));
    }
  }
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const head = Buffer.alloc(4);
    const tail = Buffer.alloc(4);
    head.writeUInt32BE(data.length);
    tail.writeUInt32BE(crc32(body));
    return Buffer.concat([head, body, tail]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header.set([8, 6, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(rows, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

for (const [name, size] of [
  ['favicon-16x16', 16],
  ['favicon-32x32', 32],
  ['app-icon-192x192', 192],
  ['app-icon-512x512', 512],
]) {
  fs.writeFileSync(path.join(out, `${name}.png`), png(size));
}
