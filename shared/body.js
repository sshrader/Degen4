'use strict';
// The body, shared by the server, the page and the tests. What it looks like depends only on what it has eaten, and in what order.
const FT = 0.5;                 // one foot of pool, in scene units
const POOL = { deep: 12, w: 13, l: 15 };
// How far down from the edge the top of it is, by weight. Weight is what it has been fed (see server/pool.js).
const DEPTHS = [[0, 10.5], [1, 10], [4, 9], [10, 8], [25, 7], [60, 6], [120, 5], [250, 3], [600, 0]];
function feet(w) {
  for (let i = 1; i < DEPTHS.length; i++) { const [a, fa] = DEPTHS[i - 1], [b, fb] = DEPTHS[i]; if (w < b) { const k = (Math.log1p(w) - Math.log1p(a)) / (Math.log1p(b) - Math.log1p(a)); return fa + (fb - fa) * Math.max(0, k); } }
  return 0;
}
// Half-width and height of the body at a depth.
const size = (ft) => { const h = (POOL.deep - ft) * FT; return { h, r: Math.min(5.6, 0.42 + h * 0.78) }; };

function seeded(str) {
  let h = 2166136261; for (const ch of String(str)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  return () => { h |= 0; h = (h + 0x6d2b79f5) | 0; let t = Math.imul(h ^ (h >>> 15), 1 | h); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/* ---------- the genome ---------- */
// It starts as the hash of GENESIS. Each coin fed changes it to sha256(genome + address). So the genome could only have come
// from these coins in this order, and anybody can work it out again from the list.
const GENESIS = 'the deep end, summer 1986';
// Every digest nudges the ten traits a little, so each coin changes the shape, and early coins change it most.
const TRAITS = 10;
const START = [0.35, 0.4, 0.5, 0.3, 0.6, 0.5, 0.45, 0.5, 0.4, 0.5];
function nudge(traits, bytes, i) {
  const by = 0.42 / Math.pow(i + 1, 0.45);
  return traits.map((t, k) => { let v = t + ((bytes[k] - 127.5) / 127.5) * by; if (v < 0) v = -v; if (v > 1) v = 2 - v; return Math.max(0, Math.min(1, v)); });
}
// The skin moves as a sum of waves, worked out the same way here and on the graphics card, so eyes can sit exactly on it.
function waves(traits) {
  const rng = seeded(traits.map((t) => t.toFixed(3)).join()), out = [];
  for (let i = 0; i < 7; i++) { const f = 1.3 + i * (0.55 + traits[1] * 0.6), a = rng() * 6.283, z = rng() * 2 - 1, s = Math.sqrt(1 - z * z); out.push({ x: Math.cos(a) * s * f, y: z * f, z: Math.sin(a) * s * f, p: rng() * 6.283, w: 0.16 + rng() * 0.3 + traits[2] * 0.2, a: (0.09 + traits[0] * 0.1) / (1 + i * 0.42) }); }
  return out;
}
function swell(ws, x, y, z, t) { let d = 0; for (const w of ws) d += w.a * Math.sin(x * w.x + y * w.y + z * w.z + w.p + t * w.w); return d; }

/* ---------- where eyes grow ---------- */
// Eye 0, the first, looks up at the edge. The rest spread evenly over the top and sides, and never move once grown.
function eyeDir(n) {
  if (n === 0) return [0, 0.62, 0.7846];
  const u = (0.5 + n * 0.7548776662466927) % 1, v = (0.5 + n * 0.5698402909980532) % 1, y = -0.12 + u * 1.04, s = Math.sqrt(Math.max(0, 1 - y * y)), a = v * 6.283185307;
  const d = [Math.cos(a) * s, y, Math.sin(a) * s], k = d[1] * 0.62 + d[2] * 0.7846;
  if (k > 0.9) { d[0] += d[0] < 0 ? -0.42 : 0.42; const m = Math.hypot(...d); return d.map((c) => c / m); } // room for the first eye
  return d;
}
module.exports = { FT, POOL, DEPTHS, feet, size, seeded, GENESIS, TRAITS, START, nudge, waves, swell, eyeDir };
