'use strict';
// THE LAST HUMANS. The city at /, the launcher at /build, any coin's human score at /check, the office at /admin.
const http = require('http');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const core = require('./core');
const chain = require('./chain');
const live = require('./live');
const cards = require('./cards');
const history = require('./log');
const { judge, verdict } = require('./human');
const { makeTests } = require('./tap');
const writePosts = require('./posts');
const { makeCity } = require('./city');
const plan = require('../shared/plan');
const { makeNotes } = require('./notes');
const { makeDemo, demoSvg, COUNT } = require('./demo');
const { makeVisitors } = require('./visitors');
const { env, cfg, rpcUrl, venueOf, limited, clientIp, send, jsonBody, baseUrl, hostOf, guardAdmin, loadBook, esc, on, off, store, PUBLIC, DIST, META_DIR, IMG_DIR, DATA_DIR, SECRET, B58_RE } = core;

const PORT = Number(process.env.PORT) || 3000, TEST = process.env.NODE_ENV === 'test', log = (...a) => { if (!TEST) console.log(...a); };

/* ---------- the chain ---------- */
async function call(url, method, params, tries = 3) {
  let last;
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }), signal: AbortSignal.timeout(12000) });
      if (r.status === 429 || r.status >= 500) { last = new Error('RPC ' + r.status); await new Promise((ok) => setTimeout(ok, 500 * (i + 1))); continue; }
      const j = await r.json(); if (j.error) throw new Error(j.error.message || 'RPC error');
      return j.result;
    } catch (e) { last = e; await new Promise((ok) => setTimeout(ok, 500 * (i + 1))); }
  }
  throw last || new Error('RPC failed');
}
const rpc = (method, params, tries) => call(rpcUrl(cfg()), method, params, tries);
async function fetchJson(u) { const r = await fetch(u, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(7000) }); if (!r.ok) throw new Error(u.split('/')[2] + ' ' + r.status); return r.json(); }
let SOL = { at: 0, v: null };
async function solUsd() { // the first free source that answers, kept for a minute
  if (Date.now() - SOL.at < 60000) return SOL.v;
  SOL.at = Date.now();
  for (const t of [async () => +(await fetchJson('https://api.coinbase.com/v2/prices/SOL-USD/spot')).data.amount, async () => +(await fetchJson('https://api.coingecko.com/api/v3/simple/price?ids=solana&vs_currencies=usd')).solana.usd]) { try { const v = await t(); if (v > 0) { SOL.v = v; return v; } } catch (e) { /* next */ } }
  return SOL.v;
}

/* ---------- open or closed ---------- */
// While the city is closed people can walk it and be counted, but no coins show and nobody can build.
const gateStore = () => store('open-' + cfg().cluster + '.json');
function openState() {
  const s = gateStore().read(), now = Date.now();
  if (s && s.opensAt && now >= s.opensAt) return { open: true, opensAt: s.opensAt };
  if (s && s.shut) return { open: false, opensAt: s.opensAt || null };
  if (!s && env('CITY').toLowerCase() === 'closed') return { open: false, opensAt: null };
  return { open: true, opensAt: null };
}
const isOpen = () => openState().open;

/* ---------- the towers ---------- */
const demoOn = () => on('DEMO') && cfg().cluster !== 'mainnet';
let demo = null; const getDemo = () => demo || (demo = makeDemo(Date.now()));
let memo = { at: 0, key: '', list: [] };
function coins() { // the first tower, then in the order they were built
  const c = cfg(), key = [c.cluster, c.tokenCa, c.founderWallet, c.tokenSymbol, demoOn(), isOpen()].join('|');
  if (Date.now() - memo.at < 1000 && memo.key === key) return memo.list;
  const seen = new Set(), all = [];
  if (isOpen()) {
    const a = Object.values(loadBook(c).launched).map((l) => ({ ...l, from: 'admin' })), b = Object.values(loadBook(c, true).launched).map((l) => ({ ...l, from: 'public' }));
    a.concat(b).sort((x, y) => x.at - y.at).forEach((l) => { if (l.mint && !seen.has(l.mint)) { seen.add(l.mint); all.push(l); } });
  }
  // The first tower: TOKEN_CA, else the first coin FOUNDER_WALLET launched here, else the first coin launched from the office.
  let f = null;
  if (isOpen()) {
    if (c.tokenCa) { f = { at: 1, name: '', ...(all.find((l) => l.mint === c.tokenCa) || { mint: c.tokenCa }) }; if (c.tokenSymbol) f.symbol = c.tokenSymbol; }
    else if (c.founderWallet) f = all.find((l) => l.wallet === c.founderWallet) || null;
    else f = all.find((l) => l.from === 'admin') || null;
  }
  const out = all.filter((l) => !f || l.mint !== f.mint).map((l, i) => ({ ...l, n: l.n || 5000 + i, founder: false }));
  if (f) out.unshift({ ...f, n: 0, founder: true });
  if (demoOn() && isOpen()) { const used = new Set(out.map((r) => r.n)); getDemo().coins.forEach((r) => { if (r.founder ? !f : true) { let n = r.n; while (used.has(n)) n++; used.add(n); out.push({ ...r, n }); } }); }
  memo = { at: Date.now(), key, list: out };
  return out;
}
const findCoin = (k) => { const s = String(k || '').replace(/^\$/, ''), l = coins(); return l.find((r) => r.mint === s) || (/^\d{1,5}$/.test(s) ? l.find((r) => r.n === Number(s)) : null) || l.find((r) => (r.symbol || '').toUpperCase() === s.toUpperCase()) || null; };
const founder = () => coins().find((r) => r.founder) || null;
const metas = new Map();
function metaOf(r) { const m = /\/images\/([a-f0-9]{16})\.png$/.exec(r.img || ''); if (!m) return {}; if (!metas.has(m[1])) { let j = {}; try { j = JSON.parse(fs.readFileSync(path.join(META_DIR, m[1] + '.json'), 'utf8')); } catch (e) { /* none */ } metas.set(m[1], j); } return metas.get(m[1]); }

/* ---------- who trades them ---------- */
// Trades are kept (the last 300 for each coin) so the human score has more to go on than the feed's last few.
const stats = new Map(), traceStore = store('trades-' + cfg().cluster + '.json'), traces = traceStore.read() || {}; let traced = false;
const judged = new Map();
function trace(r, raw, early) {
  const t = traces[r.mint] || (traces[r.mint] = { l: [], early: [] }), have = new Set(t.l.map((x) => x.sig)), add = raw.filter((x) => x.w && !have.has(x.sig));
  if (add.length) t.l = t.l.concat(add).sort((a, b) => b.at - a.at).slice(0, 300); if (early && early.length) t.early = early.slice(0, 60); if (add.length || !judged.has(r.mint)) { judged.set(r.mint, judge(t.l, t.early)); if (!r.demo) traced = true; } return add;
}
const human = (r) => judged.get(r.mint) || (traces[r.mint] ? (judged.set(r.mint, judge(traces[r.mint].l, traces[r.mint].early)), judged.get(r.mint)) : judge([]));
const saveTraces = () => { if (!traced) return; traced = false; const keep = {}; for (const r of coins()) if (!r.demo && traces[r.mint]) keep[r.mint] = traces[r.mint]; if (Object.keys(keep).length || isOpen()) traceStore.write(keep); };
// One window for each wallet: how it behaves, and how long ago it last traded, in hours.
const SHADE = { human: 1, bot: 2, unsure: 3 };
const windows = (r, now) => human(r).list.slice(0, 200).map((x) => [SHADE[x.kind], x.last ? Math.min(99, Math.round((now - x.last) / 360000) / 10) : 99]);

/* ---------- the city ---------- */
const cityStore = store('city.json'), noteStore = store('roofs.json');
const C = makeCity({ saved: cityStore.read(), secret: SECRET, onEvent: (e) => cast('event', e) });
const saveCity = () => cityStore.write(C.S), tests = makeTests();
let wasOpen = null, pages = null;
function tick() {
  const op = isOpen(); C.tick(Date.now()); if (wasOpen !== null && op !== wasOpen) { memo.at = 0; C.say(op ? 'opened' : 'closed', {}); cast('change', {}); } wasOpen = op;
  const n = entries(); if (pages !== null && n > pages) C.say('entry', { title: history.ENTRIES[n - 1].title }); pages = n;
}
const entries = () => { const f = parseInt(env('LOG'), 10); return Math.max(history.open(C.counted()), f > 0 ? Math.min(f, history.ENTRIES.length) : 0); };
const change = () => { memo.at = 0; if (isOpen()) C.sync(coins().map((r) => r.mint)); saveCity(); cast('change', {}); };
const nextPlot = () => { const c = cfg(); let n = 0; for (const p of [false, true]) for (const l of Object.values(loadBook(c, p).launched)) if (l.n < 5000) n = Math.max(n, l.n || 0); return n + 1; };
const launch = require('./launch')({
  isOpen, nextPlot, changed: change,
  raise(rec) { memo.at = 0; const r = findCoin(rec.mint); if (!r) { change(); return rec.n; } C.say('built', { n: r.n, mint: r.mint, s: r.symbol, name: r.name }); change(); log('Tower ' + r.n + ': $' + rec.symbol + ' ' + rec.mint); return r.n; },
});

/* ---------- watching the coins ---------- */
// Each coin has its own copy of the live feed. While anyone is here, one is read at a time: the first tower and the ones
// somebody has open first, then whichever has waited longest.
const feeds = new Map(), wanted = new Map(); let polling = 0, lastLook = 0;
const newFeed = () => live.makeFeed({ rpc, cluster: () => cfg().cluster, rpcUrl: () => rpcUrl(cfg()), solUsd, fetchJson });
function take(r, s) {
  if (!s || !s.coin) return; stats.set(r.mint, { ...s, raw: null, tried: (stats.get(r.mint) || {}).tried }); const fresh = trace(r, s.raw || [], s.early), by = new Map(human(r).list.map((x) => [x.w, x.kind]));
  fresh.filter((t) => Date.now() - t.at < 120000).slice(0, 6).forEach((t) => cast('trade', { n: r.n, s: r.symbol || '', side: t.side, sol: +t.sol.toFixed(3), kind: by.get(t.w) || 'human', at: t.at }));
}
async function readCoin(r) {
  if (r.demo) return take(r, getDemo().snap(r.mint, Date.now()));
  let f = feeds.get(r.mint); if (!f) { f = newFeed(); feeds.set(r.mint, f); if (feeds.size > 400) feeds.delete(feeds.keys().next().value); }
  take(r, await f.get({ mint: r.mint, symbol: r.symbol, name: r.name, dev: r.wallet }));
}
async function poll() {
  const now = Date.now(); if (demoOn()) coins().filter((r) => r.demo).forEach((r) => take(r, getDemo().snap(r.mint, now)));
  if (polling >= 2 || (!streams.size && now - lastLook > 60000)) return;
  const next = coins().filter((r) => !r.demo).map((r) => ({ r, s: (now - ((stats.get(r.mint) || {}).tried || 0)) * (r.founder ? 5 : now - (wanted.get(r.mint) || 0) < 30000 ? 6 : 1) })).sort((a, b) => b.s - a.s)[0];
  if (!next || next.s < 6000) return;
  const st = stats.get(next.r.mint) || {}; st.tried = now; stats.set(next.r.mint, st); polling++;
  try { await readCoin(next.r); } catch (e) { log('feed ' + next.r.mint + ': ' + e.message); } finally { polling--; }
}

/* ---------- checking any coin ---------- */
// Reads the last sixty or so transactions of any mainnet coin and judges them the same way. Ten minutes in memory, one at a time.
const checks = new Map(); let checking = null;
const mainRpc = () => (/^https?:\/\//.test(cfg().rpc) ? cfg().rpc : 'https://api.mainnet-beta.solana.com');
async function runCheck(mint) {
  const url = env('CHECK_RPC_URL') || mainRpc(), sigs = (await call(url, 'getSignaturesForAddress', [mint, { limit: 100 }])) || [], good = sigs.filter((s) => !s.err).slice(0, 70), trades = [];
  if (!good.length) return { error: 'No trades found. Is that a coin address on Solana mainnet?' };
  let i = 0, failed = 0; await Promise.all(Array.from({ length: 4 }, async () => { while (i < good.length && failed < 12) { const s = good[i++]; try { const t = live.parseTrade(await call(url, 'getTransaction', [s.signature, { encoding: 'jsonParsed', maxSupportedTransactionVersion: 0, commitment: 'confirmed' }], 2), mint, s.signature); if (t) trades.push({ sig: t.sig, w: t.wallet, side: t.side, sol: t.sol, at: t.at, slot: t.slot }); } catch (e) { failed++; } } }));
  if (failed >= 12) return { error: 'Solana is refusing that many questions right now. Try again in a minute.' };
  const pair = ((await fetchJson('https://api.dexscreener.com/tokens/v1/solana/' + mint).catch(() => null)) || [])[0], b = pair && [pair.baseToken, pair.quoteToken].find((x) => x && x.address === mint), j = judge(trades);
  return { mint, symbol: b ? String(b.symbol).slice(0, 12) : '', name: b ? String(b.name).slice(0, 40) : '', at: Date.now(), from: trades.length ? Math.min(...trades.map((t) => t.at)) : null, ...tidy(j) };
}
const tidy = (j) => ({ score: j.score, verdict: verdict(j.score), wallets: j.wallets, need: j.need, human: j.human, unsure: j.unsure, bot: j.bot, seen: j.trades, reasons: j.reasons });
async function checkApi(req, res, mint) {
  const hit = checks.get(mint); if (hit && Date.now() - hit.at < 600000) return send(res, 200, hit); if (off('CHECK')) return send(res, 403, { error: 'Checking is switched off right now.' });
  let ok = false; try { ok = core.b58decode(mint).length === 32; } catch (e) { /* no */ } if (!ok) return send(res, 400, { error: 'That isn\u2019t a coin address.' });
  if (limited('check:' + clientIp(req), 20)) return send(res, 429, { error: 'That\u2019s a lot of coins. Try again in an hour.' }); if (checking) return send(res, 429, { error: 'Checking another coin first. Try again in a few seconds.' });
  checking = mint; try { const r = await runCheck(mint); if (r.error) return send(res, 422, r); checks.set(mint, r); if (checks.size > 300) checks.delete(checks.keys().next().value); send(res, 200, r); } catch (e) { send(res, 502, { error: 'Solana didn\u2019t answer. Try again in a minute.' }); } finally { checking = null; }
}

/* ---------- everybody listening ---------- */
const streams = new Set(), perIp = new Map();
function stream(req, res) {
  const ip = clientIp(req), n = perIp.get(ip) || 0; if (n >= 8 || streams.size >= 5000) return send(res, 429, { error: 'Too many open pages.' });
  perIp.set(ip, n + 1);
  res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
  res.write('retry: 4000\n\nevent: pulse\ndata: ' + JSON.stringify(C.pulse(Date.now())) + '\n\n'); streams.add(res);
  res.on('close', () => { streams.delete(res); const m = (perIp.get(ip) || 1) - 1; if (m > 0) perIp.set(ip, m); else perIp.delete(ip); });
}
function cast(ev, data) { const line = 'event: ' + ev + '\ndata: ' + JSON.stringify(data) + '\n\n'; for (const r of streams) { try { if (r.writableLength < 262144) r.write(line); } catch (e) { streams.delete(r); } } }
let bare = true; const castPeople = () => { const p = C.people(); if (p.length || !bare) cast('people', p); bare = !p.length; };

/* ---------- what the page asks for ---------- */
const LINKS = (r, s) => (r.demo ? null : (s && s.links) || (cfg().cluster === 'mainnet' ? { trade: (venueOf(r) === 'pump' ? 'https://pump.fun/coin/' : 'https://raydium.io/launchpad/token/?mint=') + r.mint, chart: 'https://dexscreener.com/solana/' + r.mint, gmgn: 'https://gmgn.ai/sol/token/' + r.mint } : { trade: 'https://explorer.solana.com/address/' + r.mint + '?cluster=devnet' }));
const roofs = () => noteStore.read() || { list: [], muted: {}, last: {} };
const roofOf = (r) => { if (r.roof) return r.roof; const d = roofs(); if (d.muted[r.mint]) return ''; const n = d.list.find((x) => x.mint === r.mint); return n ? n.text : ''; };
function brief(r, now) {
  const s = stats.get(r.mint) || {}, j = human(r);
  return { n: r.n, mint: r.mint, symbol: r.symbol || '', name: r.name || '', img: r.img || '', at: r.at || null, venue: r.venue ? venueOf(r) : null, founder: !!r.founder, demo: !!r.demo, curve: s.curve ? +s.curve.progress.toFixed(1) : null, graduated: !!(s.curve && s.curve.complete), mcapSol: s.mcapSol || null, mcapUsd: s.mcapUsd || null, holders: s.holders ? s.holders.count : null, score: j.score, wallets: j.wallets, bots: j.bot, humans: j.human, unsure: j.unsure, residents: C.residents(r.mint, now).length, roof: roofOf(r) };
}
const meOf = (vid) => { const h = vid && C.human(vid); return h ? { n: h.n, off: h.off, home: h.home, met: h.met.length, rolls: h.rolls } : null; };
const noticeStore = store('notice.json'), recent = (m, ms) => (m && Date.now() - m.at < ms ? { ...m, age: Date.now() - m.at } : null);
function cityApi(req, res) {
  lastLook = Date.now(); const now = lastLook, op = openState(), q = new URL(req.url, 'http://x').searchParams, vid = q.get('v') || ''; if (vid && q.get('first')) visitors.seen(vid, true);
  send(res, 200, { now, cluster: cfg().cluster, open: op.open, opensAt: op.opensAt, building: launch.publicOn(), towers: coins().map((r) => ({ ...brief(r, now), lit: windows(r, now), res: C.residents(r.mint, now).map((h) => [h.up ? 1 : 0, h.holds ? 1 : 0]).slice(0, 40) })), counted: C.counted(), me: meOf(vid), rolls: C.S.rolls.slice(-24), echoes: C.S.echoes, log: C.S.log.slice(-12), notice: recent(noticeStore.read(), 900000), sound: !off('SOUND'), demo: demoOn(), pulse: C.pulse(now) });
}
function towerApi(req, res, key) {
  const r = findCoin(key); if (!r) return send(res, 404, { error: 'There is no tower like that.' });
  lastLook = Date.now(); wanted.set(r.mint, lastLook); const s = stats.get(r.mint) || {}, by = new Map(human(r).list.map((x) => [x.w.slice(0, 4) + '\u2026' + x.w.slice(-4), x.kind]));
  send(res, 200, { ...brief(r, lastLook), about: r.about || metaOf(r).description || '', count: tidy(human(r)), trades: (s.trades || []).slice(0, 10).map((t) => ({ ...t, kind: by.get(t.wallet) || null })), safety: s.safety || null, volume24hUsd: s.volume24hUsd || null, liquidityUsd: s.liquidityUsd || null, links: LINKS(r, s), living: C.residents(r.mint, lastLook), canProve: !r.demo });
}
const VID = /^[a-z0-9]{12,40}$/i;
async function withVid(req, res, max, what) { const b = await jsonBody(req, res, 2048); if (!b) return null; if (!VID.test(b.v || '')) { send(res, 400, { error: 'Reload the page.' }); return null; } if (what && limited(what + ':' + clientIp(req), max)) { send(res, 429, { error: 'That is enough for now.' }); return null; } return b; }
const answers = {
  async stand(req, res) { const b = await withVid(req, res); if (!b) return; if (b.gone) { C.leave(b.v); return send(res, 200, { ok: true }); } send(res, 200, { id: C.stand(b.v, b.p, clientIp(req)) }); },
  async begin(req, res) { const b = await withVid(req, res, 60, 'test'); if (!b) return; const t = tests.start(); send(res, t ? 200 : 503, t || { error: 'Too many people at once. Try again.' }); },
  async tapped(req, res) {
    const b = await withVid(req, res); if (!b) return; const r = tests.finish(b.id, b.gaps); if (r.error) return send(res, 400, r); if (!r.pass) return send(res, 200, r);
    if (!C.human(b.v) && limited('admit:' + clientIp(req), 8)) return send(res, 429, { error: 'That\u2019s a lot of people at one address. Try again in an hour.' });
    const h = C.admit(b.v, r.off); saveCity(); send(res, 200, { ...r, me: meOf(b.v), again: !!h.again, pop: C.pulse(Date.now()).pop });
  },
  async wave(req, res) { const b = await withVid(req, res, 600, 'wave'); if (!b) return; const r = C.wave(b.v, Number(b.id)); send(res, r.error ? 404 : 200, r); },
  async home(req, res) { const b = await withVid(req, res, 60, 'home'); if (!b) return; const t = findCoin(b.mint); if (!t) return send(res, 404, { error: 'There is no tower like that.' }); const r = C.settle(b.v, t); if (r.ok) { saveCity(); cast('change', {}); } send(res, r.error ? 403 : 200, r); },
  async here(req, res) { const b = await withVid(req, res); if (!b) return; const r = C.answer(b.v); send(res, r.error ? 409 : 200, r); },
};

/* ---------- wallets: showing you hold a coin, and writing on its roof ---------- */
const notes = makeNotes(SECRET), COOL = Number(process.env.ROOF_COOLDOWN_MS) || 600000;
async function walletApi(req, res, mint, what) {
  const r = findCoin(mint); if (!r || r.demo) return send(res, 404, { error: 'There is no tower like that.' });
  const host = hostOf(req);
  if (what === 'nonce') { if (limited('nonce:' + clientIp(req), 60)) return send(res, 429, { error: 'Too many tries. Wait a while.' }); const n = notes.nonce(mint); return send(res, 200, { nonce: n, message: notes.message(host, mint, n) }); }
  const b = await jsonBody(req, res, 2048); if (!b) return;
  const creators = [r.wallet, r.founder ? cfg().founderWallet : ''].filter(Boolean);
  if (what === 'verify') {
    const w = String(b.wallet || ''), t = notes.session(host, mint, w, String(b.nonce || ''), String(b.signature || '')); if (!t) return send(res, 400, { error: 'The signature didn\u2019t check out. Try again.' });
    let holds = 0; try { const a = await rpc('getTokenAccountsByOwner', [w, { mint }, { encoding: 'jsonParsed' }]); for (const x of (a && a.value) || []) holds += Number(x.account.data.parsed.info.tokenAmount.uiAmount) || 0; } catch (e) { return send(res, 502, { error: 'Solana didn\u2019t answer. Try again in a minute.' }); }
    const h = VID.test(b.v || '') ? C.human(b.v) : null; if (h) { if (holds > 0) h.holds[mint] = true; else delete h.holds[mint]; saveCity(); cast('change', {}); }
    return send(res, 200, { ok: true, holds, creator: creators.includes(w), token: creators.includes(w) ? t : null });
  }
  if (off('ROOFS')) return send(res, 403, { error: 'Roof signs are switched off.' });
  const w = notes.check(b.token, mint); if (!w || !creators.includes(w)) return send(res, 401, { error: 'Only the wallet that launched this coin can write on its roof.' });
  const d = roofs(); d.last = d.last || {}; if (d.muted[mint]) return send(res, 403, { error: 'This roof can\u2019t be written on right now.' });
  const left = (d.last[mint] || 0) + COOL - Date.now(); if (left > 0) return send(res, 429, { error: 'The paint is still wet. Try again in ' + Math.ceil(left / 60000) + ' min.' });
  const t = notes.clean(b.text); if (t.error) return send(res, 400, { error: t.error }); if (t.text.length > 32) return send(res, 400, { error: 'Keep it to 32 characters, so people can read it from the street.' });
  const n = { id: Date.now(), mint, n: r.n, s: r.symbol, text: t.text.toUpperCase(), at: Date.now() }; d.list.unshift(n); d.list = d.list.slice(0, 300); d.last[mint] = n.at; noteStore.write(d); cast('change', {}); send(res, 200, { ok: true, note: n });
}

/* ---------- the office (admin) ---------- */
const visitors = makeVisitors({ file: path.join(DATA_DIR, 'visitors.json'), secret: SECRET });
const admin = {
  state(req, res) {
    const c = cfg(), now = Date.now(), rows = [];
    for (const pub of [false, true]) { const d = loadBook(c, pub); for (const k of Object.keys(d.launched)) { const L = d.launched[k]; rows.push({ id: k, pub, state: 'launched', n: L.n, venue: venueOf(L), shareBps: L.shareBps || 0, name: L.name, symbol: L.symbol, mint: L.mint, dev: L.wallet, at: L.at }); } if (!pub) for (const k of Object.keys(d.holds)) rows.push({ id: k, pub, state: 'held', dev: d.holds[k].wallet, holdSeconds: Math.max(0, Math.round((d.holds[k].until - now) / 1000)) }); }
    rows.sort((a, b) => (b.at || Infinity) - (a.at || Infinity)); const f = founder(), t = roofs();
    send(res, 200, { cluster: c.cluster, maxBuy: c.maxBuy, program: chain.PROGRAMS[c.cluster], platformId: core.platformFor(c), ownPlatform: !!c.platformId, pump: c.pump, devnetProxy: c.cluster === 'devnet' && !!core.devnetRpc(), rows, founder: f ? { mint: f.mint, symbol: f.symbol, demo: !!f.demo } : null, open: openState(), building: launch.publicOn(), roofs: t.list.slice(0, 30), muted: t.muted, notice: noticeStore.read(), people: C.here.size, streams: streams.size, pop: C.pulse(now).pop, counted: C.counted(), entries: entries(), demo: demoOn(), openDoor: core.adminOpen(), persistent: DATA_DIR === '/data' || !!process.env.DATA_DIR, privateRpc: !!(c.cluster === 'mainnet' ? c.rpc : core.devnetRpc()) });
  },
  visitors(req, res) { send(res, 200, { ok: true, now: streams.size, ...visitors.stats() }); },
  notice(req, res, b) {
    const t = String(b.text || '').replace(/\s+/g, ' ').trim(); if (!t) { noticeStore.drop(); cast('notice', null); return send(res, 200, { ok: true, cleared: true }); }
    if (t.length > 180 || /[<>]/.test(t)) return send(res, 400, { error: 'Up to 180 characters, without < or >.' });
    const m = { id: Date.now(), text: t, at: Date.now() }; noticeStore.write(m); cast('notice', m); send(res, 200, { ok: true, ...m });
  },
  roll(req, res) { if (C.pulse(Date.now()).roll) return send(res, 409, { error: 'A roll call is already running.' }); C.begin(Date.now()); send(res, 200, { ok: true }); },
  open(req, res, b) {
    const s = gateStore();
    if (b.what === 'open') s.write({ shut: false }); else if (b.what === 'shut') s.write({ shut: true });
    else { const at = Number(b.at); if (!Number.isFinite(at) || at < Date.now() + 60000 || at > Date.now() + 60 * 86400000) return send(res, 400, { error: 'Pick a time between a minute and 60 days from now.' }); s.write({ shut: true, opensAt: at }); }
    tick(); change(); send(res, 200, { ok: true, open: openState() });
  },
  roof(req, res, b) { const d = roofs(); if (b.remove) d.list = d.list.filter((x) => x.id !== Number(b.remove)); if (typeof b.mute === 'string' && B58_RE.test(b.mute)) { if (b.on === false) delete d.muted[b.mute]; else d.muted[b.mute] = Date.now(); } noteStore.write(d); cast('change', {}); send(res, 200, { ok: true, roofs: d.list.slice(0, 30), muted: d.muted }); },
  posts(req, res) { const now = Date.now(); send(res, 200, { ok: true, posts: writePosts({ url: baseUrl(req), towers: coins().map((r) => brief(r, now)), founder: founder(), pop: C.pulse(now).pop, counted: C.counted(), lastRoll: C.S.rolls[C.S.rolls.length - 1], opensAt: openState().opensAt, now }) }); },
};

/* ---------- pages and files ---------- */
const PAGE = { 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'same-origin', 'Content-Security-Policy': "frame-ancestors 'none'; object-src 'none'; base-uri 'self'", 'Permissions-Policy': 'camera=(), microphone=(), geolocation=()' };
const TYPES = { '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.txt': 'text/plain; charset=utf-8' };
const BUILD = (() => { try { return fs.readFileSync(path.join(DIST, 'build.txt'), 'utf8'); } catch (e) { return 'dev'; } })();
const zipped = new Map();
function file(req, res, f, extra) {
  let st; try { st = fs.statSync(f); } catch (e) { return send(res, 404, 'Not found'); }
  const ext = path.extname(f), etag = '"' + st.size.toString(36) + '-' + Math.round(st.mtimeMs).toString(36) + '"', h = { 'Content-Type': TYPES[ext] || 'application/octet-stream', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-cache', ETag: etag, ...extra };
  if (req.headers['if-none-match'] === etag) { res.writeHead(304, h); return res.end(); }
  if (/\.(js|css|svg)$/.test(ext) && /\bgzip\b/.test(req.headers['accept-encoding'] || '')) { const k = f + etag; if (!zipped.has(k)) zipped.set(k, zlib.gzipSync(fs.readFileSync(f), { level: 8 })); h['Content-Encoding'] = 'gzip'; h.Vary = 'Accept-Encoding'; res.writeHead(200, h); return res.end(zipped.get(k)); }
  res.writeHead(200, h); res.end(fs.readFileSync(f));
}
function page(req, res, name, m = {}, status = 200, extra) {
  let html; try { html = fs.readFileSync(path.join(PUBLIC, name + '.html'), 'utf8'); } catch (e) { return send(res, 404, 'Not found'); }
  const base = baseUrl(req), title = m.title || 'THE LAST HUMANS', desc = m.desc || 'The internet died years ago and almost everybody online is a bot. We\u2019re counting who\u2019s left. A Solana memecoin launchpad you can walk around in.', img = base + (m.img || '/og.png');
  const head = `<title>${esc(title)}</title><meta name="description" content="${esc(desc)}"><meta property="og:type" content="website"><meta property="og:site_name" content="THE LAST HUMANS"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${esc(base + (m.path || '/'))}"><meta property="og:image" content="${esc(img)}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(title)}"><meta name="twitter:description" content="${esc(desc)}"><meta name="twitter:image" content="${esc(img)}"><meta name="theme-color" content="#0b5c47"><link rel="icon" href="/favicon.svg" type="image/svg+xml">`;
  html = html.replace('<!--HEAD-->', () => head).split('%B%').join(BUILD);
  res.writeHead(status, { 'Content-Type': 'text/html; charset=utf-8', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-cache', ...PAGE, ...extra }); res.end(html);
}
const pngs = new Map();
function png(res, key, make) { let b = pngs.get(key); if (!b) { b = make(); pngs.set(key, b); if (pngs.size > 120) pngs.delete(pngs.keys().next().value); } res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=600', 'X-Content-Type-Options': 'nosniff' }); res.end(b); }
const logoOf = (r) => { const m = /\/images\/([a-f0-9]{16}\.png)$/.exec(r.img || ''); if (m) { try { return fs.readFileSync(path.join(IMG_DIR, m[1])); } catch (e) { /* none */ } } return null; };
const popNow = () => C.pulse(Date.now()).pop;
function siteCard(req, res) { const host = hostOf(req), pop = popNow(); png(res, ['site', host, pop].join('|'), () => cards.signCard({ host, pop })); }
const scoreLine = (s, need) => (s === null ? 'Not enough wallets to count yet' : verdict(s));
function towerCard(req, res, key) { const r = findCoin(key); if (!r) return siteCard(req, res); const j = human(r), host = hostOf(req); png(res, ['tower', r.mint, j.score, host].join('|'), () => cards.scoreCard({ host, symbol: r.symbol || '?', name: r.name || '', score: j.score, line: r.demo ? 'Example. Not a coin.' : scoreLine(j.score), logo: logoOf(r) })); }
function humanCard(req, res, n) { const h = C.byN(Number(n)); if (!h) return siteCard(req, res); const host = hostOf(req); png(res, ['human', h.n, h.off, host].join('|'), () => cards.humanCard({ host, n: h.n, off: h.off })); }
function checkCard(req, res, mint) { const r = checks.get(mint); if (!r) return siteCard(req, res); const host = hostOf(req); png(res, ['check', mint, r.at, host].join('|'), () => cards.scoreCard({ host, symbol: r.symbol || mint.slice(0, 4), name: r.name || '', score: r.score, line: scoreLine(r.score), logo: null })); }
function towerPage(req, res, key) {
  const r = findCoin(key); if (!r) { res.writeHead(302, { Location: '/', 'Cache-Control': 'no-store' }); return res.end(); }
  const j = human(r); page(req, res, 'index', { title: '$' + (r.symbol || r.n) + (j.score === null ? '' : ' looks ' + j.score + '% human'), desc: (r.name ? r.name + ' has' : 'It has') + ' a tower in the city of the last humans. Every lit window is a real wallet.', img: '/og/tower/' + r.n + '.png', path: '/tower/' + r.n });
}

const POSTS = {
  '/api/launch/state': launch.publicLaunchState, '/api/launch/challenge': (q, r) => launch.challenge(q, r, true), '/api/launch/reserve': (q, r) => launch.reserve(q, r, true), '/api/launch/metadata': (q, r) => launch.createMetadata(q, r, true), '/api/launch/launched': (q, r) => launch.launched(q, r, true), '/api/launch/release': (q, r) => launch.releaseHold(q, r, true),
  '/api/admin/challenge': (q, r) => launch.challenge(q, r, false), '/api/admin/reserve': (q, r) => launch.reserve(q, r, false), '/api/admin/metadata': (q, r) => launch.createMetadata(q, r, false), '/api/admin/launched': (q, r) => launch.launched(q, r, false), '/api/admin/release': (q, r) => launch.releaseHold(q, r, false), '/api/admin/attach': launch.adminAttach, '/api/admin/remove': launch.adminRemove,
};
for (const k of Object.keys(answers)) POSTS['/api/' + k] = answers[k];
for (const k of Object.keys(admin)) POSTS['/api/admin/' + k] = async (req, res) => { if (!guardAdmin(req, res)) return; const b = await jsonBody(req, res, 4096); if (b) admin[k](req, res, b); };

const server = http.createServer(async (req, res) => {
  try {
    const p = decodeURIComponent(new URL(req.url, 'http://x').pathname); let m;
    if (req.method === 'POST') {
      if (Object.prototype.hasOwnProperty.call(POSTS, p)) return await POSTS[p](req, res);
      if ((m = /^\/api\/rpc\/(mainnet|devnet)$/.exec(p))) return await launch.rpcProxy(req, res, m[1]);
      if ((m = /^\/api\/tower\/([1-9A-HJ-NP-Za-km-z]{32,44})\/(nonce|verify|roof)$/.exec(p))) return await walletApi(req, res, m[1], m[2]);
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Method not allowed');
    switch (p) {
      case '/': return page(req, res, 'index');
      case '/towers': return page(req, res, 'towers', { title: 'Every tower, THE LAST HUMANS', desc: 'Every coin in the city, by how human its trading looks.', path: '/towers' });
      case '/build': return page(req, res, 'build', { title: 'Build a tower, THE LAST HUMANS', desc: 'Launch a Solana coin from your own wallet. It gets a tower, and a window lights for every wallet that trades it.', path: '/build' });
      case '/check': return page(req, res, 'check', { title: 'How human is that coin?', desc: 'Paste any Solana coin. We read its latest trades and estimate how many of the wallets are people.', path: '/check' });
      case '/census': return page(req, res, 'census', { title: 'The census, THE LAST HUMANS', desc: 'How many people are left, every roll call, and the log of Human #1.', path: '/census' });
      case '/rules': return page(req, res, 'rules', { title: 'What\u2019s real, THE LAST HUMANS', desc: 'What the numbers mean, how they are worked out, and which parts are only a story.', path: '/rules' });
      case '/admin': return page(req, res, 'office', { title: 'The office, THE LAST HUMANS' }, 200, { 'X-Robots-Tag': 'noindex', 'Cache-Control': 'no-store' });
      case '/launch': res.writeHead(302, { Location: '/build' }); return res.end();
      case '/api/city': return cityApi(req, res);
      case '/api/stream': return stream(req, res);
      case '/api/census': { const now = Date.now(); return send(res, 200, { pop: popNow(), counted: C.counted(), met: C.S.met, rolls: C.S.rolls, recent: Object.values(C.S.humans).sort((a, b) => b.n - a.n).slice(0, 24).map((h) => ({ n: h.n, off: h.off, at: h.at })), entries: history.read(entries()), now }); }
      case '/api/health': return send(res, 200, { ok: true });
      case '/og.png': return siteCard(req, res);
      case '/robots.txt': return send(res, 200, 'User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/\n');
    }
    if ((m = /^\/tower\/(\$?[A-Za-z0-9._-]{1,44})\/?$/.exec(p))) return towerPage(req, res, m[1]);
    if ((m = /^\/human\/(\d{1,7})$/.exec(p))) { const h = C.byN(Number(m[1])); if (!h) { res.writeHead(302, { Location: '/', 'Cache-Control': 'no-store' }); return res.end(); } return page(req, res, 'index', { title: 'Human #' + h.n + ' is alive', desc: 'They were ' + h.off + ' milliseconds off. A machine wouldn\u2019t be. Are you still there?', img: '/og/human/' + h.n + '.png', path: '/human/' + h.n }); }
    if ((m = /^\/check\/([1-9A-HJ-NP-Za-km-z]{32,44})$/.exec(p))) { const c = checks.get(m[1]); return page(req, res, 'check', { title: c && c.score !== null ? '$' + (c.symbol || m[1].slice(0, 4)) + ' looks ' + c.score + '% human' : 'How human is this coin?', desc: 'An estimate from its latest trades. Check any Solana coin.', img: c ? '/og/check/' + m[1] + '.png' : undefined, path: '/check/' + m[1] }); }
    if ((m = /^\/api\/tower\/(\$?[A-Za-z0-9._-]{1,44})$/.exec(p))) return towerApi(req, res, m[1]);
    if ((m = /^\/api\/check\/([1-9A-HJ-NP-Za-km-z]{32,44})$/.exec(p))) return await checkApi(req, res, m[1]);
    if ((m = /^\/og\/tower\/([A-Za-z0-9._-]{1,44})\.png$/.exec(p))) return towerCard(req, res, m[1]);
    if ((m = /^\/og\/human\/(\d{1,7})\.png$/.exec(p))) return humanCard(req, res, m[1]);
    if ((m = /^\/og\/check\/([1-9A-HJ-NP-Za-km-z]{32,44})\.png$/.exec(p))) return checkCard(req, res, m[1]);
    if ((m = /^\/(launch|city|build|towers|check|census|office)\.js$/.exec(p))) return fs.existsSync(path.join(DIST, m[1] + '.js')) ? file(req, res, path.join(DIST, m[1] + '.js'), new URL(req.url, 'http://x').searchParams.get('b') === BUILD ? { 'Cache-Control': 'public, max-age=604800, immutable' } : {}) : send(res, 404, 'Not built yet. Run npm run build.');
    if ((m = /^\/(city\.css|favicon\.svg|fonts\/[a-z0-9-]+\.woff2|fonts\/LICENSES\.txt)$/.exec(p))) return file(req, res, path.join(PUBLIC, m[1]), /^fonts/.test(m[1]) ? { 'Cache-Control': 'public, max-age=604800' } : {});
    if ((m = /^\/demo\/(\d{1,2})\.svg$/.exec(p)) && Number(m[1]) < COUNT) { res.writeHead(200, { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'public, max-age=3600' }); return res.end(demoSvg(Number(m[1]))); }
    if ((m = /^\/metadata\/([a-f0-9]{16})\.json$/.exec(p))) return file(req, res, path.join(META_DIR, m[1] + '.json'), { 'Access-Control-Allow-Origin': '*' });
    if ((m = /^\/images\/([a-f0-9]{16})\.png$/.exec(p))) return file(req, res, path.join(IMG_DIR, m[1] + '.png'), { 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'public, max-age=86400' });
    return send(res, 404, 'Not found');
  } catch (e) {
    if (e instanceof URIError || e.code === 'ERR_INVALID_URL') return send(res, 400, 'Bad request');
    console.error(e); if (!res.headersSent) send(res, 500, { error: 'Server error.' });
  }
});

tick();
if (demoOn()) coins().filter((r) => r.demo).forEach((r) => take(r, getDemo().snap(r.mint, Date.now())));
for (const [fn, ms] of [[tick, 1000], [castPeople, 700], [() => cast('pulse', C.pulse(Date.now())), 3000], [() => { poll().catch((e) => log(e.message)); }, 2500], [saveCity, 20000], [saveTraces, 45000]]) setInterval(() => { try { fn(); } catch (e) { console.error(e); } }, ms).unref();
process.on('SIGTERM', () => { try { saveCity(); saveTraces(); visitors.save(); } catch (e) { /* leaving */ } process.exit(0); });
if (require.main === module) server.listen(PORT, '0.0.0.0', () => {
  console.log('THE LAST HUMANS on ' + PORT + ', ' + cfg().cluster + ', data in ' + DATA_DIR + (demoOn() ? ', with example coins' : ''));
  if (core.adminOpen()) console.warn('ADMIN_OPEN is on: the office accepts any password.'); else if (!env('ADMIN_TOKEN')) console.log('ADMIN_TOKEN is not set: the office is locked.');
});
module.exports = server; module.exports._ = { C, tick, stats, take, findCoin, coins, human, checks };
