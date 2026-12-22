"use client";
import { useEffect, useState } from "react";

// ONE avatar component for every surface. By default it draws initials or a preset (CSS pseudo-content, so it adds no text to the page).
// A photo is requested only when the public projection says it is opted-in AND admin-approved (or `src` is passed for the owner's own preview).
const PRESET = { star: "⭐", gift: "🎁", trophy: "🏆", rocket: "🚀", heart: "❤️", crown: "👑", ball: "⚽", music: "🎵" };
const COLORS = ["#691A2C", "#173F30", "#8A5A12", "#3A4A7A", "#5A2E6B", "#2D6B6B"];
let cache = null, at = 0, inflight = null;
const subs = new Set();
function load() {
  if (inflight || (cache && Date.now() - at < 30000)) return;
  inflight = fetch("/api/avatars", { cache: "no-store" }).then((r) => r.json()).then((j) => { cache = (j && j.avatars) || {}; at = Date.now(); subs.forEach((f) => f()); }).catch(() => {}).finally(() => { inflight = null; });
}
export const resetAvatars = () => { cache = null; at = 0; subs.forEach((f) => f()); load(); };
export function useAvatars() {
  const [, tick] = useState(0);
  useEffect(() => { const f = () => tick((n) => n + 1); subs.add(f); load(); return () => subs.delete(f); }, []);
  return cache || {};
}
export const initialsOf = (n) => (n || "?").split(/\s+/).filter(Boolean).map((x) => x[0]).slice(0, 2).join("").toUpperCase();
const hash = (s) => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };

export default function PlayerAvatar({ pid, name, size = 36, src, preset, ring, only }) {
  const map = useAvatars();
  const a = only ? {} : (pid && map[pid]) || {}; // only: draw exactly what the caller passes (the public Event TV never consults the shared-photo map)
  const pr = preset !== undefined ? preset : a.p;
  const photo = src || (a.v ? `/api/avatar/${pid}?v=${a.v}` : "");
  const [bad, setBad] = useState(false);
  useEffect(() => { setBad(false); }, [photo]);
  const style = { "--s": size + "px", background: COLORS[hash(pid || name) % COLORS.length], ...(ring ? { boxShadow: "0 0 0 3px " + ring } : {}) };
  return (
    <span className="pav" style={style} data-ini={pr && PRESET[pr] ? PRESET[pr] : initialsOf(name)} data-testid="pav" data-kind={photo && !bad ? "photo" : pr && PRESET[pr] ? "preset" : "initials"} aria-hidden="true">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {photo && !bad && <img src={photo} alt="" width={size} height={size} onError={() => setBad(true)} />}
    </span>
  );
}
