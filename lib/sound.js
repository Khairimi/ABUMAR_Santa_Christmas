"use client";
// One audio engine for the whole app: background music + game sound effects, one master switch.
// Everything is synthesised with the Web Audio API (see music.js). No audio files, no recordings.
//
// Rules:
//  - Browsers only allow sound after a tap, so music starts on the user's first tap/key press
//    (unless they turned sound off). The choice is remembered on this device ("ss26_audio").
//  - The state lives in this module, which the root layout keeps loaded, so music carries on
//    while moving between pages. It pauses when the tab is hidden and resumes when it returns.
//  - Music is kept quiet; effects are a little louder so they stay audible over it.
import { useSyncExternalStore } from "react";
import { EIGHTH, LOOP_STEPS, playStep, musicBox, softTone, shakerChime, midiToHz } from "./music";

const KEY = "ss26_audio"; // "off" = user muted everything; anything else = on
export const MUSIC_VOLUME = 0.1;
export const SFX_VOLUME = 0.32;

let wantOn = true;
try { wantOn = localStorage.getItem(KEY) !== "off"; } catch {}

let ctx = null, musicBus = null, sfxBus = null, keepAlive = null;
let timer = null, step = 0, nextT = 0;
let state = { on: wantOn, playing: false };
const listeners = new Set();
const emit = () => { state = { on: wantOn, playing: !!timer }; listeners.forEach((l) => l()); };
const subscribe = (l) => { listeners.add(l); return () => listeners.delete(l); };
const SERVER_STATE = { on: true, playing: false };

export function useAudio() {
  const s = useSyncExternalStore(subscribe, () => state, () => SERVER_STATE);
  return { ...s, toggle: toggleAudio };
}

export const isMuted = () => !wantOn;
export function pauseAppMusic() { try { stopMusic(); keepAlive && keepAlive.pause(); } catch {} } // the Event TV takes over sound on its own page

function silentWavUrl() {
  // 1 second of silence. Playing it in an <audio> element makes iPhones treat the page as
  // "media playback", so Web Audio is not silenced by the ring/silent switch.
  const n = 8000, buf = new ArrayBuffer(44 + n), v = new DataView(buf);
  const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, "RIFF"); v.setUint32(4, 36 + n, true); w(8, "WAVEfmt "); v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 8000, true); v.setUint32(28, 8000, true);
  v.setUint16(32, 1, true); v.setUint16(34, 8, true); w(36, "data"); v.setUint32(40, n, true);
  new Uint8Array(buf, 44).fill(128);
  return URL.createObjectURL(new Blob([buf], { type: "audio/wav" }));
}

function ensureCtx() {
  if (ctx) return true;
  const AC = typeof window !== "undefined" && (window.AudioContext || window.webkitAudioContext);
  if (!AC) return false;
  try {
    ctx = new AC();
    musicBus = ctx.createGain(); musicBus.gain.value = 0;
    sfxBus = ctx.createGain(); sfxBus.gain.value = SFX_VOLUME;
    const comp = ctx.createDynamicsCompressor(); // keeps peaks gentle when bells and effects overlap
    musicBus.connect(comp); sfxBus.connect(comp); comp.connect(ctx.destination);
    ctx.onstatechange = () => { if (ctx.state === "running" && wantOn && document.visibilityState === "visible") startMusic(); };
    try { if (navigator.audioSession) navigator.audioSession.type = "playback"; } catch {}
    return true;
  } catch { ctx = null; return false; }
}

function schedule() {
  if (!ctx) return;
  while (nextT < ctx.currentTime + 0.6) {
    playStep(ctx, musicBus, step, nextT);
    step = (step + 1) % LOOP_STEPS;
    nextT += EIGHTH;
  }
}

function startMusic() {
  if (!wantOn || !ctx || ctx.state !== "running" || timer) return;
  nextT = ctx.currentTime + 0.12;
  musicBus.gain.cancelScheduledValues(ctx.currentTime);
  musicBus.gain.setTargetAtTime(MUSIC_VOLUME, ctx.currentTime, 0.4); // gentle fade-in
  timer = setInterval(schedule, 120);
  schedule();
  emit();
}

function stopMusic() {
  if (timer) { clearInterval(timer); timer = null; }
  if (ctx && musicBus) { musicBus.gain.cancelScheduledValues(ctx.currentTime); musicBus.gain.setTargetAtTime(0, ctx.currentTime, 0.05); }
  emit();
}

// Called from a real tap / key press (needed by iPhone and Android browsers)
export function unlockAudio() {
  if (!wantOn) return;
  if (!ensureCtx()) return;
  try {
    if (!keepAlive && typeof Audio !== "undefined") {
      keepAlive = new Audio(silentWavUrl());
      keepAlive.loop = true; keepAlive.volume = 0.01; keepAlive.setAttribute("playsinline", "");
    }
    if (keepAlive && keepAlive.paused) keepAlive.play().catch(() => {});
  } catch {}
  const go = () => startMusic();
  if (ctx.state === "running") go();
  else ctx.resume().then(go).catch(() => {});
}

export function setAudioOn(on) {
  wantOn = !!on;
  try { localStorage.setItem(KEY, wantOn ? "on" : "off"); } catch {}
  if (wantOn) { unlockAudio(); setTimeout(() => sfx("ding"), 60); }
  else { stopMusic(); try { keepAlive && keepAlive.pause(); } catch {} }
  emit();
}
export const setMuted = (m) => setAudioOn(!m);
export function toggleAudio() { setAudioOn(!wantOn); }

// One-time wiring: first tap starts the music; tab hidden pauses, tab visible resumes
let wired = false;
export function initAudio() {
  if (wired || typeof document === "undefined") return () => {};
  wired = true;
  const gesture = () => { if (wantOn && !timer && !document.body.classList.contains("tvmode")) unlockAudio(); }; // the Event TV has its own explicit Play Music control
  const events = ["pointerup", "touchend", "click", "keydown"];
  events.forEach((e) => document.addEventListener(e, gesture, { capture: true, passive: true }));
  const vis = () => {
    if (document.visibilityState === "hidden") {
      stopMusic();
      try { keepAlive && keepAlive.pause(); } catch {}
      try { ctx && ctx.state === "running" && ctx.suspend(); } catch {}
    } else if (wantOn && ctx) {
      ctx.resume().then(() => { try { keepAlive && keepAlive.play().catch(() => {}); } catch {} startMusic(); }).catch(() => {});
    }
  };
  document.addEventListener("visibilitychange", vis);
  window.addEventListener("pagehide", stopMusic);
  return () => {
    wired = false;
    events.forEach((e) => document.removeEventListener(e, gesture, { capture: true }));
    document.removeEventListener("visibilitychange", vis);
    window.removeEventListener("pagehide", stopMusic);
  };
}

// ---- Game sound effects (original, short; separate from the music) ----
const N = (m) => midiToHz(m);
const SFX = {
  ding: (t) => { musicBox(ctx, sfxBus, N(84), t, 0.35, 0.45); },
  // collecting a gift: a bright two-note "plink"
  catch: (t) => { musicBox(ctx, sfxBus, N(79), t, 0.25, 0.5); musicBox(ctx, sfxBus, N(86), t + 0.07, 0.3, 0.5); },
  // collecting a golden gift: rising sparkle arpeggio with a little bell shake
  gold: (t) => { [79, 83, 86, 91].forEach((m, i) => musicBox(ctx, sfxBus, N(m), t + i * 0.06, 0.35, 0.5)); shakerChime(ctx, sfxBus, t + 0.18, 1); },
  // missed gift: soft low thud, never harsh
  miss: (t) => { softTone(ctx, sfxBus, N(48), t, 0.18, 0.25, "sine"); },
  // flipping a memory card: tiny tick
  flip: (t) => { softTone(ctx, sfxBus, N(72), t, 0.06, 0.18, "triangle"); },
  // matching a pair: cheerful ding-ding
  match: (t) => { musicBox(ctx, sfxBus, N(81), t, 0.3, 0.5); musicBox(ctx, sfxBus, N(88), t + 0.11, 0.45, 0.5); shakerChime(ctx, sfxBus, t + 0.11, 0.8); },
  // winning: short fanfare with bells
  win: (t) => {
    [72, 76, 79, 84].forEach((m, i) => { musicBox(ctx, sfxBus, N(m), t + i * 0.12, 0.5, 0.5); softTone(ctx, sfxBus, N(m - 12), t + i * 0.12, 0.3, 0.2); });
    [84, 88, 91, 96].forEach((m, i) => musicBox(ctx, sfxBus, N(m), t + 0.5 + i * 0.09, 0.7, 0.4));
    for (let i = 0; i < 5; i++) shakerChime(ctx, sfxBus, t + 0.45 + i * 0.1, 0.9);
  },
  // Mystery Giver gift opening: chime shake, rising music-box sparkle, then a warm fanfare
  santa: (t) => {
    for (let i = 0; i < 7; i++) shakerChime(ctx, sfxBus, t + i * 0.07, 0.9);
    [72, 76, 79, 84, 88, 91].forEach((m, i) => musicBox(ctx, sfxBus, N(m), t + 0.45 + i * 0.1, 0.6, 0.5));
    [60, 64, 67].forEach((m) => softTone(ctx, sfxBus, N(m), t + 1.1, 0.9, 0.22, "triangle"));
    [96, 91, 96].forEach((m, i) => musicBox(ctx, sfxBus, N(m), t + 1.15 + i * 0.14, 0.7, 0.4));
    for (let i = 0; i < 4; i++) shakerChime(ctx, sfxBus, t + 1.2 + i * 0.12, 0.8);
  },
  // start-countdown beat and GO chime (original, short)
  beep: (t) => { softTone(ctx, sfxBus, N(72), t, 0.16, 0.3, "triangle"); },
  go: (t) => { [79, 84, 88].forEach((m, i) => musicBox(ctx, sfxBus, N(m), t + i * 0.07, 0.5, 0.5)); shakerChime(ctx, sfxBus, t + 0.1, 0.9); },
  // tapping the mystery gift: a short rattle
  shake: (t) => { for (let i = 0; i < 4; i++) shakerChime(ctx, sfxBus, t + i * 0.06, 0.7); },
  // round finished: gentle falling notes
  over: (t) => { [79, 76, 72].forEach((m, i) => musicBox(ctx, sfxBus, N(m), t + i * 0.16, 0.45, 0.4)); },
};

export function sfx(name) {
  if (!wantOn || !SFX[name]) return;
  try {
    if (!ensureCtx()) return;
    if (ctx.state !== "running") { ctx.resume(); return; }
    SFX[name](ctx.currentTime + 0.01);
  } catch {}
}
