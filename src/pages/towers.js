// Every tower as a plain page.
import { get, listen } from '../city/net.js';
import { $, el, num, sol, usd } from '../city/ui.js';
import { meter } from './meter.js';
let D = null;
function draw() {
  if (!D) return; const q = $('q').value.trim().toLowerCase().replace(/^\$/, ''), s = $('sort').value, cap = (r) => r.mcapUsd || (r.mcapSol || 0) * 150, sc = (r, d) => (r.score == null ? d : r.score);
  const l = D.towers.filter((r) => !q || String(r.n) === q || (r.symbol + ' ' + r.name).toLowerCase().includes(q)).sort((a, b) => (s === 'human' ? sc(b, -1) - sc(a, -1) : s === 'bot' ? sc(a, 999) - sc(b, 999) : s === 'cap' ? cap(b) - cap(a) : s === 'home' ? b.residents - a.residents : (b.at || 0) - (a.at || 0)));
  $('board').replaceChildren(...l.map((r) => { const i = el('img'); i.src = r.img || '/favicon.svg'; i.alt = ''; i.loading = 'lazy'; const m = el('div', 'm', meter(r), el('span', '', num(r.wallets) + ' wallets' + (r.residents ? ', ' + num(r.residents) + (r.residents === 1 ? ' person lives here' : ' people live here') : ''))), a = el('a', '', i, el('div', '', el('strong', '', '$' + (r.symbol || '?')), el('span', '', r.name + (r.demo ? ' (EXAMPLE)' : ''))), m, el('span', 's' + (r.score == null ? '' : r.score >= 60 ? ' warm' : r.score < 40 ? ' cold' : ''), r.score == null ? 'Counting' : r.score + '% human'), el('span', 'r', r.mcapUsd ? usd(r.mcapUsd) : sol(r.mcapSol))); a.href = '/tower/' + r.n; return a; }));
  if (!l.length) $('board').append(el('p', '', q ? 'No tower by that name.' : D.open ? 'No towers yet.' : 'Building isn\u2019t open yet.')); $('sum').textContent = num(D.towers.length) + (D.towers.length === 1 ? ' tower' : ' towers');
}
const load = () => get('/api/city').then((d) => { D = d; draw(); }).catch(() => { if (!D) $('board').textContent = 'The city is not answering. Trying again.'; }); listen({ change: load }); $('q').addEventListener('input', draw); $('sort').addEventListener('change', draw); load(); setInterval(() => { if (!document.hidden) load(); }, 20000);
