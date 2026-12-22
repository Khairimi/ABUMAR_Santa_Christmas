"use client";
import { useEffect, useRef, useState } from "react";
import { sfx } from "../../lib/sound";
import { fireConfetti } from "../../lib/confetti";
import { t } from "../../lib/i18n";
import { useLang } from "../LangProvider";

const MEDAL = ["🥇", "🥈", "🥉"];

// Guess the Secret Number board. The secret is never sent to the browser until somebody guesses it.
export default function NumberBoard({ room, act, busy, serverNow }) {
  useLang(); // re-render (without remounting) when the language changes
  const you = room.you.id;
  const nameOf = (id) => (room.players.find((p) => p.id === id) || {}).name || "?";
  const playing = room.status === "playing";
  const myTurn = playing && room.turn && room.turn.playerId === you;
  const [val, setVal] = useState("");
  const [, tick] = useState(0);
  const seen = useRef(null);
  const last = room.last;

  useEffect(() => {
    if (!last) return;
    if (seen.current === null) { seen.current = last.seq; return; }
    if (last.seq <= seen.current) return;
    seen.current = last.seq;
    sfx(last.type === "correct" ? "win" : last.type === "guess" ? "flip" : "miss");
    if (last.type === "correct") fireConfetti({ count: 60, ms: 1400 });
  }, [last && last.seq]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!playing) return; const iv = setInterval(() => tick((n) => n + 1), 500); return () => clearInterval(iv); }, [playing]);
  useEffect(() => { if (room.status === "finished" && !room.aborted) fireConfetti({ count: 120, ms: 2400 }); }, [room.status, room.round]); // eslint-disable-line react-hooks/exhaustive-deps
  const left = playing && room.turn ? Math.max(0, Math.ceil((room.turn.deadline - serverNow()) / 1000)) : 0;

  const hintText = (h) => (h === "higher" ? t("⬆ Nombor rahsia LEBIH TINGGI") : t("⬇ Nombor rahsia LEBIH RENDAH"));
  const event = last
    ? last.type === "skip" ? t("{name} tamat masa. Giliran dilangkau.", { name: nameOf(last.pid) })
      : last.type === "correct" ? t("🎉 {name} menekan {n} dengan betul! Nombor rahsia pusingan {r} ialah {n}.", { name: nameOf(last.pid), n: last.n, r: last.round })
        : t("{name} menekan {n}: {hint}", { name: nameOf(last.pid), n: last.n, hint: hintText(last.hint) })
    : t("Permainan bermula!");

  function submit(e) {
    e.preventDefault();
    if (!myTurn || busy || val === "") return;
    act({ action: "guess", n: val, turnNo: room.turn.turnNo }).then((r) => { if (r && r.ok) setVal(""); });
  }

  if (room.status === "finished") {
    return (
      <section className="card center" data-testid="num-final" aria-live="polite">
        <h2>{t("🏆 Keputusan Akhir")}</h2>
        {room.aborted && <p className="msg info">{t("Permainan dihentikan kerana pemain tidak aktif atau tinggal seorang. Keputusan tidak direkodkan.")}</p>}
        <p className="small" style={{ marginTop: 0 }}>{t("Julat {a}–{b} · Menang {w} pusingan", { a: room.cfg.min, b: room.cfg.max, w: room.cfg.wins })}</p>
        <ol className="rank">
          {room.ranking.map((r) => (
            <li key={r.id} className={r.id === you ? "me" : ""} data-rank={r.rank}>
              <span className="medal" aria-hidden="true">{MEDAL[r.rank - 1] || r.rank}</span>
              <b>{r.name}{r.id === you ? " " + t("(anda)") : ""}</b>
              <span>{t("{n} kemenangan", { n: r.score })} · {t("{n} tekaan", { n: r.tries })}</span>
            </li>
          ))}
        </ol>
        <p className="small">{t("Seri: kemenangan pusingan terbanyak menang. Jika sama: tekaan lebih sedikit, kemudian yang masuk bilik dahulu.")}</p>
        {room.you.isHost ? <button className="btn block" disabled={busy} onClick={() => act({ action: "again" })} data-testid="game-again">{t("🔁 Main Lagi")}</button> : <p className="small">{t("Hos boleh menekan Main Lagi.")}</p>}
      </section>
    );
  }

  const ranked = [...room.players].filter((p) => !p.left).sort((a, b) => b.score - a.score);
  return (
    <>
      <section className="card center" data-testid="num-board">
        <p className="small" style={{ margin: 0 }} data-testid="round-line">{t("Pusingan {r} · Menang {w} pusingan", { r: room.round, w: room.required })}</p>
        <p className="turnline" role="status" aria-live="polite" data-testid="turn-line">
          {myTurn ? t("🔢 Giliran ANDA! Teka nombor.") : t("Giliran: {name}", { name: nameOf(room.turn.playerId) })} · <b data-testid="turn-timer">{left}s</b>
        </p>
        <p className="bigscore" data-testid="num-range" style={{ fontSize: "1.6rem" }}>{room.bounds.lo} – {room.bounds.hi}</p>
        <p className="small" style={{ marginTop: 0 }}>{t("Nombor rahsia berada dalam julat ini.")}</p>
        <form onSubmit={submit}>
          <label htmlFor="n-guess">{t("Tekaan anda")}</label>
          <input id="n-guess" className="field" type="number" inputMode="numeric" min={room.cfg.min} max={room.cfg.max} value={val} onChange={(e) => setVal(e.target.value)} disabled={!myTurn || busy} data-testid="num-input" />
          <button className="btn block" type="submit" disabled={!myTurn || busy || val === ""} data-testid="num-submit">{myTurn ? t("✔ Hantar Tekaan") : t("Tunggu giliran anda")}</button>
        </form>
        <p className="small" aria-live="polite" data-testid="event-line">{event}</p>
      </section>
      <section className="card" data-testid="num-guesses">
        <h2>{t("Tekaan pusingan ini")}</h2>
        {room.guesses.length === 0 && <p className="small">{t("Belum ada tekaan.")}</p>}
        <ul className="plist">
          {room.guesses.map((g, i) => <li key={i} data-n={g.n}><span>{nameOf(g.pid)}: <b>{g.n}</b></span><span>{g.hint === "higher" ? "⬆ " + t("lebih tinggi") : "⬇ " + t("lebih rendah")}</span></li>)}
        </ul>
        {room.history.length > 0 && <details><summary>{t("Pusingan lepas")}</summary>
          <ul className="plist">{room.history.map((h) => <li key={h.round}><span>{t("Pusingan {r}", { r: h.round })}: {nameOf(h.pid)}</span><span>{h.secret} · {t("{n} tekaan", { n: h.guesses })}</span></li>)}</ul>
        </details>}
      </section>
      <section className="card" data-testid="scores">
        <h2>{t("Kedudukan langsung")}</h2>
        <ol className="plist scores rankl">
          {ranked.map((p, i) => (
            <li key={p.id} className={(room.turn.playerId === p.id ? "turn " : "") + (p.id === you ? "me" : "")} data-pid={p.id}>
              <div className="srow"><span>{MEDAL[i] || i + 1 + "."} {room.turn.playerId === p.id ? "👉 " : ""}{p.name}{p.id === you ? " " + t("(anda)") : ""}</span><b data-score>{p.score}</b></div>
              <div className="pbar" aria-hidden="true"><i style={{ width: Math.min(100, Math.round((p.score / room.required) * 100)) + "%" }} /></div>
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}
