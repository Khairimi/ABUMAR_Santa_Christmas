"use client";
import { useEffect, useState } from "react";
import { parts, formatKL } from "../lib/countdown";
import { t, getLang } from "../lib/i18n";
import { useLang } from "./LangProvider";

// Counts down to the gift exchange date the admin configured (Malaysia time).
// No date configured -> a plain note, never an invented countdown.
export default function Countdown() {
  useLang(); // re-render (without remounting) when the language changes
  const [ev, setEv] = useState(undefined); // undefined = loading, null = none, {at, target, offset}
  const [now, setNow] = useState(0);

  useEffect(() => {
    let dead = false;
    (async () => {
      try {
        const r = await fetch("/api/event", { cache: "no-store" });
        const j = await r.json();
        if (dead) return;
        if (!r.ok) return setEv(false);
        if (!j.at) return setEv(null);
        const target = Date.parse(j.at);
        if (Number.isNaN(target)) return setEv(null);
        // use the SERVER clock so a wrong phone clock cannot show a wrong countdown
        const offset = j.now - Date.now();
        setEv({ at: j.at, target, offset });
        setNow(Date.now() + offset);
      } catch {
        if (!dead) setEv(false);
      }
    })();
    return () => { dead = true; };
  }, []);

  useEffect(() => {
    if (!ev) return;
    const t = setInterval(() => setNow(Date.now() + ev.offset), 1000);
    return () => clearInterval(t);
  }, [ev]);

  if (ev === undefined || ev === false) return null; // loading or unavailable: show nothing rather than guess
  if (ev === null) {
    return (
      <section className="card cd" aria-label={t("Hari pertukaran hadiah")}>
        <h2>{t("🎅 Hari Pertukaran Hadiah")}</h2>
        <p className="cd-note">{t("Tarikh pertukaran hadiah akan diumumkan oleh pentadbir.")}</p>
      </section>
    );
  }
  const p = parts(ev.target, now);
  const tiles = [[t("Hari"), p.days], [t("Jam"), p.hours], [t("Minit"), p.minutes], [t("Saat"), p.seconds]];
  return (
    <section className="card cd" aria-label={t("Kiraan detik pertukaran hadiah")}>
      <h2>{t("🎅 Hari Pertukaran Hadiah")}</h2>
      {p.done ? (
        <p className="cd-done" role="status">{t("Hari pertukaran hadiah telah tiba! 🎁🎄")}</p>
      ) : (
        <div className="cd-tiles" role="timer" aria-label={t("Baki {d} hari {h} jam {m} minit", { d: p.days, h: p.hours, m: p.minutes })} data-testid="countdown">
          {tiles.map(([label, v]) => (
            <div className="cd-tile" key={label}>
              <b data-unit={label}>{String(v).padStart(2, "0")}</b>
              <span>{label}</span>
            </div>
          ))}
        </div>
      )}
      <p className="cd-note">{formatKL(ev.target, getLang())} {t("(Waktu Malaysia)")}</p>
    </section>
  );
}
