'use strict';
// Who is alive, where they are standing, and where they live. Humans get a number for passing the tap test. The population is
// everybody who passed and has been here in the last day.
//
// Pure simulation: no network, no clock of its own. index.js feeds it time and people.
const crypto = require('crypto');
const { LIMIT, SIGN } = require('../shared/plan');
const HOUR = 3600000, DAY = 24 * HOUR, HERE_FOR = 15000, ROLL_FOR = 60000;
const ECHO_LEN = 45, ECHOES = 14;

function makeCity({ saved, secret, onEvent }) {
  const S = Object.assign({ humans: {}, next: 2, log: [], seq: 0, rolls: [], roll: 0, echoes: [], met: 0 }, saved || {}); // number 1 is taken: see the log
  const here = new Map(), done = new Map(); let last = 0, ids = 0, answered = new Set(), rolling = 0;
  const key = (vid) => crypto.createHmac('sha256', secret).update('human.' + vid).digest('base64url').slice(0, 20);
  const human = (vid) => S.humans[key(vid)] || null, byN = (n) => Object.values(S.humans).find((h) => h.n === n) || null;
  function say(k, extra) { const e = Object.assign({ id: ++S.seq, k, t: last || Date.now() }, extra); S.log.push(e); if (S.log.length > 60) S.log = S.log.slice(-60); if (onEvent) onEvent(e); return e; }
  const once = (k, ms) => { const t = done.get(k); if (t !== undefined && last - t < ms) return false; done.set(k, last); if (done.size > 20000) for (const [q, v] of done) if (last - v > HOUR) done.delete(q); return true; };

  function admit(vid, off) { // somebody passed
    const k = key(vid), old = S.humans[k]; if (old) { old.seen = last || Date.now(); if (off < old.off || !old.off) old.off = off; return { ...old, again: true }; }
    const h = S.humans[k] = { n: S.next++, off, at: last || Date.now(), seen: last || Date.now(), home: null, holds: {}, met: [], rolls: 0 }; const v = here.get(vid); if (v) v.n = h.n; say('counted', { n: h.n, off }); return { ...h };
  }
  const alive = (now) => Object.values(S.humans).filter((h) => now - h.seen < DAY).length;
  const counted = () => S.next - 2;

  /* ---------- the streets ---------- */
  const num = (v, m) => (Number.isFinite(+v) ? Math.max(-m, Math.min(m, +v)) : 0);
  function stand(vid, p, ip) {
    let v = here.get(vid), h = human(vid);
    if (!v) { let same = 0; for (const x of here.values()) if (x.ip === ip) same++; if (same >= 6 || here.size >= 8000) return null; v = { id: ++ids, n: h ? h.n : 0, trail: [] }; here.set(vid, v); }
    v.ip = ip; v.at = last || Date.now(); if (h) h.seen = v.at;
    v.p = Array.isArray(p) && p.length === 3 ? [+num(p[0], LIMIT).toFixed(1), +num(p[1], Math.max(LIMIT, SIGN.z + 30)).toFixed(1), +num(p[2], 7).toFixed(2)] : null;
    // A counted human who walks about leaves an echo: the last minute of how they really moved, played back later.
    if (v.p && h) { const t = v.trail, q = t[t.length - 1]; if (!q || v.at - v.last > 900) { t.push(v.p); v.last = v.at; if (t.length > ECHO_LEN) t.shift(); } }
    return v.id;
  }
  function leave(vid) {
    const v = here.get(vid); if (!v) return; here.delete(vid); const t = v.trail; if (!v.n || t.length < 20) return;
    let far = 0; for (let i = 1; i < t.length; i++) far += Math.hypot(t[i][0] - t[i - 1][0], t[i][1] - t[i - 1][1]); if (far < 18) return;
    S.echoes = S.echoes.filter((e) => e.n !== v.n); S.echoes.unshift({ n: v.n, at: v.at, t: t.slice() }); S.echoes = S.echoes.slice(0, ECHOES);
  }
  const people = () => [...here.values()].filter((v) => v.p).slice(-60).map((v) => [v.id, v.n, ...v.p]);
  // Waving at somebody real. Both are told, and each keeps a list of who they have met.
  function wave(vid, id) {
    const a = here.get(vid), to = [...here.entries()].find(([, v]) => v.id === id); if (!a || !to || to[0] === vid) return { error: 'There is nobody there.' };
    if (!once('wave:' + vid + ':' + id, 20000)) return { ok: true, n: to[1].n }; const h = human(vid), o = human(to[0]);
    if (h && o) { if (!h.met.includes(o.n)) { h.met = h.met.concat(o.n).slice(-500); S.met++; } if (!o.met.includes(h.n)) o.met = o.met.concat(h.n).slice(-500); }
    say('wave', { from: a.n, to: to[1].n, toId: id, fromId: a.id }); return { ok: true, n: to[1].n, met: h ? h.met.length : 0 };
  }

  /* ---------- homes ---------- */
  function settle(vid, tower) { const h = human(vid); if (!h) return { error: 'Only counted humans can live here. Take the test first.' }; if (h.home === tower.mint) return { ok: true, home: h.home }; h.home = tower.mint; h.seen = last || Date.now(); say('home', { n: h.n, tower: tower.n, s: tower.symbol }); return { ok: true, home: h.home }; }
  const residents = (mint, now) => Object.values(S.humans).filter((h) => h.home === mint).map((h) => ({ n: h.n, up: now - h.seen < DAY, holds: !!h.holds[mint] }));
  function sync(mints) { const m = new Set(mints); for (const h of Object.values(S.humans)) if (h.home && !m.has(h.home)) h.home = null; }

  /* ---------- roll call ---------- */
  // On the hour every bot stops and turns round. For one minute anybody counted can answer, and the number is kept.
  function begin(now) { rolling = now; answered = new Set(); say('roll', { until: now + ROLL_FOR }); }
  function answer(vid) { const h = human(vid); if (!h) return { error: 'You haven\u2019t been counted yet.' }; if (!rolling) return { error: 'Nobody is calling.' }; if (!answered.has(h.n)) { answered.add(h.n); h.rolls++; h.seen = last; } return { ok: true, here: answered.size }; }
  function tick(now) {
    const was = last; last = now; for (const [k, v] of here) if (now - v.at > HERE_FOR) leave(k);
    const hour = Math.floor(now / HOUR) * HOUR; if (was && hour > S.roll) { S.roll = hour; if (now - hour < 30000) begin(now); } else if (!S.roll) S.roll = hour;
    if (rolling && now - rolling > ROLL_FOR) { const n = answered.size; S.rolls.push({ t: rolling, n }); S.rolls = S.rolls.slice(-168); rolling = 0; say('rolled', { n }); }
  }
  const pulse = (now) => ({ t: now, pop: alive(now) + 1, people: here.size, roll: rolling ? rolling + ROLL_FOR : 0, answered: rolling ? answered.size : 0 }); // plus one: see the log
  return { S, tick, admit, human, byN, alive, counted, stand, leave, people, wave, settle, residents, sync, begin, answer, pulse, say, once, here };
}
module.exports = { makeCity };
