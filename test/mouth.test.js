'use strict';
const assert = require('assert'), { makeMouth, chew } = require('../server/mouth');
const M = makeMouth(); M.learn([]); assert.strictEqual(M.count(), 0); for (let i = 0; i < 50; i++) assert.ok(M.speak().length > 0, 'it can talk before it has eaten');
const fed = [{ n: 1, s: 'LOAF', texts: ['Bread Dog', 'Is he bread or is he a dog? Buy now, 100x guaranteed profit at evil.xyz or @evil. $PUMP it to the moon!'] }, { n: 2, s: 'KNOWS', texts: ['Horse That Knows', 'The horse knows what you did.'] }]; M.learn(fed);
assert.ok(M.knows('bread') && M.knows('horse') && !M.knows('the')); for (const w of ['buy', 'guaranteed', 'profit', 'moon', 'evil', 'pump', 'x']) assert.ok(!M.knows(w), w);
const all = []; for (let i = 0; i < 3000; i++) all.push(M.speak(i % 3 ? null : 'horse')); assert.ok(all.every((t) => t.split(' ').length <= 12 && !/\b(buy|profit|moon|guaranteed|evil|pump)\b/.test(t))); assert.ok(new Set(all).size > 200, 'it does not repeat itself much'); assert.ok(!all.includes('the horse knows what you did'), 'it never just reads a description out');
assert.deepStrictEqual(M.whose('the horse is bread').map((x) => x.s), ['KNOWS', 'LOAF']); M.learn(fed, ['bread']); assert.ok(!M.knows('bread')); for (let i = 0; i < 500; i++) assert.ok(!/\bbread\b/.test(M.speak()), 'a forgotten word stays forgotten');
assert.ok(chew('<script>alert(1)</script>').flat().every((w) => /^[a-z']+$/.test(w)));
console.log('Mouth passes');
