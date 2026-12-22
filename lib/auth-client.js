"use client";
// Browser side of the optional participant sign-in. The HttpOnly cookie is the only credential: this module never sees or stores a PIN
// beyond the single login request, and a remembered dropdown id is NOT authentication.
import { useSyncExternalStore } from "react";

const PREF = "abumar-mode"; // "ranked" | "practice": a harmless preference, not a credential
const readPref = () => { try { return localStorage.getItem(PREF) === "practice" ? "practice" : "ranked"; } catch { return "ranked"; } };
let state = { ready: false, pid: "", name: "", pref: "ranked" };
const SERVER = { ready: false, pid: "", name: "", pref: "ranked" };
const subs = new Set();
const set = (p) => { state = { ...state, ...p }; subs.forEach((f) => f()); };
let started = false;

export function refreshAuth() {
  return fetch("/api/profile/session", { cache: "no-store" }).then((r) => r.json())
    .then((j) => set({ ready: true, pid: (j && j.pid) || "", name: (j && j.name) || "" }))
    .catch(() => set({ ready: true }));
}
function start() {
  if (started || typeof window === "undefined") return;
  started = true; state = { ...state, pref: readPref() };
  refreshAuth();
  const again = () => { if (document.visibilityState !== "hidden") refreshAuth(); };
  window.addEventListener("focus", again); document.addEventListener("visibilitychange", again);
  window.addEventListener("storage", (e) => { if (e.key === PREF) set({ pref: readPref() }); });
}
export async function loginParticipant(pid, pin) {
  try {
    const r = await fetch("/api/profile/session", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "login", pid, pin }), cache: "no-store" });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return { ok: false, error: j.error || "Log masuk gagal." };
    set({ ready: true, pid: j.pid, name: j.name });
    return { ok: true };
  } catch { return { ok: false, error: "Tiada sambungan internet. Cuba lagi." }; }
}
export async function logoutParticipant() {
  try { await fetch("/api/profile/session", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "logout" }), cache: "no-store" }); } catch {}
  set({ pid: "", name: "" });
}
export const isRankedNow = () => !!state.pid && state.pref !== "practice";
export function setModePref(p) { try { localStorage.setItem(PREF, p); } catch {} set({ pref: p }); }
export const openLogin = (reason) => { if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("abumar-login-open", { detail: { reason: reason || "" } })); };

export function useAuth() {
  const s = useSyncExternalStore((f) => { start(); subs.add(f); return () => subs.delete(f); }, () => state, () => SERVER);
  return { ...s, authed: !!s.pid, ranked: !!s.pid && s.pref !== "practice" };
}
