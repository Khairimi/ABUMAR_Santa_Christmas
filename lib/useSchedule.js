"use client";
import { useEffect, useState } from "react";
import { EVENT_START_MS, LOCKED_GAMES, showNew } from "./schedule";

// Server-timed release schedule for the UI. Fail-closed: until the server answers (or if it can't be reached) locked games stay locked.
// The client only DISPLAYS this; the server enforces it on every create/join/invite/action.
export function useSchedule() {
  const [st, setSt] = useState({ ready: false, offset: 0, serverNow: null, locked: Object.fromEntries(LOCKED_GAMES.map((g) => [g, true])) });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let dead = false, timer;
    const load = async () => {
      try {
        const r = await fetch("/api/rooms?schedule=1", { cache: "no-store" }); const j = await r.json();
        if (dead || !r.ok || !j.ok) return;
        setSt({ ready: true, offset: j.now - Date.now(), serverNow: j.now, locked: j.locked });
      } catch {}
    };
    load();
    timer = setInterval(() => setTick((x) => x + 1), 1000);
    return () => { dead = true; clearInterval(timer); };
  }, []);
  const now = Date.now() + st.offset;
  const msLeft = EVENT_START_MS - now;
  // when the countdown runs out, ask the server again (it alone decides)
  useEffect(() => { if (st.ready && Object.values(st.locked).some(Boolean) && msLeft <= 0 && msLeft > -60000 && tick % 2 === 0) { fetch("/api/rooms?schedule=1", { cache: "no-store" }).then((r) => r.json()).then((j) => j.ok && setSt({ ready: true, offset: j.now - Date.now(), serverNow: j.now, locked: j.locked })).catch(() => {}); } }, [tick, msLeft, st.ready, st.locked]);
  const locked = (g) => (LOCKED_GAMES.includes(g) ? st.locked[g] !== false : false);
  return { ready: st.ready, locked, msLeft: Math.max(0, msLeft), isNew: (g) => showNew(g, locked(g) ? 0 : EVENT_START_MS) };
}
export function fmtLeft(ms) {
  const s = Math.max(0, Math.floor(ms / 1000)), d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
  const p = (n) => String(n).padStart(2, "0");
  return (d > 0 ? d + "d " : "") + p(h) + ":" + p(m) + ":" + p(x);
}
