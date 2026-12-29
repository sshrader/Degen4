// The Sandpiper Motor Lodge at night: a drained pool, its painted depth marks, the deck, the motel and the sky.
// Every texture is drawn here in code. One foot is half a unit, the floor of the deep end is y = 0 and the edge is y = 6.
import * as THREE from 'three';
import { seeded, POOL } from '../../shared/body.js';
const RIM = 6, W = POOL.w / 2, L = POOL.l / 2;
const canvas = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return c; };
function tex(c, srgb = true) { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; }

function tiles() { // 16 x 16 small square tiles, a few cracked, none quite the same blue
  const N = 16, S = 1024, q = S / N, rng = seeded('tiles'), info = [];
  const col = canvas(S, S, (g) => {
    g.fillStyle = '#5d6a62'; g.fillRect(0, 0, S, S);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const r = rng(), l = 50 + (r - 0.5) * 11, h = 178 + (rng() - 0.5) * 12, crack = rng() < 0.035; info.push([x, y, crack, r]);
      g.fillStyle = `hsl(${h} ${30 + rng() * 9}% ${l}%)`; g.beginPath(); g.roundRect(x * q + 3, y * q + 3, q - 6, q - 6, 7); g.fill();
      const gr = g.createLinearGradient(0, y * q, 0, y * q + q); gr.addColorStop(0, '#ffffff24'); gr.addColorStop(0.5, '#ffffff00'); gr.addColorStop(1, '#02201f3a'); g.fillStyle = gr; g.fill();
      if (crack) { g.strokeStyle = '#1b2f2eaa'; g.lineWidth = 2; g.beginPath(); g.moveTo(x * q + 6, y * q + q * rng()); g.lineTo(x * q + q * 0.5, y * q + q * rng()); g.lineTo(x * q + q - 6, y * q + q * rng()); g.stroke(); }
    }
    for (let i = 0; i < 60; i++) { const x = rng() * S, y = rng() * S, r = 20 + rng() * 110, gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, rng() < 0.6 ? '#3a382022' : '#0e2b2c24'); gr.addColorStop(1, '#00000000'); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); }
  });
  const bump = canvas(S, S, (g) => { g.fillStyle = '#000'; g.fillRect(0, 0, S, S); for (const [x, y, , r] of info) { const v = Math.round(190 + r * 60); g.fillStyle = `rgb(${v},${v},${v})`; g.beginPath(); g.roundRect(x * q + 4, y * q + 4, q - 8, q - 8, 9); g.fill(); } });
  const rough = canvas(S, S, (g) => { g.fillStyle = '#ddd'; g.fillRect(0, 0, S, S); for (const [x, y, c, r] of info) { const v = Math.round(60 + r * 60 + (c ? 60 : 0)); g.fillStyle = `rgb(${v},${v},${v})`; g.beginPath(); g.roundRect(x * q + 3, y * q + 3, q - 6, q - 6, 7); g.fill(); } });
  return { col, bump, rough };
}
const sign = (text, w, h, size, ink = '#12467e') => canvas(w, h, (g) => { g.fillStyle = '#ece7d6'; g.fillRect(0, 0, w, h); g.strokeStyle = '#8d9188'; g.lineWidth = 3; g.strokeRect(2, 2, w - 4, h - 4); g.fillStyle = ink; g.font = `900 ${size}px Overpass, Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h / 2 + size * 0.07); const r = seeded(text); g.globalAlpha = 0.5; g.fillStyle = '#ece7d6'; for (let i = 0; i < 26; i++) g.fillRect(r() * w, r() * h, 1 + r() * 7, 1 + r() * 2); });

export function makeSet(scene, quality) {
  const pool = new THREE.Group(), outside = new THREE.Group(); scene.add(pool, outside);
  const T = tiles(), mat = (rx, ry) => { const m = [T.col, T.bump, T.rough].map((c, i) => { const t = tex(c, i === 0); t.repeat.set(rx, ry); return t; }); return new THREE.MeshStandardMaterial({ map: m[0], bumpMap: m[1], bumpScale: 1.4, roughnessMap: m[2], roughness: 1, metalness: 0.02 }); };
  const per = 3.2; // units one tile sheet covers
  function wall(w, h, x, y, z, ry, rx = 0) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat(w / per, h / per)); m.position.set(x, y, z); m.rotation.set(rx, ry, 0); m.receiveShadow = true; pool.add(m); return m; }
  wall(W * 2, RIM, 0, RIM / 2, -L, 0); wall(L * 2, RIM, -W, RIM / 2, 0, Math.PI / 2); wall(L * 2, RIM, W, RIM / 2, 0, -Math.PI / 2);
  wall(W * 2, L * 2, 0, 0, 0, 0, -Math.PI / 2);
  { const m = wall(W * 2, RIM, 0, RIM / 2, L, Math.PI); m.material.side = THREE.FrontSide; }
  // the drain
  const drain = new THREE.Mesh(new THREE.CircleGeometry(0.42, 28), new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0.7, map: tex(canvas(128, 128, (g) => { g.fillStyle = '#6f7672'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#050707'; for (let i = 0; i < 7; i++) for (let k = 0; k < 7; k++) if (Math.hypot(i - 3, k - 3) < 3.4) { g.beginPath(); g.arc(16 + i * 16, 16 + k * 16, 5, 0, 7); g.fill(); } })) })); drain.rotation.x = -Math.PI / 2; drain.position.set(3.9, 0.012, 3.4); pool.add(drain);
  // painted marks: how far down it is, every foot, on the back and both sides
  const marks = new THREE.Group(); pool.add(marks);
  const mark = (ft, x, z, ry, s = 1) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.62 * s, 0.42 * s), new THREE.MeshStandardMaterial({ map: tex(sign(String(ft), 192, 128, 104, ft <= 3 ? '#c8322b' : '#12467e')), roughness: 0.28 })); m.position.set(x, RIM - ft * 0.5, z); m.rotation.y = ry; m.receiveShadow = true; marks.add(m); return m; };
  for (let f = 1; f <= 11; f++) { mark(f, -W + 1.3, -L + 0.012, 0); mark(f, -W + 0.012, 2.4, Math.PI / 2); mark(f, W - 0.012, 2.4, -Math.PI / 2); }
  const plate = (t, w, h, size, x, y, z, ry, rx, ink) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex(sign(t, Math.round(w * 200), Math.round(h * 200), size, ink)), roughness: 0.3 })); m.position.set(x, y, z); m.rotation.set(rx || 0, ry || 0, 0); m.receiveShadow = true; pool.add(m); return m; };
  plate('12 FT', 1.9, 0.62, 112, 0, RIM - 0.42, -L + 0.014); plate('NO DIVING', 2.6, 0.5, 84, 3.6, RIM - 0.4, -L + 0.014, 0, 0, '#c8322b');
  // the edge
  const stone = new THREE.MeshStandardMaterial({ color: '#cfc9b8', roughness: 0.75 }), edge = (w, d, x, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.24, d), stone); m.position.set(x, RIM + 0.1, z); m.receiveShadow = m.castShadow = true; pool.add(m); };
  edge(W * 2 + 1.5, 0.75, 0, -L - 0.3); edge(0.75, L * 2 + 1.5, -W - 0.3, 0); edge(0.75, L * 2 + 1.5, W + 0.3, 0); edge(W * 2 + 1.5, 0.75, 0, L + 0.3);
  const deckTex = tex(canvas(512, 512, (g) => { g.fillStyle = '#77736a'; g.fillRect(0, 0, 512, 512); const r = seeded('deck'); for (let i = 0; i < 9000; i++) { g.fillStyle = r() < 0.5 ? '#ffffff12' : '#00000022'; g.fillRect(r() * 512, r() * 512, 2, 2); } g.strokeStyle = '#3b3934'; g.lineWidth = 4; g.strokeRect(0, 0, 512, 512); })); deckTex.repeat.set(14, 14);
  const deckM = new THREE.MeshStandardMaterial({ map: deckTex, roughness: 0.95 }), hole = new THREE.Shape([new THREE.Vector2(-40, -40), new THREE.Vector2(40, -40), new THREE.Vector2(40, 40), new THREE.Vector2(-40, 40)]); hole.holes.push(new THREE.Path([new THREE.Vector2(-W, -L), new THREE.Vector2(W, -L), new THREE.Vector2(W, L), new THREE.Vector2(-W, L)]));
  const dg = new THREE.ShapeGeometry(hole); { const uv = dg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 80, uv.getY(i) / 80); } const deck = new THREE.Mesh(dg, deckM); deck.rotation.x = -Math.PI / 2; deck.position.y = RIM; deck.receiveShadow = true; outside.add(deck);
  // the ladder
  const chrome = new THREE.MeshStandardMaterial({ color: '#cfd6d8', metalness: 1, roughness: 0.22 });
  for (const s of [-0.34, 0.34]) { const c = new THREE.CatmullRomCurve3([new THREE.Vector3(W + 1, RIM + 0.2, -3 + s), new THREE.Vector3(W + 0.9, RIM + 1.25, -3 + s), new THREE.Vector3(W + 0.1, RIM + 1.45, -3 + s), new THREE.Vector3(W - 0.28, RIM + 0.7, -3 + s), new THREE.Vector3(W - 0.28, 2.6, -3 + s)]), m = new THREE.Mesh(new THREE.TubeGeometry(c, 30, 0.06, 8), chrome); m.castShadow = true; outside.add(m); }
  for (let i = 0; i < 5; i++) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.06, 0.68), chrome); m.position.set(W - 0.28, 2.9 + i * 0.68, -3); m.castShadow = true; outside.add(m); }
  // leaves nobody swept
  { const r = seeded('leaves'), g = new THREE.CircleGeometry(0.14, 5), m = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: '#7a5a34', roughness: 0.9, side: THREE.DoubleSide }), 70), o = new THREE.Object3D(); for (let i = 0; i < 70; i++) { const side = r() < 0.7, x = side ? (r() < 0.5 ? -1 : 1) * (W - r() * r() * 2.4 - 0.15) : (r() - 0.5) * W * 2, z = (r() - 0.5) * L * 2; o.position.set(x, 0.03 + r() * 0.05, z); o.rotation.set(-Math.PI / 2 + (r() - 0.5) * 0.7, 0, r() * 6); o.scale.set(0.6 + r() * 0.6, 0.35 + r() * 0.4, 1); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, new THREE.Color().setHSL(0.07 + r() * 0.05, 0.4, 0.18 + r() * 0.16)); } m.receiveShadow = true; pool.add(m); }
  // the motel
  const lit = canvas(1024, 256, (g, w, h) => { g.fillStyle = '#2a2430'; g.fillRect(0, 0, w, h); g.fillStyle = '#191620'; g.fillRect(0, 0, w, 26); const r = seeded('motel'); for (let i = 0; i < 6; i++) { const x = 24 + i * 168; g.fillStyle = i === 3 ? '#8c3d43' : '#3f6d70'; g.fillRect(x, 74, 56, 182); g.fillStyle = '#d8b65a'; g.fillRect(x + 46, 160, 5, 5); g.fillStyle = '#ddd6c4'; g.font = '700 18px Overpass, Arial'; g.fillText(String(6 - i), x + 23, 100); const on = i === 1 || i === 4; g.fillStyle = on ? '#ffcf87' : '#14131c'; g.fillRect(x + 70, 88, 74, 76); g.fillStyle = '#4a4450'; g.fillRect(x + 105, 88, 4, 76); if (on) { g.fillStyle = '#c98f5077'; for (let k = 0; k < 6; k++) g.fillRect(x + 70 + k * 6, 88, 3, 76); } g.fillStyle = '#ffe2a8'; g.globalAlpha = r() < 0.8 ? 0.9 : 0.15; g.beginPath(); g.arc(x + 28, 56, 7, 0, 7); g.fill(); g.globalAlpha = 1; } });
  const motel = new THREE.Mesh(new THREE.PlaneGeometry(30, 7.5), new THREE.MeshBasicMaterial({ map: tex(lit), color: '#b9b2c4' })); motel.position.set(-5, RIM + 3.75, -23); outside.add(motel);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(31, 0.5, 3), new THREE.MeshBasicMaterial({ color: '#0c0b12' })); roof.position.set(-5, RIM + 7.6, -22.2); outside.add(roof);
  const neon = (on) => tex(canvas(1024, 640, (g) => { g.clearRect(0, 0, 1024, 640); g.textAlign = 'center'; const glow = (t, y, size, c, st) => { g.font = `${st || '900'} ${size}px Overpass, Arial, sans-serif`; g.lineJoin = 'round'; g.shadowColor = c; for (const b of [70, 34, 12]) { g.shadowBlur = b; g.strokeStyle = c; g.lineWidth = 7; g.strokeText(t, 512, y); } g.shadowBlur = 0; g.strokeStyle = '#fff4ee'; g.lineWidth = 2.5; g.strokeText(t, 512, y); }; glow('SANDPIPER', 190, 168, '#ff5f86'); glow('MOTOR LODGE', 330, 96, '#58e0d2'); if (on) glow('VACANCY', 520, 130, '#ff8a4c'); else { g.font = '900 130px Overpass, Arial'; g.strokeStyle = '#3a2430'; g.lineWidth = 5; g.strokeText('VACANCY', 512, 520); } }));
  const nOn = neon(true), nOff = neon(false), sg = new THREE.Mesh(new THREE.PlaneGeometry(11, 6.9), new THREE.MeshBasicMaterial({ map: nOn, transparent: true, depthWrite: false })); sg.position.set(11.5, RIM + 8.2, -21); outside.add(sg);
  const post = new THREE.Mesh(new THREE.BoxGeometry(0.5, 9, 0.5), new THREE.MeshBasicMaterial({ color: '#0a0a10' })); post.position.set(11.5, RIM + 2, -21.3); outside.add(post);
  // palms, cut out of the sky
  const palm = (x, z, h, seed) => { const r = seeded(seed), g = new THREE.Group(), m = new THREE.MeshBasicMaterial({ color: '#0a0d18', side: THREE.DoubleSide }), tr = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.24, h, 6), m); tr.position.y = h / 2; g.add(tr); for (let i = 0; i < 11; i++) { const a = i / 11 * 6.283 + r(), len = 2.4 + r() * 1.2, pts = [], sh = []; for (let k = 0; k <= 8; k++) { const u = k / 8; pts.push([Math.cos(a) * len * u, h + Math.sin(u * 2.5) * 0.9 - u * u * 2.1, Math.sin(a) * len * u, 0.34 * Math.sin(Math.PI * Math.min(1, u + 0.12))]); } for (let k = 0; k < 8; k++) { const [x0, y0, z0, w0] = pts[k], [x1, y1, z1, w1] = pts[k + 1]; sh.push(x0, y0, z0, x1, y1, z1, x0, y0 - w0, z0, x1, y1, z1, x1, y1 - w1, z1, x0, y0 - w0, z0); } const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(sh, 3)); g.add(new THREE.Mesh(b, m)); } g.position.set(x, RIM, z); outside.add(g); };
  palm(-19, -19, 10, 'p1'); palm(-15.5, -21, 7.5, 'p2'); palm(4.6, -20.5, 11, 'p3'); palm(20, -18, 9, 'p4');
  // the sky, just after the last of the light
  const sky = new THREE.Mesh(new THREE.SphereGeometry(120, 32, 20), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { t: { value: 0 } }, vertexShader: 'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec3 d;uniform float t;float h(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
    void main(){vec3 n=normalize(d);float y=n.y;vec3 c=mix(vec3(.34,.12,.17),vec3(.10,.075,.19),smoothstep(.0,.2,y));c=mix(c,vec3(.018,.03,.075),smoothstep(.12,.6,y));vec3 g=n*150.;vec3 i=floor(g),f=fract(g)-.5;float s=h(i);float st=step(.9965,s)*smoothstep(.42,.05,length(f))*(.6+.4*sin(t*2.+s*900.));c+=st*smoothstep(.06,.3,y)*vec3(.9,.95,1.);gl_FragColor=vec4(c,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    }` })); scene.add(sky);
  // light
  const air = new THREE.HemisphereLight('#6d86c4', '#1d3b3c', 0.62), pink = new THREE.PointLight('#ff6f8e', 260, 60, 1.7), lamp = new THREE.PointLight('#6fe3d4', 13, 16, 1.6); pink.position.set(9, RIM + 7, -13); lamp.position.set(-W + 0.6, 3.1, -4.2); scene.add(air, pink, lamp);
  const bulb = new THREE.Mesh(new THREE.CircleGeometry(0.34, 24), new THREE.MeshBasicMaterial({ color: '#5fb8ac' })); bulb.position.set(-W + 0.02, 3.1, -4.2); bulb.rotation.y = Math.PI / 2; pool.add(bulb);
  let flick = 0;
  return {
    pool, RIM, W, L,
    tick(t, still) {
      sky.material.uniforms.t.value = still ? 0 : t;
      const b = 1 + Math.sin(t * 0.62) * 0.0075; pool.scale.set(b, 1, b); // look closely
      if (!still && t > flick) { const on = sg.material.map !== nOn; sg.material.map = on ? nOn : nOff; flick = t + (on ? 4 + Math.random() * 14 : 0.05 + Math.random() * 0.13); pink.intensity = on ? 260 : 190; }
    },
  };
}
