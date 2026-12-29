'use strict';
// Teaching it: the wallet that launched a coin proves it by signing a message, then can teach the creature short sentences.
const crypto = require('crypto');
const { verifySignature, BAD_NAME } = require('./core');
const NONCE_TTL = 5 * 60000, SESSION_TTL = 12 * 3600000, MAX = 90;

const message = (host, mint, nonce) => 'THE DEEP END\n\nSign to teach it a sentence through your coin\u2019s eye at ' + host + '.\nThis costs nothing and sends no transaction.\n\nCoin: ' + mint + '\nNonce: ' + nonce;
// No links, handles or addresses, so an eye cannot be used to send people somewhere else.
const BLOCK = /(https?|www\.|\.(com|io|xyz|app|fun|net|org|gg|me|co|link|site)\b|t\.me|discord|telegram|airdrop|giveaway|send\s+sol|@\w)/i;
function clean(v) {
  const t = String(v || '').replace(/\s+/g, ' ').trim();
  if (t.length < 2) return { error: 'Write something first.' };
  if (t.length > MAX) return { error: 'Keep it to ' + MAX + ' characters.' };
  if (!/^[\x20-\x7E\u2018\u2019\u201C\u201D\u2026]+$/.test(t) || /[<>]/.test(t)) return { error: 'Plain letters, numbers and punctuation only.' };
  if (BLOCK.test(t) || /[1-9A-HJ-NP-Za-km-z]{26,}/.test(t)) return { error: 'A sentence can\u2019t carry links, handles or addresses.' };
  if (BAD_NAME.test(t)) return { error: 'It won\u2019t swallow that.' };
  return { text: t };
}
function makeNotes(secret) {
  const nonces = new Map(), sign = (b) => crypto.createHmac('sha256', secret).update('note.' + b).digest('base64url');
  return {
    message, clean,
    nonce(mint) { const n = crypto.randomBytes(12).toString('hex'), now = Date.now(); if (nonces.size > 5000) for (const [k, v] of nonces) if (now - v.at > NONCE_TTL) nonces.delete(k); nonces.set(n, { mint, at: now }); return n; },
    session(host, mint, wallet, nonce, sig) {
      const v = nonces.get(nonce); nonces.delete(nonce);
      if (!v || v.mint !== mint || Date.now() - v.at > NONCE_TTL) return null;
      if (!verifySignature(wallet, message(host, mint, nonce), sig)) return null;
      const body = mint + '.' + wallet + '.' + (Date.now() + SESSION_TTL); return body + '.' + sign(body);
    },
    check(tok, mint) {
      const p = String(tok || '').split('.'); if (p.length !== 4) return null;
      const a = Buffer.from(sign(p.slice(0, 3).join('.'))), b = Buffer.from(p[3]);
      return a.length === b.length && crypto.timingSafeEqual(a, b) && p[0] === mint && Number(p[2]) > Date.now() ? p[1] : null;
    },
  };
}
module.exports = { makeNotes, clean };
