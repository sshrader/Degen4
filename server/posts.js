'use strict';
// Ready-made posts for X, written from what is happening in the city. Nothing is posted from here: the office opens X's own window.
module.exports = function posts({ url, towers, founder, pop, counted, lastRoll, opensAt, now }) {
  const out = [], add = (title, text, link) => out.push({ title, text, link: link || url }), real = towers.filter((r) => !r.demo && !r.founder);
  add('The sign', 'WELCOME TO THE INTERNET\n\nPOPULATION ' + pop + '\n\nAre you one of them?');
  add('What this is', 'The internet died years ago. Almost everybody you talk to is a bot.\n\nWe\u2019re counting who\u2019s left.');
  add('The test', 'Bots are better at traffic lights than you are.\n\nThey can\u2019t tap badly, though.\n\n12 taps. Prove you\u2019re alive.', url + '/?test');
  add('The windows', 'Every tower is a coin. Every lit window is a real wallet that traded it.\n\nWarm: looks like a person.\nCold and blinking: looks like a script.\n\nGo and look at yours.');
  add('Check any coin', 'Paste any Solana coin. We read its real trades and estimate how many of the buyers are human.\n\nYou may not enjoy this.', url + '/check');
  if (counted > 4) add('Counted', num(counted) + ' humans counted so far.\n\nThere are ' + pop + ' on the sign tonight.');
  if (lastRoll && lastRoll.n > 0) add('Roll call', 'On the hour, every bot in the city stopped and turned round.\n\n' + lastRoll.n + (lastRoll.n === 1 ? ' human' : ' humans') + ' answered.');
  if (opensAt && opensAt > now) { const h = Math.max(1, Math.round((opensAt - now) / 3600000)); add('Opening', 'The city opens in ' + h + (h === 1 ? ' hour.' : ' hours.') + '\n\nCurrent population: ' + pop + '.'); }
  if (founder && !founder.demo) add('The first tower', 'The first tower is up.\n\n$' + founder.symbol + '\nCA: ' + founder.mint, url + '/tower/0');
  const s = real.filter((r) => r.score !== null).sort((a, b) => b.score - a.score); if (s[0]) add('Most human', '$' + s[0].symbol + ' is ' + s[0].score + '% human.\n\nThat\u2019s the most human coin in the city right now.', url + '/tower/' + s[0].n);
  real.slice(-3).reverse().forEach((r) => add('New tower: $' + r.symbol, '$' + r.symbol + ' just went up in the city.\n\nLet\u2019s see who moves in.', url + '/tower/' + r.n));
  return out;
};
const num = (n) => Number(n).toLocaleString('en-US');
