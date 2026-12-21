// Original instrumental arrangement of "Jingle Bells" (J. Pierpont, 1857: public domain melody).
// The arrangement itself (music-box lead, oom-pah bass, chord stabs, sleigh bells, sparkle) is
// synthesised from scratch with the Web Audio API. No recordings, samples or files are used.

export const BPM = 126;
export const EIGHTH = 60 / BPM / 2; // seconds per eighth note
export const STEPS_PER_PASS = 64; // 8 bars x 8 eighths
export const PASSES = 2;
export const LOOP_STEPS = STEPS_PER_PASS * PASSES;

export const midiToHz = (n) => 440 * Math.pow(2, (n - 69) / 12);

// Chorus melody, one array per bar: [MIDI note, length in eighth notes]
const BARS = [
  [[64, 2], [64, 2], [64, 4]], // Jin-gle bells,
  [[64, 2], [64, 2], [64, 4]], // jin-gle bells,
  [[64, 2], [67, 2], [60, 3], [62, 1]], // jin-gle all the
  [[64, 8]], // way
  [[65, 2], [65, 2], [65, 3], [65, 1]], // oh what fun it
  [[65, 2], [64, 2], [64, 2], [64, 1], [64, 1]], // is to ride in a
  [[64, 2], [62, 2], [62, 2], [64, 2]], // one-horse o-pen
  [[62, 4], [67, 4]], // sleigh
];

// Which note starts on which step of a pass (and for how long)
export const MELODY = (() => {
  const m = [];
  let step = 0;
  for (const bar of BARS) for (const [note, dur] of bar) { m.push({ step, note, dur }); step += dur; }
  return m;
})();
const MELODY_AT = new Map(MELODY.map((n) => [n.step, n]));

// Bar chords: C C C C F C G G. Triad (MIDI) and bass root (MIDI)
const CHORD = { C: [48, 52, 55], F: [53, 57, 60], G: [55, 59, 62] };
const ROOT = { C: 36, F: 41, G: 43 };
const BAR_CHORD = ["C", "C", "C", "C", "F", "C", "G", "G"];

// Everything that happens on one eighth-note step of the loop
export function eventsAt(step) {
  const s = ((step % LOOP_STEPS) + LOOP_STEPS) % LOOP_STEPS;
  const pass = Math.floor(s / STEPS_PER_PASS);
  const p = s % STEPS_PER_PASS;
  const bar = Math.floor(p / 8);
  const inBar = p % 8;
  const chord = BAR_CHORD[bar];
  const ev = { pass, bar, melody: null, bass: null, stab: null, bell: { accent: inBar % 2 === 0 ? 1 : 0.45 }, sparkle: null };
  const mel = MELODY_AT.get(p);
  if (mel) ev.melody = { note: mel.note, dur: mel.dur };
  if (inBar === 0 || inBar === 4) ev.bass = ROOT[chord] + (inBar === 4 ? 7 : 0); // root, then fifth
  if (pass === 1 && (inBar === 2 || inBar === 6)) ev.stab = CHORD[chord];
  if (pass === 1 && mel && mel.dur >= 3) ev.sparkle = mel.note + 12; // a quiet octave-up bell on long notes
  return ev;
}

const noiseCache = new WeakMap();
function noiseBuffer(ctx) {
  let b = noiseCache.get(ctx);
  if (!b) {
    b = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.4), ctx.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    noiseCache.set(ctx, b);
  }
  return b;
}

function env(g, t, peak, attack, decay) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
}

// A plucked "music box" tone: sine plus a soft octave overtone, quick decay
export function musicBox(ctx, out, hz, t, decay = 0.8, vol = 0.5) {
  const g = ctx.createGain();
  env(g, t, vol, 0.006, decay);
  g.connect(out);
  const o1 = ctx.createOscillator(); o1.type = "sine"; o1.frequency.setValueAtTime(hz, t);
  const o2 = ctx.createOscillator(); o2.type = "sine"; o2.frequency.setValueAtTime(hz * 2, t);
  const g2 = ctx.createGain(); g2.gain.value = 0.28;
  o1.connect(g); o2.connect(g2); g2.connect(g);
  o1.start(t); o2.start(t); o1.stop(t + decay + 0.05); o2.stop(t + decay + 0.05);
}

export function softTone(ctx, out, hz, t, dur, vol, type = "triangle") {
  const g = ctx.createGain();
  env(g, t, vol, 0.012, dur);
  g.connect(out);
  const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(hz, t);
  o.connect(g); o.start(t); o.stop(t + dur + 0.05);
}

// Sleigh bells: a short burst of filtered noise plus two bright, slightly inharmonic partials
export function sleighBell(ctx, out, t, strength = 1) {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(ctx);
  const hp = ctx.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 4800;
  const bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 7600; bp.Q.value = 0.9;
  const g = ctx.createGain();
  env(g, t, 0.22 * strength, 0.003, 0.07 + 0.05 * strength);
  src.connect(hp); hp.connect(bp); bp.connect(g); g.connect(out);
  src.start(t, Math.random() * 0.2, 0.25);
  if (strength > 0.8) {
    softTone(ctx, out, 3520, t, 0.16, 0.05, "sine");
    softTone(ctx, out, 4698, t, 0.12, 0.035, "sine");
  }
}

// Schedule everything for one eighth-note step at audio time t
export function playStep(ctx, out, step, t) {
  const e = eventsAt(step);
  const lead = e.pass === 0 ? 0.5 : 0.42;
  if (e.melody) musicBox(ctx, out, midiToHz(e.melody.note), t, Math.min(0.5 + e.melody.dur * EIGHTH * 0.5, 1.3), lead);
  if (e.bass) softTone(ctx, out, midiToHz(e.bass), t, 0.42, e.pass === 0 ? 0.3 : 0.38);
  if (e.stab) for (const n of e.stab) softTone(ctx, out, midiToHz(n), t, 0.22, 0.09);
  if (e.sparkle) musicBox(ctx, out, midiToHz(e.sparkle), t + 0.02, 0.6, 0.12);
  sleighBell(ctx, out, t, e.bell.accent);
}
