'use strict';
// The creature on its own, with a clock and coins of our making.
const assert = require('assert'), crypto = require('crypto');
const body = require('../shared/body'), { makePool, genome } = require('../server/pool'), notebook = require('../server/notebook');
const MIN = 60000, HOUR = 60 * MIN, T0 = Date.UTC(2027, 0, 2, 12);
let list = [], events = [], spoke = 0, stats = {};
const add = (n, o) => { const r = { n, mint: 'mint' + n, symbol: 'S' + n, name: 'n', at: T0 + n, ...o }; list.push(r); return r; };
const P = makePool({ coins: () => list, stat: (m) => stats[m], hours: () => 24, onEvent: (e) => events.push(e), onSpeak: () => { spoke++; } });
let now = T0; const run = (ms, every = 1000, each) => { for (const end = now + ms; now < end;) { now += every; if (each) each(); P.tick(now); } }, kinds = () => events.map((e) => e.k);
const f = add(0, { founder: true }), a = add(1), b = add(2); P.tick(now); P.sync();
// eyes drift off after a day, the first eye never does
run(23 * HOUR, 5000); assert.ok(!P.state(a, now).asleep && P.state(a, now).p < 6); P.trades(b.mint, [{ sig: 'x', wallet: 'w', at: now }]);
run(1.1 * HOUR, 5000); assert.ok(P.state(a, now).asleep && !P.state(b, now).asleep, 'only the quiet one sleeps'); assert.strictEqual(P.state(f, now).asleep, 0); assert.ok(kinds().includes('slept'));
// light wakes it: about three minutes alone, faster together
const beam = (k) => () => { for (let i = 0; i < k; i++) P.shine('visitor' + i, [0, 1, 0], a.mint, 'ip' + i); };
run(2 * MIN, 1000, beam(1)); assert.ok(P.state(a, now).asleep && P.state(a, now).lit > 50); run(1.2 * MIN, 1000, beam(1)); assert.ok(!P.state(a, now).asleep, 'woken by one light'); assert.ok(events.some((e) => e.k === 'woke' && e.how === 'light'));
run(HOUR); Object.assign(P.S.eyes[a.mint], { p: 0, t: now, asleep: now, lit: 0 }); run(45000, 1000, beam(4)); assert.ok(!P.state(a, now).asleep, 'four lights wake it in under a minute');
// a trade wakes it, an old trade does not, and one wallet counts once in ten minutes
Object.assign(P.S.eyes[a.mint], { p: 0, t: now, asleep: now, lit: 0 }); P.trades(a.mint, [{ sig: 'o', wallet: 'q', at: now - 1000 }]); assert.ok(P.state(a, now).asleep); now += 1000; P.tick(now); P.trades(a.mint, [{ sig: 'p', wallet: 'q2', at: now }]); assert.ok(!P.state(a, now).asleep);
const p0 = P.awake(a.mint, now); P.trades(a.mint, [{ sig: 'r', wallet: 'q2', at: now + 1 }]); assert.ok(Math.abs(P.awake(a.mint, now) - p0) < 0.1); P.trades(a.mint, [{ sig: 's', wallet: 'q3', at: now + 2 }]); assert.ok(P.awake(a.mint, now) > p0 + 10);
// it rises with what it eats and never sinks
const d0 = P.depth(); stats[a.mint] = { curve: 100, graduated: true }; const d1 = P.depth(); assert.ok(d1.weight === d0.weight + 6 && d1.feet < d0.feet); stats = {}; assert.strictEqual(P.depth().feet, d1.feet);
let last = 99; for (let w = 0; w < 900; w += 3) { const x = body.feet(w); assert.ok(x <= last && x >= 0); last = x; } assert.strictEqual(last, 0);
assert.strictEqual(notebook.open(10), 1); assert.strictEqual(notebook.open(0), notebook.PAGES.length); assert.ok(notebook.read(1).slice(1).every((x) => !x.text), 'closed pages keep their text');
// the genome is a plain hash chain, and order matters
const sha = (v) => crypto.createHash('sha256').update(v).digest('hex'); let g = sha(body.GENESIS); for (const m of ['A', 'B']) g = sha(g + m); assert.strictEqual(genome(['A', 'B']).genome, g); assert.notStrictEqual(genome(['B', 'A']).genome, g); assert.ok(genome(['A', 'B']).traits.every((t) => t >= 0 && t <= 1));
// people: junk in, nothing broken out; one address cannot be a crowd
assert.strictEqual(P.shine('junk', ['x', NaN, 1e9], {}, 'z') > 0, true); assert.deepStrictEqual(P.here.get('junk').d, [0, 0, 1]); let got = 0; for (let i = 0; i < 20; i++) if (P.shine('same' + i, null, null, 'one')) got++; assert.strictEqual(got, 6);
assert.ok(P.toss('anvil').error && P.toss('sock', [0, 1, 0]).count === 1);
spoke = 0; run(10 * MIN, 1000, beam(1)); assert.ok(spoke >= 3, 'it talks while somebody is there'); spoke = 0; run(10 * MIN); assert.ok(spoke <= 1, 'and not to an empty pool');
for (let n = 0; n < 400; n++) { const d = body.eyeDir(n); assert.ok(Math.abs(Math.hypot(...d) - 1) < 1e-4 && d[1] > -0.2); }
console.log('Pool passes');
