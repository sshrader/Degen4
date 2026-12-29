'use strict';
// Ready-made posts for X, written from what is happening in the pool. Nothing is posted from here: the office opens X's own window.
module.exports = function posts({ url, coins, founder, feet, words, said, stomach, opensAt, now }) {
  const out = [], add = (title, text, link) => out.push({ title, text, link: link || url }), real = coins.filter((r) => !r.demo && !r.founder);
  add('What this is', 'Summer 1986. Three kids found something in the deep end of an empty motel pool.\n\nThey threw it a quarter.\n\nIt grew an eye.');
  add('How it works', 'You don\u2019t launch a coin here. You feed it to something.\n\nIt swallows. Everybody watches. Then it opens a new eye with your coin in it.');
  add('The flashlights', 'Every light on it is another person holding a flashlight.\n\nIt looks at whoever moves.');
  add('Pool rules', 'POOL RULES\n\n1. No diving.\n2. No lifeguard on duty.\n3. Do not feed it.\n\nNobody has ever read number 3.');
  if (feet > 0) add('The mark on the wall', 'It started at 11 feet down.\n\nIt\u2019s at ' + Math.ceil(feet) + ' now.');
  if (words > 5) add('Its vocabulary', 'It knows ' + words + ' words.\n\nEvery one came from a coin somebody fed it.\n\nWe\u2019re sorry about some of them.');
  if (said) add('It said something', 'It just said:\n\n\u201C' + said.text + '\u201D\n\nNobody taught it that.', url + '/said/' + said.id);
  const top = Object.entries(stomach || {}).sort((a, b) => b[1] - a[1]).slice(0, 3); if (top.length) add('Stomach contents', 'Thrown into the pool so far:\n\n' + top.map(([k, v]) => v + ' ' + k + (v === 1 ? '' : 's')).join('\n') + '\n\nIt kept all of it.');
  if (opensAt && opensAt > now) { const h = Math.max(1, Math.round((opensAt - now) / 3600000)); add('Opening', 'The pool opens in ' + h + (h === 1 ? ' hour.' : ' hours.') + '\n\nBring something to throw in.'); }
  if (founder && !founder.demo) add('The first eye', 'The first eye is open.\n\n$' + founder.symbol + '\nCA: ' + founder.mint, url + '/eye/0');
  const zz = real.filter((r) => r.asleep).sort((a, b) => b.asleep - a.asleep)[0]; if (zz) add('One fell asleep', 'The $' + zz.symbol + ' eye fell asleep.\n\nThree minutes with a flashlight wakes it. Less if you bring friends.', url + '/eye/' + zz.n);
  real.slice(-3).reverse().forEach((r) => add('Eye ' + r.n, 'Somebody fed it $' + r.symbol + '.\n\nEye ' + r.n + ' is open. It\u2019s looking at you.', url + '/eye/' + r.n));
  return out;
};
