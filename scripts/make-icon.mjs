// Draws the 1024×1024 app icon (PNG) without any graphics library:
// a warm brown rounded square with axes, a rising power curve and a dashed target line.
import { deflateSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';

const N = 1024, SS = 3;
const px = new Uint8Array(N * N * 4);
const inRound = (x, y, x0, y0, x1, y1, r) => {
  if (x < x0 || x > x1 || y < y0 || y > y1) return false;
  const cx = Math.min(Math.max(x, x0 + r), x1 - r), cy = Math.min(Math.max(y, y0 + r), y1 - r);
  return (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
};
const distSeg = (x, y, a, b, c, d) => {
  const dx = c - a, dy = d - b;
  const t = Math.max(0, Math.min(1, ((x - a) * dx + (y - b) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(x - (a + t * dx), y - (b + t * dy));
};
const axes = [[250, 250, 250, 774], [250, 774, 790, 774]];
// Power curve: a logistic rising from the bottom left to near the top
const curve = [];
for (let i = 0; i <= 80; i++) {
  const t = i / 80;
  const x = 280 + t * 500;
  const y = 760 - 470 / (1 + Math.exp(-(t - 0.38) * 9));
  curve.push([x, y]);
}
const segs = curve.slice(1).map((p, i) => [...curve[i], ...p]);
// Target line (dashed) at 80 % of the height range
const ty = 760 - 470 * 0.8;
const dashes = [];
for (let x = 262; x < 790; x += 64) dashes.push([x, ty, Math.min(x + 36, 790), ty]);
for (let y = 0; y < N; y++) {
  for (let x = 0; x < N; x++) {
    let bg = 0, white = 0, peach = 0;
    for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
      const X = x + (sx + 0.5) / SS, Y = y + (sy + 0.5) / SS;
      if (!inRound(X, Y, 100, 100, 924, 924, 190)) continue;
      bg++;
      if (segs.some((s) => distSeg(X, Y, ...s) <= 30)) peach++;
      else if (axes.some((s) => distSeg(X, Y, ...s) <= 24) || dashes.some((s) => distSeg(X, Y, ...s) <= 13)) white++;
    }
    const k = SS * SS, a = bg / k;
    const fw = bg ? white / bg : 0, fp = bg ? peach / bg : 0;
    const t = y / N;
    const r0 = 140 + (96 - 140) * t, g0 = 72 + (44 - 72) * t, b0 = 34 + (18 - 34) * t;
    const i = (y * N + x) * 4;
    px[i] = Math.round(r0 * (1 - fw - fp) + 255 * fw + 255 * fp);
    px[i + 1] = Math.round(g0 * (1 - fw - fp) + 255 * fw + 210 * fp);
    px[i + 2] = Math.round(b0 * (1 - fw - fp) + 255 * fw + 176 * fp);
    px[i + 3] = Math.round(a * 255);
  }
}
const crc = (buf) => { let c, tb = []; for (let n = 0; n < 256; n++) { c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; tb[n] = c >>> 0; } let r = 0xffffffff; for (const b of buf) r = tb[(r ^ b) & 0xff] ^ (r >>> 8); return (r ^ 0xffffffff) >>> 0; };
const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
const raw = Buffer.alloc(N * (N * 4 + 1));
for (let y = 0; y < N; y++) { raw[y * (N * 4 + 1)] = 0; Buffer.from(px.buffer, y * N * 4, N * 4).copy(raw, y * (N * 4 + 1) + 1); }
const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(N, 0); ihdr.writeUInt32BE(N, 4); ihdr[8] = 8; ihdr[9] = 6;
writeFileSync(process.argv[2] ?? 'icon.png', Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
