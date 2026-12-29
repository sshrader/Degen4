// Small helpers for the pages.
export const $ = (id) => document.getElementById(id);
export function el(tag, cls, ...kids) { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids.filter((k) => k != null && k !== '')); return e; }
export function btn(text, fn, cls = 'b') { const b = el('button', cls, text); b.type = 'button'; b.addEventListener('click', fn); return b; }
export function link(text, href, cls = 'b', out) { const a = el('a', cls, text); a.href = href; if (out) { a.target = '_blank'; a.rel = 'noopener'; } return a; }
export const num = (n) => Number(n || 0).toLocaleString('en-US');
export const sol = (v) => (v == null ? '\u2013' : (v >= 1000 ? Math.round(v).toLocaleString('en-US') : v >= 1 ? v.toFixed(1) : v.toFixed(3)) + ' SOL');
export const usd = (v) => (v == null ? '\u2013' : v >= 1e6 ? '$' + (v / 1e6).toFixed(2) + 'M' : v >= 1e3 ? '$' + (v / 1e3).toFixed(1) + 'K' : '$' + v.toFixed(v < 1 ? 4 : 0));
export function span(ms) { const m = Math.max(0, Math.round(ms / 60000)); return m < 1 ? 'under a minute' : m < 60 ? m + ' min' : m < 2880 ? Math.floor(m / 60) + ' h ' + (m % 60 ? (m % 60) + ' min' : '') : Math.round(m / 1440) + ' days'; }
export const ago = (t) => { const s = Math.max(0, (Date.now() - t) / 1000); return s < 60 ? Math.round(s) + 's' : s < 3600 ? Math.round(s / 60) + 'm' : s < 86400 ? Math.round(s / 3600) + 'h' : Math.round(s / 86400) + 'd'; };
