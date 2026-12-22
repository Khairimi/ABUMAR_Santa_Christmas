"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { MODES, newGame, flip, resolveMismatch, seconds, score as calcScore } from "../lib/memory";
import { Icon, ICON_LABEL } from "./GameIcons";
import { sfx, useAudio } from "../lib/sound";
import { fireConfetti } from "../lib/confetti";
import ScoreBox from "./ScoreBox";
import { beginRun } from "../lib/clientScores";
import { t } from "../lib/i18n";
import { useLang } from "./LangProvider";

export default function MemoryGame({ onExit }) {
  useLang(); // re-render (without remounting) when the language changes
  const [mode, setMode] = useState(null); // null = choose difficulty
  const [g, setG] = useState(null);
  const [now, setNow] = useState(0);
  const audio = useAudio();
  const muted = !audio.on;
  const timer = useRef(null);

  const begin = useCallback((m) => {
    beginRun("memory");
    clearTimeout(timer.current);
    setMode(m);
    setG(newGame(m)); // a brand-new shuffle every time
    setNow(Date.now());
  }, []);

  // live clock
  useEffect(() => {
    if (!g || !g.startMs || g.endMs) return;
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, [g]);

  useEffect(() => () => clearTimeout(timer.current), []);

  function tap(i) {
    if (!g) return;
    const next = flip(g, i, Date.now());
    if (next === g) return;
    setG(next);
    const justMatched = next.matched > g.matched;
    sfx(justMatched ? "match" : "flip");
    if (next.locked) {
      timer.current = setTimeout(() => setG((cur) => resolveMismatch(cur)), 900);
    }
    if (next.endMs) {
      sfx("win");
      fireConfetti({ count: 170, ms: 3000 });
    }
  }

  if (!mode || !g) {
    return (
      <section className="game" aria-label={t("Christmas Memory Match")}>
        <h2 className="gtitle">{t("🃏 Christmas Memory Match")}</h2>
        <p className="center">{t("Buka dua kad dan cari gambar yang sama. Pilih tahap anda:")}</p>
        <button type="button" className="btn block" onClick={() => begin("mudah")}>{t("🙂 Mudah — 4 pasang")}</button>
        <button type="button" className="btn green block" onClick={() => begin("biasa")}>{t("😎 Biasa — 8 pasang")}</button>
        <button type="button" className="btn ghost block" onClick={onExit}>{t("← Kembali")}</button>
      </section>
    );
  }

  const secs = g.endMs ? seconds(g) : g.startMs ? Math.max(0, Math.round((now - g.startMs) / 1000)) : 0;
  const done = !!g.endMs;
  const sc = done ? calcScore(g) : 0;

  return (
    <section className="game" aria-label={t("Christmas Memory Match")}>
      <div className="hudbar">
        <div className="hud"><span>{t("Langkah")}</span><b data-testid="moves">{g.moves}</b></div>
        <div className="hud"><span>{t("Masa")}</span><b data-testid="mtime">{secs}s</b></div>
        <button type="button" className="btn small ghost" aria-pressed={!muted} onClick={audio.toggle}>
          {muted ? t("🔇 Bunyi: Mati") : t("🔊 Bunyi: Hidup")}
        </button>
      </div>

      <div className="mgrid" style={{ "--cols": MODES[mode].cols }} data-testid="grid">
        {g.cards.map((c, i) => {
          const open = c.up || c.done;
          return (
            <button
              key={c.id}
              type="button"
              className={"mcard" + (open ? " up" : "") + (c.done ? " done" : "")}
              onClick={() => tap(i)}
              aria-label={open ? `${t("Kad {n}", { n: i + 1 })}: ${ICON_LABEL[c.type]}${c.done ? t(" (padan)") : ""}` : `${t("Kad {n}", { n: i + 1 })}: ${t("tertutup")}`}
              data-type={c.type}
              data-state={c.done ? "done" : c.up ? "up" : "down"}
            >
              <span className="inner">
                <span className="face back" aria-hidden="true">🎄</span>
                <span className="face front"><Icon type={c.type} /></span>
              </span>
            </button>
          );
        })}
      </div>

      {done && (
        <div className="card win" data-testid="win" role="status">
          <h2>{t("🎉 Tahniah!")}</h2>
          <p>{t("Anda siap dalam")} <b>{g.moves}</b> {t("langkah dan")} <b>{secs}</b> {t("saat.")}</p>
          <p className="bigscore">{sc} <small>{t("mata")}</small></p>
          <ScoreBox game="memory" score={sc} ms={Math.max(secs * 1000, MODES[mode].pairs * 1000)} mode={mode} />
        </div>
      )}

      <div className="row2">
        <button type="button" className="btn block" onClick={() => begin(mode)}>{t("↻ Main Semula")}</button>
        <button type="button" className="btn ghost block" onClick={() => { setMode(null); setG(null); }}>{t("Tukar Tahap")}</button>
      </div>
      <button type="button" className="btn ghost block" onClick={onExit}>{t("← Keluar")}</button>
    </section>
  );
}
