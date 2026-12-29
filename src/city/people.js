// Everybody on the streets, bots and people alike, in the same coat with the same phone.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { bot } from '../../shared/plan.js';
const MAX = 260, wrap = (a) => { while (a > Math.PI) a -= 6.2832; while (a < -Math.PI) a += 6.2832; return a; };
function figure() {
  const parts = [], add = (g, col, limb, glow = 0) => { const n = g.attributes.position.count, c = new Float32Array(n * 3), l = new Float32Array(n * 2); for (let i = 0; i < n; i++) { c.set(col, i * 3); l[i * 2] = limb; l[i * 2 + 1] = glow; } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setAttribute('limb', new THREE.BufferAttribute(l, 2)); g.deleteAttribute('uv'); parts.push(g.index ? g.toNonIndexed() : g); };
  const coat = [0.05, 0.056, 0.068], skin = [0.2, 0.165, 0.14], shoe = [0.03, 0.03, 0.035];
  add(new THREE.CylinderGeometry(0.17, 0.27, 0.92, 8).scale(1, 1, 0.72).translate(0, 1.0, 0), coat, 0); add(new THREE.SphereGeometry(0.2, 8, 6).scale(1, 0.55, 0.75).translate(0, 1.44, 0), coat, 0); add(new THREE.SphereGeometry(0.115, 10, 8).scale(0.92, 1.18, 1).translate(0, 1.65, 0.03), skin, 0); add(new THREE.SphereGeometry(0.128, 10, 6, 0, 6.3, 0, 1.5).scale(0.95, 1.05, 1).translate(0, 1.68, 0), [0.022, 0.018, 0.016], 0);
  for (const s of [-1, 1]) { add(new THREE.BoxGeometry(0.12, 0.62, 0.14).translate(s * 0.09, 0.35, 0), [0.026, 0.028, 0.034], s); add(new THREE.BoxGeometry(0.12, 0.08, 0.27).translate(s * 0.09, 0.04, 0.05), shoe, s); }
  add(new THREE.CylinderGeometry(0.05, 0.055, 0.5, 6).translate(0.24, 1.18, 0), coat, -3); add(new THREE.CylinderGeometry(0.05, 0.05, 0.34, 6).rotateX(-1.15).translate(-0.17, 1.12, 0.2), coat, 0); add(new THREE.BoxGeometry(0.085, 0.16, 0.012).rotateX(-0.5).translate(-0.1, 1.24, 0.36), [0.62, 0.82, 1], 0, 1);
  return mergeGeometries(parts);
}
export function makePeople(scene, world, { low }) {
  const N = low ? 80 : 150, base = figure(), geo = new THREE.InstancedBufferGeometry(); for (const k of Object.keys(base.attributes)) geo.setAttribute(k, base.attributes[k]); const iP = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage), iQ = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage); geo.setAttribute('iP', iP); geo.setAttribute('iQ', iQ); geo.instanceCount = 0;
  const mat = new THREE.ShaderMaterial({ uniforms: world.uniforms, vertexShader: `attribute vec3 color; attribute vec2 limb; attribute vec4 iP,iQ; varying vec3 c,n,w; varying float g,face; void main(){ vec3 p=position; float sw=sin(iP.w)*iQ.x; float L=limb.x; if(abs(L)==1.){ float a=sw*.55*L; vec3 o=vec3(0.,.68,0.); p-=o; p=vec3(p.x,p.y*cos(a)-p.z*sin(a),p.y*sin(a)+p.z*cos(a)); p+=o; } if(L==-3.){ float a=mix(sw*.5,2.75+.35*sin(iQ.y*9.),step(.01,iQ.y)); vec3 o=vec3(.24,1.42,0.); p-=o; p=vec3(p.x,p.y*cos(a)-p.z*sin(a),p.y*sin(a)+p.z*cos(a)); p+=o; }
      p.y+=abs(cos(iP.w))*.035*iQ.x; float s=sin(iP.z),k=cos(iP.z); vec3 q=vec3(p.x*k+p.z*s,p.y,-p.x*s+p.z*k); n=vec3(normal.x*k+normal.z*s,normal.y,-normal.x*s+normal.z*k); w=q*iQ.z+vec3(iP.x,0.,iP.y); c=color; g=limb.y; face=smoothstep(1.5,1.6,position.y)*smoothstep(0.,.1,position.z); gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
    fragmentShader: `precision highp float; varying vec3 c,n,w; varying float g,face; uniform float uT,uFog;
      vec3 air(vec3 rd){ float y=rd.y; vec3 k=mix(vec3(.098,.092,.084),vec3(.026,.038,.056),smoothstep(-.02,.2,y)); return mix(k,vec3(.004,.007,.017),smoothstep(.12,.7,y)); }
      void main(){ vec2 a=abs(mod(w.xz+20.,40.)-20.)-15.4; if(abs(w.x)<20.&&w.z>20.) a=vec2(abs(w.x)-12.4,mod(w.z,20.)-10.); float d=length(a); float lamp=exp(-d*d*.028); vec3 N=normalize(n); float top=.5+.5*N.y; vec3 v=w-cameraPosition; float D=length(v); float rim=pow(1.-max(dot(N,-v/D),0.),2.5); vec3 k=c*(.35+.4*top+vec3(1.,.8,.5)*lamp*3.4*top)+air(vec3(0.,.1,1.))*rim*.9; k+=face*step(.12,c.r)*vec3(.035,.07,.115); k=mix(k,vec3(.62,.82,1.)*1.5,g); float f=1.-exp(-pow(D*uFog,1.45)); k=mix(k,air(v/D),f); gl_FragColor=vec4(k,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }` });
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; scene.add(mesh);
  const real = new Map(), all = []; let echoes = [], me = null; const stare = new Map(); let roll = 0;
  return {
    all, real, count: N,
    setMe(id) { me = id; if (real.has(id)) real.delete(id); },
    got(list) { const now = performance.now(), seen = new Set(); for (const [id, n, x, z, a] of list) { if (id === me) continue; seen.add(id); let p = real.get(id); if (!p) { p = { id, n, x, z, a, ph: Math.random() * 6, sp: 0, wave: 0, k: 0 }; real.set(id, p); } p.n = n; p.tx = x; p.tz = z; p.ta = a; p.at = now; p.gone = false; } for (const [id, p] of real) if (!seen.has(id)) p.gone = true; },
    setEchoes(l) { echoes = l.map((e, i) => ({ ...e, i, ph: 0, sp: 0, x: e.t[0][0], z: e.t[0][1], a: e.t[0][2] })); },
    waved(id) { const p = real.get(id); if (p) p.wave = 2.4; }, stare(i) { stare.set(i, 4); }, roll(on) { roll = on ? 1 : 0; },
    tick(t, dt, cam) { // t is the server's clock in seconds, so every page sees the same crowd
      all.length = 0; let i = 0; const face = (x, z) => Math.atan2(cam.position.x - x, cam.position.z - z), put = (o, kind, x, z, a, ph, sp, wv) => { iP.setXYZW(i, x, z, a, ph); iQ.setXYZW(i, sp, wv > 0 ? wv : 0, o && o.k != null ? o.k : 1, 0); all.push({ kind, o, x, z, i }); i++; };
      stop += ((roll ? 1 : 0) - stop) * Math.min(1, dt * 5); if (roll) { if (frozen == null) frozen = t; } else frozen = null; const T = frozen != null ? frozen : t;
      for (let b = 0; b < N; b++) { const p = bot(b, T), s = stare.get(b); let a = p.a; const w = Math.max(stop, s ? Math.min(1, (4 - s) * 3, s * 3) : 0); if (s) { if (s - dt <= 0) stare.delete(b); else stare.set(b, s - dt); } if (w > 0) a += wrap(face(p.x, p.z) - a) * w; put(null, 'bot', p.x, p.z, a, T * 5.2 + b * 0, 1 - stop, 0); all[all.length - 1].b = b; }
      for (const [id, p] of real) { p.k += ((p.gone ? 0 : 1) - p.k) * Math.min(1, dt * 4); if (p.gone && p.k < 0.03) { real.delete(id); continue; } const dx = p.tx - p.x, dz = p.tz - p.z, d = Math.hypot(dx, dz), st = Math.min(1, dt * (d > 12 ? 9 : 2.6)); p.x += dx * st; p.z += dz * st; p.sp += (Math.min(1.3, d * 1.1) - p.sp) * Math.min(1, dt * 6); p.ph += dt * 5.4 * p.sp; const to = d > 0.6 ? Math.atan2(dx, dz) : p.ta; p.a += wrap(to - p.a) * Math.min(1, dt * 6); p.wave -= dt; if (i < MAX) put(p, 'human', p.x, p.z, p.a, p.ph, p.sp, p.wave); }
      for (const e of echoes) { const L = e.t.length - 1, cyc = L + 40, k = (t + e.i * 23) % cyc; if (k >= L || i >= MAX) continue; const j = Math.floor(k), f = k - j, A = e.t[j], Z = e.t[j + 1], sp = Math.min(1.3, Math.hypot(Z[0] - A[0], Z[1] - A[1]) / 1.2); e.sp += (sp - e.sp) * Math.min(1, dt * 5); e.x = A[0] + (Z[0] - A[0]) * f; e.z = A[1] + (Z[1] - A[1]) * f; e.a += wrap(Z[2] - e.a) * Math.min(1, dt * 5); e.ph += dt * 5.4 * e.sp; e.k = Math.min(1, k * 2, (L - k) * 2); put(e, 'echo', e.x, e.z, e.a, e.ph, e.sp, 0); }
      geo.instanceCount = i; iP.needsUpdate = iQ.needsUpdate = true;
    },
    // The nearest person to a ray, if it passes close enough.
    pick(o, d) { let best = null, bs = 45; for (const p of all) { const vx = p.x - o.x, vy = 1.1 - o.y, vz = p.z - o.z, s = vx * d.x + vy * d.y + vz * d.z; if (s < 0.5 || s > bs) continue; const cx = o.x + d.x * s - p.x, cy = o.y + d.y * s, cz = o.z + d.z * s - p.z; if (Math.hypot(cx, cz) < 0.45 + s * 0.018 && cy > -0.2 && cy < 2.2 + s * 0.02) { best = p; bs = s; } } return best ? { ...best, s: bs } : null; },
  };
}
let stop = 0, frozen = null;
