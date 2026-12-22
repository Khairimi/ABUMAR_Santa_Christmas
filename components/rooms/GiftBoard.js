"use client";
import { useEffect, useRef, useState } from "react";
import { sfx } from "../../lib/sound";
import { fireConfetti } from "../../lib/confetti";
import { t } from "../../lib/i18n";
import { useLang } from "../LangProvider";

const MEDAL = ["🥇", "🥈", "🥉"];
const fmt = (v) => (v > 0 ? "+" + v : String(v));

// Mystery Gift Battle board. The server alone knows what is inside each box; opened boxes show their points.
export default function GiftBoard({ room, act, busy, serverNow }) {
  useLang(); // re-render (without remounting) when the language changes
  const you = room.you.id;
  const nameOf = (id) => (room.players.find((p) => p.id === id) || {}).name || "?";
  const playing = room.status === "playing";
  const myTurn = playing && room.turn && room.turn.playerId === you;
  const [, tick] = useState(0);
  const [pop, setPop] = useState(-1);
  const seen = useRef(null);
  const last = room.last;

  useEffect(() => { // sound + pop animation for every opened box (yours and the others')
    if (!last) return;
    if (seen.current === null) { seen.current = last.seq; return; }
    if (last.seq <= seen.current) return;
    seen.current = last.seq;
    if (last.type !== "pick") return;
    setPop(last.box); const to = setTimeout(() => setPop(-1), 900);
    sfx(last.kind === "bonus" ? "gold" : last.kind === "penalty" ? "miss" : "catch");
    return () => clearTimeout(to);
  }, [last && last.seq]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!playing) return; const iv = setInterval(() => tick((n) => n + 1), 500); return () => clearInterval(iv); }, [playing]);
  useEffect(() => { if (room.status === "finished" && !room.aborted) fireConfetti({ count: 120, ms: 2400 }); }, [room.status, room.round]); // eslint-disable-line react-hooks/exhaustive-deps
  const left = playing && room.turn ? Math.max(0, Math.ceil((room.turn.deadline - serverNow()) / 1000)) : 0;

  const event = last
    ? last.type === "skip" ? t("{name} tamat masa. Giliran dilangkau.", { name: nameOf(last.pid) })
      : t("{name} membuka kotak {box}: {v} mata", { name: nameOf(last.pid), box: last.box + 1, v: fmt(last.value) }) + (last.kind === "bonus" ? " ⭐" : last.kind === "penalty" ? " 😬" : "")
    : t("Permainan bermula!");

  if (room.status === "finished") {
    return (
      <section className="card center" data-testid="gift-final" aria-live="polite">
        <h2>{t("🏆 Keputusan Akhir")}</h2>
        {room.aborted && <p className="msg info">{t("Permainan dihentikan kerana pemain tidak aktif atau tinggal seorang. Keputusan tidak direkodkan.")}</p>}
        <p className="small" style={{ marginTop: 0 }}>{t("{n} pusingan · Mata permainan sahaja, tiada wang sebenar", { n: room.cfg.rounds })}</p>
        <ol className="rank">
          {room.ranking.map((r) => (
            <li key={r.id} className={r.id === you ? "me" : ""} data-rank={r.rank}>
              <span className="medal" aria-hidden="true">{MEDAL[r.rank - 1] || r.rank}</span>
              <b>{r.name}{r.id === you ? " " + t("(anda)") : ""}</b>
              <span>{r.score} {t("mata")} · ⭐{r.bonus} · 😬{r.penalties}</span>
            </li>
          ))}
        </ol>
        <p className="small">{t("Seri: mata tertinggi menang. Jika sama: lebih banyak kotak bonus, kemudian lebih sedikit kotak penalti, kemudian yang masuk bilik dahulu.")}</p>
        {room.you.isHost ? <button className="btn block" disabled={busy} onClick={() => act({ action: "again" })} data-testid="game-again">{t("🔁 Main Lagi")}</button> : <p className="small">{t("Hos boleh menekan Main Lagi.")}</p>}
      </section>
    );
  }

  const ranked = [...room.players].filter((p) => !p.left).sort((a, b) => b.score - a.score);
  return (
    <>
      <section className="card center" data-testid="gift-board">
        <p className="small" style={{ margin: 0 }} data-testid="round-line">{t("Pusingan {r} / {n}", { r: room.round, n: room.rounds })}</p>
        <p className="turnline" role="status" aria-live="polite" data-testid="turn-line">
          {myTurn ? t("🎁 Giliran ANDA! Pilih satu kotak.") : t("Giliran: {name}", { name: nameOf(room.turn.playerId) })} · <b data-testid="turn-timer">{left}s</b>
        </p>
        <div className="gboxes" role="group" aria-label={t("Kotak hadiah misteri")}>
          {room.boxes.map((b) => (
            <button key={b.i} type="button" data-testid={"gbox-" + b.i} data-open={b.open ? "1" : "0"} data-kind={b.kind || ""}
              className={"gbox" + (b.open ? " open " + b.kind : "") + (pop === b.i ? " pop" : "")}
              disabled={b.open || !myTurn || busy}
              aria-label={b.open ? t("Kotak {n}, dibuka oleh {name}: {v} mata", { n: b.i + 1, name: nameOf(b.by), v: fmt(b.v) }) : t("Kotak {n}, tertutup", { n: b.i + 1 })}
              onClick={() => act({ action: "pick", box: b.i, turnNo: room.turn.turnNo })}>
              {b.open ? <><b className="gv">{fmt(b.v)}</b><small>{nameOf(b.by)}</small></> : <><span className="gi" aria-hidden="true">🎁</span><small>{b.i + 1}</small></>}
            </button>
          ))}
        </div>
        <p className="small" aria-live="polite" data-testid="event-line">{event}</p>
      </section>
      <section className="card" data-testid="scores">
        <h2>{t("Kedudukan langsung")}</h2>
        <ol className="plist scores rankl">
          {ranked.map((p, i) => (
            <li key={p.id} className={(room.turn.playerId === p.id ? "turn " : "") + (p.id === you ? "me" : "")} data-pid={p.id}>
              <div className="srow"><span>{MEDAL[i] || i + 1 + "."} {room.turn.playerId === p.id ? "👉 " : ""}{p.name}{p.id === you ? " " + t("(anda)") : ""}</span><b data-score>{p.score}</b></div>
            </li>
          ))}
        </ol>
        <p className="small">{t("Mata permainan sahaja, tiada wang sebenar. Mata boleh jadi negatif.")}</p>
      </section>
    </>
  );
}
