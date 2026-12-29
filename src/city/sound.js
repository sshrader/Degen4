// Every sound is made here in code: wind, a power hum, feet all landing together, warm notes for people, cold ones for bots.
let ac = null, out = null, room = null, hiss = null, on = false, wind = null, feet = 0; const R = Math.random;
function start() {
  ac = new (window.AudioContext || window.webkitAudioContext)(); out = ac.createGain(); out.gain.value = 0; const lim = ac.createDynamicsCompressor(); out.connect(lim); lim.connect(ac.destination); hiss = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate); const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = R() * 2 - 1;
  const ir = ac.createBuffer(2, ac.sampleRate * 2.6, ac.sampleRate); for (let c = 0; c < 2; c++) { const q = ir.getChannelData(c); for (let i = 0; i < q.length; i++) q[i] = (R() * 2 - 1) * Math.pow(1 - i / q.length, 3) * 0.5; } room = ac.createConvolver(); room.buffer = ir; const wet = ac.createGain(); wet.gain.value = 0.5; room.connect(wet); wet.connect(out);
  const n = ac.createBufferSource(), f = ac.createBiquadFilter(); wind = ac.createGain(); n.buffer = hiss; n.loop = true; f.type = 'bandpass'; f.frequency.value = 330; f.Q.value = 0.8; wind.gain.value = 0.05; n.connect(f); f.connect(wind); wind.connect(out); n.start(); const l = ac.createOscillator(), lg = ac.createGain(); l.frequency.value = 0.07; lg.gain.value = 140; l.connect(lg); lg.connect(f.frequency); l.start();
  for (const [hz, v] of [[50, 0.02], [100.4, 0.011], [150, 0.005]]) { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = hz; g.gain.value = v; o.connect(g); g.connect(out); o.start(); }
}
const go = (fn) => { if (on && ac && !document.hidden) { try { fn(ac.currentTime + 0.01); } catch (e) { /* no sound */ } } };
function tone(t, type, f0, f1, dur, v, far = 1) { const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g); g.connect(out); if (far) g.connect(room); o.start(t); o.stop(t + dur + 0.1); }
function puff(t, f, dur, v, q = 1) { const n = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(); n.buffer = hiss; b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); n.connect(b); b.connect(g); g.connect(out); n.start(t, R() * 2); n.stop(t + dur + 0.05); }
const WARM = [261.6, 293.7, 329.6, 392, 440, 523.3];
export const sound = {
  get on() { return on; },
  set(v) { on = !!v; if (on && !ac) start(); if (!ac) return; ac.resume(); out.gain.cancelScheduledValues(ac.currentTime); out.gain.linearRampToValueAtTime(on ? 0.9 : 0, ac.currentTime + 0.4); },
  march(ph, v) { const s = Math.floor(ph / Math.PI); if (s !== feet) { feet = s; if (v > 0.02) go((t) => { puff(t, 210, 0.09, 0.32 * v, 1.2); puff(t + 0.012, 1500, 0.04, 0.05 * v, 2); }); } },
  step() { go((t) => puff(t, 380 + R() * 160, 0.07, 0.13, 1.4)); },
  person() { const f = WARM[Math.floor(R() * WARM.length)]; go((t) => { tone(t, 'triangle', f, f * 0.998, 1.5, 0.085); tone(t + 0.02, 'sine', f * 2, f * 1.997, 0.8, 0.02); }); }, machine() { go((t) => { tone(t, 'square', 1318, 1318, 0.045, 0.014); tone(t + 0.07, 'square', 1318, 1318, 0.045, 0.014); }); },
  beat() { go((t) => { tone(t, 'sine', 190, 70, 0.16, 0.5, 0); puff(t, 900, 0.03, 0.12); }); }, tap() { go((t) => { tone(t, 'sine', 330, 160, 0.1, 0.3, 0); }); },
  passed() { go((t) => [261.6, 329.6, 392, 523.3].forEach((f, i) => tone(t + i * 0.11, 'triangle', f, f, 1.6, 0.11))); }, failed() { go((t) => { tone(t, 'square', 220, 218, 0.5, 0.05); tone(t, 'square', 233, 231, 0.5, 0.05); }); },
  roll() { go((t) => { for (let i = 0; i < 3; i++) { tone(t + i * 2.2, 'sawtooth', 196, 294, 1, 0.045); tone(t + i * 2.2 + 1, 'sawtooth', 294, 196, 1, 0.045); } }); }, wave() { go((t) => { tone(t, 'triangle', 392, 392, 0.5, 0.09); tone(t + 0.13, 'triangle', 523, 523, 0.8, 0.09); }); },
};
