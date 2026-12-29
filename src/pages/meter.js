// Three-part bar: people, unclear, machines. Takes a tower ({ humans, bots }) or a count ({ human, bot }).
import { el } from '../city/ui.js';
export function meter(c) { const v = { human: c.human ?? c.humans, unsure: c.unsure, bot: c.bot ?? c.bots }, m = el('div', 'meter'); m.setAttribute('role', 'img'); m.setAttribute('aria-label', v.human + ' look human, ' + v.unsure + ' unclear, ' + v.bot + ' look automated'); for (const k of ['human', 'unsure', 'bot']) if (v[k]) { const i = el('i', k); i.style.flexGrow = v[k]; m.append(i); } return m; }
