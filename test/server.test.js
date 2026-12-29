'use strict';
// Server tests against a fake chain. No packages needed.
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');

let failed = 0;
function check(label, ok, extra) { console.log((ok ? 'PASS ' : 'FAIL ') + label + (ok ? '' : ' ' + (extra || ''))); if (!ok) failed++; }

(async () => {
  process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'humans-'));
  process.env.LAUNCH_RETRY_MS = '5';
  process.env.NODE_ENV = 'test'; process.env.ROOF_COOLDOWN_MS = '1';
  const ADMIN = 'a'.repeat(32);
  const chain = require('../server/chain.js');
  const wallet = () => {
    const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
    return { address: chain.b58encode(publicKey.export({ format: 'der', type: 'spki' }).subarray(-32)), sign: (m) => crypto.sign(null, Buffer.from(m), privateKey).toString('base64') };
  };
  const txs = {}, held = {}; let sigs = [];
  const rpc = http.createServer((req, res) => {
    let b = ''; req.on('data', (c) => (b += c));
    req.on('end', () => { const j = JSON.parse(b); res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify({ jsonrpc: '2.0', id: 1, result: j.method === 'getTransaction' ? txs[j.params[0]] || null : j.method === 'getTokenAccountsByOwner' ? { value: held[j.params[0]] ? [{ account: { data: { parsed: { info: { tokenAmount: { uiAmount: held[j.params[0]] } } } } } }] : [] } : j.method === 'getSignaturesForAddress' ? sigs : 42 })); });
  });
  await new Promise((ok) => rpc.listen(0, '127.0.0.1', ok));
  process.env.DEVNET_RPC_URL = 'http://127.0.0.1:' + rpc.address().port;

  const server = require('../server/index.js');
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  const base = 'http://127.0.0.1:' + server.address().port;
  const post = async (p, body, opts = {}) => {
    const h = { 'Content-Type': 'application/json' };
    if (opts.admin !== false) h['X-Admin-Token'] = opts.admin || ADMIN;
    if (opts.session) h['X-Launch-Session'] = opts.session;
    const r = await fetch(base + p, { method: 'POST', headers: h, body: JSON.stringify(body) });
    return { status: r.status, json: await r.json().catch(() => ({})) };
  };
  const get = async (p) => (await fetch(base + p)).json();
  const pub = async () => { const h = await get('/api/city'), f = h.towers.find((r) => r.founder); return { cluster: h.cluster, coin: f ? { mint: f.mint, symbol: f.symbol } : null, venue: f ? f.venue : null }; };

  // Off until ADMIN_TOKEN is set.
  check('the launcher is off without ADMIN_TOKEN', (await post('/api/admin/state', {})).status === 503);
  process.env.ADMIN_TOKEN = ADMIN;
  check('a wrong token is refused', (await post('/api/admin/state', {}, { admin: 'b'.repeat(32) })).status === 401);
  check('no token is refused', (await post('/api/admin/challenge', { wallet: wallet().address }, { admin: false })).status === 401);
  const st = (await post('/api/admin/state', {})).json;
  check('the right token opens admin state on devnet', st.cluster === 'devnet' && st.program === chain.PROGRAMS.devnet && Array.isArray(st.rows));
  check('admin state does not leak the RPC address', !JSON.stringify(st).includes(String(rpc.address().port)));

  // The RPC proxy: admin only when public launches are off; open (rate limited) to visitors while they are on.
  process.env.PUBLIC_LAUNCH = 'off';
  check('with PUBLIC_LAUNCH=off the RPC proxy refuses the public', (await post('/api/rpc/devnet', { method: 'getBalance', params: [] }, { admin: false })).status === 401);
  check('with PUBLIC_LAUNCH=off the public launcher is off', (await post('/api/launch/state', {}, { admin: false })).status === 503);
  delete process.env.PUBLIC_LAUNCH;
  const pubRpc = await post('/api/rpc/devnet', { method: 'getBalance', params: ['x'] }, { admin: false });
  check('visitors can reach the RPC proxy for a launch', pubRpc.status === 200 && pubRpc.json.result === 42);
  check('visitors still cannot call other RPC methods', (await post('/api/rpc/devnet', { method: 'getProgramAccounts' }, { admin: false })).status === 400);
  const via = await post('/api/rpc/devnet', { jsonrpc: '2.0', id: 7, method: 'getBalance', params: ['x'] });
  check('the RPC proxy forwards for the admin', via.status === 200 && via.json.result === 42, JSON.stringify(via.json));
  check('an unlisted RPC method is refused', (await post('/api/rpc/devnet', { method: 'getProgramAccounts' })).status === 400);

  const empty = await pub();
  check('public state has no coin yet', empty.coin === null && empty.cluster === 'devnet');

  // The launch flow.
  const me = wallet();
  const ch = (await post('/api/admin/challenge', { wallet: me.address })).json;
  const forged = await post('/api/admin/reserve', { wallet: me.address, nonce: ch.nonce, signature: wallet().sign(ch.message) });
  check('a signature from another wallet is refused', forged.status === 401);
  const ch2 = (await post('/api/admin/challenge', { wallet: me.address })).json;
  const rs = await post('/api/admin/reserve', { wallet: me.address, nonce: ch2.nonce, signature: me.sign(ch2.message) });
  check('the signed wallet gets a session', rs.status === 200 && !!rs.json.token);
  const session = rs.json.token;
  check('a session alone, without the admin token, is refused', (await post('/api/admin/metadata', {}, { admin: false, session })).status === 401);

  const png = Buffer.alloc(200); Buffer.from('89504e470d0a1a0a', 'hex').copy(png); png.writeUInt32BE(128, 16); png.writeUInt32BE(128, 20);
  const logo = 'data:image/png;base64,' + png.toString('base64');
  const a = await post('/api/admin/metadata', { logo, name: 'Quantum Breach', symbol: 'BREACH' }, { session });
  check('the coin details are saved', a.status === 201 && !!a.json.id, JSON.stringify(a.json));
  check('a second coin in the same session is refused', (await post('/api/admin/metadata', { logo, name: 'Other', symbol: 'OTH' }, { session })).status === 409);
  const meta = await (await fetch(base + '/metadata/' + a.json.id + '.json')).json();
  check('metadata is served publicly', meta.symbol === 'BREACH');

  const fakeTx = (mint, uri, opts = {}) => {
    const program = chain.PROGRAMS.devnet;
    const keys = [opts.payer || me.address, mint, program, chain.poolFor(mint, program), opts.platform || st.platformId];
    return { meta: { err: opts.err || null }, transaction: { message: { header: { numRequiredSignatures: 2 }, accountKeys: keys, instructions: [{ programIdIndex: 2, data: chain.b58encode(Buffer.concat([Buffer.from([1, 2, 3]), Buffer.from(uri)])) }] } } };
  };
  const sigOf = () => chain.b58encode(crypto.randomBytes(64));
  const launch = async (opts, uri) => { const mint = wallet().address, signature = sigOf(); txs[signature] = fakeTx(mint, uri || a.json.uri, opts); return { mint, res: await post('/api/admin/launched', { id: a.json.id, mint, signature }, { session }) }; };
  check('another platform is refused', (await launch({ platform: wallet().address })).res.status === 422);
  check('another wallet\'s transaction is refused', (await launch({ payer: wallet().address })).res.status === 422);
  check('a failed transaction is refused', (await launch({ err: { x: 1 } })).res.status === 422);
  check('different metadata is refused', (await launch({}, 'https://example.com/other.json')).res.status === 422);
  const la = await launch();
  check('a real launch is listed', la.res.status === 200, JSON.stringify(la.res.json));
  check('the session ends after the launch', (await post('/api/admin/metadata', { logo, name: 'X', symbol: 'X' }, { session })).status === 401);

  const after = await pub();
  check('the terminal shows the newest coin', after.coin && after.coin.mint === la.mint && after.coin.symbol === 'BREACH' && after.venue === 'launchlab', JSON.stringify(after));
  const ca = wallet().address;
  process.env.TOKEN_CA = ca; process.env.TOKEN_SYMBOL = '$MTRX';
  const pinned = await pub();
  check('TOKEN_CA takes over', pinned.coin.mint === ca && pinned.coin.symbol === 'MTRX', JSON.stringify(pinned));
  delete process.env.TOKEN_CA; delete process.env.TOKEN_SYMBOL;

  // pump.fun: listed only with the platform's fee share in it.
  const platform = wallet();
  process.env.PLATFORM_WALLET = platform.address;
  const ch3 = (await post('/api/admin/challenge', { wallet: me.address })).json;
  const s2 = (await post('/api/admin/reserve', { wallet: me.address, nonce: ch3.nonce, signature: me.sign(ch3.message) })).json.token;
  const p1 = await post('/api/admin/metadata', { logo, name: 'Pumped', symbol: 'PMP' }, { session: s2 });
  const pumpTx = (mint, shares) => {
    const keys = [me.address, mint, chain.PUMP, chain.curveFor(mint), chain.PUMP_FEES];
    const ixs = [{ programIdIndex: 2, data: chain.b58encode(Buffer.concat([Buffer.from([214, 144, 76, 236, 95, 139, 49, 180]), Buffer.from(p1.json.uri)])) }];
    if (shares) {
      const parts = shares.map(([who, bps]) => { const x = Buffer.alloc(34); chain.b58decode(who).copy(x); x.writeUInt16LE(bps, 32); return x; });
      ixs.push({ programIdIndex: 4, data: chain.b58encode(Buffer.concat([Buffer.from([111, 251, 49, 6, 78, 78, 106, 18]), Buffer.from([shares.length, 0, 0, 0]), ...parts])) });
    }
    return { meta: { err: null }, transaction: { message: { header: { numRequiredSignatures: 2 }, accountKeys: keys, instructions: ixs } } };
  };
  const pumpLaunch = async (shares) => { const mint = wallet().address, signature = sigOf(); txs[signature] = pumpTx(mint, shares); return { mint, res: await post('/api/admin/launched', { id: p1.json.id, mint, signature }, { session: s2 }) }; };
  check('a pump.fun launch without the share is refused', (await pumpLaunch(null)).res.status === 422);
  check('a share to another wallet is refused', (await pumpLaunch([[me.address, 9900], [wallet().address, 100]])).res.status === 422);
  const pl = await pumpLaunch([[me.address, 9900], [platform.address, 100]]);
  check('a pump.fun launch with the share is listed', pl.res.status === 200, JSON.stringify(pl.res.json));
  const rows = (await post('/api/admin/state', {})).json.rows;
  check('admin sees both coins, newest first', rows.length === 2 && rows[0].mint === pl.mint && rows[0].shareBps === 100);
  check('the first coin stays the founder', (await pub()).coin.mint === rows[1].mint);
  const h1 = await get('/api/city'), r2 = h1.towers.find((r) => r.mint === pl.mint);
  check('the second coin gets its own tower, with no score yet', r2 && r2.n === pl.res.json.n && r2.n > 0 && r2.score === null, JSON.stringify(r2));
  check('going up is an event everybody hears', h1.log.some((e) => e.k === 'built' && e.mint === pl.mint));
  process.env.FOUNDER_WALLET = wallet().address;
  check('FOUNDER_WALLET with no coin yet: the first plot is empty', (await pub()).coin === null);
  process.env.FOUNDER_WALLET = rows[0].dev;
  check('FOUNDER_WALLET: its first coin is the first tower', (await pub()).coin.mint === rows[1].mint);
  delete process.env.FOUNDER_WALLET;
  delete process.env.PLATFORM_WALLET;

  check('a coin can be taken off the list', (await post('/api/admin/remove', { id: rows[0].id })).status === 200 && (await pub()).coin.mint === la.mint);

  // Pinata: with PINATA_JWT the image and metadata are pinned as public IPFS files and the coin's uri points there.
  const pins = [];
  let pinFail = false;
  const pinata = http.createServer(async (rq, rs) => {
    const body = await new Response(rq, { headers: { 'content-type': rq.headers['content-type'] } }).formData().catch(() => null);
    pins.push({ auth: rq.headers.authorization, network: body && body.get('network'), size: body && body.get('file') ? body.get('file').size : 0 });
    rs.setHeader('Content-Type', 'application/json');
    if (pinFail) { rs.statusCode = 403; return rs.end('{"error":"no"}'); }
    rs.end(JSON.stringify({ data: { cid: 'bafkrei' + String(pins.length).padStart(52, 'a') } }));
  }).listen(0);
  await new Promise((ok) => pinata.once('listening', ok));
  process.env.PINATA_JWT = 'test-jwt'; process.env.PINATA_UPLOAD_URL = 'http://127.0.0.1:' + pinata.address().port + '/v3/files';
  const newSession = async () => { const c = (await post('/api/admin/challenge', { wallet: me.address })).json; return (await post('/api/admin/reserve', { wallet: me.address, nonce: c.nonce, signature: me.sign(c.message) })).json.token; };
  const s3 = await newSession();
  const ip = await post('/api/admin/metadata', { logo, name: 'Pinned', symbol: 'PIN' }, { session: s3 });
  check('with PINATA_JWT the metadata uri is on IPFS', ip.status === 201 && ip.json.ipfs === true && ip.json.uri === 'https://ipfs.io/ipfs/bafkrei' + '2'.padStart(52, 'a'), JSON.stringify(ip.json));
  check('the image is pinned first and named in the metadata', ip.json.image === 'https://ipfs.io/ipfs/bafkrei' + '1'.padStart(52, 'a'));
  check('pins are public and sent with the key', pins.length === 2 && pins.every((x) => x.network === 'public' && x.auth === 'Bearer test-jwt' && x.size > 50));
  await post('/api/admin/release', {}, { session: s3 });
  process.env.PINATA_GATEWAY = 'https://mf7.mypinata.cloud/';
  const s4 = await newSession();
  const gw = await post('/api/admin/metadata', { logo, name: 'Gate', symbol: 'GATE' }, { session: s4 });
  check('PINATA_GATEWAY sets the IPFS host', gw.json.uri.startsWith('https://mf7.mypinata.cloud/ipfs/'), JSON.stringify(gw.json));
  await post('/api/admin/release', {}, { session: s4 });
  pinFail = true;
  const s5 = await newSession();
  const bad = await post('/api/admin/metadata', { logo, name: 'Fail', symbol: 'FAIL' }, { session: s5 });
  check('a refused Pinata key stops the launch with a clear error', bad.status === 502 && /PINATA_JWT/.test(bad.json.error), JSON.stringify(bad.json));
  await post('/api/admin/release', {}, { session: s5 });
  delete process.env.PINATA_JWT; delete process.env.PINATA_UPLOAD_URL; delete process.env.PINATA_GATEWAY; pinata.close();

  // Public launches from /launch: no admin token, their own list, and they never take over the site coin.
  const before = (await pub()).coin;
  const ps = (await post('/api/launch/state', {}, { admin: false })).json;
  check('the public launcher shares the platform settings', ps.program === chain.PROGRAMS.devnet && ps.platformId === st.platformId && !JSON.stringify(ps).includes(String(rpc.address().port)));
  const vis = wallet();
  const pch = (await post('/api/launch/challenge', { wallet: vis.address }, { admin: false })).json;
  const prs = await post('/api/launch/reserve', { wallet: vis.address, nonce: pch.nonce, signature: vis.sign(pch.message) }, { admin: false });
  check('a visitor gets a launch session without the admin token', prs.status === 200 && !!prs.json.token);
  const psess = prs.json.token;
  check('a visitor session does not open admin calls', (await post('/api/admin/metadata', { logo, name: 'Sneaky', symbol: 'SNK' }, { admin: false, session: psess })).status === 401);
  check('a look-alike of the site coin is refused', (await post('/api/launch/metadata', { logo, name: 'The Last Humans Two', symbol: 'DEX' }, { admin: false, session: psess })).status === 400);
  check('the site ticker is refused', (await post('/api/launch/metadata', { logo, name: 'Other', symbol: 'LASTHUMAN' }, { admin: false, session: psess })).status === 400);
  const pm = await post('/api/launch/metadata', { logo, name: 'Visitor Coin', symbol: 'VIS' }, { admin: false, session: psess });
  check('a visitor coin gets metadata', pm.status === 201, JSON.stringify(pm.json));
  const pmeta = await (await fetch(base + '/metadata/' + pm.json.id + '.json')).json();
  check('a visitor coin does not point at this site', pmeta.symbol === 'VIS' && !pmeta.external_url);
  const pmint = wallet().address, psig = sigOf();
  txs[psig] = fakeTx(pmint, pm.json.uri, { payer: vis.address });
  const pl2 = await post('/api/launch/launched', { id: pm.json.id, mint: pmint, signature: psig }, { admin: false, session: psess });
  check('a visitor launch is confirmed', pl2.status === 200, JSON.stringify(pl2.json));
  check('it has a tower', (await get('/api/tower/' + pmint)).symbol === 'VIS' && (await get('/api/tower/$VIS')).mint === pmint && (await get('/api/tower/' + pl2.json.n)).mint === pmint);
  check('a visitor launch does not take over the site coin', JSON.stringify((await pub()).coin) === JSON.stringify(before));
  check('the office lists visitor coins as visitors', (await post('/api/admin/state', {})).json.rows.some((r) => r.mint === pmint && r.pub));
  check('the launch page is served', (await fetch(base + '/build')).status === 200);


  // Being counted, walking about, waving, moving in.
  const v = 'a'.repeat(24), v2 = 'b'.repeat(24), C = server._.C, say = (p, b, o) => post(p, { v, ...b }, { admin: false, ...o });
  check('a visitor needs an id', (await post('/api/stand', { p: null }, { admin: false })).status === 400);
  const OFF = [12, -20, 31, -8, 15, -26, 4, 19, -13, 22, -30], real = Date.now; const tap = async (vid, f) => { const t = (await say('/api/begin', { v: vid })).json; Date.now = () => real() + 20000; const r = await say('/api/tapped', { v: vid, id: t.id, gaps: OFF.map((x) => f(t.beat, x)) }); Date.now = real; return r.json; };
  check('a machine does not get on the sign', (await tap(v, (b) => b)).pass === false && (await get('/api/city')).pulse.pop === 1);
  const got = (await tap(v, (b, x) => b + x)); check('a person does', got.pass && got.me.n === 2 && got.pop === 2, JSON.stringify(got)); const m2 = await tap(v2, (b, x) => b - x); check('and so does the next', m2.me.n === 3 && (await get('/api/city?v=' + v2)).me.n === 3);
  check('passing twice keeps the number', (await tap(v, (b, x) => b + x)).me.n === 2); check('nobody is told a visitor id', !JSON.stringify([await get('/api/city'), await get('/api/census')]).includes(v));
  const s1 = await say('/api/stand', { p: [1, 60, 0] }), s22 = await say('/api/stand', { v: v2, p: [3, 60, 0] }); check('people can be waved at', (await say('/api/wave', { id: s22.json.id })).json.n === 3 && (await say('/api/wave', { id: s1.json.id })).status === 404);
  check('only the counted can move in', (await say('/api/home', { v: 'c'.repeat(24), mint: pmint })).status === 403 && (await say('/api/home', { mint: pmint })).status === 200 && (await get('/api/tower/' + pmint)).living[0].n === 2);
  check('answering needs a roll call', (await say('/api/here')).status === 409); await post('/api/admin/roll', {}); check('a roll call can be answered', (await say('/api/here')).json.here === 1 && (await get('/api/city')).pulse.roll > 0);
  const hp = await (await fetch(base + '/human/2')).text(); check('a human has their own page and card', hp.includes('/og/human/2.png') && (await fetch(base + '/og/human/2.png')).headers.get('content-type') === 'image/png');
  const cz = (await get('/api/census')); check('closed log entries are not sent', cz.entries[0].text && cz.entries.slice(1).every((x) => !x.text && !x.title));

  // The human score, from trades the feed sees.
  const T = Date.now() - 3600000, W = Array.from({ length: 12 }, () => wallet().address), raw = W.flatMap((w, i) => (i < 9 ? [{ sig: 'h' + i, w, side: 'buy', sol: 0.1 + i / 7, at: T + i * 173000, slot: 50 + i }] : Array.from({ length: 8 }, (_, k) => ({ sig: 'b' + i + k, w, side: k % 2 ? 'sell' : 'buy', sol: 1, at: T + k * 30000 + i, slot: 900 + i * 10 + k }))));
  server._.take(server._.findCoin(pmint), { coin: {}, trades: [], raw, early: [] }); const tw = await get('/api/tower/' + pmint); check('people and machines are told apart', tw.count.human === 9 && tw.count.bot === 3 && tw.score === 75, JSON.stringify(tw.count)); check('whole wallet addresses are not sent', !JSON.stringify([tw, await get('/api/city')]).includes(W[0]));
  const lit = (await get('/api/city')).towers.find((x) => x.mint === pmint).lit; check('one window for each wallet', lit.length === 12 && lit.filter((x) => x[0] === 2).length === 3);

  // Checking any coin.
  process.env.CHECK_RPC_URL = 'http://127.0.0.1:' + rpc.address().port; const any = wallet().address; check('a coin with no trades says so', (await fetch(base + '/api/check/' + any)).status === 422);
  sigs = Array.from({ length: 10 }, (_, i) => { const w = wallet().address, sig = sigOf(); txs[sig] = { slot: 100 + i, blockTime: Math.floor(T / 1000) + i * 97, transaction: { message: { accountKeys: [{ pubkey: w }] } }, meta: { err: null, fee: 5000, preBalances: [5e9], postBalances: [4e9 - 5000], preTokenBalances: [], postTokenBalances: [{ mint: any, owner: w, uiTokenAmount: { amount: '1000000', decimals: 6 } }] } }; return { signature: sig, err: null }; });
  const ck = await get('/api/check/' + any); check('any coin can be checked', ck.score === 100 && ck.wallets === 10, JSON.stringify(ck)); check('and shared', (await (await fetch(base + '/check/' + any)).text()).includes('/og/check/' + any + '.png') && (await fetch(base + '/og/check/' + any + '.png')).status === 200); check('a bad address is refused', (await fetch(base + '/api/check/' + '1'.repeat(40))).status === 400);

  // Wallets: holders and creators.
  const sign = async (w, vid = v) => { const n = (await post('/api/tower/' + pmint + '/nonce', {}, { admin: false })).json; return (await post('/api/tower/' + pmint + '/verify', { v: vid, wallet: w.address, nonce: n.nonce, signature: w.sign(n.message) }, { admin: false })); };
  const fan = wallet(); check('a wallet without the coin is no holder', (await sign(fan)).json.holds === 0); held[fan.address] = 5; const hv = await sign(fan); check('a holder gets a gold window and no roof', hv.json.holds === 5 && !hv.json.token && (await get('/api/tower/' + pmint)).living[0].holds === true); const forged2 = (await post('/api/tower/' + pmint + '/nonce', {}, { admin: false })).json; check('a forged signature is refused', (await post('/api/tower/' + pmint + '/verify', { v, wallet: fan.address, nonce: forged2.nonce, signature: wallet().sign(forged2.message) }, { admin: false })).status === 400);
  const tk = (await sign(vis)).json.token; check('the creator can write on the roof', (await post('/api/tower/' + pmint + '/roof', { token: tk, text: 'we are mostly real' }, { admin: false })).status === 200 && (await get('/api/tower/' + pmint)).roof === 'WE ARE MOSTLY REAL'); await new Promise((ok) => setTimeout(ok, 20));
  check('a roof cannot carry a link', (await post('/api/tower/' + pmint + '/roof', { token: tk, text: 'go to evil.xyz now' }, { admin: false })).status === 400); check('a token for one roof is no good for another', (await post('/api/tower/' + la.mint + '/roof', { token: tk, text: 'hello there' }, { admin: false })).status === 401);

  // The office.
  for (const p of ['state', 'visitors', 'notice', 'roll', 'open', 'roof', 'posts', 'attach', 'remove']) if ((await post('/api/admin/' + p, {}, { admin: false })).status !== 401) check('the office is locked: ' + p, false);
  const ac = new AbortController(), sr = await fetch(base + '/api/stream', { signal: ac.signal }), reader = sr.body.getReader();
  const heard = (async () => { let x = ''; for (let i = 0; i < 40; i++) { const { value, done } = await reader.read(); if (done) break; x += Buffer.from(value).toString(); if (x.includes('event: notice')) return x; } return x; })();
  await post('/api/admin/notice', { text: 'THE BOTS WILL BE REPLACED' }); const x = await Promise.race([heard, new Promise((ok) => setTimeout(() => ok('timeout'), 4000))]); check('a notice reaches open pages at once', x.includes('event: pulse') && x.includes('THE BOTS WILL BE REPLACED'), x.slice(0, 200)); ac.abort();
  check('a notice cannot carry markup', (await post('/api/admin/notice', { text: '<b>x</b>' })).status === 400);
  check('closing hides every coin and stops launches', (await post('/api/admin/open', { what: 'shut' })).status === 200 && (await get('/api/city')).towers.length === 0 && (await post('/api/launch/state', {}, { admin: false })).status === 503);
  check('an opening time in the past is refused', (await post('/api/admin/open', { what: 'at', at: Date.now() - 1 })).status === 400);
  await post('/api/admin/open', { what: 'at', at: Date.now() + 120000 }); check('the opening time is public', (await get('/api/city')).opensAt > Date.now());
  await post('/api/admin/open', { what: 'open' }); check('opening brings them back, with their people still in', (await get('/api/city')).towers.find((r) => r.mint === pmint).n === pl2.json.n && (await get('/api/tower/' + pmint)).living.length === 1);
  const pt = (await post('/api/admin/posts', {})).json.posts; check('posts are written', pt.length >= 7 && pt.every((q) => q.text.length < 280 && /^http/.test(q.link)), JSON.stringify(pt.filter((q) => q.text.length >= 280)));
  const vr = (await post('/api/admin/state', {})).json.rows.find((r) => r.mint === pmint); await post('/api/admin/remove', { id: vr.id, pub: true }); check('the office can take a tower down', (await fetch(base + '/api/tower/' + pmint)).status === 404);

  // Pages, cards, odd input.
  for (const p of ['/', '/towers', '/build', '/check', '/census', '/rules', '/admin', '/tower/0', '/og.png', '/og/tower/0.png', '/city.css', '/favicon.svg', '/fonts/overpass.woff2', '/api/health']) { const r = await fetch(base + p); if (r.status !== 200) check('serves ' + p, false, r.status); }
  const home = await (await fetch(base + '/tower/0')).text(); check('a tower link has its own preview', home.includes('/og/tower/0.png') && !home.includes('<!--HEAD-->') && !home.includes('%B%'));
  for (const p of ['/..%2fpackage.json', '/%E0%A4%A', '/fonts/../../server/core.js', '/images/x.png', '/tower/%3Cscript%3E', '/human/999999', '/api/tower/__proto__']) { const r = await fetch(base + p, { redirect: 'manual' }); check('refuses ' + p, [302, 400, 404].includes(r.status), r.status); }
  check('odd bodies do no harm', (await fetch(base + '/api/stand', { method: 'POST', body: '[1' })).status === 400 && (await fetch(base + '/constructor', { method: 'POST', body: '{}' })).status === 405);

  console.log(failed ? failed + ' failed' : 'Server passes'); process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
