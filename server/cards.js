'use strict';
// Link previews (1200 x 630), drawn in plain JS over a render of the city, with letters from assets/atlas.json.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { encodePng } = require('./png');

const ASSETS = path.join(__dirname, '..', 'assets'), RAW = JSON.parse(fs.readFileSync(path.join(ASSETS, 'atlas.json'), 'utf8')), FONT = {};
for (const k of Object.keys(RAW)) FONT[k] = Object.assign({}, RAW[k], { a: zlib.gunzipSync(Buffer.from(RAW[k].data, 'base64')) });
const W = 1200, H = 630, SIGN = [246, 247, 241], GREEN = [11, 107, 80], WARM = [255, 180, 87], COLD = [169, 210, 255], PALE = [195, 206, 208];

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
// 8-bit RGB, RGBA or palette PNGs without interlacing, which is what the building page makes. Anything else is left off the card.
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

const mid = (px, font, s, cx, y, k, col) => draw(px, font, s, cx - measure(font, s, k) / 2, y, k, col);
// A rounded plate with a border inside its edge.
function plate(px, x0, y0, w, h, r, col, rim) {
  const d = (x, y, i) => { const cx = Math.abs(x - x0 - w / 2) - (w / 2 - i - (r - i)), cy = Math.abs(y - y0 - h / 2) - (h / 2 - i - (r - i)); return Math.hypot(Math.max(cx, 0), Math.max(cy, 0)) + Math.min(Math.max(cx, cy), 0) - (r - i); };
  for (let y = Math.max(0, y0 - 24); y < Math.min(H, y0 + h + 24); y++) for (let x = Math.max(0, x0 - 24); x < Math.min(W, x0 + w + 24); x++) { const o = (y * W + x) * 3, e = d(x, y, 0), a = 1 - step(-0.7, 0.7, e); if (a < 1) { const s = 1 - 0.5 * (1 - step(0, 24, e)); for (let q = 0; q < 3; q++) px[o + q] *= s; } if (a <= 0) continue; const g = 1.12 - 0.24 * ((x - x0) / w * 0.5 + (y - y0) / h * 0.5), b = step(-0.7, 0.7, d(x, y, 12)) < 0.5 && d(x, y, 20) > 0 ? 1 : 0, c = b ? rim : col.map((v) => v * g); for (let q = 0; q < 3; q++) px[o + q] = Math.min(255, px[o + q] * (1 - a) + c[q] * a); }
}
const foot = (px, host) => { draw(px, 'bold', 'THE LAST HUMANS', 50, 552, 0.8, SIGN); draw(px, 'bold', host, 50 + measure('bold', 'THE LAST HUMANS', 0.8) + 24, 552, 0.8, PALE); };
const num = (n) => Number(n).toLocaleString('en-US');

function signCard({ host, pop }) {
  const px = base('card-city', () => 0.28), n = num(pop); plate(px, 170, 40, 860, 480, 44, GREEN, SIGN);
  mid(px, 'bold', 'WELCOME TO', 600, 74, 1.25, SIGN); mid(px, 'black', 'THE INTERNET', 600, 118, 1.0, SIGN); mid(px, 'bold', 'POPULATION', 600, 246, 1.25, SIGN); mid(px, 'huge', n, 600, 268, fitK('huge', n, 700, 0.74), SIGN); foot(px, host); return encodePng(px, W, H);
}
function humanCard({ host, n, off }) {
  const px = base('card-city', () => 0.28), t = '#' + num(n); plate(px, 170, 40, 860, 480, 44, GREEN, SIGN); mid(px, 'black', 'HUMAN', 600, 74, 1.0, SIGN); mid(px, 'huge', t, 600, 152, fitK('huge', t, 720, 0.86), SIGN); mid(px, 'bold', off + ' milliseconds off. A bot would be zero.', 600, 432, 0.98, SIGN); foot(px, host); return encodePng(px, W, H);
}
function scoreCard({ host, symbol, name, score, line, logo }) {
  const px = base('card-city', (x) => 0.5 + 0.34 * (1 - step(250, 900, x))); let img = null; try { img = logo ? decode(logo) : null; } catch (e) { img = null; } const col = score === null ? SIGN : score >= 60 ? WARM : score < 40 ? COLD : SIGN, t = '$' + symbol, L = img ? 700 : 1080;
  if (img) { const s = 330, x0 = 806, y0 = 100; for (let y = -12; y < s + 12; y++) for (let x = -12; x < s + 12; x++) { const o = ((y0 + y) * W + x0 + x) * 3, inn = x >= 0 && y >= 0 && x < s && y < s; let c = [10, 13, 16]; if (inn) { const v = img.at(Math.min(img.w - 1, Math.floor(x / s * img.w)), Math.min(img.h - 1, Math.floor(y / s * img.h))); c = mix([10, 13, 16], [v[0], v[1], v[2]], v[3]); } for (let q = 0; q < 3; q++) px[o + q] = c[q]; } }
  draw(px, 'black', t, 46, 52, fitK('black', t, L, 1.0), SIGN); if (name) draw(px, 'bold', name.slice(0, 32), 50, 178, fitK('bold', name.slice(0, 32), L, 0.95), PALE);
  if (score === null) draw(px, 'black', 'COUNTING', 46, 280, fitK('black', 'COUNTING', L, 1.25), col); else { const n = score + '%', k = fitK('huge', n, L * 0.62, 0.8); const x = draw(px, 'huge', n, 38, 208, k, col); const q = fitK('black', 'HUMAN', (img ? 780 : 1140) - x - 22, 0.86); draw(px, 'black', 'HUMAN', x + 22, 208 + 300 * k * 0.92 - 110 * q, q, col); }
  draw(px, 'bold', line, 50, 474, fitK('bold', line, L, 1), SIGN); foot(px, host); return encodePng(px, W, H);
}
module.exports = { signCard, scoreCard, humanCard };
