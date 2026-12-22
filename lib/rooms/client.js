"use client";
// Browser helpers for rooms. The room token only lets this browser act as ONE player in ONE room; it is kept in
// localStorage so a refresh or a phone that went to sleep can reconnect. It never contains any Secret Santa data.
const KEY = "ssgame-room-session";
const NAME = "ssgame-player-name";
export const loadSession = () => { try { const s = JSON.parse(localStorage.getItem(KEY) || "null"); return s && s.code && s.token ? s : null; } catch { return null; } };
export const saveSession = (s) => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch {} };
export const clearSession = () => { try { localStorage.removeItem(KEY); } catch {} };
export const loadName = () => { try { return localStorage.getItem(NAME) || ""; } catch { return ""; } };
export const saveName = (n) => { try { localStorage.setItem(NAME, n); } catch {} };

export async function post(path, body, token) {
  try {
    const r = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}) }, body: JSON.stringify(body), cache: "no-store" });
    const j = await r.json().catch(() => ({}));
    return { ok: r.ok, status: r.status, ...j };
  } catch {
    return { ok: false, status: 0, error: "Tiada sambungan internet. Cuba lagi." };
  }
}
