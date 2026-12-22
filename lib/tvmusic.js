"use client";
// Event TV background music: an ORIGINAL synthesised arrangement (Web Audio oscillators + noise) of the public-domain "Jingle Bells" tune
// (J. Pierpont, 1857). No recording, sample or audio file is used. It only ever starts from a real click (Play Music), loops quietly,
// ducks for a winner cue, pauses while the tab is hidden and stops on exit. Independent of the app's own sound switch.
const EIGHTH = 60 / 138 / 2; // seconds per eighth note
// Melody per bar, [MIDI note, length in eighths]. Bars 1-8 end on the dominant, bars 9-16 resolve to the tonic.
const A = [[64, 2], [64, 2], [64, 4]], B = [[64, 2], [67, 2], [60, 3], [62, 1]], C8 = [[64, 8]];
const F1 = [[65, 2], [65, 2], [65, 3], [65, 1]], F2 = [[65, 2], [64, 2], [64, 2], [64, 1], [64, 1]];
const BARS = [A, A, B, C8, F1, F2, [[64, 2], [62, 2], [62, 2], [64, 2]], [[62, 4], [67, 4]],
  A, A, B, C8, F1, F2, [[67, 2], [67, 2], [65, 2], [62, 2]], [[60, 8]]];
const CH = { C: [48, 52, 55], F: [53, 57, 60], G: [55, 59, 62] }, ROOT = { C: 36, F: 41, G: 43 };
const BAR_CH = ["C", "C", "C", "C", "F", "C", "G", "G", "C", "C", "C", "C", "F", "C", "G", "C"];
const hz = (n) => 440 * Math.pow(2, (n - 69) / 12);
const NOTES = []; { let s = 0; BARS.forEach((bar) => bar.forEach(([n, d]) => { NOTES.push({ step: s, note: n, dur: d }); s += d; })); }
const AT = new Map(NOTES.map((n) => [n.step, n]));
export const LOOP = BARS.length * 8;

export function createTvMusic() {
  let ctx = null, bus = null, duckG = null, timer = null, step = 0, nextT = 0, vol = 0.25, muted = false, on = false, noise = null;
  const listeners = new Set();
  const emit = () => listeners.forEach((l) => l({ playing: on, muted, vol }));
  const level = () => (muted ? 0 : vol * 0.32);
  function ensure() {
    if (ctx) return true;
    const AC = typeof window !== "undefined" && (window.AudioContext || window.webkitAudioContext);
    if (!AC) return false;
    try {
      ctx = new AC(); bus = ctx.createGain(); duckG = ctx.createGain(); bus.gain.value = 0; duckG.gain.value = 1;
      const comp = ctx.createDynamicsCompressor(); bus.connect(duckG); duckG.connect(comp); comp.connect(ctx.destination);
      noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.25), ctx.sampleRate);
      const ch = noise.getChannelData(0); for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1;
      return true;
    } catch { ctx = null; return false; }
  }
  const bell = (t, f, dur, g) => { // music-box / sleigh-bell style: sine + soft octave partial, fast attack, exponential decay
    [[1, 1], [2, 0.28]].forEach(([m, a]) => {
      const o = ctx.createOscillator(), e = ctx.createGain(); o.type = "sine"; o.frequency.value = f * m;
      e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(g * a, t + 0.012); e.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(e); e.connect(bus); o.start(t); o.stop(t + dur + 0.05);
    });
  };
  const bass = (t, f, dur) => { const o = ctx.createOscillator(), e = ctx.createGain(); o.type = "triangle"; o.frequency.value = f; e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(0.32, t + 0.02); e.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(e); e.connect(bus); o.start(t); o.stop(t + dur + 0.05); };
  const shake = (t, g) => { const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), e = ctx.createGain(); s.buffer = noise; f.type = "highpass"; f.frequency.value = 6500; e.gain.setValueAtTime(g, t); e.gain.exponentialRampToValueAtTime(0.0001, t + 0.09); s.connect(f); f.connect(e); e.connect(bus); s.start(t); s.stop(t + 0.12); };
  function playStep(s, t) {
    const p = ((s % LOOP) + LOOP) % LOOP, bar = Math.floor(p / 8), inBar = p % 8, n = AT.get(p), c = BAR_CH[bar];
    if (n) bell(t, hz(n.note + 12), Math.min(1.6, n.dur * EIGHTH * 1.6), 0.5);
    if (inBar === 0 || inBar === 4) bass(t, hz(ROOT[c] + (inBar === 4 ? 7 : 0)), EIGHTH * 3.6);
    if (inBar === 2 || inBar === 6) CH[c].forEach((m) => bell(t, hz(m + 12), EIGHTH * 1.8, 0.1));
    shake(t, inBar % 2 === 0 ? 0.12 : 0.06); // sleigh-bell shake on every beat
  }
  function schedule() { while (nextT < ctx.currentTime + 0.35) { playStep(step, nextT); step++; nextT += EIGHTH; } }
  function run() {
    if (!ctx || timer) return;
    nextT = ctx.currentTime + 0.1; bus.gain.cancelScheduledValues(ctx.currentTime); bus.gain.setTargetAtTime(level(), ctx.currentTime, 0.5);
    timer = setInterval(schedule, 100); schedule(); on = true; emit();
  }
  const halt = () => { if (timer) { clearInterval(timer); timer = null; } if (ctx && bus) { bus.gain.cancelScheduledValues(ctx.currentTime); bus.gain.setTargetAtTime(0, ctx.currentTime, 0.08); } on = false; emit(); };
  return {
    subscribe(l) { listeners.add(l); return () => listeners.delete(l); },
    start() { if (!ensure()) return false; const go = () => run(); if (ctx.state === "running") go(); else ctx.resume().then(go).catch(() => {}); return true; }, // call from a real click
    stop: halt,
    pause() { halt(); try { ctx && ctx.state === "running" && ctx.suspend(); } catch {} },
    resume() { try { ctx && ctx.resume().then(run).catch(() => {}); } catch {} },
    setVolume(v) { vol = Math.max(0, Math.min(1, v)); if (bus && ctx) bus.gain.setTargetAtTime(level(), ctx.currentTime, 0.1); emit(); },
    setMuted(m) { muted = !!m; if (bus && ctx) bus.gain.setTargetAtTime(level(), ctx.currentTime, 0.1); emit(); },
    // short rising chime for a new winner; the music is ducked underneath and restored afterwards (needs the page's sound to be on already)
    cue() {
      if (!ctx || ctx.state !== "running" || muted) return false;
      const t = ctx.currentTime + 0.02; duckG.gain.cancelScheduledValues(t); duckG.gain.setTargetAtTime(0.3, t, 0.05); duckG.gain.setTargetAtTime(1, t + 2.4, 0.4);
      [72, 76, 79, 84].forEach((m, i) => bell(t + i * 0.13, hz(m), 0.9, 0.6 * Math.max(0.2, vol * 0.8 + 0.3)));
      return true;
    },
    get state() { return { playing: on, muted, vol }; },
  };
}
