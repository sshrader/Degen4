'use strict';
// The street plan, shared by the server, the page and the tests. Metres. North is -z. The first tower stands in the middle
// and the avenue runs south from it to the sign at the edge of town.
const S = 40, HALF = 8, FLOOR = 3.1, REACH = 9; // block size, half a tower, floor height, blocks each way
const open = (x, z) => x === 0 && z > 0; // the avenue
const PLOTS = (() => {
  const out = []; for (let x = -REACH; x <= REACH; x++) for (let z = -REACH; z <= REACH; z++) if (!open(x, z)) out.push([x, z]);
  // nearest first, and towers that face the avenue before the ones behind
  const d = ([x, z]) => Math.hypot(x * 1.15, z - 0.9) + (z > 3 ? (z - 3) * 1.5 : 0) + (x === 0 && z === 0 ? -99 : 0);
  return out.sort((a, b) => d(a) - d(b) || a[0] - b[0] || a[1] - b[1]);
})();
const plot = (n) => { const p = PLOTS[n]; if (p) return { x: p[0] * S, z: p[1] * S }; const k = n - PLOTS.length, a = k * 2.39996; return { x: Math.cos(a) * (REACH + 2) * S, z: Math.sin(a) * (REACH + 2) * S }; };
const LIMIT = (REACH + 0.5) * S, SIGN = { x: -11, z: 118 };
// Floors: a new coin gets eight, a full curve thirty, graduation ten more.
const floors = (curve, graduated, founder) => Math.round((graduated ? 40 : 8 + Math.max(0, Math.min(100, curve || 0)) * 0.22) + (founder ? 8 : 0));
const PER_FLOOR = 28; // windows: seven on each side

function seeded(str) {
  let h = 2166136261; for (const ch of String(str)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  return () => { h |= 0; h = (h + 0x6d2b79f5) | 0; let t = Math.imul(h ^ (h >>> 15), 1 | h); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
// The bots. Files of five, round and round a block, at exactly the same pace, forever. Everybody's page works out the same
// crowd from the time, so nothing about them is sent.
const FILE = 5, PACE = 1.25, RUN = 13.2, LOOP = RUN * 8;
const BLOCKS = PLOTS.slice(0, 40);
function bot(i, t) {
  const f = Math.floor(i / FILE), b = BLOCKS[(f * 7) % BLOCKS.length], dir = f % 2 ? 1 : -1, r = RUN + (f % 3) * 1.3, len = r * 8;
  let s = (((f * 37.7 - (i % FILE) * 1.7 + dir * 0 + t * PACE) % len) + len) % len; const side = Math.floor(s / (r * 2)), k = s - side * r * 2 - r;
  let x, z, a; if (side === 0) { x = k; z = -r; a = Math.PI / 2; } else if (side === 1) { x = r; z = k; a = 0; } else if (side === 2) { x = -k; z = r; a = -Math.PI / 2; } else { x = -r; z = -k; a = Math.PI; }
  if (dir < 0) { x = -x; a = -a; } // the other way round
  return { x: b[0] * S + x, z: b[1] * S + z, a };
}
module.exports = { S, HALF, FLOOR, REACH, PLOTS, plot, LIMIT, SIGN, floors, PER_FLOOR, seeded, bot, FILE, PACE };
