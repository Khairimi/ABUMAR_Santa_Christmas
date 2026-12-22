"use client";
import { useEffect, useState } from "react";
import PlayerAvatar from "../../components/PlayerAvatar";
import { fmtLeft } from "../../lib/useSchedule";
import { t, getLang } from "../../lib/i18n";
import { useLang } from "../../components/LangProvider";

// Event TV: read-only big-screen view of SAFE aggregates (countdowns, lock status, top table, latest winners). No login, no controls,
// no room codes, questions, birthdays or gift information. Polls every 15 s, and not at all while the tab is hidden.
const MEDAL = ["🥇", "🥈", "🥉"];
export default function EventTV() {
  useLang();
  const [d, setD] = useState(null), [err, setErr] = useState(false), [, tick] = useState(0);
  useEffect(() => {
    let dead = false, timer;
    const load = async () => {
      if (document.hidden) return;
      try { const r = await fetch("/api/event-tv", { cache: "no-store" }); const j = await r.json(); if (!dead && r.ok && j.ok) { setD({ ...j, off: j.now - Date.now() }); setErr(false); } else if (!dead) setErr(true); } catch { if (!dead) setErr(true); }
    };
    load(); timer = setInterval(load, 15000);
    const sec = setInterval(() => tick((n) => n + 1), 1000);
    const vis = () => { if (!document.hidden) load(); };
    document.addEventListener("visibilitychange", vis);
    return () => { dead = true; clearInterval(timer); clearInterval(sec); document.removeEventListener("visibilitychange", vis); };
  }, []);
  const now = d ? Date.now() + d.off : 0;
  const row = (label, at, testid) => { const left = at - now; return (<div className="tvrow" data-testid={testid}><span>{label}</span><b>{d ? (left > 0 ? fmtLeft(left) : t("Sudah bermula")) : "…"}</b></div>); };
  const lang = getLang();
  return (
    <div className="tvwrap" data-testid="event-tv">
      <header><p className="tvbrand">ABUMAR Gift Exchange · Family Gathering 2026</p><h1>{t("Siaran Acara Keluarga")}</h1></header>
      {err && <p className="tvwarn" role="status">{t("Sambungan terputus. Mencuba semula…")}</p>}
      {!d ? <p className="tvbig" aria-busy="true">{t("Memuatkan…")}</p> : (
        <div className="tvgrid">
          <section className="tvcard" data-testid="tv-clock">
            <h2>{t("Jadual")}</h2>
            {row(t("Permainan baharu dibuka (4:00 PM)"), d.eventStart, "tv-open")}
            {d.giftAt && row(t("Pertukaran hadiah"), Date.parse(d.giftAt), "tv-gift")}
            {row(t("Siapa Pemberi Hadiah Saya? (6:00 PM)"), d.santaAt, "tv-reveal")}
            <ul className="tvgames">{d.games.map((g) => <li key={g.id} data-testid={"tv-game-" + g.id}>{g.locked ? "🔒" : "✅"} {g.name} <small>{g.locked ? t("Belum dibuka") : t("Dibuka")}</small></li>)}</ul>
          </section>
          <section className="tvcard" data-testid="tv-board">
            <h2>{t("Kedudukan Keluarga")}</h2>
            {!d.top.length ? <p className="tvmuted">{t("Belum ada keputusan acara.")}</p> : (
              <ol className="tvlist">{d.top.map((r) => <li key={r.pid}><span className="tvrank">{MEDAL[r.rank - 1] || r.rank}</span><PlayerAvatar pid={r.pid} name={r.name} size={44} /><b>{r.name}</b><span className="tvmuted">🥇{r.gold} 🥈{r.silver} 🥉{r.bronze} · {r.games}</span></li>)}</ol>
            )}
          </section>
          <section className="tvcard" data-testid="tv-recent">
            <h2>{t("Pemenang Terkini")}</h2>
            {!d.recent.length ? <p className="tvmuted">{t("Belum ada perlawanan selesai.")}</p> : (
              <ul className="tvlist">{d.recent.map((m) => <li key={m.ref}><b>{m.gameName}</b><span>🏆 {m.winners.map((w) => w.name).join(", ") || "—"}</span><span className="tvmuted">{t("{n} pemain", { n: m.players })}</span></li>)}</ul>
            )}
            <p className="tvmuted">{t("{m} perlawanan · {p} pemain telah bermain", { m: d.totals.matches, p: d.totals.players })}</p>
          </section>
        </div>
      )}
      <footer>{lang === "en" ? "One Family. One Gathering. Endless Memories." : "Satu Keluarga. Satu Perhimpunan. Kenangan Tanpa Hujung."}</footer>
    </div>
  );
}
