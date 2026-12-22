"use client";
import { isRankedNow } from "./auth-client";
// Game scores only. These are NOT Gift Exchange results: nothing here is secret, so it is fine on this device.
// Players are identified by participant id (picked from the roster), never by typed text.
const PB = "ss26_pb"; // { catcher, memory } best score per game on this device
const LB = "ss26_localboard"; // device-only board used when the shared one is unavailable

const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };

export const getDeviceBest = (game) => read(PB, {})[game] || 0;

// Remembers the best score on this device and keeps a small device-only board (keyed by participant id).
export function saveDevice(game, pid, name, score) {
  const p = read(PB, {});
  if (score > (p[game] || 0)) p[game] = score;
  write(PB, p);
  if (!pid) return;
  const lb = read(LB, { catcher: [], memory: [] });
  const list = (lb[game] || []).filter((e) => e.pid);
  const mine = list.find((e) => e.pid === pid);
  if (!mine) list.push({ pid, nick: name, score, at: Date.now() });
  else if (score > mine.score) { mine.score = score; mine.at = Date.now(); }
  lb[game] = list.sort((a, b) => b.score - a.score).slice(0, 30);
  write(LB, lb);
}
export const getDeviceBoard = (game) => ((read(LB, { catcher: [], memory: [] })[game] || []).filter((e) => e.pid)).map((e, i) => ({ ...e, rank: i + 1 }));

// The server stamps a run (game + season + ranked/practice) when play STARTS; the score is later bound to it.
const runs = {};
export function beginRun(game) {
  runs[game] = fetch("/api/scores", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "start", game, practice: !isRankedNow() }), cache: "no-store" })
    .then((r) => r.json()).then((j) => (j && j.run ? { run: j.run, ranked: !!j.ranked } : null)).catch(() => null);
  return runs[game];
}
export const currentRun = async (game) => { const r = runs[game] ? await runs[game] : null; return r ? r.run : null; };
export const currentRunInfo = async (game) => (runs[game] ? await runs[game] : null);

// Returns { ok, shared, ... }. shared=false means the shared leaderboard could not be reached.
export async function submitScore(payload) {
  try {
    const r = await fetch("/api/scores", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload), cache: "no-store" });
    const j = await r.json().catch(() => ({}));
    if (r.ok) return { ok: true, shared: true, ...j };
    if (r.status >= 500) return { ok: false, shared: false, error: "Papan markah dikongsi tidak tersedia buat masa ini." };
    return { ok: false, shared: true, needLogin: !!j.needLogin, error: j.error || "Skor tidak dapat dihantar." };
  } catch {
    return { ok: false, shared: false, error: "Tiada sambungan internet." };
  }
}

export async function fetchBoard(game, pid, season) {
  try {
    const r = await fetch(`/api/scores?game=${game}${pid ? "&pid=" + encodeURIComponent(pid) : ""}${season ? "&season=" + season : ""}`, { cache: "no-store" });
    const j = await r.json();
    if (!r.ok) throw new Error();
    return { shared: true, ...j };
  } catch {
    return { shared: false, top: [], me: null, legacy: [], recent: [] };
  }
}
