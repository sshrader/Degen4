// Who is left, every roll call, and the log.
import { get, listen } from '../city/net.js';
import { $, el, num, link } from '../city/ui.js';
const load = () => get('/api/census').then((d) => {
  $('pop').textContent = num(d.pop); $('ever').textContent = num(d.counted) + ' ever counted'; const last = d.rolls[d.rolls.length - 1]; if (last) $('rollline').textContent = 'On the hour, every bot in the city stops and turns round. At the last one, ' + (last.n ? num(last.n) + (last.n === 1 ? ' person' : ' people') + ' answered.' : 'nobody answered.');
  const m = Math.max(1, ...d.rolls.map((r) => r.n)); $('calls').hidden = d.rolls.length < 3 || !d.rolls.some((r) => r.n); $('calls').setAttribute('aria-label', 'People who answered each hourly roll call, up to ' + m); $('calls').replaceChildren(...d.rolls.slice(-72).map((r) => { const i = el('i'); i.style.height = r.n / m * 100 + '%'; i.title = new Date(r.t).toLocaleString() + ': ' + r.n; return i; }));
  $('names').replaceChildren(...(d.recent.length ? d.recent.map((h) => { const a = link('Human #' + h.n, '/human/' + h.n, ''); a.append(el('small', '', h.off + ' ms off')); return a; }) : [el('p', '', 'Nobody yet. You could be the first.')]));
  let next = false; $('log').replaceChildren(...d.entries.map((e) => { if (e.text) return el('article', 'entry', el('h3', '', e.title), e.text); const s = el('p', 'entry shut', 'Opens when ' + num(e.at) + ' people have been counted.' + (next ? '' : ' ' + num(Math.max(0, e.at - d.counted)) + ' to go.')); next = true; return s; }));
}).catch(() => { $('pop').textContent = '?'; }); load(); listen({ event(e) { if (/counted|rolled|entry/.test(e.k)) load(); } });
