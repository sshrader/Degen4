// The test: four beats, then keep it going with twelve taps.
import { $, el, btn, link } from './ui.js';
import { post } from './net.js';
import { sound } from './sound.js';
const WHY = {
  perfect: ['TOO GOOD', 'You were 0 milliseconds off. Nobody is 0 milliseconds off. If you\u2019re a person, tap it yourself, with a finger.'], random: ['ALL OVER THE PLACE', 'That wasn\u2019t a beat. Scripts scatter their taps to look human, and it looks like that. Try to keep the time you heard.'],
  lost: ['WRONG BEAT', 'You kept time, but not the time you were given. Listen to the four beats and carry on at the same speed.'], early: ['TOO QUICK', 'That finished before it could have been tapped. Try again.'],
};
let close = null; export const testing = () => !!close;
export function openTest({ onPass, onLook }) {
  if (close) return; const box = $('test'), pad = el('button', 'pad'), dots = el('div', 'dots'), head = el('h2'), text = el('p'), acts = el('div', 'acts'); pad.type = 'button'; let id = null, taps = [], live = false, timers = [], want = 12;
  const end = (el('button', 'x', 'Close')); end.type = 'button'; end.addEventListener('click', () => stop()); box.replaceChildren(end, head, text, pad, dots, acts); box.hidden = false; document.body.classList.add('testing');
  const later = (fn, ms) => timers.push(setTimeout(fn, ms)); const quiet = () => { timers.forEach(clearTimeout); timers = []; };
  function stop() { quiet(); live = false; close = null; box.hidden = true; document.body.classList.remove('testing'); removeEventListener('keydown', key, true); }
  close = stop;
  function hit(t) { if (!live) return; taps.push(t); sound.tap(); pad.classList.remove('go'); void pad.offsetWidth; pad.classList.add('go'); [...dots.children].forEach((d, i) => d.classList.toggle('on', i < taps.length)); pad.textContent = want - taps.length || ''; if (taps.length === want) { live = false; later(finish, 250); } }
  pad.addEventListener('pointerdown', (e) => { e.preventDefault(); if (live) hit(e.timeStamp); else if (pad.dataset.start) begin(); });
  const key = (e) => { if (e.key === 'Escape') return stop(); if ((e.key === ' ' || e.key === 'Enter') && !/^(A|BUTTON)$/.test(e.target.tagName) || e.target === pad && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); if (e.repeat) return; if (live) hit(e.timeStamp); else if (pad.dataset.start) begin(); } }; addEventListener('keydown', key, true);
  function ready(h, p) { quiet(); live = false; taps = []; pad.hidden = false; pad.dataset.start = 1; pad.textContent = 'Start'; dots.replaceChildren(); head.textContent = h; text.textContent = p; acts.replaceChildren(); pad.focus({ preventScroll: true }); }
  async function begin() {
    delete pad.dataset.start; pad.textContent = ''; head.textContent = 'LISTEN'; text.textContent = 'Four beats. Then carry on by yourself.'; const t = await post('/api/begin', {}); if (!close) return; if (!t.id) return ready('NOT YET', t.error || 'The city didn\u2019t answer. Try again.'); id = t.id; want = t.taps;
    for (let i = 0; i < 4; i++) later(() => { sound.beat(); pad.textContent = i + 1; pad.classList.remove('beat'); void pad.offsetWidth; pad.classList.add('beat'); }, 500 + i * t.beat); later(() => { live = true; taps = []; head.textContent = 'KEEP GOING'; text.textContent = 'Tap the same beat ' + want + ' times. Tap the circle, or press space.'; pad.textContent = want; dots.replaceChildren(...Array.from({ length: want }, () => el('i'))); }, 500 + 3 * t.beat + Math.min(260, t.beat * 0.45));
  }
  async function finish() {
    const gaps = taps.slice(1).map((t, i) => +(t - taps[i]).toFixed(1)), m = gaps.reduce((a, b) => a + b, 0) / gaps.length; head.textContent = 'READING YOU'; text.textContent = ''; const r = await post('/api/tapped', { id, gaps }); if (!close) return; const big = Math.max(20, ...gaps.map((g) => Math.abs(g - m)));
    if (!r.ok) return ready('NOT YET', r.error); const strip = el('div', 'strip'); strip.setAttribute('role', 'img'); strip.setAttribute('aria-label', 'How early or late each tap was. ' + r.off + ' milliseconds on average.'); gaps.forEach((g, k) => { const i = el('i'), d = (g - m) / big; i.style.left = (k + 0.12) / gaps.length * 100 + '%'; i.style.width = 76 / gaps.length + '%'; i.style.height = Math.max(3, Math.abs(d) * 46) + '%'; i.style[d < 0 ? 'top' : 'bottom'] = '50%'; strip.append(i); });
    if (!r.pass) { sound.failed(); const w = WHY[r.why] || WHY.random; ready(w[0], w[1]); dots.replaceChildren(strip); pad.textContent = 'Again'; return; }
    sound.passed(); pad.hidden = true; head.textContent = 'HUMAN #' + r.me.n; text.textContent = r.again ? 'Still you. ' + r.off + ' milliseconds off this time.' : 'You were ' + r.off + ' milliseconds off. A machine would have been zero. You\u2019re on the sign.'; dots.replaceChildren(strip); const url = location.origin + '/human/' + r.me.n;
    acts.replaceChildren(btn('Walk the streets', () => { stop(); onPass(r, true); }, 'b main'), link('Post it', 'https://x.com/intent/tweet?text=' + encodeURIComponent('I\u2019m Human #' + r.me.n + '.\n\nI was ' + r.off + ' milliseconds off. A bot would have been zero.\n\nPopulation of the internet: ' + r.pop + '\n') + '&url=' + encodeURIComponent(url), 'b', true), btn('Look around', () => { stop(); if (onLook) onLook(); })); onPass(r, false);
  }
  ready('PROVE IT', 'You\u2019ll hear a beat. When it stops, keep it going. People always drift a little. Machines don\u2019t.');
}
