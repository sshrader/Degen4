'use strict';
// Example coins, so the city can be walked before anybody has built in it (DEMO=1, devnet only). Their trades are made up,
// some by people and some by scripts, and the human score is worked out from them in the ordinary way.
// They are not coins: no address, no trade links, and every place they appear says EXAMPLE.
const { seeded } = require('../shared/plan');
const T = [ // name, ticker, curve, wallets, share of them that are people, roof sign
  ['The Last Humans', 'HUMAN', 61, 90, 0.86, ''], ['Definitely Not A Bot', 'NOTBOT', 44, 70, 0.03, 'HELLO FELLOW PEOPLE'], ['Grandma Online', 'NANA', 100, 95, 0.97, 'HOW DO I TURN THIS OFF'],
  ['Captcha', 'CAPTCHA', 27, 50, 0.5, 'SELECT ALL SQUARES'], ['Reply Guy', 'REPLY', 35, 60, 0.22, 'SO TRUE'], ['Typo', 'TPYO', 52, 66, 0.93, 'SORY'], ['Great Community', 'GREAT', 100, 110, 0.06, 'AMAZING COMMUNITY'],
  ['Touch Grass', 'GRASS', 18, 38, 0.88, ''], ['Engagement', 'LIKE', 30, 62, 0.15, 'THOUGHTS?'], ['Seen 3 Days Ago', 'SEEN', 9, 14, 0.8, ''], ['Hold Music', 'HOLD', 22, 41, 0.6, 'YOUR CALL MATTERS'], ['Password123', 'PASS', 13, 30, 0.74, ''],
  ['Loading', 'LOAD', 6, 5, 1, ''], ['Hot Singles', 'AREA', 24, 58, 0.09, 'IN YOUR AREA'], ['Cat Asleep On Router', 'WIFI', 71, 84, 0.95, ''], ['As An AI', 'ASANAI', 16, 33, 0.3, 'I CANNOT'], ['Boomer', 'MINION', 40, 57, 0.9, ''], ['Free iPad', 'IPAD', 11, 44, 0.12, 'YOU ARE VISITOR 1000000'],
];
function makeDemo(start) {
  const r = seeded('last'), coins = T.map(([name, symbol, curve, n, share, roof], i) => ({ n: i, mint: 'example-' + i, symbol, name, about: '', roof, img: '/demo/' + i + '.svg', at: start - (T.length - i) * 5400000, founder: i === 0, demo: true, curve, share, wallets: n }));
  const F = new Map(); let sig = 0, slot = 1e6;
  for (const c of coins) {
    const f = { trades: [], early: [], next: start + r() * 20000, px: 3e-8 * (1 + r() * 6), curve: c.curve, holders: Math.round(c.wallets * (0.7 + r())) }; F.set(c.mint, f);
    const put = (w, side, sol, at, s) => f.trades.push({ sig: 'ex' + sig++, w, side, sol: +sol.toFixed(3), at: Math.round(at / 1000) * 1000, slot: s || slot++ });
    for (let i = 0; i < c.wallets; i++) {
      const w = 'exam' + Math.floor(r() * 1e9).toString(36).padStart(6, 'x') + i, human = i < Math.round(c.wallets * c.share), back = start - r() * r() * 20 * 3600000;
      if (human) { const k = 1 + Math.floor(r() * 2.6); for (let j = 0; j < k; j++) put(w, j && r() < 0.5 ? 'sell' : 'buy', 0.05 + r() * r() * 3, back - j * (400000 + r() * 4e6)); }
      else if (r() < 0.45) { const gap = 20000 + Math.floor(r() * 9) * 10000; for (let j = 0; j < 6; j++) put(w, j % 2 ? 'sell' : 'buy', 0.5, back - j * gap); } else { put(w, 'buy', 1, back - 30000); put(w, 'sell', 1, back - 21000); if (r() < 0.6) f.early.push(w); else { put(w, 'buy', 1, back - 400000 - r() * 1e6); put(w, 'sell', 1, back - 396000); } }
    }
    f.trades.sort((a, b) => b.at - a.at); f.trades.filter((t) => t.at > start).forEach((t) => { t.at = start; });
  }
  return {
    coins,
    // The same shape live.js gives for a real coin.
    snap(mint, now) {
      const c = coins.find((x) => x.mint === mint), f = F.get(mint); if (!c) return null;
      while (c.wallets > 20 && now >= f.next) { // somebody already here trades again
        const t = f.trades[Math.floor(r() * f.trades.length)], buy = r() < 0.56, at = Math.min(now, f.next); f.trades.unshift({ sig: 'ex' + sig++, w: t.w, side: buy ? 'buy' : 'sell', sol: +(0.05 + r() * r() * 2).toFixed(3), at: Math.round(at / 1000) * 1000, slot: slot++ }); f.trades = f.trades.slice(0, 400);
        f.px *= buy ? 1.01 : 0.991; if (f.curve < 100) f.curve = Math.max(1, Math.min(97, f.curve + (buy ? 0.1 : -0.1))); f.next = Math.max(f.next, now - 60000) + 15000 + r() * 90000;
      }
      return { ok: true, demo: true, cluster: 'devnet', coin: { mint, symbol: c.symbol, name: c.name }, venue: 'pump', links: null, price: { sol: f.px, usd: null }, mcapSol: f.px * 1e9, mcapUsd: null, curve: { progress: f.curve, raisedSol: f.curve * 0.85, targetSol: 85, complete: f.curve >= 100 }, holders: { count: f.holders }, safety: null, trades: f.trades.slice(0, 30).map((t) => ({ sig: t.sig, side: t.side, sol: t.sol, wallet: t.w.slice(0, 4) + '\u2026' + t.w.slice(-4), at: t.at })), raw: f.trades, early: f.early, at: now };
    },
  };
}
// A plain printed emblem for each example, different every time.
const INK = [['#ffb547', '#2a1a0c'], ['#dfe9f2', '#28435e'], ['#e5533d', '#fdf3df'], ['#f3efe2', '#0b5c47'], ['#3a6ea5', '#f3efe2'], ['#f5a8b8', '#6b1f2e'], ['#0f7a5c', '#f7e28b'], ['#f7d54a', '#1d2f4d']];
function demoSvg(i) {
  const g = seeded('emblem' + i), [bg, fg] = INK[i % INK.length], kind = i % 5, n = 5 + Math.floor(g() * 6); let s = '';
  for (let k = 0; k < n; k++) {
    const a = k / n * 360;
    if (kind === 0) s += `<ellipse cx="128" cy="62" rx="${150 / n}" ry="50" transform="rotate(${a} 128 128)"/>`; else if (kind === 1) s += `<rect x="${40 + (k % 3) * 62}" y="${40 + Math.floor(k / 3) * 62}" width="50" height="50"/>`;
    else if (kind === 2) s += k % 2 ? '' : `<circle cx="128" cy="128" r="${116 - k * 104 / n}" fill="none" stroke="${fg}" stroke-width="${46 / n + 4}"/>`; else if (kind === 3) s += `<path d="M128 128L112 20L144 20Z" transform="rotate(${a} 128 128)"/>`; else s += `<rect x="${k * 256 / n}" y="0" width="${128 / n}" height="256" transform="rotate(${20 + i * 7} 128 128)"/>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256"><rect width="256" height="256" fill="${bg}"/><g fill="${fg}">${s}</g></svg>`;
}
module.exports = { makeDemo, demoSvg, COUNT: T.length };
