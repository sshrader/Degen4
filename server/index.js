'use strict';
// THE DEEP END. The pool at /, feeding it (the launcher) at /feed, every eye as a list at /eyes, the office at /admin.
const http = require('http');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const core = require('./core');
const chain = require('./chain');
const live = require('./live');
const cards = require('./cards');
const notebook = require('./notebook');
const writePosts = require('./posts');
const { makePool, ITEMS } = require('./pool');
const { makeMouth } = require('./mouth');
const { makeNotes } = require('./notes');
const { makeDemo, demoSvg, COUNT } = require('./demo');
const { makeVisitors } = require('./visitors');
const { env, cfg, rpcUrl, venueOf, limited, clientIp, send, jsonBody, baseUrl, hostOf, guardAdmin, loadBook, esc, on, off, store, PUBLIC, DIST, META_DIR, IMG_DIR, DATA_DIR, SECRET, B58_RE } = core;

const PORT = Number(process.env.PORT) || 3000, TEST = process.env.NODE_ENV === 'test', log = (...a) => { if (!TEST) console.log(...a); };

/* ---------- the chain ---------- */
async function rpc(method, params, tries = 3) {
  const url = rpcUrl(cfg()); let last;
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
async function fetchJson(u) { const r = await fetch(u, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(7000) }); if (!r.ok) throw new Error(u.split('/')[2] + ' ' + r.status); return r.json(); }
let SOL = { at: 0, v: null };
async function solUsd() { // the first free source that answers, kept for a minute
  if (Date.now() - SOL.at < 60000) return SOL.v;
  SOL.at = Date.now();
  for (const t of [async () => +(await fetchJson('https://api.coinbase.com/v2/prices/SOL-USD/spot')).data.amount, async () => +(await fetchJson('https://api.coingecko.com/api/v3/simple/price?ids=solana&vs_currencies=usd')).solana.usd]) { try { const v = await t(); if (v > 0) { SOL.v = v; return v; } } catch (e) { /* next */ } }
  return SOL.v;
}

/* ---------- open or closed ---------- */
// While the pool is closed people can look at it, with its one eye, but no coins show and nobody can feed it.
const gateStore = () => store('open-' + cfg().cluster + '.json');
function openState() {
  const s = gateStore().read(), now = Date.now();
  if (s && s.opensAt && now >= s.opensAt) return { open: true, opensAt: s.opensAt };
  if (s && s.shut) return { open: false, opensAt: s.opensAt || null };
  if (!s && env('POOL').toLowerCase() === 'closed') return { open: false, opensAt: null };
  return { open: true, opensAt: null };
}
const isOpen = () => openState().open;

/* ---------- what it has eaten ---------- */
const demoOn = () => on('DEMO') && cfg().cluster !== 'mainnet';
let demo = null; const getDemo = () => demo || (demo = makeDemo(Date.now()));
let memo = { at: 0, key: '', list: [] };
function coins() { // the first eye, then in the order they were eaten
  const c = cfg(), key = [c.cluster, c.tokenCa, c.founderWallet, c.tokenSymbol, demoOn(), isOpen()].join('|');
  if (Date.now() - memo.at < 1000 && memo.key === key) return memo.list;
  const seen = new Set(), all = [];
  if (isOpen()) {
    const a = Object.values(loadBook(c).launched).map((l) => ({ ...l, from: 'admin' })), b = Object.values(loadBook(c, true).launched).map((l) => ({ ...l, from: 'public' }));
    a.concat(b).sort((x, y) => x.at - y.at).forEach((l) => { if (l.mint && !seen.has(l.mint)) { seen.add(l.mint); all.push(l); } });
  }
  // The first eye: TOKEN_CA, else the first coin FOUNDER_WALLET launched here, else the first coin launched from the office.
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
function metaOf(r) { const m = /\/images\/([a-f0-9]{16})\.png$/.exec(r.img || ''); if (!m) return {}; if (!metas.has(m[1])) { let j = {}; try { j = JSON.parse(fs.readFileSync(path.join(META_DIR, m[1] + '.json'), 'utf8')); } catch (e) { /* none */ } metas.set(m[1], j); } return metas.get(m[1]); }
const metas = new Map(), about = (r) => r.about || metaOf(r).description || '';

/* ---------- the creature ---------- */
const stats = new Map(), statOf = (m) => { const s = stats.get(m); return s && s.curve ? { curve: s.curve.progress, graduated: s.curve.complete } : null; };
const poolStore = store('pool-' + cfg().cluster + '.json'), noteStore = store('taught.json'), saidStore = store('said-' + cfg().cluster + '.json'), forgetStore = store('forgotten.json'), deepStore = store('open-pages-' + cfg().cluster + '.json');
const P = makePool({ saved: poolStore.read(), coins, stat: statOf, hours: () => { const n = Number(env('SLEEP_HOURS')); return n >= 0.05 && n <= 720 ? n : 24; }, onEvent: (e) => cast('event', e), onSpeak: () => speak() });
const savePool = () => poolStore.write(P.S);

/* ---------- its mouth ---------- */
const mouth = makeMouth();
const taught = () => noteStore.read() || { list: [], muted: {}, last: {} };
function learn() { const t = taught(); mouth.learn(coins().slice().sort((a, b) => (a.at || 0) - (b.at || 0)).map((r) => ({ n: r.n, s: r.symbol || '', texts: [r.name || '', about(r), ...t.list.filter((x) => x.mint === r.mint).map((x) => x.text)] })), (forgetStore.read() || { words: [] }).words); }
const saids = () => saidStore.read() || { seq: 0, list: [] };
function speak(word, more) {
  if (off('SPEECH')) return null;
  learn(); const d = saids(), text = mouth.speak(word), s = { id: ++d.seq, text, at: Date.now(), to: word || null, parts: mouth.whose(text).map((x) => ({ w: x.w, n: x.n, s: x.s })), ...more };
  d.list.unshift(s); d.list = d.list.slice(0, 400); saidStore.write(d); cast('said', s); P.quiet(45000 + Math.random() * 60000); return s;
}

let wasOpen = null, mark = null;
function tick() {
  const op = isOpen(); P.tick(Date.now());
  if (wasOpen !== null && op !== wasOpen) { memo.at = 0; P.sync(); P.say(op ? 'opened' : 'closed', {}); cast('change', {}); }
  wasOpen = op;
}
const pagesOpen = () => { const d = P.depth().feet, forced = parseInt(env('PAGES'), 10), had = (deepStore.read() || {}).n || 0, demoing = demoOn(), n = Math.max(notebook.open(d), forced > 0 ? Math.min(forced, notebook.PAGES.length) : 0); if (!demoing && !(forced > 0) && n > had) deepStore.write({ n }); return demoing ? n : Math.max(n, had); };
function watchMark() { const n = pagesOpen(); if (mark !== null && n > mark) { P.say('rose', { feet: Math.ceil(P.depth().feet), page: notebook.PAGES[n - 1].title }); cast('change', {}); } mark = n; }
const change = () => { memo.at = 0; P.sync(); learn(); savePool(); cast('change', {}); };
const nextEye = () => { const c = cfg(); let n = 0; for (const p of [false, true]) for (const l of Object.values(loadBook(c, p).launched)) if (l.n < 5000) n = Math.max(n, l.n || 0); return n + 1; };
const launch = require('./launch')({
  isOpen, nextEye, changed: change,
  swallow(rec) { memo.at = 0; const r = findCoin(rec.mint); if (!r) { change(); return rec.n; } delete P.S.eyes[r.mint]; P.sync(); learn(); P.fed({ ...r, img: r.img || '' }); savePool(); setTimeout(() => cast('change', {}), 200).unref(); log('Fed: eye ' + r.n + ', $' + rec.symbol + ' ' + rec.mint); return r.n; },
});

/* ---------- feeling the coins ---------- */
// Each coin has its own copy of the live feed. While anyone is at the pool, one is read at a time: eyes with a light on them
// and the first eye first, then whichever has waited longest.
const feeds = new Map(); let polling = 0, lastLook = 0;
const newFeed = () => live.makeFeed({ rpc, cluster: () => cfg().cluster, rpcUrl: () => rpcUrl(cfg()), solUsd, fetchJson });
function take(r, s) {
  if (!s || !s.coin) return;
  stats.set(r.mint, { ...s, read: Date.now(), tried: (stats.get(r.mint) || {}).tried });
  const fresh = P.trades(r.mint, (s.trades || []).map((t) => ({ sig: t.sig, side: t.side, sol: t.sol, wallet: t.wallet, at: t.at })));
  fresh.filter((t) => Date.now() - t.at < 120000).slice(-6).forEach((t) => cast('trade', { n: r.n, s: r.symbol || '', side: t.side, sol: +t.sol.toFixed(3), w: t.wallet, at: t.at }));
}
async function readCoin(r) {
  if (r.demo) return take(r, getDemo().snap(r.mint, Date.now()));
  let f = feeds.get(r.mint); if (!f) { f = newFeed(); feeds.set(r.mint, f); if (feeds.size > 400) feeds.delete(feeds.keys().next().value); }
  take(r, await f.get({ mint: r.mint, symbol: r.symbol, name: r.name, dev: r.wallet }));
}
async function poll() {
  const now = Date.now(); if (demoOn()) coins().filter((r) => r.demo).forEach((r) => take(r, getDemo().snap(r.mint, now)));
  if (polling >= 2 || (!streams.size && now - lastLook > 60000)) return;
  const lit = new Set([...P.here.values()].map((v) => v.m).filter(Boolean));
  const next = coins().filter((r) => !r.demo).map((r) => ({ r, s: (now - ((stats.get(r.mint) || {}).tried || 0)) * (r.founder ? 5 : lit.has(r.mint) ? 6 : 1) })).sort((a, b) => b.s - a.s)[0];
  if (!next || next.s < 6000) return;
  const st = stats.get(next.r.mint) || {}; st.tried = now; stats.set(next.r.mint, st); polling++;
  try { await readCoin(next.r); } catch (e) { log('feed ' + next.r.mint + ': ' + e.message); } finally { polling--; }
}

/* ---------- everybody at the edge ---------- */
const streams = new Set(), perIp = new Map();
function stream(req, res) {
  const ip = clientIp(req), n = perIp.get(ip) || 0; if (n >= 8 || streams.size >= 5000) return send(res, 429, { error: 'Too many open pages.' });
  perIp.set(ip, n + 1);
  res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
  res.write('retry: 4000\n\nevent: pulse\ndata: ' + JSON.stringify(P.pulse(Date.now())) + '\n\n'); streams.add(res);
  res.on('close', () => { streams.delete(res); const m = (perIp.get(ip) || 1) - 1; if (m > 0) perIp.set(ip, m); else perIp.delete(ip); });
}
function cast(ev, data) { const line = 'event: ' + ev + '\ndata: ' + JSON.stringify(data) + '\n\n'; for (const r of streams) { try { if (r.writableLength < 262144) r.write(line); } catch (e) { streams.delete(r); } } }
let dark = true; const castBeams = () => { const b = P.beams(); if (b.length || !dark) cast('beams', b); dark = !b.length; };

/* ---------- what the page asks for ---------- */
const LINKS = (r, s) => (r.demo ? null : (s && s.links) || (cfg().cluster === 'mainnet' ? { trade: (venueOf(r) === 'pump' ? 'https://pump.fun/coin/' : 'https://raydium.io/launchpad/token/?mint=') + r.mint, chart: 'https://dexscreener.com/solana/' + r.mint, gmgn: 'https://gmgn.ai/sol/token/' + r.mint } : { trade: 'https://explorer.solana.com/address/' + r.mint + '?cluster=devnet' }));
function brief(r, now) {
  const s = stats.get(r.mint) || {};
  return { n: r.n, mint: r.mint, symbol: r.symbol || '', name: r.name || '', img: r.img || '', at: r.at || null, venue: r.venue ? venueOf(r) : null, founder: !!r.founder, demo: !!r.demo, ...P.state(r, now), curve: s.curve ? +s.curve.progress.toFixed(1) : null, graduated: !!(s.curve && s.curve.complete), mcapSol: s.mcapSol || null, mcapUsd: s.mcapUsd || null, holders: s.holders ? s.holders.count : null };
}
const noticeStore = store('notice.json'), recent = (m, ms) => (m && Date.now() - m.at < ms ? { ...m, age: Date.now() - m.at } : null);
function poolApi(req, res) {
  lastLook = Date.now(); const now = lastLook, op = openState(), vid = new URL(req.url, 'http://x').searchParams.get('v'); if (vid) visitors.seen(vid, true);
  learn(); const n = pagesOpen(), nx = notebook.PAGES[n];
  send(res, 200, {
    now, cluster: cfg().cluster, open: op.open, opensAt: op.opensAt, feeding: launch.publicOn(), eyes: coins().map((r) => brief(r, now)), body: { ...P.form(), ...P.depth() }, pages: n, nextPage: nx ? nx.ft : null,
    words: mouth.count(), taste: mouth.taste(8), said: saids().list.slice(0, 12), stomach: P.S.stomach, items: ITEMS, log: P.S.log.slice(-20), notice: recent(noticeStore.read(), 900000), sound: !off('SOUND'), sleepHours: Number(env('SLEEP_HOURS')) || 24, demo: demoOn(), pulse: P.pulse(now),
  });
}
function eyeApi(req, res, key) {
  const r = findCoin(key); if (!r) return send(res, 404, { error: 'It has no eye like that.' });
  lastLook = Date.now(); const s = stats.get(r.mint) || {}, t = taught();
  send(res, 200, { ...brief(r, lastLook), about: about(r), trades: (s.trades || []).slice(0, 16), safety: s.safety || null, price: s.price || null, volume24hUsd: s.volume24hUsd || null, liquidityUsd: s.liquidityUsd || null, links: LINKS(r, s), taught: t.muted[r.mint] ? [] : t.list.filter((x) => x.mint === r.mint).slice(0, 5), canTeach: !r.demo && !!r.wallet && !off('TEACH') });
}
const VID = /^[a-z0-9]{12,40}$/i;
async function withVid(req, res, max, what) { const b = await jsonBody(req, res, 1024); if (!b) return null; if (!VID.test(b.v || '')) { send(res, 400, { error: 'Reload the page.' }); return null; } if (what && limited(what + ':' + clientIp(req), max)) { send(res, 429, { error: 'That is enough for now.' }); return null; } return b; }
const answers = {
  async shine(req, res) { const b = await withVid(req, res); if (!b) return; if (b.gone) { P.gone(b.v); return send(res, 200, { ok: true }); } send(res, 200, { id: P.shine(b.v, b.d, b.m, clientIp(req)) }); },
  async toss(req, res) { const b = await withVid(req, res, 240, 'toss'); if (!b) return; if (!P.once('toss:' + b.v, 4000)) return send(res, 429, { error: 'Your arm is tired. Give it a few seconds.' }); const r = P.toss(b.item, b.d); send(res, r.error ? 400 : 200, r); },
  // Only words it already knows can be said to it, so nobody can put words in its mouth.
  async ask(req, res) {
    const b = await withVid(req, res, 90, 'ask'); if (!b) return; learn(); const w = String(b.word || '').toLowerCase(); if (!mouth.knows(w)) return send(res, 400, { error: 'It doesn\u2019t know that word.' });
    if (!P.once('ask:' + b.v, 8000) || !P.once('ask', 1500)) return send(res, 429, { error: 'It\u2019s still thinking about the last one.' });
    const s = speak(w); send(res, s ? 200 : 403, s ? { ok: true, said: s, taste: mouth.taste(8) } : { error: 'It isn\u2019t talking right now.' });
  },
};

/* ---------- creators teaching it ---------- */
const notes = makeNotes(SECRET), COOL = Number(process.env.TEACH_COOLDOWN_MS) || 3600000;
async function teachApi(req, res, mint, what) {
  if (off('TEACH')) return send(res, 403, { error: 'Nobody can teach it right now.' });
  const r = findCoin(mint); if (!r || r.demo) return send(res, 404, { error: 'It has no eye like that.' });
  const host = hostOf(req);
  if (what === 'nonce') { if (limited('nonce:' + clientIp(req), 60)) return send(res, 429, { error: 'Too many tries. Wait a while.' }); const n = notes.nonce(mint); return send(res, 200, { nonce: n, message: notes.message(host, mint, n) }); }
  const b = await jsonBody(req, res, 2048); if (!b) return;
  const creators = [r.wallet, r.founder ? cfg().founderWallet : ''].filter(Boolean);
  if (what === 'verify') {
    const w = String(b.wallet || ''), t = notes.session(host, mint, w, String(b.nonce || ''), String(b.signature || ''));
    if (!t) return send(res, 400, { error: 'The signature didn\u2019t check out. Try again.' });
    if (!creators.includes(w)) return send(res, 403, { error: 'This wallet didn\u2019t feed it this coin. Only the one that did can teach it here.' });
    return send(res, 200, { ok: true, token: t });
  }
  const w = notes.check(b.token, mint); if (!w || !creators.includes(w)) return send(res, 401, { error: 'Connect the wallet that launched this coin first.' });
  const d = taught(); d.last = d.last || {}; if (d.muted[mint]) return send(res, 403, { error: 'It isn\u2019t listening to this eye right now.' });
  const left = (d.last[mint] || 0) + COOL - Date.now(); if (left > 0) return send(res, 429, { error: 'It is still chewing on the last one. Try again in ' + Math.ceil(left / 60000) + ' min.' });
  const t = notes.clean(b.text); if (t.error) return send(res, 400, { error: t.error });
  const n = { id: Date.now(), mint, n: r.n, s: r.symbol, text: t.text, at: Date.now() }; d.list.unshift(n); d.list = d.list.slice(0, 300); d.last[mint] = n.at; noteStore.write(d);
  learn(); P.say('taught', { n: r.n, mint, s: r.symbol, text: t.text }); send(res, 200, { ok: true, note: n });
}

/* ---------- the office (admin) ---------- */
const visitors = makeVisitors({ file: path.join(DATA_DIR, 'visitors.json'), secret: SECRET });
const admin = {
  state(req, res) {
    const c = cfg(), now = Date.now(), rows = [];
    for (const pub of [false, true]) { const d = loadBook(c, pub); for (const k of Object.keys(d.launched)) { const L = d.launched[k]; rows.push({ id: k, pub, state: 'launched', n: L.n, venue: venueOf(L), shareBps: L.shareBps || 0, name: L.name, symbol: L.symbol, mint: L.mint, dev: L.wallet, at: L.at }); } if (!pub) for (const k of Object.keys(d.holds)) rows.push({ id: k, pub, state: 'held', dev: d.holds[k].wallet, holdSeconds: Math.max(0, Math.round((d.holds[k].until - now) / 1000)) }); }
    rows.sort((a, b) => (b.at || Infinity) - (a.at || Infinity)); learn();
    const f = founder(), t = taught();
    send(res, 200, { cluster: c.cluster, maxBuy: c.maxBuy, program: chain.PROGRAMS[c.cluster], platformId: core.platformFor(c), ownPlatform: !!c.platformId, pump: c.pump, devnetProxy: c.cluster === 'devnet' && !!core.devnetRpc(), rows, founder: f ? { mint: f.mint, symbol: f.symbol, demo: !!f.demo } : null, open: openState(), feeding: launch.publicOn(), taught: t.list.slice(0, 30), muted: t.muted, said: saids().list.slice(0, 20), forgotten: (forgetStore.read() || { words: [] }).words, words: mouth.count(), notice: noticeStore.read(), people: P.here.size, streams: streams.size, feet: P.depth().feet, pages: pagesOpen(), demo: demoOn(), openDoor: core.adminOpen(), persistent: DATA_DIR === '/data' || !!process.env.DATA_DIR, privateRpc: !!(c.cluster === 'mainnet' ? c.rpc : core.devnetRpc()) });
  },
  visitors(req, res) { send(res, 200, { ok: true, now: streams.size, ...visitors.stats() }); },
  notice(req, res, b) {
    const t = String(b.text || '').replace(/\s+/g, ' ').trim(); if (!t) { noticeStore.drop(); cast('notice', null); return send(res, 200, { ok: true, cleared: true }); }
    if (t.length > 180 || /[<>]/.test(t)) return send(res, 400, { error: 'Up to 180 characters, without < or >.' });
    const m = { id: Date.now(), text: t, at: Date.now() }; noticeStore.write(m); cast('notice', m); send(res, 200, { ok: true, ...m });
  },
  speak(req, res) { const s = speak(); send(res, s ? 200 : 403, s ? { ok: true, said: s } : { error: 'Speech is off (SPEECH=off).' }); },
  unsay(req, res, b) { const d = saids(); d.list = d.list.filter((x) => x.id !== Number(b.id)); saidStore.write(d); cast('unsaid', { id: Number(b.id) }); send(res, 200, { ok: true, said: d.list.slice(0, 20) }); },
  forget(req, res, b) {
    const w = String(b.word || '').toLowerCase().trim(), d = forgetStore.read() || { words: [] }; if (!/^[a-z']{1,20}$/.test(w)) return send(res, 400, { error: 'One word, letters only.' });
    d.words = b.on === false ? d.words.filter((x) => x !== w) : [...new Set(d.words.concat(w))]; forgetStore.write(d);
    if (b.on !== false) { const s = saids(); s.list = s.list.filter((x) => !x.text.split(' ').includes(w)); saidStore.write(s); cast('change', {}); } learn(); send(res, 200, { ok: true, forgotten: d.words, said: saids().list.slice(0, 20) });
  },
  open(req, res, b) {
    const s = gateStore();
    if (b.what === 'open') s.write({ shut: false }); else if (b.what === 'shut') s.write({ shut: true });
    else { const at = Number(b.at); if (!Number.isFinite(at) || at < Date.now() + 60000 || at > Date.now() + 60 * 86400000) return send(res, 400, { error: 'Pick a time between a minute and 60 days from now.' }); s.write({ shut: true, opensAt: at }); }
    tick(); change(); send(res, 200, { ok: true, open: openState() });
  },
  teaching(req, res, b) { const d = taught(); if (b.remove) d.list = d.list.filter((x) => x.id !== Number(b.remove)); if (typeof b.mute === 'string' && B58_RE.test(b.mute)) { if (b.on === false) delete d.muted[b.mute]; else d.muted[b.mute] = Date.now(); } noteStore.write(d); learn(); send(res, 200, { ok: true, taught: d.list.slice(0, 30), muted: d.muted }); },
  posts(req, res) { const now = Date.now(); learn(); send(res, 200, { ok: true, posts: writePosts({ url: baseUrl(req), coins: coins().map((r) => brief(r, now)), founder: founder(), feet: P.depth().feet, words: mouth.count(), said: saids().list[0], stomach: P.S.stomach, opensAt: openState().opensAt, now }) }); },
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
  const base = baseUrl(req), title = m.title || 'THE DEEP END', desc = m.desc || 'Something lives in the deep end of an empty motel pool. Feed it a coin and it grows an eye. A Solana memecoin launchpad.', img = base + (m.img || '/og.png');
  const head = `<title>${esc(title)}</title><meta name="description" content="${esc(desc)}"><meta property="og:type" content="website"><meta property="og:site_name" content="THE DEEP END"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${esc(base + (m.path || '/'))}"><meta property="og:image" content="${esc(img)}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(title)}"><meta name="twitter:description" content="${esc(desc)}"><meta name="twitter:image" content="${esc(img)}"><meta name="theme-color" content="#0b2a33"><link rel="icon" href="/favicon.svg" type="image/svg+xml">`;
  html = html.replace('<!--HEAD-->', () => head).split('%B%').join(BUILD);
  res.writeHead(status, { 'Content-Type': 'text/html; charset=utf-8', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-cache', ...PAGE, ...extra }); res.end(html);
}
const pngs = new Map();
function png(res, key, make) { let b = pngs.get(key); if (!b) { b = make(); pngs.set(key, b); if (pngs.size > 120) pngs.delete(pngs.keys().next().value); } res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=600', 'X-Content-Type-Options': 'nosniff' }); res.end(b); }
const logoOf = (r) => { const m = /\/images\/([a-f0-9]{16}\.png)$/.exec(r.img || ''); if (m) { try { return fs.readFileSync(path.join(IMG_DIR, m[1])); } catch (e) { /* none */ } } return null; };
function siteCard(req, res) { const n = coins().length, host = hostOf(req), line = !isOpen() ? 'The pool is closed. For now.' : n > 1 ? 'It has ' + n + ' eyes.' : 'It has one eye.'; png(res, ['site', host, line].join('|'), () => cards.siteCard({ host, line })); }
function eyeCard(req, res, key) { const r = findCoin(key); if (!r) return siteCard(req, res); const s = P.state(r, Date.now()), host = hostOf(req), line = r.demo ? 'Example. Not a coin.' : r.founder ? 'The first eye.' : s.asleep ? 'Eye ' + r.n + '. Fast asleep.' : 'Eye ' + r.n + '. It can see you.'; png(res, ['eye', r.mint, line, host].join('|'), () => cards.eyeCard({ host, symbol: r.symbol || '?', name: r.name || '', line, asleep: !!s.asleep, logo: logoOf(r) })); }
const findSaid = (id) => saids().list.find((x) => x.id === Number(id));
function saidCard(req, res, id) { const s = findSaid(id); if (!s) return siteCard(req, res); const host = hostOf(req); png(res, ['said', s.id, s.at, host].join('|'), () => cards.saidCard({ host, text: s.text })); }
function eyePage(req, res, key) {
  const r = findCoin(key); if (!r) { res.writeHead(302, { Location: '/', 'Cache-Control': 'no-store' }); return res.end(); }
  const s = P.state(r, Date.now());
  page(req, res, 'index', { title: (r.symbol ? '$' + r.symbol : 'Eye ' + r.n) + ' in THE DEEP END', desc: s.asleep ? 'This eye fell asleep. Hold a flashlight on it and it wakes up.' : (r.name ? r.name + ' is' : 'This is') + ' eye ' + r.n + ' of the thing in the pool. Shine a light on it.', img: '/og/eye/' + r.n + '.png', path: '/eye/' + r.n });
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
      if ((m = /^\/api\/eye\/([1-9A-HJ-NP-Za-km-z]{32,44})\/(nonce|verify|teach)$/.exec(p))) return await teachApi(req, res, m[1], m[2]);
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Method not allowed');
    switch (p) {
      case '/': return page(req, res, 'index');
      case '/eyes': return page(req, res, 'eyes', { title: 'Every eye, THE DEEP END', desc: 'Every coin it has eaten, which eyes are awake, and which need a flashlight.', path: '/eyes' });
      case '/feed': return page(req, res, 'feed', { title: 'Feed it a coin, THE DEEP END', desc: 'Launch a Solana coin from your own wallet. It gets swallowed, and a new eye opens with your picture in it.', path: '/feed' });
      case '/notebook': return page(req, res, 'notebook', { title: 'Dot\u2019s notebook, THE DEEP END', desc: 'Summer 1986, the Sandpiper Motor Lodge. A page opens each time it comes up past a mark on the wall.', path: '/notebook' });
      case '/rules': return page(req, res, 'rules', { title: 'Pool rules, THE DEEP END', desc: 'What it really does with your coin, and which parts are only a story.', path: '/rules' });
      case '/admin': return page(req, res, 'office', { title: 'The office, THE DEEP END' }, 200, { 'X-Robots-Tag': 'noindex', 'Cache-Control': 'no-store' });
      case '/launch': res.writeHead(302, { Location: '/feed' }); return res.end();
      case '/api/pool': return poolApi(req, res);
      case '/api/stream': return stream(req, res);
      case '/api/notebook': return send(res, 200, { feet: P.depth().feet, pages: notebook.read(pagesOpen()) });
      case '/api/genome': { const l = coins().slice().sort((a, b) => (a.at || 0) - (b.at || 0) || a.n - b.n); return send(res, 200, { ...P.form(), fed: l.map((r) => ({ mint: r.mint, s: r.symbol || '', n: r.n })) }); }
      case '/api/health': return send(res, 200, { ok: true });
      case '/og.png': return siteCard(req, res);
      case '/robots.txt': return send(res, 200, 'User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/\n');
    }
    if ((m = /^\/eye\/(\$?[A-Za-z0-9._-]{1,44})\/?$/.exec(p))) return eyePage(req, res, m[1]);
    if ((m = /^\/said\/(\d{1,9})$/.exec(p))) { const s = findSaid(m[1]); if (!s) { res.writeHead(302, { Location: '/', 'Cache-Control': 'no-store' }); return res.end(); } return page(req, res, 'index', { title: 'It said: \u201C' + s.text + '\u201D', desc: 'The thing in the pool only knows words from the coins it has been fed. Nobody taught it to say this.', img: '/og/said/' + s.id + '.png', path: '/said/' + s.id }); }
    if ((m = /^\/api\/eye\/(\$?[A-Za-z0-9._-]{1,44})$/.exec(p))) return eyeApi(req, res, m[1]);
    if ((m = /^\/og\/eye\/([A-Za-z0-9._-]{1,44})\.png$/.exec(p))) return eyeCard(req, res, m[1]);
    if ((m = /^\/og\/said\/(\d{1,9})\.png$/.exec(p))) return saidCard(req, res, m[1]);
    if ((m = /^\/(launch|pool|feed|eyes|notebook|office)\.js$/.exec(p))) return fs.existsSync(path.join(DIST, m[1] + '.js')) ? file(req, res, path.join(DIST, m[1] + '.js'), new URL(req.url, 'http://x').searchParams.get('b') === BUILD ? { 'Cache-Control': 'public, max-age=604800, immutable' } : {}) : send(res, 404, 'Not built yet. Run npm run build.');
    if ((m = /^\/(pool\.css|favicon\.svg|quarter\.svg|fonts\/[a-z0-9-]+\.woff2|fonts\/LICENSES\.txt)$/.exec(p))) return file(req, res, path.join(PUBLIC, m[1]), /^fonts/.test(m[1]) ? { 'Cache-Control': 'public, max-age=604800' } : {});
    if ((m = /^\/demo\/(\d{1,2})\.svg$/.exec(p)) && Number(m[1]) < COUNT) { res.writeHead(200, { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'public, max-age=3600' }); return res.end(demoSvg(Number(m[1]))); }
    if ((m = /^\/metadata\/([a-f0-9]{16})\.json$/.exec(p))) return file(req, res, path.join(META_DIR, m[1] + '.json'), { 'Access-Control-Allow-Origin': '*' });
    if ((m = /^\/images\/([a-f0-9]{16})\.png$/.exec(p))) return file(req, res, path.join(IMG_DIR, m[1] + '.png'), { 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'public, max-age=86400' });
    return send(res, 404, 'Not found');
  } catch (e) {
    if (e instanceof URIError || e.code === 'ERR_INVALID_URL') return send(res, 400, 'Bad request');
    console.error(e); if (!res.headersSent) send(res, 500, { error: 'Server error.' });
  }
});

tick(); P.sync(); learn();
if (demoOn()) { // example coins start with something about to happen
  const now = Date.now(), set = (sym, v) => { const r = coins().find((x) => x.demo && x.symbol === sym), x = r && P.S.eyes[r.mint]; if (x && !x.set) Object.assign(x, { set: true, t: now, heard: now }, v); };
  set('SOCK', { p: 0, asleep: now - 3600000, naps: 1 }); set('NAP', { p: 0, asleep: now - 7200000, naps: 3, lit: 60 }); set('INBOX', { p: 1.2 }); set('MILD', { p: 24 });
  coins().filter((r) => r.demo).forEach((r) => stats.set(r.mint, getDemo().snap(r.mint, now)));
}
for (const [fn, ms] of [[tick, 1000], [castBeams, 700], [() => cast('pulse', P.pulse(Date.now())), 3000], [() => { poll().catch((e) => log(e.message)); }, 2500], [watchMark, 5000], [savePool, 20000]]) setInterval(() => { try { fn(); } catch (e) { console.error(e); } }, ms).unref();
process.on('SIGTERM', () => { try { savePool(); visitors.save(); } catch (e) { /* leaving */ } process.exit(0); });
if (require.main === module) server.listen(PORT, '0.0.0.0', () => {
  console.log('THE DEEP END on ' + PORT + ', ' + cfg().cluster + ', data in ' + DATA_DIR + (demoOn() ? ', with example coins' : ''));
  if (core.adminOpen()) console.warn('ADMIN_OPEN is on: the office accepts any password.'); else if (!env('ADMIN_TOKEN')) console.log('ADMIN_TOKEN is not set: the office is locked.');
});
module.exports = server; module.exports._ = { P, tick, stats, take, findCoin, coins, mouth, speak };
