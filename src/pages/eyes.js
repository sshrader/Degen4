// Every eye as a plain page.
import { get, listen } from '../pool/net.js';
import { $, el, num, sol, usd } from '../pool/ui.js';
let D = null;
function draw() {
  if (!D) return; const q = $('q').value.trim().toLowerCase().replace(/^\$/, ''), s = $('sort').value, cap = (r) => r.mcapUsd || (r.mcapSol || 0) * 150, p = (r) => (r.founder ? 1000 : r.asleep ? -1 : r.p);
  const l = D.eyes.filter((r) => !q || String(r.n) === q || (r.symbol + ' ' + r.name).toLowerCase().includes(q)).sort((a, b) => (s === 'sleepy' ? p(a) - p(b) : s === 'cap' ? cap(b) - cap(a) : s === 'n' ? (a.at || 0) - (b.at || 0) : (b.at || 0) - (a.at || 0))), box = $('board'); box.replaceChildren();
  if (!q && D.feeding) { const a = el('a', 'eye new', el('strong', '', 'Feed it a coin'), el('span', '', 'and yours goes here')); a.href = '/feed'; a.style.alignContent = 'center'; box.append(a); }
  for (const r of l) { const b = el('div', 'ball'), i = el('img'); i.src = r.img || '/quarter.svg'; i.alt = ''; i.loading = 'lazy'; b.append(i); b.style.setProperty('--o', r.asleep ? 0 : r.founder ? 0.92 : (0.3 + 0.62 * Math.sqrt(r.p / 100)).toFixed(2)); const a = el('a', 'eye', b, el('strong', '', '$' + (r.symbol || '?')), el('span', '', r.name), el('span', '', r.founder ? 'The first eye' : r.asleep ? 'Asleep' + (r.lit ? ', stirring' : '') : r.p < 12 ? 'Nearly asleep' : r.p > 70 ? 'Wide awake' : 'Awake'), el('span', '', r.mcapUsd ? usd(r.mcapUsd) : sol(r.mcapSol)), r.demo ? el('span', '', 'EXAMPLE') : null); a.href = '/eye/' + r.n; box.append(a); }
  if (!l.length) box.append(el('p', 'eye', q ? 'It hasn\u2019t eaten that.' : D.open ? 'Only a quarter, so far.' : 'The pool is closed.')); const z = D.eyes.filter((r) => r.asleep).length; $('sum').textContent = num(D.eyes.length) + (D.eyes.length === 1 ? ' eye, ' : ' eyes, ') + z + ' asleep';
}
const load = () => get('/api/pool').then((d) => { D = d; draw(); }).catch(() => { if (!D) $('board').textContent = 'The pool is not answering. Trying again.'; }); listen({ change: load }); $('q').addEventListener('input', draw); $('sort').addEventListener('change', draw); load(); setInterval(() => { if (!document.hidden) load(); }, 20000);
