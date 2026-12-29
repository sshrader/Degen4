'use strict';
// The test. Four beats play, then they stop, and you keep the beat going with twelve taps. People always wander a little:
// a few dozen milliseconds, more on some taps than others. A simple script lands every tap exactly, or scatters them evenly.
// It is a game with a real idea behind it, not security, and a determined script can pass. The site says so.
const crypto = require('crypto');
const TAPS = 12, TTL = 180000;
function check(gaps, beat) {
  if (!Array.isArray(gaps) || gaps.length !== TAPS - 1 || !gaps.every((g) => Number.isFinite(g) && g > 0 && g < 6000)) return { error: 'Twelve taps are needed. Try again.' };
  const m = gaps.reduce((a, b) => a + b, 0) / gaps.length, off = gaps.reduce((a, g) => a + Math.abs(g - m), 0) / gaps.length, kinds = new Set(gaps.map((g) => Math.round(g))).size;
  const r = { off: Math.round(off), drift: Math.round(m - beat) };
  if (off < 2.5 || kinds < 5) return { ...r, pass: false, why: 'perfect' };
  if (Math.abs(m - beat) > beat * 0.4) return { ...r, pass: false, why: 'lost' };
  if (off > beat * 0.24) return { ...r, pass: false, why: 'random' };
  return { ...r, pass: true };
}
function makeTests() {
  const live = new Map();
  return {
    start(now = Date.now()) { for (const [k, v] of live) if (now - v.at > TTL) live.delete(k); if (live.size > 20000) return null; const id = crypto.randomBytes(12).toString('hex'), beat = 500 + crypto.randomInt(0, 21) * 10; live.set(id, { beat, at: now }); return { id, beat, taps: TAPS }; },
    finish(id, gaps, now = Date.now()) {
      const t = live.get(String(id || '')); live.delete(String(id || '')); if (!t || now - t.at > TTL) return { error: 'That test ran out. Start it again.' };
      const r = check(gaps, t.beat); if (!r.error && now - t.at < gaps.reduce((a, b) => a + b, 0)) return { off: r.off, pass: false, why: 'early' }; // finished before it could have been tapped
      return r;
    },
  };
}
module.exports = { check, makeTests, TAPS };
