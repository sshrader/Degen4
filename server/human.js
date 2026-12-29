'use strict';
// How human does a coin's trading look? Every wallet seen trading it gets points for behaving like a machine. The share of
// wallets without many points is the coin's human score.
//
// This is an estimate from public trades. It can be wrong both ways: a careful bot passes, and a person using a fast trading
// app can look like one. The site says so wherever the number appears.
const MIN = 8;                     // fewer wallets than this and no score is given
const MACHINE = 60, UNSURE = 35;   // points

const WHY = {
  block: 'Bought in the launch block or the one after',
  flip: 'Bought and sold again within a minute',
  clock: 'Trades at even intervals, like a timer',
  same: 'Repeats the exact same amount',
  rapid: 'Many trades within two minutes',
  pack: 'Bought in the same instant as several others',
};
const sd = (a) => { const m = a.reduce((x, y) => x + y, 0) / a.length; return { m, sd: Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / a.length) }; };

// trades: [{ w, side, sol, at, slot }] in any order. early: wallets that bought in the launch block.
function judge(trades, early = []) {
  const by = new Map(), slots = new Map(), first = new Set(early);
  for (const t of trades.slice().sort((a, b) => a.at - b.at)) {
    if (!by.has(t.w)) by.set(t.w, []); by.get(t.w).push(t);
    if (t.side === 'buy' && t.slot) { if (!slots.has(t.slot)) slots.set(t.slot, new Set()); slots.get(t.slot).add(t.w); }
  }
  for (const w of first) if (!by.has(w)) by.set(w, []);
  const out = [];
  for (const [w, l] of by) {
    let p = 0; const why = [], add = (k, n) => { p += n; why.push(k); };
    if (first.has(w)) add('block', 55);
    let flips = 0, open = null; for (const t of l) { if (t.side === 'buy') open = t.at; else if (open !== null) { if (t.at - open < 60000) flips++; open = null; } } if (flips) add('flip', flips > 1 ? 60 : 38);
    if (l.length >= 5) { const gaps = l.slice(1).map((t, i) => (t.at - l[i].at) / 1000), g = sd(gaps); if (g.m >= 2 && g.sd / g.m < 0.16) add('clock', 60); }
    const sizes = new Map(); for (const t of l) if (t.side === 'buy') { const k = t.sol.toFixed(4); sizes.set(k, (sizes.get(k) || 0) + 1); } if (Math.max(0, ...sizes.values()) >= 4) add('same', 30);
    for (let i = 4; i < l.length; i++) if (l[i].at - l[i - 4].at < 120000) { add('rapid', 40); break; }
    if (l.some((t) => t.side === 'buy' && t.slot && slots.get(t.slot).size >= 4)) add('pack', 45);
    p = Math.min(100, p); out.push({ w, n: l.length, last: l.length ? l[l.length - 1].at : 0, points: p, kind: p >= MACHINE ? 'bot' : p >= UNSURE ? 'unsure' : 'human', why });
  }
  const c = { human: 0, unsure: 0, bot: 0 }; out.forEach((x) => { c[x.kind]++; });
  const n = out.length, score = n >= MIN ? Math.round((c.human + c.unsure * 0.5) / n * 100) : null;
  const reasons = {}; out.forEach((x) => { if (x.kind !== 'human') x.why.forEach((k) => { reasons[k] = (reasons[k] || 0) + 1; }); });
  return { score, wallets: n, need: Math.max(0, MIN - n), ...c, trades: trades.length, reasons: Object.entries(reasons).sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ k, text: WHY[k], n: v })), list: out.sort((a, b) => b.last - a.last) };
}
const verdict = (s) => (s === null ? 'Too few wallets to say' : s >= 80 ? 'Mostly people' : s >= 60 ? 'More people than not' : s >= 40 ? 'Half and half' : s >= 20 ? 'Mostly machines' : 'Nobody home');
module.exports = { judge, verdict, WHY, MIN };
