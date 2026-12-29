// The thing itself: one body, an eye for every coin, stalks for the coins that graduated, and arms once it is big enough.
import * as THREE from 'three';
import { waves, swell, size, eyeDir, seeded } from '../../shared/body.js';
const V = THREE.Vector3, Q = THREE.Quaternion, UP = new V(0, 1, 0), FWD = new V(0, 0, 1), MAX = 400, CELL = 128, GRID = 16, HITS = 4;
const v1 = new V(), v2 = new V(), v3 = new V(), v4 = new V(), q1 = new Q(), q2 = new Q(), q3 = new Q(), m1 = new THREE.Matrix4(), s1 = new V();
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), ease = (k) => k * k * (3 - 2 * k);

const SKIN = `
  uniform vec4 uW[7]; uniform vec2 uA[7]; uniform float uT; uniform vec3 uS; uniform float uC; uniform vec4 uHit[${HITS}]; uniform float uBreath;
  vec3 skin(vec3 n){ float d=0.; for(int i=0;i<7;i++) d+=uA[i].x*sin(dot(n,uW[i].xyz)+uW[i].w+uT*uA[i].y);
    for(int i=0;i<${HITS};i++) d+=uHit[i].w*exp(-(1.-dot(n,uHit[i].xyz))*16.);
    vec3 p=n*(1.+d); p*=vec3(uS.x*(1.+uBreath*.5),uS.y*(1.+uBreath),uS.x*(1.+uBreath*.5)); p.y+=uC; if(p.y<0.){ p.xz*=1.+min(-p.y,.9)*.22; p.y*=.02; } return p; }`;
const LIT = `vec3 sn=normalize(position); vec3 ref=abs(sn.y)<.95?vec3(0.,1.,0.):vec3(1.,0.,0.); vec3 ta=normalize(cross(ref,sn)),bi=cross(sn,ta); vec3 sp=skin(sn),sa=skin(normalize(sn+ta*.02)),sb=skin(normalize(sn+bi*.02)); vec3 objectNormal=normalize(cross(sa-sp,sb-sp)); vN0=sn;`;

export function makeCreature(scene, { detail = 1 } = {}) {
  const root = new THREE.Group(); scene.add(root);
  const u = { uW: { value: Array.from({ length: 7 }, () => new THREE.Vector4()) }, uA: { value: Array.from({ length: 7 }, () => new THREE.Vector2()) }, uT: { value: 0 }, uS: { value: new V(1, 1, 1) }, uC: { value: 0.5 }, uHit: { value: Array.from({ length: HITS }, () => new THREE.Vector4(0, 1, 0, 0)) }, uBreath: { value: 0 }, uSpots: { value: 0.5 }, uCol2: { value: new THREE.Color('#c98d86') } };
  const hits = Array.from({ length: HITS }, () => ({ d: new V(0, 1, 0), a: 0, t: 9, soft: 1 })); let nextHit = 0;
  const flesh = new THREE.MeshPhysicalMaterial({ color: '#7b4a55', roughness: 0.42, clearcoat: 0.75, clearcoatRoughness: 0.24, sheen: 0.5, sheenColor: new THREE.Color('#ff8f86'), sheenRoughness: 0.5 });
  const mottle = (sh, own) => {
    Object.assign(sh.uniforms, u);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vN0; uniform vec3 uCol2; uniform float uSpots;
      float hh(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
      float no(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(hh(i),hh(i+vec3(1,0,0)),f.x),mix(hh(i+vec3(0,1,0)),hh(i+vec3(1,1,0)),f.x),f.y),mix(mix(hh(i+vec3(0,0,1)),hh(i+vec3(1,0,1)),f.x),mix(hh(i+vec3(0,1,1)),hh(i+vec3(1,1,1)),f.x),f.y),f.z);}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { vec3 q=vN0*${own ? '1.' : '3.'}; float a=no(q*3.+4.),b=no(q*9.),c=no(q*34.); float sp=smoothstep(.62-.3*uSpots,.75-.2*uSpots,a*.6+b*.4); diffuseColor.rgb=mix(diffuseColor.rgb,uCol2,sp*.62); diffuseColor.rgb*=.72+.42*b+.16*c; float vein=1.-smoothstep(0.,.035,abs(no(q*5.+9.)-.5)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.23,.05,.12),vein*.45); }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor*=.7+.6*no(vN0*22.);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n { float fr=pow(1.-clamp(dot(normalize(vViewPosition),normal),0.,1.),3.); totalEmissiveRadiance+=diffuseColor.rgb*vec3(.5,.18,.2)*fr*.5; }');
  };
  flesh.onBeforeCompile = (sh) => { mottle(sh, true); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n varying vec3 vN0;' + SKIN).replace('#include <beginnormal_vertex>', LIT).replace('#include <begin_vertex>', 'vec3 transformed=sp;'); };
  const geo = new THREE.SphereGeometry(1, Math.round(150 * detail), Math.round(104 * detail)), body = new THREE.Mesh(geo, flesh); body.castShadow = body.receiveShadow = true; body.frustumCulled = false; root.add(body);
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); depth.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, u); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>' + SKIN).replace('#include <begin_vertex>', 'vec3 transformed=skin(normalize(position));'); }; body.customDepthMaterial = depth;
  // skin for lids, sockets, stalks and arms: the same colours without the movement
  const hide = flesh.clone(); hide.onBeforeCompile = (sh) => { mottle(sh, false); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n varying vec3 vN0;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vN0=position*.33;'); }; hide.customProgramCacheKey = () => 'hide'; hide.side = THREE.DoubleSide;

  /* ---------- eyes ---------- */
  const atlas = document.createElement('canvas'); atlas.width = atlas.height = CELL * GRID; const ag = atlas.getContext('2d'), at = new THREE.CanvasTexture(atlas); at.colorSpace = THREE.SRGBColorSpace; at.flipY = false; at.anisotropy = 4;
  const ball = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.03 }), eg = new THREE.SphereGeometry(1, 24, 18), ia = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); ia.setUsage(THREE.DynamicDrawUsage); eg.setAttribute('aE', ia); // cell, pupil, sore, dim
  ball.onBeforeCompile = (sh) => {
    sh.uniforms.uAt = { value: at }; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n attribute vec4 aE; varying vec4 vE; varying vec3 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vE=aE; vP=normalize(position);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n varying vec4 vE; varying vec3 vP; uniform sampler2D uAt; float vn(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);} float vs(vec2 x){vec2 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(vn(i),vn(i+vec2(1,0)),f.x),mix(vn(i+vec2(0,1)),vn(i+vec2(1,1)),f.x),f.y);}')
      .replace('#include <color_fragment>', `{ vec3 e=normalize(vP); float a=acos(clamp(e.z,-1.,1.)); vec2 xy=e.xy; const float IR=.80; float r=a/IR; vec3 c=mix(vec3(.93,.88,.79),vec3(.80,.55,.50),smoothstep(.95,2.,a));
        float an=atan(xy.y,xy.x); float ve=smoothstep(.56,.5,abs(vs(vec2(an*7.,a*5.+vE.x))-.5)+.44)*smoothstep(.85,1.6,a); c=mix(c,vec3(.72,.13,.12),ve*(.35+vE.z*.6)); c=mix(c,vec3(.95,.55,.5),vE.z*.3);
        vec2 uv=xy/max(1e-4,length(xy))*r*.5+.5; uv.y=1.-uv.y; float cell=vE.x; vec2 o=vec2(mod(cell,${GRID}.),floor(cell/${GRID}.)); vec3 img=texture2D(uAt,(o+clamp(uv,.012,.988))/${GRID}.).rgb;
        float ir=1.-smoothstep(.95,1.,r); c=mix(c,img,ir); c*=1.-.72*smoothstep(.80,.97,r)*(1.-smoothstep(1.,1.16,r));
        float pu=vE.y; c=mix(c,vec3(.008,.006,.01),1.-smoothstep(pu*.86,pu,r)); c+=vec3(.35,.3,.25)*(1.-smoothstep(0.,.05,abs(r-pu*1.12)))*.35*ir; diffuseColor.rgb=c*vE.w; }`);
  };
  const inst = (g, m) => { const i = new THREE.InstancedMesh(g, m, MAX); i.instanceMatrix.setUsage(THREE.DynamicDrawUsage); i.frustumCulled = false; i.castShadow = i.receiveShadow = true; i.count = 0; root.add(i); return i; };
  const balls = inst(eg, ball), upper = inst(new THREE.SphereGeometry(1.09, 20, 8, 0, 6.2832, 0, 1.62), hide), lower = inst(new THREE.SphereGeometry(1.085, 20, 8, 0, 6.2832, 1.52, 1.62), hide), rings = inst(new THREE.TorusGeometry(1.1, 0.24, 8, 24), hide);
  let eyes = []; const byN = new Map(), free = []; let cells = 1;
  function paint(e, src) {
    const x = (e.cell % GRID) * CELL, y = Math.floor(e.cell / GRID) * CELL, r = seeded(e.mint || 'q'); ag.fillStyle = `hsl(${Math.floor(r() * 360)} 45% 45%)`; ag.fillRect(x, y, CELL, CELL); ag.fillStyle = '#ffffffcc'; ag.font = '900 38px Overpass, Arial'; ag.textAlign = 'center'; ag.textBaseline = 'middle'; ag.fillText((e.symbol || '?').slice(0, 4), x + 64, y + 66); at.needsUpdate = true;
    if (!src) return; const im = new Image(); im.onload = () => { ag.fillStyle = '#f2eee2'; ag.fillRect(x, y, CELL, CELL); ag.drawImage(im, x, y, CELL, CELL); at.needsUpdate = true; }; im.src = src;
  }
  // list: [{ n, mint, symbol, img, curve, graduated, founder }]
  function setEyes(list) {
    const keep = new Set(list.map((e) => e.n)); eyes = eyes.filter((e) => { if (keep.has(e.n)) return true; byN.delete(e.n); free.push(e.cell); if (e.stalk) root.remove(e.stalk.mesh); return false; });
    for (const d of list) {
      let e = byN.get(d.n);
      if (!e) { if (eyes.length >= MAX || (!free.length && cells >= GRID * GRID)) continue; e = { n: d.n, dir: new V(...eyeDir(d.n)), grow: born.has(d.n) ? 0 : 1, wait: born.has(d.n) ? 1e9 : 0, open: 0, want: 1, blink: 1 + Math.random() * 6, gaze: new Q(), look: new V(0, 4, 9), pick: 0, pu: 0.3, sore: 0, pos: new V(), nor: new V(), r: 0.3, cell: free.length ? free.pop() : cells++, seed: Math.random() }; eyes.push(e); byN.set(d.n, e); e.mint = null; }
      if (e.mint !== d.mint || e.img !== d.img) { e.mint = d.mint; e.symbol = d.symbol; e.img = d.img; paint(e, d.img); }
      e.founder = d.founder || d.n === 0; e.curve = d.curve || 0; e.grad = !!d.graduated && !e.founder;
      if (e.grad && !e.stalk) e.stalk = tube(14, 14); if (e.stalk) e.len = (0.75 + seeded(d.mint)() * 0.75);
    }
  }
  const born = new Set();

  /* ---------- tubes: stalks and arms ---------- */
  function tube(segs, sides) {
    const g = new THREE.BufferGeometry(), n = (segs + 1) * sides, p = new Float32Array(n * 3), no = new Float32Array(n * 3), ix = []; for (let i = 0; i < segs; i++) for (let k = 0; k < sides; k++) { const a = i * sides + k, b = i * sides + (k + 1) % sides; ix.push(a, b, a + sides, b, b + sides, a + sides); }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('normal', new THREE.BufferAttribute(no, 3).setUsage(THREE.DynamicDrawUsage)); g.setIndex(ix); const mesh = new THREE.Mesh(g, hide); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; root.add(mesh);
    const a = new V(), t = new V(), x = new V(), y = new V();
    return { mesh, set(p0, p1, p2, p3, rad) {
      for (let i = 0; i <= segs; i++) {
        const k = i / segs, j = 1 - k; a.set(0, 0, 0).addScaledVector(p0, j * j * j).addScaledVector(p1, 3 * j * j * k).addScaledVector(p2, 3 * j * k * k).addScaledVector(p3, k * k * k);
        t.set(0, 0, 0).addScaledVector(p0, -j * j).addScaledVector(p1, j * j - 2 * j * k).addScaledVector(p2, 2 * j * k - k * k).addScaledVector(p3, k * k).normalize();
        x.crossVectors(Math.abs(t.y) > 0.94 ? FWD : UP, t).normalize(); y.crossVectors(t, x); const r = rad(k);
        for (let s = 0; s < sides; s++) { const w = s / sides * 6.2832, c = Math.cos(w), d = Math.sin(w), o = (i * sides + s) * 3; for (let q = 0; q < 3; q++) { const e = q === 0 ? 'x' : q === 1 ? 'y' : 'z', nn = x[e] * c + y[e] * d; no[o + q] = nn; p[o + q] = a[e] + nn * r; } }
      }
      g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true;
    } };
  }
  const arms = [];

  /* ---------- shape ---------- */
  let ws = waves([0.35, 0.4, 0.5, 0.3, 0.6, 0.5, 0.45, 0.5, 0.4, 0.5]), feet = 10, want = 10, colA = new THREE.Color(), colB = new THREE.Color(), S = size(10), breath = 0, mood = 'still';
  function setBody(traits, ft, now) {
    ws = waves(traits); ws.forEach((w, i) => { u.uW.value[i].set(w.x, w.y, w.z, w.p); u.uA.value[i].set(w.a, w.w); });
    colA.setHSL((0.83 + traits[3] * 0.27) % 1, 0.26 + traits[4] * 0.2, 0.3 + traits[5] * 0.1); colB.setHSL((0.9 + traits[6] * 0.22) % 1, 0.32 + traits[7] * 0.25, 0.5 + traits[8] * 0.12); if (now) { flesh.color.copy(colA); hide.color.copy(colA); u.uCol2.value.copy(colB); }
    u.uSpots.value = traits[9]; want = ft; if (now) feet = ft;
  }
  // The same sum as skin() above, so eyes sit on the moving surface.
  function surface(d, t, out) {
    let k = 1 + swell(ws, d.x, d.y, d.z, t); for (const h of hits) if (h.now) k += h.now * Math.exp(-(1 - d.dot(h.d)) * 16);
    out.copy(d).multiplyScalar(k); out.x *= S.r * (1 + breath * 0.5); out.z *= S.r * (1 + breath * 0.5); out.y = out.y * S.h * 0.56 * (1 + breath) + S.h * 0.46; if (out.y < 0) { const f = 1 + Math.min(-out.y, 0.9) * 0.22; out.x *= f; out.z *= f; out.y *= 0.02; } return out;
  }
  function normalAt(d, t, p, out) { const e = 0.05; v3.crossVectors(Math.abs(d.y) < 0.95 ? UP : v4.set(1, 0, 0), d).normalize(); const bx = d.y * v3.z - d.z * v3.y, by = d.z * v3.x - d.x * v3.z, bz = d.x * v3.y - d.y * v3.x; v4.copy(d).addScaledVector(v3, e).normalize(); surface(v4, t, v1).sub(p); v4.set(d.x + bx * e, d.y + by * e, d.z + bz * e).normalize(); surface(v4, t, v2).sub(p); return out.crossVectors(v1, v2).normalize(); }
  function hit(d, amp, soft = 1) { const h = hits[nextHit++ % HITS]; h.d.copy(d).normalize(); h.a = amp; h.t = 0; h.soft = soft; }

  /* ---------- every frame ---------- */
  // targets: points the eyes can look at, ours first. still: people who asked for less movement.
  const state = new Map();
  function tick(t, dt, targets, still) {
    feet += (want - feet) * Math.min(1, dt * 0.6); S = size(feet); flesh.color.lerp(colA, dt * 0.7); hide.color.copy(flesh.color); u.uCol2.value.lerp(colB, dt * 0.7);
    const pace = mood === 'restless' ? 1.5 : mood === 'asleep' ? 0.5 : 0.85; breath = Math.sin(t * pace) * (still ? 0.008 : 0.024); const T = still ? t * 0.35 : t * (mood === 'restless' ? 1.5 : 1);
    clockT += still ? dt * 0.35 : dt * (mood === 'restless' ? 1.5 : 1); u.uT.value = clockT; u.uS.value.set(S.r, S.h * 0.56, S.r); u.uC.value = S.h * 0.46; u.uBreath.value = breath;
    hits.forEach((h, i) => { h.t += dt; h.now = h.a * Math.exp(-h.t * 2.6 / h.soft) * Math.cos(h.t * 9 / h.soft); u.uHit.value[i].set(h.d.x, h.d.y, h.d.z, h.now); });
    const count = eyes.length, spread = Math.sqrt(S.r * S.h * 3.1 / Math.max(7, count));
    let i = 0;
    for (const e of eyes) {
      const st = state.get(e.n); if (e.wait > 0) { e.wait -= dt; if (e.wait <= 0) { hit(e.dir, 0.16); } }
      if (e.wait <= 0 && e.grow < 1) e.grow = Math.min(1, e.grow + dt * 0.42);
      surface(e.dir, clockT, e.pos); normalAt(e.dir, clockT, e.pos, e.nor); if (e.nor.dot(e.dir) < 0) e.nor.negate();
      const big = clamp(spread * 0.44, 0.13, 0.5) * (e.founder ? 1.5 : 0.8 + e.curve / 100 * 0.35 + (e.grad ? 0.1 : 0)); e.r = Math.max(1e-4, big * ease(e.grow));
      if (e.stalk) { const l = e.len * (0.7 + S.r * 0.32) * ease(e.grow), sw = still ? 0.02 : 0.13; v1.copy(e.nor).multiplyScalar(0.75).addScaledVector(UP, 0.72).normalize(); const base = v2.copy(e.pos).addScaledVector(e.nor, -0.12), tip = e.tip || (e.tip = new V()); tip.copy(e.pos).addScaledVector(v1, l); tip.x += Math.sin(t * 0.7 + e.seed * 9) * sw * l * 1.6; tip.z += Math.cos(t * 0.56 + e.seed * 7) * sw * l * 1.6; const c1 = v3.copy(e.pos).addScaledVector(e.nor, l * 0.55), c2 = v4.copy(tip).addScaledVector(UP, -l * 0.4); e.stalk.set(base, c1, c2, tip, (k) => e.r * (0.34 + 0.42 * Math.pow(1 - k, 3) + 0.34 * Math.pow(k, 5))); e.stalk.mesh.visible = e.grow > 0.02; e.pos.copy(tip); e.nor.copy(e.dir); e.nor.y = Math.max(0.2, e.nor.y * 0.5); e.nor.normalize().lerp(v1.copy(e.look).sub(tip).normalize(), 0.5).normalize(); } else e.pos.addScaledVector(e.nor, -e.r * 0.34);
      // which way the socket faces
      q1.setFromUnitVectors(FWD, e.nor); v1.set(0, 1, 0).applyQuaternion(q1); v2.copy(UP).addScaledVector(e.nor, -UP.dot(e.nor)); if (v2.lengthSq() > 0.004) { v2.normalize(); q2.setFromUnitVectors(v1, v2); q1.premultiply(q2); }
      // what it is looking at
      e.pick -= dt; if (e.pick <= 0) { e.pick = 1.2 + Math.random() * 3.5; e.at = targets.length > 1 && Math.random() < 0.35 ? 1 + Math.floor(Math.random() * (targets.length - 1)) : 0; e.jx = (Math.random() - 0.5) * 0.5; e.jy = (Math.random() - 0.5) * 0.4; }
      const tg = glance.t > 0 ? glance.p : targets[e.at] || targets[0]; if (tg) { v1.copy(tg); v1.x += e.jx || 0; v1.y += e.jy || 0; e.look.lerp(v1, Math.min(1, dt * (3 + e.seed * 6))); }
      v1.copy(e.look).sub(e.pos).normalize(); const dot = clamp(v1.dot(e.nor), -1, 1), an = Math.acos(dot), lim = 0.72; if (an > lim) { v2.copy(v1).addScaledVector(e.nor, -dot).normalize(); v1.copy(e.nor).multiplyScalar(Math.cos(lim)).addScaledVector(v2, Math.sin(lim)); }
      v2.copy(e.nor); q2.setFromUnitVectors(v2, v1); q3.copy(q2).multiply(q1);
      // lids
      const p = st ? st.p : 100, asleep = st ? st.asleep : false; e.lit = st ? st.lit : 0; e.want = asleep ? (e.lit > 0 ? 0.08 + 0.12 * Math.max(0, Math.sin(t * 5 + e.seed * 9)) * (e.lit / 100) : 0) : 0.34 + 0.66 * Math.sqrt(clamp(p, 0, 100) / 100);
      e.blink -= dt; let bl = 1; if (e.blink < 0) { const k = -e.blink / 0.24; bl = k >= 1 ? 1 : Math.abs(k * 2 - 1); if (k >= 1) e.blink = 2 + Math.random() * 7; } if (e.wide > 0) e.wide -= dt;
      const go = e.grow < 0.98 ? 0 : e.wide > 0 ? 1.18 : e.want * (talk > 0 ? 1.1 : 1); e.open += (go - e.open) * Math.min(1, dt * (e.wide > 0 ? 14 : 5)); const op = Math.max(0, e.open * bl);
      e.sore = Math.max(0, e.sore - dt * 0.25); const pw = e.wide > 0 ? 0.44 : e.lamp ? 0.17 : 0.27; e.pu += (pw - e.pu) * Math.min(1, dt * 4); e.lamp = false;
      s1.setScalar(e.r); m1.compose(e.pos, q3, s1); balls.setMatrixAt(i, m1); ia.setXYZW(i, e.cell, e.pu, e.sore, 0.55 + 0.45 * Math.min(1, e.open + 0.3));
      q2.setFromAxisAngle(v1.set(1, 0, 0), -op * 1.02 - 0.0); m1.compose(e.pos, q3.copy(q1).multiply(q2), s1); upper.setMatrixAt(i, m1); q2.setFromAxisAngle(v1, op * 0.92); m1.compose(e.pos, q3.copy(q1).multiply(q2), s1); lower.setMatrixAt(i, m1);
      v2.copy(e.pos).addScaledVector(e.nor, e.r * (e.stalk ? -0.25 : 0.14)); if (e.stalk) s1.multiplyScalar(0.88); m1.compose(v2, q1, s1); rings.setMatrixAt(i, m1); i++;
    }
    for (const m of [balls, upper, lower, rings]) { m.count = i; m.instanceMatrix.needsUpdate = true; } ia.needsUpdate = true; glance.t -= dt; talk -= dt;
    // arms: two at eight feet, more as it rises, reaching up the walls
    const nA = feet < 8.6 ? Math.min(7, 2 + Math.floor((8.6 - feet) * 0.9)) : 0; while (arms.length < nA) { const k = arms.length, a = tube(26, 14); a.a = [2.5, 0.55, 3.6, -0.35, 1.9, 5.4, 4.5][k]; a.s = k * 1.7; a.k = 0; arms.push(a); }
    arms.forEach((a, j) => { a.k += ((j < nA ? 1 : 0) - a.k) * dt * 0.5; a.mesh.visible = a.k > 0.02; if (!a.mesh.visible) return; const c = Math.cos(a.a), s = Math.sin(a.a), sw = still ? 0.05 : 0.3, reach = Math.min(6.1 / Math.max(0.3, Math.abs(c)), 7.2 / Math.max(0.3, Math.abs(s))) + (s > 0 ? 0 : -0), hgt = clamp((9 - feet) * 0.95, 0.4, 6.4) * a.k; const p0 = v1.set(c * S.r * 0.6, S.h * 0.22, -s * S.r * 0.6), p3 = v2.set(c * (reach + (hgt > 6 ? 0.35 : -0.12)) * (0.4 + 0.6 * a.k), Math.max(0.22, hgt + Math.sin(t * 0.5 + a.s) * sw), -s * (reach - 1.4) * (0.4 + 0.6 * a.k) + Math.sin(t * 0.37 + a.s) * sw * 1.5), p1 = v3.set(c * S.r * 1.7, 0.15, -s * S.r * 1.7), p2 = v4.set(c * reach * 1.0, Math.max(0.2, hgt * 0.25), p3.z + Math.cos(t * 0.6 + a.s) * sw * 2); a.set(p0, p1, p2, p3, (k) => (0.13 + S.r * 0.15) * Math.pow(1 - k * 0.86, 0.8) * (1 + 0.1 * Math.sin(k * 26 + t))); });
  }
  let clockT = Math.random() * 40, talk = 0; const glance = { t: 0, p: new V() };
  return {
    root, body, setEyes, setBody, tick, hit, surface: (d, out) => surface(d, clockT, out), eyes: () => eyes, eye: (n) => byN.get(n), state,
    setMood(m) { mood = m; }, top: () => S.h, wide: () => S.r, feet: () => feet, mood: () => mood,
    startle(n, sec = 0.9) { const e = byN.get(n); if (e) { e.wide = sec; e.pick = 0; } }, talk(sec) { talk = sec; }, glance(p, sec) { glance.p.copy(p); glance.t = sec; }, sore(n) { const e = byN.get(n); if (e) e.sore = Math.min(1, e.sore + 0.6); },
    expect(n) { born.add(n); }, sprout(n, wait) { born.add(n); const e = byN.get(n); if (e) { e.grow = 0; e.open = 0; e.wait = wait; } }, born(n) { born.delete(n); },
    // Where a ray meets the body, near enough: step along it until it is under the skin.
    cast(ro, rd, out) { const d = new V(), p = new V(), q = new V(); for (let s = 0.5; s < 30; s += 0.12) { p.copy(ro).addScaledVector(rd, s); if (p.y < 0) return null; if (Math.abs(p.x) > S.r * 1.7 || Math.abs(p.z) > S.r * 1.7 || p.y > S.h * 1.5) continue; d.set(p.x / S.r, (p.y - S.h * 0.46) / (S.h * 0.56), p.z / S.r); const l = d.length(); d.normalize(); surface(d, clockT, q); if (l <= 1 + swell(ws, d.x, d.y, d.z, clockT)) { out.d.copy(d); out.p.copy(q); return out; } } return null; },
    nearest(ro, rd) { let best = null, bs = 1; for (const e of eyes) { if (e.grow < 0.5) continue; v1.copy(e.pos).sub(ro); const s = v1.dot(rd); if (s < 0) continue; const miss = v1.addScaledVector(rd, -s).length() / (e.r * 1.35); if (miss < 1 && e.nor.dot(rd) < 0.25 && (!best || s < bs)) { best = e; bs = s; } } return best; },
  };
}
