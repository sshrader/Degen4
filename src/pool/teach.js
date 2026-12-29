// For a coin's creator: prove the wallet with a free signature, then teach the creature a sentence.
import { el, btn } from './ui.js';
const b64 = (u) => btoa(String.fromCharCode(...u)), wal = () => { const p = window.phantom && window.phantom.solana; return p && p.isPhantom ? p : window.solana || null; };
const call = (u, b) => fetch(u, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) }).then((r) => r.json().then((j) => { if (!r.ok) throw new Error(j.error); return j; }));
const tokens = new Map();
export function teachBox(r) {
  const d = el('details', 'teach'), msg = el('p', 'dim'), box = el('div', 'acts'); d.append(el('summary', '', 'Did you launch this? Teach it a sentence'), el('p', 'dim', 'It adds the words to the ones it knows and will use them however it likes. Once an hour, up to 90 characters. Signing is free.'), box, msg);
  function form() { const i = el('input'); i.type = 'text'; i.maxLength = 90; i.placeholder = 'the horse remembers everything'; i.setAttribute('aria-label', 'Sentence to teach it'); const b = btn('Teach it', async () => { b.disabled = true; try { await call('/api/eye/' + r.mint + '/teach', { token: tokens.get(r.mint), text: i.value }); msg.textContent = 'It is repeating that to itself.'; i.value = ''; } catch (e) { msg.textContent = e.message; } b.disabled = false; }, 'b main'); box.replaceChildren(i, b); }
  if (tokens.has(r.mint)) form(); else box.append(btn('Connect wallet', async () => { try { const p = wal(); if (!p) throw new Error('No Solana wallet in this browser. Open this page inside your wallet app.'); const c = await p.connect(), w = (c && c.publicKey ? c.publicKey : p.publicKey).toString(), n = await call('/api/eye/' + r.mint + '/nonce', {}), s = await p.signMessage(new TextEncoder().encode(n.message), 'utf8'); tokens.set(r.mint, (await call('/api/eye/' + r.mint + '/verify', { wallet: w, nonce: n.nonce, signature: b64(s.signature || s) })).token); msg.textContent = ''; form(); } catch (e) { msg.textContent = e.code === 4001 ? 'You declined.' : e.message; } }));
  return d;
}
