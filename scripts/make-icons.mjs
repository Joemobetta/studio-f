/* Studio F: draws the app icons with a tiny PNG encoder (no dependencies).
   Run: npm run icons */

import zlib from 'node:zlib';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'icons');
fs.mkdirSync(outDir, { recursive: true });

/* ---------- PNG encoder ---------- */

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buffer) {
  let c = 0xffffffff;
  for (let i = 0; i < buffer.length; i++) c = CRC_TABLE[(c ^ buffer[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const typeBuffer = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuffer, data])), 0);
  return Buffer.concat([length, typeBuffer, data, crc]);
}

function encodePng(width, height, rgba) {
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;  // bit depth
  ihdr[9] = 6;  // colour type: RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0))
  ]);
}

/* ---------- Logo drawing ---------- */

const hex = (value) => [parseInt(value.slice(1, 3), 16), parseInt(value.slice(3, 5), 16), parseInt(value.slice(5, 7), 16)];
const TOP = hex('#ff5a1f');
const BOTTOM = hex('#ff5a1f');
const INK = hex('#121319');

/* Shapes in a 64 x 64 logo space, same as icons/icon.svg. x/y are centres. */
const BLOCKS = [
  { x: 21, y: 32, hw: 5, hh: 18, r: 2.5, a: 1 },     // F stem
  { x: 32, y: 19, hw: 16, hh: 5, r: 2.5, a: 1 },     // F top bar
  { x: 27, y: 36, hw: 11, hh: 5, r: 2.5, a: 1 },     // F middle bar
  { x: 41.5, y: 47, hw: 2.5, hh: 3, r: 1.4, a: 1 },  // step 1
  { x: 48.5, y: 47, hw: 2.5, hh: 3, r: 1.4, a: 0.62 },
  { x: 55.5, y: 47, hw: 2.5, hh: 3, r: 1.4, a: 0.34 }
];

function sdfRoundRect(px, py, cx, cy, hw, hh, r) {
  const qx = Math.abs(px - cx) - (hw - r);
  const qy = Math.abs(py - cy) - (hh - r);
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
}

function renderIcon(size, { bleed = false, contentScale = 1 } = {}) {
  const S = size >= 512 ? 3 : 4;
  const N = size * S;
  const sum = new Float64Array(size * size * 4); // r, g, b totals, alpha count

  for (let sy = 0; sy < N; sy++) {
    for (let sx = 0; sx < N; sx++) {
      const ax = (sx + 0.5) / N;
      const ay = (sy + 0.5) / N;
      if (!bleed && sdfRoundRect(ax, ay, 0.5, 0.5, 0.5, 0.5, 0.235) > 0) continue;

      const t = Math.min(1, Math.max(0, (ax + ay) / 2));
      let r = TOP[0] + (BOTTOM[0] - TOP[0]) * t;
      let g = TOP[1] + (BOTTOM[1] - TOP[1]) * t;
      let b = TOP[2] + (BOTTOM[2] - TOP[2]) * t;

      const cx = ((ax - 0.5) / contentScale + 0.5) * 64;
      const cy = ((ay - 0.5) / contentScale + 0.5) * 64;
      for (const block of BLOCKS) {
        if (sdfRoundRect(cx, cy, block.x, block.y, block.hw, block.hh, block.r) <= 0) {
          r = r * (1 - block.a) + INK[0] * block.a;
          g = g * (1 - block.a) + INK[1] * block.a;
          b = b * (1 - block.a) + INK[2] * block.a;
        }
      }

      const px = Math.min(size - 1, Math.floor(sx / S));
      const py = Math.min(size - 1, Math.floor(sy / S));
      const idx = (py * size + px) * 4;
      sum[idx] += r;
      sum[idx + 1] += g;
      sum[idx + 2] += b;
      sum[idx + 3] += 1;
    }
  }

  const rgba = Buffer.alloc(size * size * 4);
  const perPixel = S * S;
  for (let i = 0; i < size * size; i++) {
    const covered = sum[i * 4 + 3];
    if (!covered) continue;
    rgba[i * 4] = Math.round(sum[i * 4] / covered);
    rgba[i * 4 + 1] = Math.round(sum[i * 4 + 1] / covered);
    rgba[i * 4 + 2] = Math.round(sum[i * 4 + 2] / covered);
    rgba[i * 4 + 3] = Math.round((covered / perPixel) * 255);
  }
  return encodePng(size, size, rgba);
}

const targets = [
  ['icon-512.png', 512, { bleed: false, contentScale: 0.82 }],
  ['icon-192.png', 192, { bleed: false, contentScale: 0.82 }],
  ['icon-maskable-512.png', 512, { bleed: true, contentScale: 0.72 }],
  ['apple-touch-icon.png', 180, { bleed: true, contentScale: 0.8 }]
];

for (const [name, size, options] of targets) {
  const png = renderIcon(size, options);
  fs.writeFileSync(path.join(outDir, name), png);
  console.log(`wrote icons/${name} (${size}x${size}, ${png.length} bytes)`);
}
