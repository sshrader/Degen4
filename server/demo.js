'use strict';
// Example coins, so the pool can be tried before anybody has fed it (DEMO=1, devnet only).
// They are not coins: no address, no trade links, and every place they appear says EXAMPLE.
const { seeded } = require('../shared/body');
const T = [ // name, ticker, trades (0 is asleep), curve, description
  ['Gulp', 'GULP', 7, 58, 'The first eye. An example of the site\u2019s own coin.'],
  ['Wet Lettuce', 'LETTUCE', 9, 34, 'A lettuce with one job. It is very wet and it believes in you.'], ['Regional Manager', 'REGION', 6, 21, 'He is in charge of the region. Nobody knows which region.'],
  ['Three Raccoons', 'TRENCH', 8, 100, 'Three raccoons in a long coat. They would like one adult ticket please.'], ['Horse That Knows', 'KNOWS', 4, 12, 'The horse knows what you did. The horse is not angry.'],
  ['Mild Salsa', 'MILD', 3, 44, 'Medium was too much for me.'], ['Grandpa\u2019s Other Phone', 'FLIP', 5, 67, 'It rings at night. Grandpa says it is the bank. The bank is closed.'],
  ['Haunted Microwave', 'BEEP', 10, 100, 'It beeps when nothing is inside. Something is inside.'], ['Soup of Theseus', 'SOUP', 2, 9, 'If you replace every noodle is it still the same soup?'],
  ['Pigeon With Badge', 'COO', 6, 52, 'Official pigeon. He has seen your documents.'], ['Lost Sock Union', 'SOCK', 0, 5, 'The left ones are organised now.'],
  ['Bread Dog', 'LOAF', 7, 73, 'Is he bread or is he a dog? He is warm. He is a good loaf.'], ['Sleepy Volcano', 'NAP', 0, 3, 'Five more minutes.'],
  ['The Moon\u2019s Assistant', 'TIDES', 4, 28, 'She does all the work with the water. He gets all the poems.'], ['Unread Email', 'INBOX', 3, 17, 'There are nine thousand of them and they can feel you scrolling.'],
];
function makeDemo(start) {
  const rng = seeded('deep'), coins = T.map(([name, symbol, rate, curve, about], i) => ({ n: i, mint: 'example-' + i, symbol, name, about, img: '/demo/' + i + '.svg', at: start - (T.length - i) * 5400000, founder: i === 0, demo: true, rate, curve }));
  const feeds = new Map(coins.map((r) => [r.mint, { trades: [], next: start + rng() * 30000, px: 0.00000003 * (1 + rng() * 6), curve: r.curve, holders: Math.round(4 + rng() * 300) }]));
  function trade(r, f, at) {
    const buy = rng() < 0.56, sol = +(0.05 + rng() * rng() * rng() * 9).toFixed(2);
    f.px *= buy ? 1 + sol * 0.012 : 1 - sol * 0.011; if (f.curve < 100) f.curve = Math.max(1, Math.min(97, f.curve + (buy ? sol : -sol) * 0.12)); f.holders = Math.max(1, f.holders + (rng() < 0.4 ? (buy ? 1 : -1) : 0));
    f.trades.unshift({ sig: 'ex' + Math.floor(rng() * 1e12).toString(36), side: buy ? 'buy' : 'sell', sol, tokens: sol / f.px, wallet: 'exam\u2026' + Math.floor(rng() * 1e4).toString(36).padStart(4, 'x'), dev: false, at }); f.trades = f.trades.slice(0, 30);
  }
  coins.forEach((r) => { const f = feeds.get(r.mint); if (r.rate) for (let i = 20; i > 0; i--) trade(r, f, start - i * 1500000 / r.rate); else trade(r, f, start - 26 * 3600000); });
  return {
    coins,
    // The same shape live.js gives for a real coin.
    snap(mint, now) {
      const r = coins.find((x) => x.mint === mint), f = feeds.get(mint); if (!r) return null;
      while (r.rate && now >= f.next) { trade(r, f, Math.min(now, f.next)); f.next = Math.max(f.next, now - 60000) + (20000 + rng() * 160000) * 5 / r.rate; }
      return { ok: true, demo: true, cluster: 'devnet', coin: { mint, symbol: r.symbol, name: r.name }, venue: 'pump', links: null, price: { sol: f.px, usd: null }, mcapSol: f.px * 1e9, mcapUsd: null, curve: { progress: f.curve, raisedSol: f.curve * 0.85, targetSol: 85, complete: f.curve >= 100 }, holders: { count: f.holders }, safety: null, trades: f.trades, at: now };
    },
  };
}
// A plain printed emblem for each example, different every time.
const INK = [['#f4c531', '#1f3b73'], ['#e8543f', '#fdf3df'], ['#2f9e8f', '#fdf3df'], ['#fdf3df', '#c2342b'], ['#1f3b73', '#f59db0'], ['#f59db0', '#40210f'], ['#8fc6e8', '#40210f'], ['#7a4fa3', '#f4c531']];
function demoSvg(i) {
  const rng = seeded('emblem' + i), [bg, fg] = INK[i % INK.length], kind = i % 5, n = 5 + Math.floor(rng() * 7); let s = '';
  for (let k = 0; k < n; k++) {
    const a = k / n * 360;
    if (kind === 0) s += `<path d="M128 128L${112} 20L${144} 20Z" transform="rotate(${a} 128 128)"/>`; else if (kind === 1) s += `<ellipse cx="128" cy="62" rx="${150 / n}" ry="50" transform="rotate(${a} 128 128)"/>`;
    else if (kind === 2) s += k % 2 ? '' : `<circle cx="128" cy="128" r="${116 - k * 104 / n}" fill="none" stroke="${fg}" stroke-width="${46 / n + 4}"/>`; else if (kind === 3) s += `<rect x="${k * 256 / n}" y="0" width="${128 / n}" height="256" transform="rotate(${20 + i * 7} 128 128)"/>`;
    else s += `<circle cx="128" cy="40" r="${120 / n}" transform="rotate(${a} 128 128)"/><circle cx="128" cy="84" r="${60 / n}" transform="rotate(${a + 180 / n} 128 128)"/>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256"><rect width="256" height="256" fill="${bg}"/><g fill="${fg}">${s}</g></svg>`;
}
module.exports = { makeDemo, demoSvg, COUNT: T.length };
