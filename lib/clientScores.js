"use client";
// Game scores only. These are NOT Secret Santa results: nothing here is secret, so it is fine on this device.
const PB = "ss26_pb"; // { nick, catcher, memory }
const LB = "ss26_localboard"; // device-only board used when the shared one is unavailable

const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };

export const getNick = () => read(PB, {}).nick || "";
export function setNick(nick) { const p = read(PB, {}); p.nick = nick; write(PB, p); }
export const getDeviceBest = (game) => read(PB, {})[game] || 0;

// Remembers the best score on this device and keeps a small device-only board.
export function saveDevice(game, nick, score) {
  const p = read(PB, {});
  if (score > (p[game] || 0)) p[game] = score;
  if (nick) p.nick = nick;
  write(PB, p);
  const lb = read(LB, { catcher: [], memory: [] });
  if (nick) {
    const list = lb[game] || [];
    const mine = list.find((e) => e.nick.toLowerCase() === nick.toLowerCase());
    if (!mine) list.push({ nick, score, at: Date.now() });
    else if (score > mine.score) { mine.score = score; mine.at = Date.now(); }
    lb[game] = list.sort((a, b) => b.score - a.score).slice(0, 20);
    write(LB, lb);
  }
}
export const getDeviceBoard = (game) => (read(LB, { catcher: [], memory: [] })[game] || []).map((e, i) => ({ ...e, rank: i + 1 }));

// Returns { ok, shared, ... }. shared=false means the shared leaderboard could not be reached.
export async function submitScore(payload) {
  try {
    const r = await fetch("/api/scores", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload), cache: "no-store" });
    const j = await r.json().catch(() => ({}));
    if (r.ok) return { ok: true, shared: true, ...j };
    if (r.status >= 500) return { ok: false, shared: false, error: "Papan markah dikongsi tidak tersedia buat masa ini." };
    return { ok: false, shared: true, error: j.error || "Skor tidak dapat dihantar." };
  } catch {
    return { ok: false, shared: false, error: "Tiada sambungan internet." };
  }
}

export async function fetchBoard(game, nick) {
  try {
    const r = await fetch(`/api/scores?game=${game}${nick ? "&nick=" + encodeURIComponent(nick) : ""}`, { cache: "no-store" });
    const j = await r.json();
    if (!r.ok) throw new Error();
    return { shared: true, ...j };
  } catch {
    return { shared: false, top: [], me: null };
  }
}
