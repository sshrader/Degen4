// The notebook, and the sum on the pool rules page that anybody can check.
import { get, listen } from '../pool/net.js';
import { $, el } from '../pool/ui.js';
import { GENESIS } from '../../shared/body.js';
if ($('leaves')) {
  const load = () => get('/api/notebook').then((d) => { let shown = false; $('under').textContent = 'Summer 1986, the Sandpiper Motor Lodge. A page opens each time it comes up past a mark on the wall. ' + (d.feet <= 0.05 ? 'It has reached the edge.' : 'Right now the top of it is ' + Math.ceil(d.feet) + ' ft down.'); $('leaves').replaceChildren(...d.pages.map((p) => { if (p.text) return el('article', 'leaf', el('h2', '', p.title), p.text); const a = el('div', 'leaf shut', 'Page ' + (p.i + 1) + (p.at === 0 ? ' opens when it reaches the edge.' : ' opens at ' + p.at + ' ft.') + (shown ? '' : ' Feed it and it rises.')); shown = true; return a; })); }).catch(() => { $('leaves').textContent = 'The notebook won\u2019t open. Reload the page.'; });
  load(); listen({ change: load });
}
if ($('check')) {
  const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join(''), sha = async (s) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))); const show = (d) => { $('gen').textContent = 'Right now: ' + d.genome; }; get('/api/genome').then(show).catch(() => {});
  $('check').addEventListener('click', async () => { $('check').disabled = true; try { const d = await get('/api/genome'); show(d); if (!crypto.subtle) throw new Error('This browser only does the sum on an https page.'); let g = await sha(GENESIS); for (const f of d.fed) g = await sha(g + f.mint); $('gen').textContent = (g === d.genome ? 'It matches. Your browser started from \u201C' + GENESIS + '\u201D, hashed in ' + d.fed.length + (d.fed.length === 1 ? ' coin' : ' coins') + ' in order, and got ' : 'It does NOT match. The site says ' + d.genome + ', your browser got ') + g; } catch (e) { $('gen').textContent = e.message; } $('check').disabled = false; });
}
