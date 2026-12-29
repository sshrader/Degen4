'use strict';
// The thing in the pool. One creature, shared by everybody. Every coin fed to it is an eye.
//
// An eye is wide awake when its coin trades and drifts off over SLEEP_HOURS of quiet. An eye that is asleep is not dead, and
// nothing happens to its coin. A trade wakes it, and so does holding a flashlight on it: three minutes alone, less together.
//
// Pure simulation: no network, no clock of its own. index.js feeds it time, trades and people.
const crypto = require('crypto');
const body = require('../shared/body');

const TRADE_WAKES = 16, LIGHT_PER_SEC = 0.012, CROWD = 5;
const LIGHT_ALONE = 180000, LIGHT_FADES = 300000, WOKEN_AT = 45;
const HERE_FOR = 14000, HOUR = 3600000;
const ITEMS = ['quarter', 'popsicle', 'sock', 'cassette', 'baseball', 'flip-flop']; // things people may throw in
const sha = (v) => crypto.createHash('sha256').update(v).digest();

function genome(mints) {
  let g = sha(body.GENESIS), traits = body.START.slice();
  mints.forEach((m, i) => { g = sha(g.toString('hex') + m); traits = body.nudge(traits, g, i); });
  return { genome: g.toString('hex'), traits: traits.map((t) => +t.toFixed(4)) };
}

function makePool({ saved, coins, stat, hours, rand, onEvent, onSpeak }) {
  const R = rand || Math.random, fade = () => 100 / ((hours && hours()) || 24) / HOUR;
  const S = Object.assign({ eyes: {}, log: [], seq: 0, stomach: {}, deepest: 0, fedAt: 0 }, saved || {});
  const here = new Map(), done = new Map(); // vid -> { id, d, m, ip, at }, and once-in-a-while limits
  let last = 0, ids = 0, speakAt = 0, shape = { key: '', v: null };

  const list = () => coins(), byMint = (m) => list().find((r) => r.mint === m) || null;
  function say(k, extra) { const e = Object.assign({ id: ++S.seq, k, t: last || Date.now() }, extra); S.log.push(e); if (S.log.length > 80) S.log = S.log.slice(-80); if (onEvent) onEvent(e); return e; }
  const tag = (r) => ({ n: r.n, mint: r.mint, s: r.symbol });
  const once = (key, ms) => { const t = done.get(key); if (t !== undefined && last - t < ms) return false; done.set(key, last); if (done.size > 20000) for (const [k, v] of done) if (last - v > HOUR) done.delete(k); return true; };

  /* ---------- eyes ---------- */
  function eye(mint) { return S.eyes[mint] || (S.eyes[mint] = { p: 100, t: last, asleep: 0, lit: 0, heard: 0, who: {}, naps: 0 }); }
  function awake(mint, now) { const x = S.eyes[mint]; if (!x) return 100; return x.asleep ? 0 : Math.max(0, x.p - (now - x.t) * fade()); }
  function rouse(mint, by) { const x = eye(mint); x.p = Math.min(100, awake(mint, last) + by); x.t = last; }
  function wake(r, p, how) { const x = eye(r.mint); if (!x.asleep) return; Object.assign(x, { asleep: 0, lit: 0, p, t: last }); say('woke', { ...tag(r), how }); }
  function sync() { const m = new Set(list().map((r) => r.mint)); for (const k of Object.keys(S.eyes)) if (!m.has(k)) delete S.eyes[k]; list().forEach((r) => eye(r.mint)); shape.key = ''; }

  // Trades arrive late and in batches, so each counts as if it had been felt when it happened. One wallet counts once per ten
  // minutes, and size does not matter: a small sell wakes an eye as well as a large buy.
  function trades(mint, all) {
    const r = byMint(mint); if (!r) return [];
    const x = eye(mint), from = x.heard || 0, out = [];
    for (const t of all.slice().sort((a, b) => a.at - b.at)) {
      if (t.at <= from) continue;
      x.heard = Math.max(x.heard, t.at); out.push(t);
      const w = t.wallet || t.sig; if (x.who[w] && t.at - x.who[w] < 600000) continue;
      x.who[w] = t.at;
      if (x.asleep) { if (t.at > x.asleep) wake(r, 60, 'trade'); } else rouse(mint, Math.max(0, TRADE_WAKES - Math.max(0, last - t.at) * fade()));
    }
    for (const k of Object.keys(x.who)) if (last - x.who[k] > 600000) delete x.who[k];
    return out;
  }

  /* ---------- how big it is ---------- */
  // Each coin weighs 1, up to 2 more as its curve fills, and 4 more once it graduates. The first eye (the site's own coin)
  // counts five times over. The mark on the wall never goes back down.
  function weight() {
    let w = 0; for (const r of list()) { const s = (stat && stat(r.mint)) || {}, c = s.graduated ? 6 : (s.curve || 0) / 50; w += (1 + c) * (r.founder ? 5 : 1); }
    return w;
  }
  function depth() { const w = weight(); if (w > S.deepest) S.deepest = w; return { weight: +w.toFixed(1), feet: +body.feet(S.deepest).toFixed(2) }; }
  function form() { // the body as made by the coins, in the order they were eaten
    const l = list().slice().sort((a, b) => (a.at || 0) - (b.at || 0) || a.n - b.n), key = l.map((r) => r.mint).join(); if (shape.key !== key || !shape.v) shape = { key, v: genome(l.map((r) => r.mint)) };
    return shape.v;
  }

  /* ---------- people ---------- */
  const num = (v) => (Number.isFinite(+v) ? Math.max(-1, Math.min(1, +v)) : 0);
  function shine(vid, d, mint, ip) {
    let v = here.get(vid);
    if (!v) { let same = 0; for (const x of here.values()) if (x.ip === ip) same++; if (same >= 6 || here.size >= 8000) return null; v = { id: ++ids }; here.set(vid, v); }
    v.d = Array.isArray(d) && d.length === 3 ? d.map((c) => +num(c).toFixed(2)) : null; v.m = v.d && typeof mint === 'string' && S.eyes[mint] ? mint : null; v.ip = ip; v.at = last || Date.now();
    return v.id;
  }
  const lights = () => { const n = {}; for (const v of here.values()) if (v.m) n[v.m] = (n[v.m] || 0) + 1; return n; };
  function toss(item, d) { if (!ITEMS.includes(item)) return { error: 'Not that.' }; S.stomach[item] = (S.stomach[item] || 0) + 1; say('threw', { item, d: Array.isArray(d) ? d.slice(0, 3).map(num) : null, c: S.stomach[item] }); return { ok: true, count: S.stomach[item] }; }

  /* ---------- time ---------- */
  function tick(now) {
    const dt = last ? Math.min(5000, Math.max(0, now - last)) : 0; last = now;
    for (const [k, v] of here) if (now - v.at > HERE_FOR) here.delete(k);
    const lit = lights();
    for (const r of list()) {
      const x = eye(r.mint), n = lit[r.mint] || 0; if (r.founder) continue;
      if (x.asleep) { x.lit = Math.max(0, n ? x.lit + Math.pow(Math.min(n, 30), 1.4) * dt / LIGHT_ALONE * 100 : x.lit - dt / LIGHT_FADES * 100); if (x.lit >= 100) wake(r, WOKEN_AT, 'light'); }
      else if (n) rouse(r.mint, Math.min(CROWD, n) * LIGHT_PER_SEC * dt / 1000);
      else if (awake(r.mint, now) <= 0) { Object.assign(x, { asleep: now, lit: 0, p: 0, t: now, who: {} }); x.naps++; say('slept', tag(r)); }
    }
    if (onSpeak && here.size && now >= speakAt) { if (speakAt) onSpeak(); speakAt = now + 50000 + R() * 80000; }
  }
  const quiet = (ms) => { speakAt = last + ms; };

  /* ---------- how it feels ---------- */
  function mood(now) {
    const l = list(), up = l.filter((r) => r.founder || awake(r.mint, now) > 0).length, stirred = l.filter((r) => now - (eye(r.mint).heard || 0) < 300000).length;
    if (S.fedAt && now - S.fedAt < 600000) return 'fed'; if (l.length && !up) return 'asleep'; if (stirred > Math.max(2, l.length * 0.5)) return 'restless'; if (!S.fedAt || now - S.fedAt > 6 * HOUR) return 'hungry'; return here.size > 1 ? 'watching' : 'still';
  }
  function state(r, now) {
    const x = S.eyes[r.mint] || {}, p = r.founder ? 100 : awake(r.mint, now);
    return { p: Math.round(p * 10) / 10, asleep: r.founder ? 0 : x.asleep || 0, lit: Math.round(x.lit || 0), naps: x.naps || 0, sleepsAt: r.founder || x.asleep ? null : Math.round(now + p / fade()), heard: x.heard || null, beams: lights()[r.mint] || 0 };
  }
  const beams = () => [...here.values()].filter((v) => v.d).slice(-24).map((v) => [v.id, ...v.d]);
  function pulse(now) { const p = {}; list().forEach((r) => { if (r.founder) return; const x = S.eyes[r.mint]; p[r.n] = x && x.asleep ? -1 - Math.round(x.lit) : Math.round(awake(r.mint, now)); }); return { t: now, p, mood: mood(now), feet: depth().feet, people: here.size }; }
  return { S, tick, sync, trades, shine, toss, gone: (v) => here.delete(v), once, say, awake, state, pulse, beams, mood, depth, form, here, quiet, fed: (r) => { S.fedAt = last || Date.now(); quiet(9000); return say('fed', { ...tag(r), name: r.name, img: r.img || '' }); } };
}
module.exports = { makePool, genome, ITEMS };
