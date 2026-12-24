'use strict';
// Music box and small noises, synthesised. The tune is the film's; touching things plays it on, note by note.
const Sound = (() => {
  let c, out, wet, on = true, scratch, hum, humG, at = 0, clock = 0, k = 0;
  try { on = localStorage.getItem('dome-sound') !== 'off'; } catch (e) { }
  const hz = m => 440 * 2 ** ((m - 69) / 12);
  const init = () => {
    if (c || !on) return; const A = window.AudioContext || window.webkitAudioContext; if (!A) return; c = new A(); const comp = c.createDynamicsCompressor(); out = c.createGain(); out.gain.value = .5; out.connect(comp); comp.connect(c.destination);
    const n = c.sampleRate * 2.2, ir = c.createBuffer(2, n, c.sampleRate); for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / c.sampleRate / .5); }
    const cv = c.createConvolver(); cv.buffer = ir; wet = c.createGain(); wet.gain.value = .26; wet.connect(cv); cv.connect(out);
    const nb = c.createBuffer(1, c.sampleRate, c.sampleRate), d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const s = c.createBufferSource(); s.buffer = nb; s.loop = true; const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2300; f.Q.value = .7; scratch = c.createGain(); scratch.gain.value = 0; s.connect(f); f.connect(scratch); scratch.connect(out); s.start();
    hum = c.createOscillator(); hum.type = 'triangle'; humG = c.createGain(); humG.gain.value = 0; hum.connect(humG); humG.connect(out); hum.start();
  };
  const tone = (h, v, dec, t, to = out, type = 'sine') => { const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.value = h; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .002); g.gain.exponentialRampToValueAtTime(1e-4, t + dec); o.connect(g); g.connect(to); if (to === out) g.connect(wet); o.start(t); o.stop(t + dec + .02); };
  const ok = () => on && c && c.state === 'running';
  const box = (m, v = .5, dt = 0) => { if (!ok()) return; const t = c.currentTime + .01 + dt, h = hz(m), d = 2.6 * (72 / m) ** 1.2; tone(h, v * .30, d, t); tone(h * 2, v * .07, d * .6, t); tone(h * 5.42, v * .05, .4, t); if (h * 8.9 < 16000) tone(h * 8.9, v * .02, .18, t); };
  const bass = (m, v = .4) => { if (!ok()) return; const t = c.currentTime + .01; tone(hz(m), v * .5, 1.3, t); tone(hz(m + 12), v * .16, .7, t); };
  const wood = (h = 820, v = .4) => { if (!ok()) return; const t = c.currentTime + .003; tone(h, v * .5, .07, t); tone(h * 2.71, v * .22, .035, t); };
  const thump = (h = 95, v = .5) => { if (!ok()) return; const t = c.currentTime + .003, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(h * 1.9, t); o.frequency.exponentialRampToValueAtTime(h, t + .06); g.gain.setValueAtTime(v * .7, t); g.gain.exponentialRampToValueAtTime(1e-4, t + .28); o.connect(g); g.connect(out); o.start(t); o.stop(t + .3); };
  const TUNE = [[53, [84, 81, 77]], [50, [86, 84, 81]], [52, [79, 72]], [53, [77, 81, 84]], [52, [79, 76]], [50, [77, 81, 86]], [45, [84, 81]], [46, [82, 81, 79]], [48, [79, 76, 72]], [46, [86, 82]], [48, [88, 84]], [45, [88, 86, 84]], [50, [81, 86]], [43, [82, 81, 79]], [48, [84, 79, 76]], [53, [89, 81, 77]], [52, [79, 84]], [50, [86, 84, 81]], [46, [82, 86, 89]], [46, [89, 86, 82]], [48, [84, 86, 88]], [53, [89]]];
  const notes = TUNE.flatMap(([b, l]) => l.map((m, i) => [m, i ? 0 : b]));
  const LOOP = [[53, [60, 65, 69], { 0: 89, 3: 81, 4: 77 }], [52, [60, 64, 67], { 0: 79, 4: 84 }], [50, [62, 65, 69], { 0: 86, 3: 84, 4: 81 }], [46, [58, 62, 65], { 0: 82, 2: 86, 4: 89 }], [46, [58, 62, 65], { 0: 89, 2: 86, 4: 82 }], [48, [60, 64, 67], { 0: 84, 3: 86, 4: 88 }], [53, [60, 65, 69], { 0: 89 }], [53, [60, 65, 69], { 0: 84, 2: 81, 4: 77 }]];
  return {
    box, bass, wood, thump, get on() { return on; },
    wake() { init(); if (c && c.state === 'suspended') c.resume(); },
    set(v) { on = v; try { localStorage.setItem('dome-sound', v ? 'on' : 'off'); } catch (e) { } if (v) this.wake(); else if (c) { scratch.gain.value = 0; humG.gain.value = 0; c.suspend(); } },
    /** next note of the tune */
    next(v = .5) { const [m, b] = notes[at++ % notes.length]; box(m, v); if (b) bass(b, v * .55); },
    rewind() { at = 0; }, chime() { [77, 81, 84, 89, 93].forEach((m, i) => box(m, .42, i * .07)); },
    rub(v) { if (ok()) scratch.gain.setTargetAtTime(v * .09, c.currentTime, .04); }, motor(w) { if (!ok()) return; humG.gain.setTargetAtTime(Math.min(1, Math.abs(w) / 5) * .035, c.currentTime, .08); hum.frequency.setTargetAtTime(40 + Math.abs(w) * 20, c.currentTime, .05); },
    /** plays the closing waltz while called every frame */
    loop(dt) { clock += dt; if (clock < 5 / 18) return; clock %= 5 / 18; const [b, ch, mel] = LOOP[Math.floor(k / 6) % 8], i = k % 6; k++; if (!i) bass(b, .30); box([ch[0], ch[1], ch[2], ch[0] + 12, ch[2], ch[1]][i], .13); if (mel[i]) box(mel[i], .46); },
  };
})();
document.addEventListener('visibilitychange', () => { if (document.hidden) { Sound.rub(0); Sound.motor(0); } });
