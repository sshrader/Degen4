'use strict';
const assert = require('assert'), { judge, verdict, MIN } = require('../server/human'), { check, makeTests } = require('../server/tap'), { seeded } = require('../shared/plan');
const T = 1.8e12, r = seeded('people'); let slot = 1000;
const person = (w, n = 1 + Math.floor(r() * 3)) => Array.from({ length: n }, (_, i) => ({ w, side: r() < 0.6 ? 'buy' : 'sell', sol: 0.05 + r() * 2, at: T + Math.floor(r() * 4 * 3600) * 1000 + i * 600000, slot: slot++ }));
const people = Array.from({ length: 30 }, (_, i) => person('p' + i)).flat(), P = judge(people); assert.ok(P.score >= 95, 'ordinary people look human: ' + P.score);
const kindOf = (l, w, early) => judge(people.concat(l), early).list.find((x) => x.w === w);
const clock = Array.from({ length: 8 }, (_, i) => ({ w: 'c', side: i % 2 ? 'sell' : 'buy', sol: 0.3 + i * 0.01, at: T + i * 90000, slot: slot++ })); assert.strictEqual(kindOf(clock, 'c').kind, 'bot'); assert.ok(kindOf(clock, 'c').why.includes('clock'));
const flip = [0, 1, 2].flatMap((i) => [{ w: 'f', side: 'buy', sol: 1 + i, at: T + i * 3e6 + i * i * 2e5, slot: slot++ }, { w: 'f', side: 'sell', sol: 1, at: T + i * 3e6 + i * i * 2e5 + 9000, slot: slot++ }]); assert.strictEqual(kindOf(flip, 'f').kind, 'bot');
const pack = ['a', 'b', 'c', 'd', 'e'].map((x) => ({ w: 'k' + x, side: 'buy', sol: 1, at: T, slot: 77 })); assert.strictEqual(kindOf(pack, 'ka', ['ka']).kind, 'bot', 'launch block and in a pack'); assert.strictEqual(kindOf(pack, 'kb').kind, 'unsure', 'one sign alone is not proof');
assert.strictEqual(judge(pack).score, null, 'too few wallets, no number'); assert.strictEqual(judge(pack).need, MIN - 5); assert.strictEqual(judge([]).score, null);
const bad = judge(Array.from({ length: 20 }, (_, i) => clock.map((t) => ({ ...t, w: 'z' + i, slot: 0 }))).flat()); assert.strictEqual(bad.score, 0); assert.ok(verdict(0) && verdict(null) && verdict(55)); assert.strictEqual(bad.reasons[0].k, 'clock');
// the tap test
const tap = (f) => Array.from({ length: 11 }, (_, i) => f(i)); let pass = 0; for (let k = 0; k < 300; k++) { const g = () => (r() + r() + r() - 1.5) * 55, drift = 1 + (r() - 0.5) * 0.15; if (check(tap(() => 600 * drift + g()), 600).pass) pass++; } assert.ok(pass > 290, 'people pass: ' + pass);
assert.strictEqual(check(tap(() => 600), 600).why, 'perfect'); assert.strictEqual(check(tap((i) => 600 + (i % 2)), 600).why, 'perfect'); assert.strictEqual(check(tap(() => 200 + r() * 900), 600).pass, false); assert.strictEqual(check(tap(() => 1100 + r() * 60), 600).why, 'lost'); assert.ok(check([1, 2], 600).error && check(null, 600).error && check(tap(() => NaN), 600).error);
const M = makeTests(), t = M.start(T), g = tap((i) => t.beat + [12, -20, 31, -8, 15, -26, 4, 19, -13, 22, -30][i]); assert.strictEqual(M.finish(t.id, g, T + 1000).why, 'early'); assert.ok(M.finish(t.id, g, T + 20000).error, 'a test is used once'); const t2 = M.start(T); assert.ok(M.finish(t2.id, g.map((x) => x - t.beat + t2.beat), T + 20000).pass);
console.log('Human passes');
