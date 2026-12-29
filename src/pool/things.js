// Things that go into the pool: the coin being fed, and whatever else people throw.
import * as THREE from 'three';
const m = (c, r = 0.6) => new THREE.MeshStandardMaterial({ color: c, roughness: r });
const box = (w, h, d, c, r) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m(c, r)), at = (o, x, y, z) => { o.position.set(x, y, z); return o; };
const MAKE = {
  quarter: () => new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.022, 28), new THREE.MeshStandardMaterial({ color: '#c9ccce', metalness: 1, roughness: 0.3 })),
  popsicle: () => { const g = new THREE.Group(); g.add(new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.16, 4, 12), m('#ff5a4a', 0.25)), at(box(0.045, 0.2, 0.02, '#dcb884'), 0, -0.24, 0)); return g; },
  sock: () => { const g = new THREE.Group(), w = m('#e9e4d6', 0.95); const a = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.2, 4, 10), w), b = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.13, 4, 10), w); b.rotation.z = 1.45; b.position.set(0.09, -0.13, 0); const s = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.035, 14), m('#c8322b', 0.9)); s.position.y = 0.1; g.add(a, b, s); return g; },
  cassette: () => { const g = new THREE.Group(); g.add(box(0.34, 0.22, 0.045, '#23252b', 0.4), at(box(0.28, 0.1, 0.05, '#f2b93b'), 0, 0.03, 0)); for (const x of [-0.06, 0.06]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.056, 12), m('#efece2')); c.rotation.x = Math.PI / 2; c.position.set(x, 0.02, 0); g.add(c); } return g; },
  baseball: () => { const g = new THREE.Group(); g.add(new THREE.Mesh(new THREE.SphereGeometry(0.13, 20, 14), m('#f1ecdf', 0.7))); for (const s of [-1, 1]) { const t = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.007, 6, 28), m('#c8322b')); t.position.x = s * 0.078; t.rotation.y = Math.PI / 2; g.add(t); } return g; },
  'flip-flop': () => { const g = new THREE.Group(), a = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.2, 4, 14), m('#2fb7c4', 0.8)); a.scale.z = 0.24; g.add(a); for (const s of [-1, 1]) { const b = box(0.016, 0.16, 0.016, '#ff6f91'); b.position.set(s * 0.045, 0.04, 0.035); b.rotation.z = -s * 0.55; g.add(b); } return g; },
};
export const ITEMS = Object.keys(MAKE);
const X = new THREE.Vector3(1, 0, 0);
export function makeThings(scene, creature, sound) {
  const live = [], d = new THREE.Vector3(), p = new THREE.Vector3(), load = new THREE.TextureLoader();
  function toss(item, dir, from) {
    if (!MAKE[item] || live.length > 14) return; const o = MAKE[item](); o.traverse((c) => { c.castShadow = true; }); scene.add(o); o.scale.setScalar(1.25);
    live.push({ o, t: 0, fly: 1.05, from: from.clone(), dir: new THREE.Vector3(...dir).normalize(), spin: new THREE.Vector3(4 + Math.random() * 5, Math.random() * 6, Math.random() * 5), hit: false, item }); sound.whoosh();
  }
  // The coin, dropped from the edge. onGulp runs when it goes under.
  function feed(img, onGulp) {
    const g = new THREE.Group(), side = new THREE.MeshStandardMaterial({ color: '#d8a844', metalness: 1, roughness: 0.28 }), face = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.35, metalness: 0.15 }), c = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.72, 0.12, 48), [side, face, face]); if (img) load.load(img, (t) => { t.colorSpace = THREE.SRGBColorSpace; t.center.set(0.5, 0.5); t.rotation = Math.PI / 2; face.map = t; face.needsUpdate = true; }); c.castShadow = true; g.add(c); scene.add(g);
    live.push({ o: g, t: 0, coin: true, dir: new THREE.Vector3(0.12, 0.93, 0.36).normalize(), onGulp }); sound.clink();
  }
  function tick(dt) {
    for (let i = live.length - 1; i >= 0; i--) {
      const x = live[i]; x.t += dt; creature.surface(x.dir, p); d.copy(x.dir);
      if (x.coin) {
        const fall = 1.9, k = Math.min(1, x.t / fall), top = 12.5; if (k < 1) { x.o.position.set(p.x, top + (p.y + 0.3 - top) * k * k, p.z); x.o.rotation.set(Math.PI / 2 + (1 - k) * 9.4, (1 - k) * 5, 0); creature.glance(x.o.position, 0.3); continue; }
        if (!x.hit) { x.hit = true; creature.hit(x.dir, -0.34, 3.2); sound.land(); creature.eyes().forEach((e) => { e.wide = 1.2; }); }
        const s = Math.min(1, (x.t - fall) / 1.5); x.o.position.copy(p).addScaledVector(d, 0.2 - s * 1.5); x.o.rotation.set(Math.PI / 2 * (1 - 0.7 * s), s * 1.4, 0.1); if (s > 0.55 && !x.gone) { x.gone = true; sound.gulp(); creature.hit(x.dir, 0.24, 2.4); if (x.onGulp) x.onGulp(); }
        if (s >= 1) { scene.remove(x.o); live.splice(i, 1); } continue;
      }
      const k = Math.min(1, x.t / x.fly); if (k < 1) { x.o.position.lerpVectors(x.from, p, k); x.o.position.y += Math.sin(Math.PI * k) * 1.7; x.o.rotation.x += x.spin.x * dt; x.o.rotation.y += x.spin.y * dt; x.o.rotation.z += x.spin.z * dt; continue; }
      if (!x.hit) { x.hit = true; creature.hit(x.dir, -0.15); sound.land(); creature.glance(p, 1.6); }
      const s = Math.max(0, x.t - x.fly - 1.9) / 1.6; x.o.position.copy(p).addScaledVector(d, 0.07 - s * 0.5); if (s > 0.2 && !x.gone) { x.gone = true; creature.hit(x.dir, 0.1, 1.6); sound.poke(); } if (s >= 1) { scene.remove(x.o); live.splice(i, 1); }
    }
  }
  return { toss, feed, tick, busy: () => live.some((x) => x.coin) };
}
