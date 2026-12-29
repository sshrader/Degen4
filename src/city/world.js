// The city: sky, streets, towers with a window for every wallet, the dead blocks between them, roof signs, lamps, the road
// sign and the falling static. Nearly everything is drawn by shaders and instancing, so a phone can manage it.
import * as THREE from 'three';
import { S, HALF, FLOOR, PLOTS, plot, floors, seeded, SIGN, PER_FLOOR } from '../../shared/plan.js';
const MAX = 200, ROW = 256, CELLS = 56 * PER_FLOOR, FONT = 'Overpass, Arial, sans-serif';
const FOG = `
  vec3 air(vec3 rd){ float y=rd.y; vec3 c=mix(vec3(.098,.092,.084),vec3(.026,.038,.056),smoothstep(-.02,.2,y)); c=mix(c,vec3(.004,.007,.017),smoothstep(.12,.7,y)); return c; }
  vec3 fogged(vec3 c,vec3 wp){ vec3 v=wp-cameraPosition; float d=length(v); float f=1.-exp(-pow(d*uFog,1.45)); return mix(c,air(vec3(v.x,max(v.y,0.)*.6,v.z)/d),f); }
  float h1(float n){return fract(sin(n*127.1)*43758.5453);} float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
  float n2(vec2 x){vec2 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}`;
const OUT = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';

export function makeWorld(scene, { low }) {
  const u = { uT: { value: 0 }, uFog: { value: 0.0042 }, uTex: { value: null }, uRoll: { value: 0 } }, share = (more) => Object.assign({}, u, more || {});
  /* ---------- sky ---------- */
  const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: share(), vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'precision highp float;varying vec3 d;uniform float uT,uFog;' + FOG + `void main(){vec3 n=normalize(d);vec3 c=air(n);float cl=n2(n.xz/(abs(n.y)+.12)*1.6+uT*.006)*.6+n2(n.xz/(abs(n.y)+.12)*4.-uT*.01)*.4;c*=.82+.36*cl;gl_FragColor=vec4(c,1.);${OUT}}` })); sky.frustumCulled = false; scene.add(sky);

  /* ---------- the ground: pavements, roads, the avenue, and light under every lamp ---------- */
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(1800, 1800), new THREE.ShaderMaterial({ uniforms: share(), vertexShader: 'varying vec3 w;void main(){w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}', fragmentShader: 'precision highp float;varying vec3 w;uniform float uT,uFog;' + FOG + `
    void main(){ vec2 p=w.xz; float ave=step(abs(p.x),20.)*step(20.,p.y); vec2 l=mod(p+20.,40.)-20.; vec2 a=abs(l); float m=max(a.x,a.y); vec3 c; float fw=fwidth(p.x)+fwidth(p.y);
      float grain=n2(p*3.)*.5+n2(p*17.)*.3*smoothstep(.6,.05,fw); vec3 road=vec3(.016,.018,.021)*(.75+.5*grain), pave=vec3(.036,.037,.037)*(.8+.35*grain);
      float slab=(1.-smoothstep(.0,.06+fw,min(abs(fract(p.x*.5)-.5),abs(fract(p.y*.5)-.5))*2.))*smoothstep(.5,.05,fw); float isPave=1.-smoothstep(16.6,16.6+fw+.05,m); if(ave>.5) isPave=smoothstep(11.,11.+fw+.05,abs(p.x));
      c=mix(road,pave*(1.-slab*.3),isPave); float kerb=ave>.5?abs(abs(p.x)-11.):abs(m-16.6); c+=vec3(.02)*(1.-smoothstep(.1,.16+fw,kerb));
      float dash=ave>.5?(1.-smoothstep(.12,.14+fw,abs(p.x)))*step(.5,fract(p.y/9.)):max((1.-smoothstep(.08,.1+fw,abs(20.-a.x)))*step(.5,fract(p.y/6.))*step(a.y,15.),(1.-smoothstep(.08,.1+fw,abs(20.-a.y)))*step(.5,fract(p.x/6.))*step(a.x,15.)); c=mix(c,vec3(.2,.19,.15),dash*.8*(1.-isPave));
      if(ave<.5){ float zx=step(16.8,a.x)*step(12.2,a.y)*step(a.y,15.6)*step(.5,fract(p.x*.7)); float zz=step(16.8,a.y)*step(12.2,a.x)*step(a.x,15.6)*step(.5,fract(p.y*.7)); c=mix(c,vec3(.16,.16,.15),max(zx,zz)*.7); }
      vec2 q=ave>.5?vec2(abs(p.x)-12.4,mod(p.y,20.)-10.):a-15.4; float d=length(q); float lamp=exp(-d*d*.028)*1.25+exp(-d*d*.35)*.5; float far=1.-smoothstep(150.,260.,length(p)); float wet=.6+.9*n2(p*.35)*n2(p*1.7+3.);
      vec3 lit=c*(.55+vec3(1.1,.82,.48)*lamp*6.*far)+vec3(1.,.86,.6)*exp(-d*d*.6)*.05*wet*far; vec3 rd=normalize(w-cameraPosition); float fr=pow(1.-max(-rd.y,0.),4.); lit+=air(vec3(rd.x,-rd.y,rd.z))*fr*wet*.55;
      gl_FragColor=vec4(fogged(lit,w),1.);${OUT}}` })); ground.rotation.x = -Math.PI / 2; scene.add(ground);

  /* ---------- towers ---------- */
  // One row of this texture per tower, one texel per window that has somebody in it: kind, brightness, flash.
  const data = new Uint8Array(ROW * MAX * 4), dt = new THREE.DataTexture(data, ROW, MAX); dt.needsUpdate = true; u.uTex.value = dt;
  // Which window each of those is: one texel per window, holding the place in the row above plus one, or nothing.
  const seat = new Uint8Array(CELLS * MAX), seats = new THREE.DataTexture(seat, CELLS, MAX, THREE.RedFormat); seats.unpackAlignment = 1; seats.needsUpdate = true; u.uSeat = { value: seats };
  const box = new THREE.BoxGeometry(HALF * 2, 1, HALF * 2); box.translate(0, 0.5, 0);
  const towerMat = new THREE.ShaderMaterial({ uniforms: share(), vertexShader: `attribute vec4 iA; attribute vec4 iB; varying vec3 w,n,l; flat varying vec4 vA,vB; void main(){ vA=iA; vB=iB; float H=iA.z*${FLOOR.toFixed(2)}+1.2; vec3 p=position; p.xz*=iB.x; p.y*=H; l=vec3(p.x,p.y,p.z); w=vec3(p.x+iA.x,p.y,p.z+iA.y); n=normal; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
    fragmentShader: 'precision highp float; precision highp int; varying vec3 w,n,l; flat varying vec4 vA,vB; uniform float uT,uFog,uRoll; uniform sampler2D uTex,uSeat;' + FOG + `
    void main(){ float fl=vA.z, row=vA.w, seed=vB.y, hw=${HALF.toFixed(1)}*vB.x; vec3 base=mix(vec3(.044,.048,.053),vec3(.062,.056,.049),h1(seed))*(.75+.4*h1(seed+3.)); vec3 c=base; vec3 glow=vec3(0.); vec3 rd=normalize(w-cameraPosition);
      if(n.y>.5){ c*=.35; } else {
        float side=n.z>.5?0.:n.x>.5?1.:n.z<-.5?2.:3.; float x=side<.5?l.x:side<1.5?-l.z:side<2.5?-l.x:l.z; float ux=(x/hw*.5+.5)*7.; float col=floor(ux), fx=fract(ux); float y=l.y-.6; float f=floor(y/${FLOOR.toFixed(2)}), fy=fract(y/${FLOOR.toFixed(2)}); float px=fwidth(ux), py=fwidth(y/${FLOOR.toFixed(2)});
        float st=n2(vec2(x*.5+seed,l.y*.06))*.6+n2(vec2(x*2.3,l.y*.5+seed))*.4; c*=.7+.5*st; c*=.8+.2*smoothstep(0.,.04+py,min(fy,1.-fy)); c*=mix(1.,.55+.45*smoothstep(0.,14.,l.y),.6);
        float inx=smoothstep(.17-px,.17+px,fx)*(1.-smoothstep(.83-px,.83+px,fx)), iny=smoothstep(.2-py,.2+py,fy)*(1.-smoothstep(.8-py,.8+py,fy)), win=inx*iny*step(0.,f)*step(f,fl-.5); vec2 q=vec2((fx-.17)/.66,(fy-.2)/.6);
        if(f<.5&&row>-.5){ win*=0.; float door=step(abs(x),1.7)*step(l.y,3.); float lob=step(abs(x),hw*.86)*step(.7,l.y)*step(l.y,3.1); float mul=smoothstep(.04,.08,abs(fract(x/1.7)-.5)); glow+=vec3(1.,.74,.42)*(lob*.2*mul*(.55+.45*smoothstep(3.1,1.2,l.y))*(.75+.5*n2(vec2(x*.8+seed,1.)))+door*lob*.22); }
        if(win>.001){ uint cell=uint(f*28.+side*7.+col), k=uint(row<-.5?0.:texelFetch(uSeat,ivec2(int(cell),int(row+.5)),0).r*255.+.5); float a=0.,b=0.,flash=0.;
          if(row>-.5){ if(k>0u){ vec4 t=texelFetch(uTex,ivec2(int(k)-1,int(row+.5)),0)*255.; a=floor(t.r+.5); b=t.g/255.; flash=t.b/255.; } } else if(h2(vec2(float(cell),seed))<vB.z){ a=2.; b=.34; }
          float r=h2(vec2(float(cell)+.5,seed+7.)); vec3 glass=air(reflect(rd,n))*.42+vec3(.001,.0015,.003); vec3 room=glass; float tick=fract(uT*.5); float beat=step(.07,tick)*(1.-.75*step(.14,tick)*step(tick,.2)); // every machine, on the same tick
          float mull=smoothstep(.0,.03+px,abs(q.x-.5)-.012);
          if(a>.5){ vec3 k1; float lum=.55+.45*q.y; float cur=step(.55,r)*step(abs(q.x-.5)*2.,1.)*(smoothstep(.12,.3,abs(q.x-.5)*2.-.3)); float br=.10+b*1.25;
            if(a<1.5||a>3.5){ k1=mix(vec3(1.,.42,.10),vec3(1.,.58,.22),r); if(a>4.5) k1=vec3(1.,.72,.12)*1.2; k1*=.92+.08*sin(uT*(1.+r*2.)+r*40.); lum*=1.-.45*cur; vec2 hp=(q-vec2(.3+.4*h1(r*91.),.34))*vec2(1.6,1.); float man=max(1.-smoothstep(.09,.12,length(hp-vec2(0.,.2))),1.-smoothstep(.16,.2,length(hp*vec2(1.,.7)+vec2(0.,.12)))); lum*=1.-.82*man*step(.42,fract(r*7.3)); }
            else if(a<2.5){ k1=vec3(.36,.62,1.)*beat; lum=.82+.18*step(.5,fract(q.y*6.)); } else { k1=vec3(.62,.60,.52); lum*=.8; }
            room=k1*lum*br*1.5+k1*flash*2.2; }
          c=mix(c,room*mix(.35,1.,mull),win); glow+=win*step(.5,a)*room*.0; } }
      float foot=exp(-max(l.y,0.)*.22); c*=.62+.5*foot; c+=vec3(1.,.82,.55)*foot*.028*step(n.y,.5); c+=glow; gl_FragColor=vec4(fogged(c,w),1.);${OUT}}` });
  const N = PLOTS.length + MAX, iA = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4), iB = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4), tg = new THREE.InstancedBufferGeometry(); tg.index = box.index; tg.attributes.position = box.attributes.position; tg.attributes.normal = box.attributes.normal; tg.setAttribute('iA', iA); tg.setAttribute('iB', iB); tg.instanceCount = 0;
  const mesh = new THREE.Mesh(tg, towerMat); mesh.frustumCulled = false; scene.add(mesh);

  /* ---------- roof signs: the picture, the ticker, how human it looks ---------- */
  const CW = low ? 128 : 200, CH = low ? 170 : 256, COLS = Math.floor((low ? 2048 : 4096) / CW), ROWS = Math.floor(2048 / CH), cv = document.createElement('canvas'); cv.width = low ? 2048 : 4096; cv.height = 2048; const g = cv.getContext('2d'), at = new THREE.CanvasTexture(cv); at.colorSpace = THREE.SRGBColorSpace; at.anisotropy = 4;
  const sg = new THREE.InstancedBufferGeometry(), pg = new THREE.PlaneGeometry(1, 1); sg.index = pg.index; sg.attributes.position = pg.attributes.position; sg.attributes.uv = pg.attributes.uv; const sA = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); sg.setAttribute('iA', sA); sg.instanceCount = 0;
  const signs = new THREE.Mesh(sg, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: share({ map: { value: at } }), vertexShader: `attribute vec4 iA; varying vec2 v; varying vec3 w; void main(){ vec2 d=normalize(cameraPosition.xz-iA.xz+vec2(.001)); vec3 r=vec3(d.y,0.,-d.x); vec3 p=vec3(iA.x,iA.y+6.6,iA.z)+r*position.x*9.4+vec3(0.,1.,0.)*position.y*12.; w=p; float c=iA.w; vec2 o=vec2(mod(c,${COLS}.),floor(c/${COLS}.)); v=vec2((o.x+uv.x)*${(CW / cv.width).toFixed(6)},1.-(o.y+1.-uv.y)*${(CH / cv.height).toFixed(6)}); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`, fragmentShader: 'precision highp float;varying vec2 v;varying vec3 w;uniform sampler2D map;uniform float uT,uFog;' + FOG + `void main(){vec4 t=texture2D(map,v);if(t.a<.4)discard;vec3 c=t.rgb*1.05;float d=length(w-cameraPosition);gl_FragColor=vec4(mix(c,fogged(c,w),.55),1.);${OUT}}` })); signs.frustumCulled = false; scene.add(signs);
  const pictures = new Map();
  function drawSign(i, t) {
    const x = (i % COLS) * CW, y = Math.floor(i / COLS) * CH, im = pictures.get(t.img); g.clearRect(x, y, CW, CH); g.fillStyle = '#0a0d10'; g.fillRect(x + 2, y + 2, CW - 4, CH - 4); const p = CW * 0.05, s = CW - p * 2; if (im && im.ok) g.drawImage(im, x + p, y + p, s, s); else { g.fillStyle = '#2b3338'; g.fillRect(x + p, y + p, s, s); }
    const col = t.score == null ? '#c9cfd0' : t.score >= 60 ? '#ffb457' : t.score >= 40 ? '#e9e4d2' : '#a9d2ff'; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; const fit = (txt, size, w) => { g.font = `900 ${size}px ${FONT}`; const m = g.measureText(txt).width; if (m > w) g.font = `900 ${size * w / m}px ${FONT}`; }; g.fillStyle = '#fff'; fit('$' + t.symbol, CW * 0.16, s); g.fillText('$' + t.symbol, x + CW / 2, y + CW * 1.09); g.fillStyle = col; const line = t.score == null ? 'COUNTING' : t.score + '% HUMAN'; fit(line, CW * 0.135, s); g.fillText(line, x + CW / 2, y + CW * 1.235); at.needsUpdate = true;
    if (t.img && !im) { const n = new Image(); pictures.set(t.img, n); n.onload = () => { n.ok = true; cells.forEach((c, k) => { if (c && c.img === t.img) drawSign(k, c); }); }; n.src = t.img; }
  }
  const cells = [], keys = [];
  /* ---------- words on a roof ---------- */
  const words = new Map();
  function roofWords(t, H) {
    const old = words.get(t.n), key = t.roof + '|' + H.toFixed(1); if (old && old.key === key) return; if (old) { scene.remove(old.m); old.m.material.map.dispose(); old.m.material.dispose(); words.delete(t.n); } if (!t.roof) return;
    const c = document.createElement('canvas'), w = 1024, h = 96; c.width = w; c.height = h; const q = c.getContext('2d'); q.font = `900 74px ${FONT}`; const tw = Math.min(w - 20, q.measureText(t.roof).width); q.textBaseline = 'middle'; q.shadowColor = '#ff5a4d'; q.shadowBlur = 16; q.fillStyle = '#ffd9d2'; q.fillText(t.roof, 10, h / 2 + 6, w - 20); const x = new THREE.CanvasTexture(c); x.colorSpace = THREE.SRGBColorSpace; x.repeat.x = (tw + 20) / w; const L = Math.min(30, (tw + 20) / h * 2.5), m = new THREE.Mesh(new THREE.PlaneGeometry(L, 2.5), new THREE.MeshBasicMaterial({ map: x, transparent: true, depthWrite: false, side: THREE.DoubleSide })); const p = plot(t.n); m.position.set(p.x, H + 14.6, p.z); m.renderOrder = 3; scene.add(m); words.set(t.n, { m, key });
  }

  /* ---------- filling it in ---------- */
  const towers = new Map(), flashes = []; const hB = (h) => Math.round(255 * Math.max(0.1, Math.exp(-h / 13)));
  function setTowers(list) {
    const have = new Set(list.map((t) => t.n)); for (const [n, w] of words) if (!have.has(n)) { scene.remove(w.m); words.delete(n); } towers.clear(); let i = 0;
    list.slice(0, MAX).forEach((t, row) => {
      const p = plot(t.n), wk = t.lit.length + t.res.length, fl = Math.max(floors(t.curve, t.graduated, t.founder), Math.ceil(wk / PER_FLOOR * 1.7)), H = fl * FLOOR + 1.2; const o = { ...t, x: p.x, z: p.z, H, row, floors: fl }; towers.set(t.n, o); iA.setXYZW(i, p.x, p.z, fl, row); iB.setXYZW(i, t.founder ? 1.12 : 1, (t.n * 13 + 5) % 97, 0, 0); i++;
      const at0 = row * ROW * 4; data.fill(0, at0, at0 + ROW * 4); let k = 0; for (const [up, holds] of t.res) { if (k >= ROW) break; data[at0 + k * 4] = holds ? 5 : 4; data[at0 + k * 4 + 1] = up ? 255 : 60; k++; } for (const [kind, h] of t.lit) { if (k >= ROW) break; data[at0 + k * 4] = kind; data[at0 + k * 4 + 1] = hB(h); k++; } o.used = k = Math.min(k, 254); const base = row * CELLS, order = []; seat.fill(0, base, base + CELLS); const q = seeded('seat' + t.n); for (let c = PER_FLOOR; c < 52 * PER_FLOOR; c++) { const h = q(); if (c < fl * PER_FLOOR) order.push([h, c]); } order.sort((a, b) => a[0] - b[0]); for (let c = 0; c < k && c < order.length; c++) seat[base + order[c][1]] = c + 1;
      sA.setXYZW(row, p.x, H, p.z, row); const key = [t.symbol, t.score, t.img].join('|'); if (row < COLS * ROWS && keys[row] !== key) { keys[row] = key; cells[row] = o; drawSign(row, o); } else cells[row] = o; roofWords(o, H);
    });
    sg.instanceCount = Math.min(list.length, COLS * ROWS); sA.needsUpdate = true; dt.needsUpdate = true; seats.needsUpdate = true;
    const r = seeded('blocks'); PLOTS.forEach(([gx, gz], n) => { const a = r(), b = r(), c = r(); if (have.has(n)) return; iA.setXYZW(i, gx * S, gz * S, 3 + Math.floor(a * a * 11 + (Math.hypot(gx, gz) > 6 ? b * 14 : 0)), -1); iB.setXYZW(i, 0.8 + b * 0.35, n % 97, 0.03 + c * 0.09, 0); i++; }); tg.instanceCount = i; iA.needsUpdate = iB.needsUpdate = true;
  }
  function flash(n, kind) { const t = towers.get(n); if (!t) return; const want = kind === 'bot' ? 2 : kind === 'unsure' ? 3 : 1, a = t.row * ROW * 4, c = []; for (let k = 0; k < t.used; k++) if (data[a + k * 4] === want) c.push(k); if (c.length) flashes.push({ i: a + c[Math.floor(Math.random() * c.length)] * 4 + 2, t: 1 }); }

  /* ---------- lamps ---------- */
  const LP = []; for (let x = -4; x <= 4; x++) for (let z = -4; z <= 5; z++) { if (x === 0 && z > 0) { for (const [a, b] of [[-12.4, -10], [12.4, -10], [-12.4, 10], [12.4, 10]]) LP.push([a, z * S + b]); continue; } for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) LP.push([x * S + a * 15.4, z * S + b * 15.4]); }
  for (let i = LP.length - 1; i >= 0; i--) if (Math.abs(LP[i][0] - SIGN.x) < 8 && LP[i][1] > SIGN.z - 3 && LP[i][1] < SIGN.z + 40) LP.splice(i, 1); // nothing stands in front of the sign
  const dark = new THREE.MeshBasicMaterial({ color: '#0b0e11' }), pole = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.07, 0.11, 6.4, 6).translate(0, 3.2, 0), dark, LP.length), mx = new THREE.Matrix4(); LP.forEach(([x, z], i) => pole.setMatrixAt(i, mx.makeTranslation(x, 0, z))); scene.add(pole);
  const halo = document.createElement('canvas'); halo.width = halo.height = 64; { const q = halo.getContext('2d'), gr = q.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, '#fff6df'); gr.addColorStop(0.12, '#ffdf9fcc'); gr.addColorStop(0.4, '#ffbf6a30'); gr.addColorStop(1, '#ffbf6a00'); q.fillStyle = gr; q.fillRect(0, 0, 64, 64); }
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(LP.flatMap(([x, z]) => [x, 6.4, z]), 3)); scene.add(new THREE.Points(lg, new THREE.PointsMaterial({ map: new THREE.CanvasTexture(halo), size: 4.6, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: '#e8d6b0' })));

  /* ---------- the sign on the way in ---------- */
  const sc = document.createElement('canvas'); sc.width = 1024; sc.height = 640; const st = new THREE.CanvasTexture(sc); st.colorSpace = THREE.SRGBColorSpace; st.anisotropy = 8;
  const road = new THREE.Group(); road.position.set(SIGN.x, 0, SIGN.z); const face = new THREE.Mesh(new THREE.PlaneGeometry(13.6, 8.5), new THREE.MeshBasicMaterial({ map: st, transparent: true })), back = new THREE.Mesh(new THREE.PlaneGeometry(13.6, 8.5), new THREE.MeshBasicMaterial({ color: '#3b4347' })); face.position.y = back.position.y = 7.2; face.position.z = 0.16; back.rotation.y = Math.PI; road.add(face, back); for (const x of [-4.4, 4.4]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.34, 11, 0.26), new THREE.MeshBasicMaterial({ color: '#59646a' })); p.position.set(x, 5.5, 0); road.add(p); } scene.add(road); let shown = null;
  function population(n) { if (n === shown) return; shown = n; const q = sc.getContext('2d'), W = 1024, H = 640; q.clearRect(0, 0, W, H); q.fillStyle = '#0b6b50'; q.beginPath(); q.roundRect(4, 4, W - 8, H - 8, 46); q.fill(); const gr = q.createLinearGradient(0, 0, W, H); gr.addColorStop(0, '#ffffff26'); gr.addColorStop(0.5, '#ffffff00'); gr.addColorStop(1, '#00000038'); q.fillStyle = gr; q.fill(); q.strokeStyle = '#f2f4ee'; q.lineWidth = 11; q.beginPath(); q.roundRect(20, 20, W - 40, H - 40, 34); q.stroke(); q.fillStyle = '#f6f7f1'; q.textAlign = 'center'; const T = (s, y, z, w = 700) => { q.font = `${w} ${z}px ${FONT}`; q.fillText(s, W / 2, y, W - 110); }; T('WELCOME TO', 128, 66); T('THE INTERNET', 252, 126, 800); q.fillRect(90, 300, W - 180, 7); T('POPULATION', 392, 66); T(Number(n).toLocaleString('en-US'), 572, 190, 800); const r = seeded('rust'); for (let i = 0; i < 40; i++) { q.globalAlpha = 0.25; q.fillStyle = '#3a2413'; q.beginPath(); q.arc(20 + r() * (W - 40), 20 + r() * (H - 40), r() * r() * 7, 0, 7); q.fill(); } q.globalAlpha = 1; st.needsUpdate = true; }

  /* ---------- static, falling like snow ---------- */
  const M = low ? 900 : 2200, sp = new Float32Array(M * 3); for (let i = 0; i < M * 3; i++) sp[i] = Math.random(); const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.BufferAttribute(sp, 3)); const snow = new THREE.Points(fg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: share({ uPx: { value: 1 } }), vertexShader: 'uniform float uT,uPx;varying float a;void main(){vec3 b=vec3(70.,40.,70.);vec3 p=position*b;p.y-=uT*(1.1+position.x*1.3);p.x+=sin(uT*.6+position.z*40.)*1.2;p=mod(p-cameraPosition,b)-b*.5+cameraPosition;vec4 m=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*m;gl_PointSize=clamp(uPx*70./-m.z,1.,7.);a=smoothstep(36.,14.,-m.z)*step(.35,fract(position.y*91.+floor(uT*9.+position.x*30.)*.37));}', fragmentShader: 'varying float a;void main(){gl_FragColor=vec4(vec3(.72,.8,.86),a*.5);}' })); snow.frustumCulled = false; scene.add(snow);

  const v = new THREE.Vector3();
  return {
    towers, setTowers, flash, blocks(have) { const r = seeded('blocks'), out = []; PLOTS.forEach(([gx, gz], n) => { r(); const b = r(); r(); if (!have.has(n)) out.push([gx * S, gz * S, 0.8 + b * 0.35]); }); return out; }, population, uniforms: u, px(p) { snow.material.uniforms.uPx.value = p; },
    fog(f) { u.uFog.value = f; },
    tick(t, dt, cam, still) { u.uT.value = still ? 0.5 + (t % 1000) * 0.02 : t % 7200; sky.position.copy(cam.position); for (const w of words.values()) { v.copy(cam.position); w.m.rotation.y = Math.atan2(v.x - w.m.position.x, v.z - w.m.position.z); } if (flashes.length) { for (let i = flashes.length - 1; i >= 0; i--) { const f = flashes[i]; f.t -= dt * 0.55; data[f.i] = Math.max(0, f.t * 255); if (f.t <= 0) flashes.splice(i, 1); } dt_(); } },
    // The first tower a ray meets.
    hit(o, d) { let best = null, bs = Infinity; for (const t of towers.values()) { let a = 0, b = Infinity; for (const [k, lo, hi] of [['x', t.x - HALF, t.x + HALF], ['y', 0, t.H + 13], ['z', t.z - HALF, t.z + HALF]]) { const i = 1 / (d[k] || 1e-9), p = (lo - o[k]) * i, q = (hi - o[k]) * i; a = Math.max(a, Math.min(p, q)); b = Math.min(b, Math.max(p, q)); } if (a <= b && a < bs) { best = t; bs = a; } } return best ? { tower: best, s: bs } : null; },
  };
  function dt_() { dt.needsUpdate = true; }
}
