"use client";
import { useEffect, useRef, useState } from "react";
import { sfx } from "../../lib/sound";
import { fireConfetti } from "../../lib/confetti";
import { t, getLang } from "../../lib/i18n";
import { useLang } from "../LangProvider";
import ResultScreen from "./ResultScreen";
import { FORMATS } from "../../lib/rooms/rounds";

const LETTERS = ["A", "B", "C", "D"];
const loc = (x) => (x && typeof x === "object" ? x[getLang()] || x.ms : x);

// Board for the simultaneous games (Family Quiz, Emoji Challenge): everyone answers on their own phone.
// The server never sends the right answer while a question is open; it arrives together with the reveal.
export default function RoundBoard({ room, act, busy, serverNow }) {
  useLang(); // re-render (without remounting) when the language changes
  const you = room.you.id;
  const playing = room.status === "playing";
  const [sel, setSel] = useState(null); // my pick for the CURRENT question (kept locally so a tap feels instant)
  const [, tick] = useState(0);
  const lastQ = useRef(-1), seenReveal = useRef(null);
  const qNo = room.qNo, rv = room.reveal;

  useEffect(() => { if (lastQ.current !== qNo) { lastQ.current = qNo; setSel(null); } }, [qNo, room.round]);
  const mine = sel !== null ? sel : room.mine; // the server's copy wins after a refresh
  useEffect(() => { if (!playing) return; const iv = setInterval(() => tick((n) => n + 1), 400); return () => clearInterval(iv); }, [playing]);
  useEffect(() => { // sound once per revealed question
    if (!rv) return;
    if (seenReveal.current === null) { seenReveal.current = rv.seq; return; }
    if (rv.seq <= seenReveal.current) return;
    seenReveal.current = rv.seq;
    sfx(rv.gains && rv.gains[you] ? "catch" : "miss");
  }, [rv && rv.seq]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (room.status === "finished" && !room.aborted) fireConfetti({ count: 120, ms: 2400 }); }, [room.status, room.round]); // eslint-disable-line react-hooks/exhaustive-deps

  if (room.status === "finished") {
    const quiz = room.game === "quiz";
    const pts = room.game === "birthday";
    const rows = (room.ranking || []).map((r) => ({ id: r.id, name: r.name, rank: r.left ? null : (room.cfg.format === "first" ? (r.rank === 1 ? 1 : null) : room.cfg.format === "top3" ? (r.rank <= 3 ? r.rank : null) : r.rank), label: room.game === "birthday" ? t("{n} mata", { n: r.score }) : t("{n} betul daripada {m}", { n: r.score, m: room.total }) }));
    return <ResultScreen room={room} rows={rows} act={act} busy={busy} testid="round-final"
      settingsLine={`${t(room.gameName)} · ${quiz ? t("{n} soalan", { n: room.total }) : t("{n} pusingan", { n: room.total })} · ${t(FORMATS[room.cfg.format])}`}
      ruleNote={pts ? t("Kedudukan ikut mata (100, 200 atau 300 bagi setiap jawapan betul). Markah sama berkongsi kedudukan yang sama. Kelajuan tidak mempengaruhi markah.") : t("Kedudukan ikut jawapan betul. Markah sama berkongsi kedudukan yang sama. Kelajuan tidak mempengaruhi markah.")} />;
  }
  if (!room.q) return <section className="card center"><p>{t("Memuatkan…")}</p></section>;

  const q = room.q, reveal = room.phase === "reveal" && rv;
  const left = room.turn ? Math.max(0, Math.ceil((room.turn.deadline - serverNow()) / 1000)) : 0;
  const total = room.phase === "answer" ? room.cfg.answerSec : 4.5;
  const pct = room.turn ? Math.max(0, Math.min(100, ((room.turn.deadline - serverNow()) / 1000 / total) * 100)) : 0;
  const live = room.players.filter((p) => !p.left);
  const answered = room.answered || [];
  const standings = [...live].sort((a, b) => b.score - a.score);

  return (
    <>
      <section className="card" data-testid="round-board" data-phase={room.phase}>
        <div className="qhead">
          <b data-testid="q-no">{t("Soalan {n} / {m}", { n: room.qNo, m: room.total })}</b>
          <span className="timer" data-testid="q-timer" role="timer" aria-label={t("Masa berbaki")}>{reveal ? t("Seterusnya…") : `⏱ ${left}s`}</span>
        </div>
        <div className="tbar" aria-hidden="true"><i style={{ width: pct + "%" }} /></div>
        {q.emoji ? <div className="qemoji" data-testid="q-emoji" role="img" aria-label={t("Gabungan emoji")}>{q.emoji}</div> : null}
        <p className="qtext" data-testid="q-text">{q.text ? loc(q.text) : t("Apakah maksud emoji ini?")}</p>
        <div className="opts" role="group" aria-label={t("Pilihan jawapan")}>
          {q.opts.map((o, i) => {
            const chosen = mine === i;
            const cls = "opt" + (chosen ? " chosen" : "") + (reveal ? (i === rv.correct ? " right" : chosen ? " wrong" : "") : "");
            return (
              <button key={i} type="button" className={cls} data-testid={"opt-" + i} data-chosen={chosen ? "1" : "0"} disabled={busy || room.phase !== "answer" || mine !== null && mine !== undefined}
                onClick={() => { setSel(i); sfx("tap"); act({ action: "answer", q: room.qNo - 1, choice: i }).then((r) => { if (r && !r.ok && !r.answered) setSel(null); }); }}>
                <span className="ol" aria-hidden="true">{LETTERS[i]}</span><span className="ot">{loc(o)}</span>
                {reveal && <span className="oc" aria-hidden="true">{i === rv.correct ? "✔" : ""}</span>}
              </button>
            );
          })}
        </div>
        {room.phase === "answer" && (
          <p className="small center" data-testid="answer-status" role="status">
            {mine !== null && mine !== undefined ? t("✔ Jawapan dikunci. Menunggu pemain lain…") : t("Pilih satu jawapan.")} · {t("{a} daripada {n} sudah menjawab", { a: answered.length, n: live.length })}
          </p>
        )}
        {reveal && (
          <p className="reveal" data-testid="reveal-line" role="status">
            {rv.gains[you] ? t("✅ Betul! +1 mata") : rv.pick === null || rv.pick === undefined ? t("⏰ Anda tidak menjawab.") : t("❌ Tidak tepat.")}
          </p>
        )}
      </section>
      <section className="card" data-testid="scores">
        <h3>{t("Kedudukan semasa")}</h3>
        <ol className="rankl">
          {standings.map((p) => (
            <li key={p.id} className={p.id === you ? "me" : ""}>
              <span>{p.name}{p.id === you ? " " + t("(anda)") : ""}</span>
              <b>{p.score}{reveal && rv.gains[p.id] ? <em className="plus"> +1</em> : null}</b>
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}
