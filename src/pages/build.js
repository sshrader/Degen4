import { launchForm, api } from './launchform.js';
import { $ } from '../city/ui.js';
const post = api(() => ''), f = launchForm({ post, base: '/api/launch', done: (n, r) => !r.buyError && r.atomic !== false && setTimeout(() => { location.href = '/tower/' + n + '?new'; }, 1800) });
post('/api/launch/state').then((r) => { if (r.ok) f.set(r.json); else { $('msg').textContent = r.json.error || 'The city is not answering. Reload the page.'; $('msg').className = 'msg err'; $('net').textContent = 'none'; } });
