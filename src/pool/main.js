// The page at /. Draws the pool, sends where our flashlight points, and shows what everybody else is doing.
import * as THREE from 'three';
import { $, el, btn, link, num, sol, usd, span, ago } from './ui.js';
import { get, post, listen, goodbye, mem, vid } from './net.js';
import { makeSet } from './set.js';
import { makeCreature } from './creature.js';
import { makeThings } from './things.js';
import { sound } from './sound.js';
import { teachBox } from './teach.js';
import { size } from '../../shared/body.js';

const V = THREE.Vector3, clamp = (x, a, b) => Math.max(a, Math.min(b, x)), B = document.body, touch = matchMedia('(pointer: coarse)').matches, small = () => innerWidth < 761;
let still = mem.get('still', matchMedia('(prefers-reduced-motion: reduce)').matches), D = null, inside = false, skew = 0;
const path = location.pathname, wantEye = (/^\/eye\/([^/]+)/.exec(path) || [])[1], wantSaid = (/^\/said\/(\d+)/.exec(path) || [])[1], replay = new URLSearchParams(location.search).has('fed');

/* ---------- the scene ---------- */
let renderer = null; try { renderer = new THREE.WebGLRenderer({ canvas: $('gl'), antialias: true, powerPreference: 'high-performance' }); } catch (e) { B.classList.add('nogl'); $('nogl').hidden = false; }
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(42, 1, 0.1, 200), low = touch || (navigator.hardwareConcurrency || 8) < 5;
let set = null, C = null, things = null, spot = null; const others = [], cones = [];
if (renderer) {
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  // a small room of soft lights, only for reflections in the wet parts
  const er = new THREE.Scene(); er.add(new THREE.Mesh(new THREE.SphereGeometry(20, 16, 12), new THREE.MeshBasicMaterial({ color: '#0c1a24', side: THREE.BackSide }))); for (const [x, y, z, w, h, c] of [[7, 8, -9, 6, 3, '#ff6f91'], [-8, 5, 3, 3, 5, '#7fe9da'], [0, 14, 3, 8, 5, '#6a83c9'], [2, 6, 12, 1.4, 1.4, '#fff3d6']]) { const q = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(4), side: THREE.DoubleSide })); q.position.set(x, y, z); q.lookAt(0, 0, 0); er.add(q); }
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(er, 0.03).texture; scene.environmentIntensity = 0.5; pm.dispose();
  spot = new THREE.SpotLight('#ffe9c2', 330, 40, 0.3, 0.65, 1.7); spot.castShadow = true; spot.shadow.mapSize.setScalar(low ? 512 : 1024); spot.shadow.camera.near = 1; spot.shadow.camera.far = 32; spot.shadow.bias = -0.0008; spot.shadow.normalBias = 0.04; scene.add(spot, spot.target);
  for (let i = 0; i < (low ? 2 : 4); i++) { const s = new THREE.SpotLight('#ffe3b4', 0, 36, 0.24, 0.8, 1.7); scene.add(s, s.target); others.push({ s, k: 0 }); }
  const cg = new THREE.CylinderGeometry(0.05, 1, 1, 24, 1, true); cg.translate(0, -0.5, 0); const cm = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { a: { value: 0 } }, vertexShader: 'varying float y;varying vec3 n,e;void main(){y=-position.y;vec4 m=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);e=normalize(-m.xyz);gl_Position=projectionMatrix*m;}', fragmentShader: 'varying float y;varying vec3 n,e;uniform float a;void main(){float f=pow(abs(dot(normalize(n),normalize(e))),2.6);gl_FragColor=vec4(vec3(1.,.9,.68)*a*f*(1.-.8*y),1.);}' });
  for (let i = 0; i < 14; i++) { const m = new THREE.Mesh(cg, cm()); m.visible = false; m.frustumCulled = false; scene.add(m); cones.push(m); }
  document.fonts.load('900 40px Overpass').catch(() => {}).then(() => { set = makeSet(scene); });
  C = makeCreature(scene, { detail: low ? 0.66 : 1 }); things = makeThings(scene, C, sound);
}
let ratio = Math.min(devicePixelRatio || 1, low ? 1.6 : 2);
function fit() { if (!renderer) return; renderer.setPixelRatio(ratio); renderer.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / innerHeight; cam.fov = cam.aspect < 0.8 ? 62 : 48; cam.updateProjectionMatrix(); }
addEventListener('resize', fit); fit();

/* ---------- where we look and where the light points ---------- */
const view = { az: 0, el: 0.46, zoom: 1, taz: 0, tel: 0.46, tzoom: 1 }, ptr = { x: 0, y: -0.1, tx: 0, ty: -0.1, down: null, moved: 0 }, look = new V(0, 3, 0), eyeAt = new V(0, 8, 14), ray = new THREE.Raycaster(), aim = { p: new V(0, 1, 0), d: new V(0, 1, 0), body: false, eye: null }, mine = new V(), hitOut = { d: new V(), p: new V() };
let focus = null; const pts = new Map(); let pinch = 0;
const cv = $('gl');
cv.addEventListener('pointerdown', (e) => { cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); ptr.down = [e.clientX, e.clientY]; ptr.moved = 0; if (touch || e.pointerType === 'touch') point(e); if (pts.size === 2) pinch = gap(); });
const gap = () => { const [a, b] = [...pts.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); }, point = (e) => { ptr.tx = e.clientX / innerWidth * 2 - 1; ptr.ty = 1 - e.clientY / innerHeight * 2; ptr.used = true; };
cv.addEventListener('pointermove', (e) => {
  const o = pts.get(e.pointerId), dx = o ? e.clientX - o[0] : 0, dy = o ? e.clientY - o[1] : 0; if (o) { pts.set(e.pointerId, [e.clientX, e.clientY]); ptr.moved += Math.abs(dx) + Math.abs(dy); }
  if (pts.size === 2) { const g = gap(); view.tzoom = clamp(view.tzoom * pinch / g, 0.45, 1.5); pinch = g; turn(dx * 0.6, dy * 0.6); return; }
  if (o && e.pointerType !== 'touch') turn(dx, dy); else if (o) { turn(dx * 0.35, dy * 0.2); } point(e);
});
const turn = (dx, dy) => { if (!inside) return; view.taz = clamp(view.taz - dx * 0.0042, -2.2, 2.2); view.tel = clamp(view.tel + dy * 0.003, 0.08, 1.25); };
const up = (e) => { const was = pts.size; pts.delete(e.pointerId); if (was === 1 && ptr.moved < 9 && inside) { point(e); ptr.x = ptr.tx; ptr.y = ptr.ty; press(); } }; cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', (e) => pts.delete(e.pointerId));
cv.addEventListener('wheel', (e) => { e.preventDefault(); view.tzoom = clamp(view.tzoom * (1 + e.deltaY * 0.0009), 0.45, 1.5); }, { passive: false });
addEventListener('keydown', (e) => { if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return; const k = e.key; if (k === 'Escape') { closeEye(); trays(null); } else if (!inside) return; else if (k === 'ArrowLeft') view.taz -= 0.16; else if (k === 'ArrowRight') view.taz += 0.16; else if (k === 'ArrowUp') view.tel = clamp(view.tel + 0.1, 0.08, 1.25); else if (k === 'ArrowDown') view.tel = clamp(view.tel - 0.1, 0.08, 1.25); });
let pressing = false; function press() { pressing = true; aimNow(); pressing = false; const e = aim.eye; if (e) { sound.poke(); openEye(e.n); return; } if (aim.body) { C.hit(aim.d, -0.17); sound.poke(); C.glance(aim.p.clone().lerp(cam.position, 0.3), 1.2); hint(''); } if (small()) closeEye(); }
function aimNow() {
  const held = focus != null ? C.eye(focus) : null; ray.setFromCamera(ptr, cam); const o = ray.ray.origin, d = ray.ray.direction; aim.eye = pressing ? C.nearest(o, d) : held || C.nearest(o, d); // looking at an eye keeps the light on it
  const h = aim.eye ? null : C.cast(o, d, hitOut); aim.body = !!(h || aim.eye);
  if (aim.eye) { aim.p.lerp(aim.eye.pos, 0.35); aim.d.copy(aim.eye.dir); aim.eye.lamp = true; return; } if (h) { aim.p.copy(h.p); aim.d.copy(h.d); return; }
  let s = 40; const w = 6.5, l = 7.5; if (d.y < 0) s = Math.min(s, -o.y / d.y); for (const [a, b] of [['x', w], ['z', l]]) if (d[a]) { const t = ((d[a] > 0 ? b : -b) - o[a]) / d[a]; if (t > 0 && (a === 'x' || d[a] < 0)) s = Math.min(s, t); } aim.p.copy(o).addScaledVector(d, Math.max(2, s));
}

/* ---------- other people ---------- */
const beams = new Map(), rimOf = (id) => { const a = (id * 2.39996) % 6.2832, x = Math.cos(a), z = Math.sin(a), k = Math.min(6.7 / Math.abs(x || 1e-6), 7.7 / Math.abs(z || 1e-6)); return new V(x * k, 7.6, z * k); }; let me = null;
function gotBeams(l) { const seen = new Set(); for (const [id, x, y, z] of l) { if (id === me) continue; seen.add(id); let b = beams.get(id); if (!b) { b = { from: rimOf(id), d: new V(x, y, z), to: new V(x, y, z), p: new V(), k: 0 }; beams.set(id, b); } b.to.set(x, y, z); b.gone = false; } for (const [id, b] of beams) if (!seen.has(id)) b.gone = true; }
let sentAt = 0, sentKey = '', busy = false;
function shine(t) {
  if (!inside || busy || t - sentAt < 0.7) return; const d = aim.body ? [+aim.d.x.toFixed(2), +aim.d.y.toFixed(2), +aim.d.z.toFixed(2)] : null, m = aim.eye ? aim.eye.mint : null, key = JSON.stringify([d, m]); if (key === sentKey && t - sentAt < 5) return; sentAt = t; sentKey = key; busy = true; post('/api/shine', { d, m }).then((r) => { busy = false; if (r.id) me = r.id; });
}
addEventListener('pagehide', goodbye);

/* ---------- every frame ---------- */
let then = performance.now(); const lap = () => { const n = performance.now(), d = (n - then) / 1000; then = n; return d; }; let T = 0, slow = 0, frames = 0; const tmp = new V(), tmp2 = new V(), DOWN = new V(0, -1, 0);
function frame() {
  requestAnimationFrame(frame); if (document.hidden || !renderer) { lap(); return; }
  const real = lap(), dt = Math.min(0.05, real); T += dt; if (++frames > 60) { slow = slow * 0.97 + (real > 0.03 ? 0.03 : 0); if (slow > 0.7 && ratio > 0.8) { ratio *= 0.8; slow = 0; frames = 0; fit(); } }
  const k = Math.min(1, dt * 4), kk = Math.min(1, dt * 11); view.az += (view.taz - view.az) * k; view.el += (view.tel - view.el) * k; view.zoom += (view.tzoom - view.zoom) * k; ptr.x += (ptr.tx - ptr.x) * kk; ptr.y += (ptr.ty - ptr.y) * kk;
  // the camera: over the edge on the title, down in the pool after, or close to one eye
  const h = C.top(), r = C.wide(), f = focus != null ? C.eye(focus) : null; let tx, ty, tz;
  if (!inside) { const sway = still ? 0 : Math.sin(T * 0.2) * 0.4; const n = clamp(0.36 + r * 0.24, 0.5, 1); tmp.set(sway + ptr.x * 0.5, 8.8 * n, 7.2 * n); tx = small() ? 0 : -2.5 * n; ty = (1.1 + h * 0.2) * n; tz = -0.9 * n; if (small()) { tmp.set(sway, 10.5 * n, 7.2 * n); ty = -0.6 * n; tz = 1.5 * n; } }
  else if (f) { tmp2.copy(f.dir); tmp2.y = Math.max(0.12, tmp2.y * 0.75); tmp2.normalize(); tmp.copy(f.pos).addScaledVector(tmp2, 1.3 + f.r * 5.2); tmp.y = Math.max(0.6, tmp.y); if (tmp.y < 6.6) { tmp.x = clamp(tmp.x, -6.1, 6.1); tmp.z = clamp(tmp.z, -7.1, 7.1); } tx = f.pos.x; ty = f.pos.y; tz = f.pos.z; }
  else { const dist = (3.9 + r * 1.75) * view.zoom * (cam.aspect < 0.8 ? 1.25 : 1), e = view.el; tmp.set(Math.sin(view.az) * Math.cos(e) * dist, h * 0.5 + Math.sin(e) * dist, Math.cos(view.az) * Math.cos(e) * dist); tx = 0; ty = h * 0.56; tz = 0; tmp.x = clamp(tmp.x, -5.9, 5.9); tmp.z = clamp(tmp.z, -6.9, 6.9); }
  tmpAim.copy(tmp); tmpLook.set(tx, ty, tz); const ck = Math.min(1, dt * (inside ? 2.4 : 1.2)); eyeAt.lerp(tmp, ck); look.lerp(tmp.set(tx, ty, tz), ck); cam.position.copy(eyeAt); cam.lookAt(look);
  const side = hold != null ? hold : f && !small() ? Math.min(420, innerWidth * 0.4) / 2 : 0, lift = f && small() ? innerHeight * 0.22 : 0; shift.x += (side - shift.x) * ck; shift.y += (lift - shift.y) * ck; if (Math.abs(shift.x) > 1 || Math.abs(shift.y) > 1) cam.setViewOffset(innerWidth, innerHeight, shift.x, shift.y, innerWidth, innerHeight); else cam.clearViewOffset(); cam.updateMatrixWorld();
  if (!ptr.used) { tmp.set(0, h * 0.6, 0).project(cam); ptr.tx = clamp(tmp.x, -1, 1); ptr.ty = clamp(tmp.y, -1, 1); } // until somebody moves it, the light is on the creature
  aimNow(); spot.position.copy(cam.position).add(tmp.set(0.55, -0.35, 0).applyQuaternion(cam.quaternion)); spot.target.position.lerp(aim.p, Math.min(1, dt * 14)); spot.intensity = (inside ? 125 : 260) * clamp(Math.pow(spot.position.distanceTo(aim.p) / 9, 1.6), 0.05, 1.6); if (!still && Math.random() < 0.002) spot.intensity *= 0.3;
  // everybody else's beams
  const targets = [f ? mine.copy(cam.position) : mine.copy(aim.p).lerp(cam.position, 0.45)]; let i = 0; for (const [id, b] of beams) { b.k += ((b.gone ? 0 : 1) - b.k) * Math.min(1, dt * 3); if (b.gone && b.k < 0.02) { beams.delete(id); continue; } b.d.lerp(b.to, Math.min(1, dt * 3)).normalize(); C.surface(b.d, b.p); targets.push(tmp.copy(b.p).lerp(b.from, 0.45).clone()); if (i < cones.length) { const m = cones[i], len = b.from.distanceTo(b.p); m.visible = true; m.position.copy(b.from); m.quaternion.setFromUnitVectors(DOWN, tmp.copy(b.p).sub(b.from).normalize()); m.scale.set(len * 0.06, len, len * 0.06); m.material.uniforms.a.value = 0.95 * b.k; } if (i < others.length) { const o = others[i].s; o.position.copy(b.from); o.target.position.copy(b.p); o.intensity = 120 * b.k; } i++; }
  for (let j = i; j < cones.length; j++) cones[j].visible = false; for (let j = i; j < others.length; j++) others[j].s.intensity = 0;
  if (set) set.tick(T, still); things.tick(dt); C.tick(T, dt, targets, still); sound.breath(Math.sin(T * 0.85), r); labels(dt); shine(T); renderer.render(scene, cam);
}
let hold = null; const tmpAim = new V(), tmpLook = new V(), shift = { x: 0, y: 0 };

/* ---------- small words that float off an eye ---------- */
const tags = []; function floatTag(n, text, cls) { const e = C && C.eye(n); if (!e || !inside || tags.length > 4) return; const old = tags.find((g) => g.e === e); if (old) { old.d.textContent = text; old.d.className = 'float ' + cls; old.t = 0; return; } const d = el('div', 'float ' + cls, text); $('floats').append(d); tags.push({ d, e, t: 0 }); }
function labels(dt) { for (let i = tags.length - 1; i >= 0; i--) { const g = tags[i]; g.t += dt; tmp.copy(g.e.pos).project(cam); const w = innerWidth, x = (tmp.x + 1) / 2 * w, y = (1 - tmp.y) / 2 * innerHeight - 26 - g.t * 26; g.d.style.transform = `translate(${x}px,${y}px) translate(-50%,-100%)`; g.d.style.opacity = tmp.z > 1 ? 0 : g.t < 0.2 ? g.t * 5 : clamp(3.2 - g.t, 0, 1); if (g.t > 3.2) { g.d.remove(); tags.splice(i, 1); } } }

/* ---------- what is in the pool ---------- */
const MOOD = { fed: 'It just ate.', asleep: 'Every eye is shut.', restless: 'It is restless.', hungry: 'It is hungry.', watching: 'It is watching all of you.', still: 'It is looking at you.' };
function status() { if (!D) return; const p = D.pulse; $('mood').textContent = !D.open ? 'The pool is closed.' : MOOD[p.mood] || ''; $('deep').textContent = p.feet <= 0.05 ? 'It has reached the edge.' : 'Top of it: ' + Math.ceil(p.feet) + ' ft down'; const n = Math.max(1, p.people + (inside && !p.people ? 1 : 0)); $('who').textContent = n === 1 ? 'Only your flashlight' : num(n) + ' flashlights'; }
function states(p) { if (!C || !D) return; for (const e of D.eyes) { if (e.founder) { C.state.set(e.n, { p: 100 }); continue; } const v = p.p[e.n]; if (v == null) continue; if (v < 0) { e.asleep = e.asleep || 1; e.lit = -v - 1; e.p = 0; } else { e.asleep = 0; e.p = v; } C.state.set(e.n, { p: Math.max(0, v), asleep: v < 0, lit: v < 0 ? -v - 1 : 0 }); } C.setMood(p.mood); C.setBody(D.body.traits, p.feet); if (focus != null && card) lids(); }
const QUARTER = { n: 0, mint: 'quarter', symbol: '25\u00a2', img: '/quarter.svg', founder: true };
async function load(first) {
  let d; try { d = await get('/api/pool?v=' + (first ? vid : '')); } catch (e) { if (first) { $('introline').textContent = 'The pool is not answering. Trying again.'; setTimeout(() => load(true), 4000); } return; }
  skew = Date.now() - d.now; D = d; B.classList.toggle('closed', !d.open);
  if (C) { const l = d.eyes.some((e) => e.n === 0) ? d.eyes : [QUARTER, ...d.eyes]; if (replay && first && wantEye) { const e = d.eyes.find((x) => String(x.n) === wantEye); if (e) C.expect(e.n); } C.setEyes(l); C.setBody(d.body.traits, d.body.feet, first); states(d.pulse); if (first) C.state.set(0, C.state.get(0) || { p: 100 }); }
  $('introline').textContent = !d.open ? (d.opensAt ? 'The pool opens ' + new Date(d.opensAt).toLocaleString([], { weekday: 'long', hour: 'numeric', minute: '2-digit' }) + '.' : 'The pool is closed. You can still look.') : (d.eyes.length > 1 ? 'It has ' + num(d.eyes.length) + ' eyes and knows ' + num(d.words) + ' words.' : 'It has one eye.') + (d.demo ? ' These are example coins.' : '');
  $('feedbtn').hidden = !d.feeding; status(); chips(d.taste); tray(); if (d.notice) notice(d.notice); if (first) begin();
}
let begun = false;
function begin() {
  if (begun) return; begun = true; if (C) { frame(); B.classList.add('ready'); }
  if (wantSaid) { const s = D.said.find((x) => String(x.id) === wantSaid); if (s) showSaid(s, true); }
  if (wantEye) { climb(false); const e = D.eyes.find((x) => String(x.n) === wantEye || x.mint === wantEye || x.symbol.toUpperCase() === decodeURIComponent(wantEye).replace(/^\$/, '').toUpperCase()); if (e) { if (replay) { history.replaceState(null, '', '/eye/' + e.n); setTimeout(() => swallow(e), 1600); } else openEye(e.n); } }
  else if (mem.get('in', 0) > Date.now() - 1800000 && !wantSaid) climb(mem.get('sound', false) && navigator.userActivation && navigator.userActivation.hasBeenActive);
}
function climb(withSound) { inside = true; B.classList.add('in'); mem.set('in', Date.now()); if (withSound) { sound.set(true); mem.set('sound', true); } snd(); status(); if (!mem.get('taught', false)) { hint(touch ? 'Drag to move your flashlight. Tap an eye.' : 'Move your flashlight. Drag to walk around it. Click an eye.'); mem.set('taught', true); } }
$('goin').addEventListener('click', () => climb(true)); $('quiet').addEventListener('click', () => { mem.set('sound', false); climb(false); });
const snd = () => { $('snd').textContent = sound.on ? 'Sound on' : 'Sound off'; $('snd').setAttribute('aria-pressed', sound.on); }; $('snd').addEventListener('click', () => { sound.set(!sound.on); mem.set('sound', sound.on); snd(); });
$('calm').checked = still; $('calm').addEventListener('change', () => { still = $('calm').checked; mem.set('still', still); });

/* ---------- it speaks ---------- */
let saidT = 0; function showSaid(s, stay) {
  const q = $('said'), p = el('p'); q.replaceChildren(p); const by = new Map((s.parts || []).map((x) => [x.w, x])), done = new Set(), refs = []; s.text.split(' ').forEach((w, i) => { if (i) p.append(' '); const o = by.get(w); if (o && !done.has(w)) { done.add(w); const b = el('button', 'w', w); b.type = 'button'; b.title = 'It learned this from $' + o.s; b.addEventListener('click', () => { if (!inside) climb(false); openEye(o.n); }); p.append(b); refs.push(o); } else p.append(w); });
  const a = el('div', 'saidby'); if (refs.length) a.append(el('span', '', 'Learned from ' + [...new Set(refs.map((o) => '$' + o.s))].slice(0, 3).join(', '))); a.append(link('Post this', 'https://x.com/intent/tweet?text=' + encodeURIComponent('The thing in the pool just said:\n\n\u201C' + s.text + '\u201D\n') + '&url=' + encodeURIComponent(location.origin + '/said/' + s.id), 't', true)); q.append(a);
  q.classList.add('on'); const d = inside ? sound.speak(s.text) : 2; if (C) { C.talk(d); if (refs[0]) C.startle(refs[0].n, 1.4); C.hit(tmp.set(Math.random() - 0.5, 0.5, 0.8), 0.07, 2); } clearTimeout(saidT); if (!stay) saidT = setTimeout(() => q.classList.remove('on'), 11000); $('live').textContent = 'It said: ' + s.text;
}
function chips(list) { if (!list) return; const b = $('chips'); b.replaceChildren(...list.map((w) => btn(w, async () => { [...b.children].forEach((x) => { x.disabled = true; }); const r = await post('/api/ask', { word: w }); [...b.children].forEach((x) => { x.disabled = false; }); if (!r.ok) return hint(r.error); chips(r.taste); }, 'chip'))); if (!list.length) b.append(el('span', 'dim', 'It hasn\u2019t learned any words you can use yet. It learns them from coins.')); }

/* ---------- throwing things ---------- */
function tray() { $('items').replaceChildren(...D.items.map((i) => btn(i + (D.stomach[i] ? ' (' + num(D.stomach[i]) + ')' : ''), async () => { const d = aim.body && !touch ? aim.d.toArray() : [(Math.random() - 0.5) * 0.9, 0.62, 0.7]; const r = await post('/api/toss', { item: i, d }); if (!r.ok) hint(r.error); }, 'chip'))); }
function trays(id) { for (const k of ['toss', 'talk']) { const on = k === id && $(k).hidden; $(k).hidden = !on; $(k + 'btn').setAttribute('aria-expanded', on); } B.classList.toggle('tray', !$('toss').hidden || !$('talk').hidden); } $('tossbtn').addEventListener('click', () => trays('toss')); $('talkbtn').addEventListener('click', () => trays('talk'));

/* ---------- being fed ---------- */
function swallow(e) { if (!C) return; C.expect(e.n); closeEye(); trays(null); if (inside) { view.taz = 0; view.tel = 0.42; view.tzoom = 1; } hint('Somebody fed it $' + (e.s || e.symbol) + '.', 6000); things.feed(e.img, () => { const go = (k) => { if (C.eye(e.n)) { C.sprout(e.n, 1.5); setTimeout(() => { sound.pop(); C.born(e.n); floatTag(e.n, 'Eye ' + e.n + ', $' + (e.s || e.symbol), 'new'); if (replay && String(e.n) === wantEye) setTimeout(() => openEye(e.n), 2600); }, 3600); } else if (k < 20) setTimeout(() => go(k + 1), 300); }; go(0); }); }

/* ---------- one eye ---------- */
let card = null, bar = null, line = null, cardTimer = 0;
const row = (k, v, bad) => el('div', 'row' + (bad ? ' bad' : ''), el('dt', '', k), el('dd', '', v)), pc = (v) => (v == null ? '\u2013' : v.toFixed(1) + '%');
function lids() { const e = D.eyes.find((x) => x.n === focus); if (!e || !line) return; bar.style.width = (e.founder ? 100 : e.asleep ? e.lit : e.p) + '%'; bar.parentNode.className = 'awake' + (e.asleep ? ' lit' : ''); line.textContent = e.founder ? 'The first eye. It never shuts.' : e.asleep ? (e.lit > 0 ? 'Waking up: ' + e.lit + '%. Keep your flashlight on it.' : 'Asleep. Hold your flashlight on it for three minutes, less with friends. A trade wakes it too.') : e.p < 12 ? 'Nearly asleep.' : 'Awake. Drifts off in ' + span(e.p / 100 * D.sleepHours * 3600000) + ' if it stays quiet.'; }
async function openEye(n) {
  if (n === 0 && !D.eyes.some((e) => e.n === 0)) { focus = 0; const s = $('sheet'); s.replaceChildren(btn('Close', closeEye, 'x'), el('h2', '', 'A quarter'), el('p', '', 'Thrown in by Manny, June 1986. It was the first thing it ever ate. George Washington is still in there.')); s.hidden = false; B.classList.add('eyeing'); card = null; line = null; return; }
  focus = n; view.tzoom = 1; if (C) C.startle(n, 0.7); let r; try { r = await get('/api/eye/' + n); } catch (e) { return hint(e.message); } if (focus !== n) return;
  const s = $('sheet'), first = card !== n; card = n; if (inside) history.replaceState(null, '', '/eye/' + n);
  const head = el('div', 'head'), im = el('img'); im.src = r.img || '/quarter.svg'; im.alt = ''; head.append(im, el('div', '', el('h2', '', '$' + (r.symbol || '?')), el('p', '', r.name), el('p', 'dim', r.demo ? 'Eye ' + r.n + '. EXAMPLE, not a coin' : 'Eye ' + r.n + (r.at > 1 ? ', fed ' + ago(r.at + skew) + ' ago' : ''))));
  bar = el('i'); line = el('p', 'dim'); const dl = el('dl'); dl.append(row('Market cap', r.mcapUsd ? usd(r.mcapUsd) : sol(r.mcapSol)), row('Curve', r.graduated ? 'Graduated, so it grew a stalk' : pc(r.curve)), row('Holders', r.holders == null ? '\u2013' : num(r.holders)));
  if (r.volume24hUsd) dl.append(row('24 h volume', usd(r.volume24hUsd))); if (r.liquidityUsd) dl.append(row('Liquidity', usd(r.liquidityUsd))); const f = r.safety; if (f) dl.append(row('Can mint more', f.mintRevoked == null ? '\u2013' : f.mintRevoked ? 'No' : 'YES', f.mintRevoked === false), row('Can freeze', f.freezeRevoked == null ? '\u2013' : f.freezeRevoked ? 'No' : 'YES', f.freezeRevoked === false), row('Creator holds', pc(f.devPct), f.devPct > 10), row('Top 10 hold', pc(f.top10Pct), f.top10Pct > 40), row('Launch-block buyers hold', pc(f.launchHeldPct), f.launchHeldPct > 15));
  const tl = el('ul', 'trades'); (r.trades.length ? r.trades.slice(0, 8) : []).forEach((t) => tl.append(el('li', t.side, el('span', '', t.side === 'buy' ? 'Buy' : 'Sell'), el('span', '', sol(t.sol)), el('span', '', t.wallet + (t.dev ? ' (creator)' : '')), el('time', '', ago(t.at + skew))))); if (!r.trades.length) tl.append(el('li', 'none', 'No trades seen yet.'));
  const acts = el('div', 'acts'); if (r.links) { acts.append(link('Trade', r.links.trade, 'b main', true)); if (r.links.chart) acts.append(link('Chart', r.links.chart, 'b', true)); if (r.links.gmgn) acts.append(link('GMGN', r.links.gmgn, 'b', true)); } acts.append(link('Post', 'https://x.com/intent/tweet?text=' + encodeURIComponent('$' + r.symbol + ' is eye ' + r.n + ' of the thing in the pool. ' + (r.asleep ? 'It fell asleep. Bring a flashlight.' : 'It can see you.') + '\n') + '&url=' + encodeURIComponent(location.origin + '/eye/' + r.n), 'b', true));
  const kids = [btn('Close', closeEye, 'x'), head, el('div', 'awake', bar), line]; if (r.about) kids.push(el('p', 'about', r.about)); r.taught.forEach((t) => kids.push(el('p', 'about', 'Its creator taught it: \u201C' + t.text + '\u201D'))); kids.push(acts, dl); if (!r.demo) kids.push(btn(r.mint, (ev) => { navigator.clipboard.writeText(r.mint).then(() => { const b = ev.target; b.textContent = 'Copied'; setTimeout(() => { b.textContent = r.mint; }, 1200); }, () => {}); }, 'ca')); kids.push(el('h3', '', 'Trades'), tl); if (r.canTeach) kids.push(teachBox(r)); const y = s.scrollTop, typing = s.contains(document.activeElement) && /INPUT/.test(document.activeElement.tagName); if (!first && typing) return; s.replaceChildren(...kids); if (first) s.scrollTop = 0; else s.scrollTop = y; s.hidden = false; B.classList.add('eyeing'); lids(); clearInterval(cardTimer); cardTimer = setInterval(() => { if (card === n && !document.hidden) openEye(n); }, 12000);
}
function closeEye() { if (focus == null) return; focus = null; card = null; line = null; clearInterval(cardTimer); $('sheet').hidden = true; B.classList.remove('eyeing'); if (path !== '/' || location.pathname !== '/') history.replaceState(null, '', '/'); }

/* ---------- messages ---------- */
let hintT = 0; function hint(t, ms = 5200) { const h = $('hint'); clearTimeout(hintT); h.textContent = t || ''; h.classList.toggle('on', !!t); if (t) hintT = setTimeout(() => h.classList.remove('on'), ms); }
let noted = 0; function notice(m) { if (!m) { $('notice').hidden = true; return; } if (m.id === noted) return; noted = m.id; $('ntext').textContent = m.text; $('notice').hidden = false; } $('nclose').addEventListener('click', () => { $('notice').hidden = true; });

let wait = 0; const soon = () => { clearTimeout(wait); wait = setTimeout(() => load(), 250); };
listen({
  change: soon, pulse(p) { if (!D) return; D.pulse = p; states(p); status(); }, beams: gotBeams, notice, said(s) { if (!D) return; D.said.unshift(s); showSaid(s); }, unsaid() { $('said').classList.remove('on'); },
  trade(t) { if (!C || !D) return; C.startle(t.n, 0.6); const e = C.eye(t.n); if (e) C.hit(e.dir, t.side === 'buy' ? 0.07 : -0.07); if (t.side === 'sell') C.sore(t.n); if (inside) { sound.blip(t.side === 'buy'); floatTag(t.n, '$' + t.s + (t.side === 'buy' ? ' +' : ' \u2212') + sol(t.sol), t.side); } },
  event(e) {
    if (!D) return; if (e.k === 'fed') return swallow(e);
    if (e.k === 'threw') { D.stomach[e.item] = e.c; tray(); if (C) { const a = Math.random() * 1.6 - 0.8 + view.az; things.toss(e.item, e.d || [0, 1, 0.3], tmp.set(Math.sin(a) * 6.4, 8, Math.cos(a) * 7.6)); } return; }
    if (e.k === 'woke') { const x = D.eyes.find((r) => r.n === e.n); if (x) { x.asleep = 0; x.p = 45; } if (C) { C.state.set(e.n, { p: 60 }); C.startle(e.n, 2); } sound.pop(); if (inside) hint('$' + e.s + ' woke up' + (e.how === 'light' ? '. Somebody kept a light on it.' : '.')); }
    if (e.k === 'slept' && inside) hint('$' + e.s + ' fell asleep.'); if (e.k === 'taught' && inside) hint('Somebody is teaching it to talk.'); if (e.k === 'rose') hint('It came up past ' + e.feet + ' ft. There is a new page in the notebook.', 9000); if (e.k === 'opened') hint('The pool is open.'); if (e.k === 'closed') hint('The pool just closed.');
  },
});
load(true); setInterval(() => { if (!document.hidden) load(); }, 60000);
window.__pool = { beams, cones, scene, cam, shift, set hold(v) { hold = v; }, snap() { eyeAt.copy(tmpAim); look.copy(tmpLook); }, get C() { return C; }, view, swallow, openEye, climb, things: () => things, set: () => set, size };
