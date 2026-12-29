'use strict';
// Link previews (1200 x 630), drawn in plain JS over two renders of the creature, with letters from assets/atlas.json.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { encodePng } = require('./png');

const ASSETS = path.join(__dirname, '..', 'assets'), RAW = JSON.parse(fs.readFileSync(path.join(ASSETS, 'atlas.json'), 'utf8')), FONT = {};
for (const k of Object.keys(RAW)) FONT[k] = Object.assign({}, RAW[k], { a: zlib.gunzipSync(Buffer.from(RAW[k].data, 'base64')) });
const W = 1200, H = 630, ENAMEL = [243, 239, 226], GLOW = [255, 227, 166], PALE = [190, 214, 208];

const glyph = (f, ch) => f.glyphs[ch.codePointAt(0)] || f.glyphs[63];
const measure = (font, s, k) => [...s].reduce((w, ch) => w + glyph(FONT[font], ch)[2] * k, 0);
function draw(px, font, s, x, y, k, col, alpha = 1) {
  const f = FONT[font];
  for (const ch of s) {
    const [gx, gw, adv] = glyph(f, ch), w = Math.ceil(gw * k), h = Math.ceil(f.H * k), n = Math.max(1, Math.round(1 / k));
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const X = Math.round(x - f.pad * k) + i, Y = Math.round(y) + j; if (X < 0 || Y < 0 || X >= W || Y >= H) continue;
      let a = 0, c = 0;
      for (let v = 0; v < n; v++) for (let u = 0; u < n; u++) { const sx = gx + Math.floor((i + u / n) / k), sy = Math.floor((j + v / n) / k); if (sx < gx + gw && sy < f.H) a += f.a[sy * f.W + sx]; c++; }
      a = a / c / 255 * alpha; if (a <= 0) continue;
      const o = (Y * W + X) * 3; for (let q = 0; q < 3; q++) px[o + q] = px[o + q] * (1 - a) + col[q] * a;
    }
    x += adv * k;
  }
  return x;
}
// 8-bit RGB, RGBA or palette PNGs without interlacing, which is what the feeding page makes. Anything else is left off the card.
function decode(buf) {
  let p = 8, w = 0, h = 0, type = 0, idat = [], pal = null;
  while (p + 8 <= buf.length) { const n = buf.readUInt32BE(p), t = buf.toString('latin1', p + 4, p + 8), d = buf.subarray(p + 8, p + 8 + n); p += 12 + n; if (t === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); type = d[9]; if (d[8] !== 8 || d[12] || w > 1300 || h > 1300) return null; } else if (t === 'PLTE') pal = d; else if (t === 'IDAT') idat.push(d); else if (t === 'IEND') break; }
  const bpp = { 2: 3, 6: 4, 3: 1, 0: 1 }[type]; if (!bpp || !w || !h) return null;
  const raw = zlib.inflateSync(Buffer.concat(idat), { maxOutputLength: (w * bpp + 1) * h + 64 }), st = w * bpp, out = Buffer.alloc(st * h);
  for (let y = 0; y < h; y++) { const f = raw[y * (st + 1)]; for (let i = 0; i < st; i++) { const v = raw[y * (st + 1) + 1 + i], a = i >= bpp ? out[y * st + i - bpp] : 0, b = y ? out[(y - 1) * st + i] : 0, c = y && i >= bpp ? out[(y - 1) * st + i - bpp] : 0; let r = 0; if (f === 1) r = a; else if (f === 2) r = b; else if (f === 3) r = (a + b) >> 1; else if (f === 4) { const q = a + b - c, pa = Math.abs(q - a), pb = Math.abs(q - b), pc = Math.abs(q - c); r = pa <= pb && pa <= pc ? a : pb <= pc ? b : c; } out[y * st + i] = (v + r) & 255; } }
  return { w, h, at(x, y) { const i = (y * w + x) * bpp; if (type === 6) return [out[i], out[i + 1], out[i + 2], out[i + 3] / 255]; if (type === 2) return [out[i], out[i + 1], out[i + 2], 1]; if (type === 0) return [out[i], out[i], out[i], 1]; const k = out[i] * 3; return pal ? [pal[k], pal[k + 1], pal[k + 2], 1] : [0, 0, 0, 0]; } };
}
const bases = {};
function base(name, shade) { // shade(x) from 0 (untouched) to 1 (black)
  if (!bases[name]) { const im = decode(fs.readFileSync(path.join(ASSETS, name + '.png'))), px = Buffer.alloc(W * H * 3); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const c = im.at(x, y), o = (y * W + x) * 3; px[o] = c[0]; px[o + 1] = c[1]; px[o + 2] = c[2]; } bases[name] = px; }
  const px = Buffer.from(bases[name]); if (shade) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const k = 1 - shade(x, y), o = (y * W + x) * 3; for (let q = 0; q < 3; q++) px[o + q] *= k; }
  return px;
}
const fitK = (font, s, max, want) => Math.min(want, max / Math.max(1, measure(font, s, 1)));
const mix = (a, b, k) => a.map((v, i) => v * (1 - k) + b[i] * k), step = (a, b, x) => { const k = Math.max(0, Math.min(1, (x - a) / (b - a))); return k * k * (3 - 2 * k); };

// One big eye with the coin's picture for an iris.
function eye(px, cx, cy, R, img, shut) {
  for (let y = Math.max(0, cy - R - 40); y < Math.min(H, cy + R + 40); y++) for (let x = Math.max(0, cx - R - 40); x < Math.min(W, cx + R + 40); x++) {
    const dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy), edge = 1 - step(R - 1.5, R + 0.5, d), o = (y * W + x) * 3, from = [px[o], px[o + 1], px[o + 2]], sh = 1 - 0.55 * (1 - step(R - 4, R + 38, d)); let c;
    const r = d / R, nx = dx / R, ny = dy / R, in0 = r / 0.8, lit = Math.max(0, Math.min(1, 0.95 - 0.55 * Math.hypot(nx + 0.25, ny + 0.35)));
    const skin = mix([96, 52, 66], [214, 142, 132], lit).map((v) => v * (0.93 + 0.07 * Math.sin(dx * 0.031 + dy * 0.017) * Math.sin(dy * 0.037 - dx * 0.011)));
    if (r > 0.8) c = skin.map((v) => v * (0.72 + 0.5 * Math.sin(Math.PI * (r - 0.8) / 0.2)));
    else if (shut || Math.abs(ny) > 0.8 * 0.93 * Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(nx) / 0.8, 2.6)))) { c = skin.map((v) => v * 0.92); if (shut) { const l = Math.abs(dy - 26 * (1 - (nx / 0.8) ** 2)); if (l < 5) c = c.map((v) => v * (0.25 + 0.15 * l)); } }
    else {
      c = mix([246, 236, 218], [206, 150, 138], step(0.55, 1.05, in0)); const ir = d / (R * 0.52);
      if (ir < 1) { let p = [70, 104, 108]; if (img) { const u = Math.min(img.w - 1, Math.floor((dx / (R * 1.04) + 0.5) * img.w)), v = Math.min(img.h - 1, Math.floor((dy / (R * 1.04) + 0.5) * img.h)), t = img.at(Math.max(0, u), Math.max(0, v)); p = mix([242, 238, 226], [t[0], t[1], t[2]], t[3]); } c = mix(p, c, step(0.985, 1, ir)); }
      c = c.map((v) => v * (1 - 0.7 * step(0.84, 0.97, ir) * (1 - step(1, 1.1, ir)))); const pu = d / (R * 0.13); c = mix([6, 5, 8], c, step(0.93, 1.03, pu)); const g = Math.hypot(dx + R * 0.17, dy + R * 0.2) / (R * 0.085); c = mix([255, 255, 255], c, step(0.7, 1.05, g)); c = c.map((v) => v * (1 - 0.4 * step(0.15, -0.75, ny)));
    }
    const out = mix(from.map((v) => v * sh), c, edge); for (let q = 0; q < 3; q++) px[o + q] = Math.max(0, Math.min(255, out[q]));
  }
}
const foot = (px, host) => { draw(px, 'bold', 'THE DEEP END', 50, 552, 0.8, ENAMEL); draw(px, 'bold', host, 50 + measure('bold', 'THE DEEP END', 0.8) + 24, 552, 0.8, PALE); };

function siteCard({ host, line }) { const px = base('card-site', (x, y) => 0.72 * step(430, 560, y) * (1 - step(520, 900, x))); draw(px, 'bold', line, 48, 476, 1.05, GLOW); draw(px, 'bold', host, 48, 540, 0.85, ENAMEL); return encodePng(px, W, H); }
function eyeCard({ host, symbol, name, line, asleep, logo }) {
  const px = base('card-plain', (x, y) => 0.62 + 0.2 * (1 - step(200, 700, x))); let img = null; try { img = logo ? decode(logo) : null; } catch (e) { img = null; }
  eye(px, 880, 312, 262, img, asleep); const t = '$' + symbol; draw(px, 'black', t, 46, 150, fitK('black', t, 540, 1.5), ENAMEL); draw(px, 'bold', name.slice(0, 32), 50, 330, fitK('bold', name.slice(0, 32) || ' ', 540, 1.1), ENAMEL); draw(px, 'bold', line, 50, 392, fitK('bold', line, 540, 0.95), GLOW); foot(px, host); return encodePng(px, W, H);
}
function saidCard({ host, text }) {
  const px = base('card-plain', (x) => 0.86 * (1 - step(420, 900, x))), words = ('\u201C' + text + '\u201D').split(' '); let k = 1.15, lines;
  for (;;) { lines = []; let l = ''; for (const w of words) { const n = l ? l + ' ' + w : w; if (measure('said', n, k) > 640 && l) { lines.push(l); l = w; } else l = n; } lines.push(l); if (lines.length * 96 * k <= 390 || k < 0.4) break; k -= 0.06; }
  draw(px, 'bold', 'It said', 50, 44, 0.95, GLOW); lines.forEach((l, i) => draw(px, 'said', l, 46, 100 + i * 96 * k, k, ENAMEL)); foot(px, host); return encodePng(px, W, H);
}
module.exports = { siteCard, eyeCard, saidCard };
