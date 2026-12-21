"use client";
// Original little sound effects made with the Web Audio API (no audio files, nothing copied).
// Sound is OFF by default; the choice is remembered on this device only.
let ctx = null;
let muted = true;
try { muted = localStorage.getItem("ss26_sound") !== "1"; } catch {}

export const isMuted = () => muted;
export function setMuted(v) {
  muted = !!v;
  try { localStorage.setItem("ss26_sound", muted ? "0" : "1"); } catch {}
}

function tone(freq, start, dur, type = "sine", vol = 0.12) {
  if (!ctx) return;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, ctx.currentTime + start);
  g.gain.exponentialRampToValueAtTime(vol, ctx.currentTime + start + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + start + dur);
  o.connect(g).connect(ctx.destination);
  o.start(ctx.currentTime + start);
  o.stop(ctx.currentTime + start + dur + 0.05);
}

const SFX = {
  catch: () => { tone(880, 0, 0.12, "triangle"); tone(1320, 0.07, 0.14, "triangle"); },
  gold: () => { tone(988, 0, 0.1, "triangle"); tone(1319, 0.07, 0.1, "triangle"); tone(1760, 0.14, 0.2, "triangle"); },
  miss: () => tone(196, 0, 0.18, "sine", 0.07),
  flip: () => tone(520, 0, 0.07, "square", 0.04),
  match: () => { tone(660, 0, 0.12, "triangle"); tone(990, 0.09, 0.18, "triangle"); },
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.13, 0.28, "triangle")),
  over: () => [523, 440, 349].forEach((f, i) => tone(f, i * 0.14, 0.22, "sine")),
};

export function sfx(name) {
  if (muted) return;
  try {
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === "suspended") ctx.resume();
    SFX[name] && SFX[name]();
  } catch {}
}
