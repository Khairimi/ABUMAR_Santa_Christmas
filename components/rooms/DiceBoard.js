"use client";
import { useEffect, useRef, useState } from "react";
import { FORMATS } from "../../lib/rooms/dice";
import { sfx } from "../../lib/sound";
import { fireConfetti } from "../../lib/confetti";
import { t } from "../../lib/i18n";
import { useLang } from "../LangProvider";

const FACE = ["", "⚀", "⚁", "⚂", "⚃", "⚄", "⚅"];
const MEDAL = ["🥇", "🥈", "🥉"];

// Game board for Santa Dice Race: current turn, dice, live scores, and the final ranking.
export default function DiceBoard({ room, act, busy, serverNow }) {
  useLang(); // re-render (without remounting) when the language changes
  const you = room.you.id;
  const nameOf = (id) => (room.players.find((p) => p.id === id) || {}).name || "?";
  const playing = room.status === "playing";
  const myTurn = playing && room.turn && room.turn.playerId === you;
  const [face, setFace] = useState(0);
  const [rolling, setRolling] = useState(false);
  const [, tick] = useState(0);
  const seen = useRef(null);

  // Dice animation for EVERY roll (yours and other players'), driven by the server's roll counter.
  const last = room.last;
  useEffect(() => {
    if (!last) return;
    if (seen.current === null) { seen.current = last.seq; if (last.type === "roll") setFace(last.value); return; } // first load: just show it
    if (last.seq <= seen.current) return;
    seen.current = last.seq;
    if (last.type !== "roll") { setFace(0); return; }
    const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) { setFace(last.value); return; }
    setRolling(true); sfx("flip");
    const iv = setInterval(() => setFace(1 + Math.floor(Math.random() * 6)), 90);
    const to = setTimeout(() => { clearInterval(iv); setFace(last.value); setRolling(false); sfx(last.reached ? "win" : "catch"); }, 800);
    return () => { clearInterval(iv); clearTimeout(to); };
  }, [last && last.seq]); // eslint-disable-line react-hooks/exhaustive-deps

  // Turn timer from the SERVER clock. At zero the next poll (within 1.5 s) makes the server apply the skip.
  useEffect(() => { if (!playing) return; const iv = setInterval(() => tick((n) => n + 1), 500); return () => clearInterval(iv); }, [playing]);
  const left = playing && room.turn ? Math.max(0, Math.ceil((room.turn.deadline - serverNow()) / 1000)) : 0;
  useEffect(() => { if (room.status === "finished") fireConfetti({ count: 120, ms: 2400 }); }, [room.status, room.round]);

  const roll = () => { if (myTurn && !busy && !rolling) act({ action: "roll", turnNo: room.turn.turnNo }); };
  const event = last ? (last.type === "skip" ? t("{name} tamat masa. Giliran dilangkau.", { name: nameOf(last.pid) }) : t(last.reached ? t("{name} melambung {n} dan sampai sasaran! 🎉") : t("{name} melambung {n}"), { name: nameOf(last.pid), n: last.value })) : t("Permainan bermula!");

  if (room.status === "finished") {
    const shown = room.cfg.format === "first" ? 1 : room.cfg.format === "top3" ? 3 : room.ranking.length;
    return (
      <section className="card center" data-testid="dice-final" aria-live="polite">
        <h2>{t("🏆 Keputusan Akhir")}</h2>
        <p className="small" style={{ marginTop: 0 }}>{t(FORMATS[room.cfg.format])} · {t("Sasaran {n} mata", { n: room.cfg.target })}</p>
        <ol className="rank">
          {room.ranking.slice(0, shown).map((r) => (
            <li key={r.id} className={r.id === you ? "me" : ""} data-rank={r.rank}>
              <span className="medal" aria-hidden="true">{MEDAL[r.rank - 1] || r.rank}</span>
              <b>{r.name}{r.id === you ? " " + t("(anda)") : ""}</b>
              <span>{r.score} {t("mata")}{r.reached ? "" : " · " + t("tidak sampai sasaran")}</span>
            </li>
          ))}
        </ol>
        {room.ranking.length > shown && (
          <details><summary>{t("Lihat semua pemain")}</summary>
            <ul className="plist">{room.ranking.slice(shown).map((r) => <li key={r.id}><span>{r.rank}. {r.name}</span><span>{r.score} {t("mata")}</span></li>)}</ul>
          </details>
        )}
        {room.you.isHost ? <button className="btn block" disabled={busy} onClick={() => act({ action: "again" })} data-testid="dice-again">{t("🔁 Main Lagi")}</button> : <p className="small">{t("Hos boleh menekan Main Lagi.")}</p>}
      </section>
    );
  }

  const ordered = [...room.order.map((id) => room.players.find((p) => p.id === id)).filter(Boolean)];
  return (
    <>
      <section className="card center" data-testid="dice-board">
        <p className="turnline" role="status" aria-live="polite" data-testid="turn-line">
          {myTurn ? t("🎲 Giliran ANDA!") : t("Giliran: {name}", { name: nameOf(room.turn.playerId) })} · <b data-testid="turn-timer">{left}s</b>
        </p>
        <div className={"die" + (rolling ? " rolling" : "")} data-testid="die" data-value={face} aria-label={face ? t("Dadu menunjukkan {n}", { n: face }) : t("Dadu")} role="img">{face ? FACE[face] : "🎲"}</div>
        <p className="small" aria-live="polite" data-testid="event-line">{event}</p>
        <button className="btn block" disabled={!myTurn || busy || rolling} onClick={roll} data-testid="dice-roll">{myTurn ? t("🎲 Baling Dadu") : t("Tunggu giliran anda")}</button>
      </section>
      <section className="card" data-testid="scores">
        <h2>{t("Markah (sasaran {n})", { n: room.cfg.target })}</h2>
        <ul className="plist scores">
          {ordered.map((p) => (
            <li key={p.id} className={(room.turn.playerId === p.id ? "turn " : "") + (p.id === you ? "me" : "")} data-pid={p.id}>
              <div className="srow"><span>{room.turn.playerId === p.id ? "👉 " : ""}{p.name}{p.id === you ? " " + t("(anda)") : ""}{p.left ? " · " + t("keluar") : ""}{p.rank ? ` · ${MEDAL[p.rank - 1] || "#" + p.rank}` : ""}</span><b data-score>{p.score}</b></div>
              <div className="pbar" aria-hidden="true"><i style={{ width: Math.min(100, Math.round((p.score / room.cfg.target) * 100)) + "%" }} /></div>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
