// Every sound is made here in code: crickets, a buzzing sign, a big slow breath, wet things, and its voice.
let ac = null, out = null, room = null, breathG = null, on = false;
const R = Math.random;
function noise(sec) { const b = ac.createBuffer(1, ac.sampleRate * sec, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = R() * 2 - 1; return b; }
let hiss = null;
function start() {
  ac = new (window.AudioContext || window.webkitAudioContext)(); out = ac.createGain(); out.gain.value = 0; const lim = ac.createDynamicsCompressor(); out.connect(lim); lim.connect(ac.destination); hiss = noise(3);
  // a tiled hole in the ground
  const ir = ac.createBuffer(2, ac.sampleRate * 1.7, ac.sampleRate); for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < d.length; i++) { const t = i / d.length; d[i] = (R() * 2 - 1) * Math.pow(1 - t, 3.2) * (i % 1900 < 60 ? 1.6 : 0.6); } }
  room = ac.createConvolver(); room.buffer = ir; const wet = ac.createGain(); wet.gain.value = 0.42; room.connect(wet); wet.connect(out);
  // its breath, all the time
  const n = ac.createBufferSource(); n.buffer = hiss; n.loop = true; const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 210; f.Q.value = 2; breathG = ac.createGain(); breathG.gain.value = 0; n.connect(f); f.connect(breathG); breathG.connect(out); n.start();
  const hum = ac.createOscillator(), hg = ac.createGain(), hf = ac.createBiquadFilter(); hum.type = 'sawtooth'; hum.frequency.value = 60; hf.type = 'bandpass'; hf.frequency.value = 480; hf.Q.value = 4; hg.gain.value = 0.012; hum.connect(hf); hf.connect(hg); hg.connect(out); hum.start();
  crickets();
}
function crickets() { if (!ac) return; if (on && !document.hidden) { const t = ac.currentTime + 0.05, p = ac.createStereoPanner(), g = ac.createGain(), o = ac.createOscillator(); p.pan.value = R() * 1.6 - 0.8; o.frequency.value = 4100 + R() * 700; g.gain.value = 0; for (let k = 0; k < 3; k++) { const a = t + k * 0.055; g.gain.setValueAtTime(0, a); g.gain.linearRampToValueAtTime(0.011, a + 0.012); g.gain.linearRampToValueAtTime(0, a + 0.04); } o.connect(g); g.connect(p); p.connect(out); o.start(t); o.stop(t + 0.3); } setTimeout(crickets, 350 + R() * 1100); }
function env(g, t, a, d, v) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
function puff(t, type, f0, f1, dur, v, q = 1) { const n = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); n.buffer = hiss; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur); env(g, t, 0.012, dur, v); n.connect(f); f.connect(g); g.connect(out); g.connect(room); n.start(t, R() * 2); n.stop(t + dur + 0.2); }
function tone(t, type, f0, f1, dur, v) { const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur); env(g, t, 0.01, dur, v); o.connect(g); g.connect(out); g.connect(room); o.start(t); o.stop(t + dur + 0.2); }
const go = (fn) => { if (on && ac && !document.hidden) { try { fn(ac.currentTime + 0.02); } catch (e) { /* no sound */ } } };
// Vowels as pairs of resonances, so it nearly says the words.
const VOW = { a: [730, 1090], e: [530, 1840], i: [300, 2240], o: [500, 860], u: [320, 800], y: [330, 2100] };
export const sound = {
  get on() { return on; },
  set(v) { on = !!v; if (on && !ac) start(); if (!ac) return; ac.resume(); out.gain.cancelScheduledValues(ac.currentTime); out.gain.linearRampToValueAtTime(on ? 0.9 : 0, ac.currentTime + 0.5); },
  breath(v, big) { if (on && breathG) breathG.gain.setTargetAtTime(Math.max(0, v) * (0.05 + big * 0.035), ac.currentTime, 0.12); },
  poke() { go((t) => { puff(t, 'lowpass', 900, 160, 0.16, 0.5, 3); tone(t, 'sine', 170, 62, 0.16, 0.35); }); },
  land() { go((t) => { puff(t, 'lowpass', 1500, 240, 0.12, 0.4, 2); tone(t, 'sine', 120, 70, 0.1, 0.25); }); },
  whoosh() { go((t) => puff(t, 'bandpass', 500, 1500, 0.34, 0.1, 2)); },
  clink() { go((t) => { for (const f of [2093, 3520, 5274]) tone(t, 'sine', f, f * 0.995, 0.5, 0.05); }); },
  gulp() { go((t) => { tone(t, 'sine', 210, 48, 0.42, 0.7); puff(t, 'lowpass', 700, 90, 0.5, 0.9, 5); tone(t + 0.42, 'sine', 90, 190, 0.13, 0.5); puff(t + 0.5, 'lowpass', 340, 120, 0.8, 0.35, 6); tone(t + 1.3, 'sine', 44, 30, 1.2, 0.5); }); },
  pop() { go((t) => { tone(t, 'sine', 320, 720, 0.07, 0.3); puff(t + 0.02, 'bandpass', 1400, 500, 0.1, 0.25, 3); }); },
  blip(up) { go((t) => tone(t, 'sine', up ? 330 : 250, up ? 440 : 165, 0.13, 0.07)); },
  speak(text) {
    let dur = 0.2; const letters = [...text.toLowerCase()], plan = []; for (const c of letters) { if (VOW[c]) { plan.push([dur, c, 0.13 + R() * 0.07]); dur += 0.15; } else if (c === ' ') dur += 0.13; else { plan.push([dur, '', 0.04]); dur += 0.035; } }
    go((t0) => {
      const o = ac.createOscillator(), o2 = ac.createOscillator(), g = ac.createGain(), f1 = ac.createBiquadFilter(), f2 = ac.createBiquadFilter(), m = ac.createGain(); o.type = o2.type = 'sawtooth'; f1.type = f2.type = 'bandpass'; f1.Q.value = 6; f2.Q.value = 9; m.gain.value = 1.5; const base = 62 + R() * 16; o.frequency.value = base; o2.frequency.value = base * 1.012; g.gain.value = 0;
      o.connect(f1); o.connect(f2); o2.connect(f1); f1.connect(g); f2.connect(g); g.connect(m); m.connect(out); m.connect(room);
      for (const [a, c, d] of plan) { const t = t0 + a; if (c) { f1.frequency.setTargetAtTime(VOW[c][0] * 0.8, t, 0.02); f2.frequency.setTargetAtTime(VOW[c][1] * 0.72, t, 0.025); o.frequency.setTargetAtTime(base * (0.88 + R() * 0.34), t, 0.05); g.gain.setTargetAtTime(0.75, t, 0.02); g.gain.setTargetAtTime(0, t + d * 0.7, 0.03); } else puff(t, 'bandpass', 1300 + R() * 1500, 900, 0.04, 0.07, 2); }
      o.start(t0); o2.start(t0); o.stop(t0 + dur + 0.6); o2.stop(t0 + dur + 0.6);
    }); return dur;
  },
};
