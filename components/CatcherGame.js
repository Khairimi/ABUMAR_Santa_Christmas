"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { W, H, DURATION, BASKET_W, BASKET_Y, GIFT, createState, step } from "../lib/catcher";
import { sfx, useAudio } from "../lib/sound";
import ScoreBox from "./ScoreBox";
import { beginRun } from "../lib/clientScores";
import { t } from "../lib/i18n";
import { useLang } from "./LangProvider";

function drawScene(ctx, s) {
  // family-gathering party hall: warm ivory wall, burgundy bunting, balloons, confetti
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, "#FFF3DC"); g.addColorStop(1, "#F3DDB0");
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const cols = ["#691A2C", "#D9BA76", "#173F30"];
  for (let i = 0; i < 9; i++) { // bunting flags along a gentle string
    const fx = 14 + i * (W - 28) / 8, fy = 10 + Math.sin((i / 8) * Math.PI) * 14;
    ctx.fillStyle = cols[i % 3]; ctx.beginPath(); ctx.moveTo(fx - 13, fy); ctx.lineTo(fx + 13, fy); ctx.lineTo(fx, fy + 28); ctx.fill();
  }
  for (let i = 0; i < 22; i++) { // confetti dots
    ctx.fillStyle = cols[i % 3]; ctx.globalAlpha = 0.28;
    ctx.beginPath(); ctx.arc((i * 83) % W, ((i * 47) % (H - 160)) + 60, 2 + (i % 3), 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const [bx, by, c] of [[34, 92, "#691A2C"], [W - 36, 120, "#173F30"], [W - 70, 70, "#D9BA76"]]) { // balloons
    ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(bx, by, 14, 18, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = "rgba(60,40,30,.4)"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(bx, by + 18); ctx.lineTo(bx + 4, by + 52); ctx.stroke();
  }
  // forest-green floor
  ctx.fillStyle = "#173F30";
  ctx.beginPath(); ctx.moveTo(0, H - 24); ctx.quadraticCurveTo(W * 0.3, H - 34, W * 0.6, H - 26); ctx.quadraticCurveTo(W * 0.85, H - 18, W, H - 28); ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.fill();

  // gifts
  for (const gf of s.gifts) {
    ctx.save(); ctx.translate(gf.x, gf.y); ctx.rotate(gf.rot);
    const h = GIFT / 2;
    ctx.fillStyle = gf.type.body; ctx.fillRect(-h, -h, GIFT, GIFT);
    ctx.fillStyle = gf.type.ribbon; ctx.fillRect(-3, -h, 6, GIFT); ctx.fillRect(-h, -3, GIFT, 6);
    ctx.beginPath(); ctx.arc(-5, -h - 2, 5, 0, 7); ctx.arc(5, -h - 2, 5, 0, 7); ctx.fill();
    ctx.restore();
  }

  // Gift basket (original, neutral)
  const x = s.basketX, y = BASKET_Y;
  ctx.fillStyle = "#8a5a32"; ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x - 36, y + 4, 72, 36, [4, 4, 16, 16]); else ctx.rect(x - 36, y + 4, 72, 36); ctx.fill();
  ctx.strokeStyle = "#5e3b1f"; ctx.lineWidth = 2; for (let i = -24; i <= 24; i += 12) { ctx.beginPath(); ctx.moveTo(x + i, y + 6); ctx.lineTo(x + i, y + 38); ctx.stroke(); }
  ctx.beginPath(); ctx.moveTo(x - 36, y + 20); ctx.lineTo(x + 36, y + 20); ctx.stroke();
  ctx.fillStyle = "#D9BA76"; ctx.fillRect(x - 38, y, 76, 8); // rim
  ctx.strokeStyle = "#691A2C"; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(x, y + 2, 26, Math.PI, 0); ctx.stroke(); // handle
}

export default function CatcherGame({ onExit }) {
  useLang(); // re-render (without remounting) when the language changes
  const canvasRef = useRef(null);
  const wrapRef = useRef(null);
  const sRef = useRef(null);
  const inputRef = useRef({ dir: 0, targetX: null });
  const keys = useRef({ l: false, r: false });
  const raf = useRef(0);
  const phaseRef = useRef("ready");
  const [phase, setPhase] = useState("ready"); // ready | playing | over
  const [hud, setHud] = useState({ score: 0, left: DURATION });
  const [sum, setSum] = useState(null);
  const audio = useAudio();
  const muted = !audio.on;
  const [pops, setPops] = useState([]);

  const render = useCallback(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const ctx = cv.getContext("2d");
    ctx.setTransform(cv.width / W, 0, 0, cv.height / H, 0, 0);
    drawScene(ctx, sRef.current || createState());
  }, []);

  // keep the canvas sharp at any screen size
  useEffect(() => {
    const cv = canvasRef.current, wrap = wrapRef.current;
    const fit = () => {
      const w = wrap.clientWidth, dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.width = Math.round(w * dpr); cv.height = Math.round((w * H) / W * dpr);
      render();
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(wrap);
    return () => ro.disconnect();
  }, [render]);

  const start = useCallback(() => {
    beginRun("catcher");
    sRef.current = createState(Math.random);
    inputRef.current = { dir: 0, targetX: null };
    setHud({ score: 0, left: DURATION });
    setSum(null);
    phaseRef.current = "playing";
    setPhase("playing");
    let last = performance.now(), shownScore = 0, shownLeft = DURATION;
    cancelAnimationFrame(raf.current);
    const frame = (ts) => {
      const s = sRef.current;
      const dt = Math.min(0.05, (ts - last) / 1000);
      last = ts;
      const dir = (keys.current.r ? 1 : 0) - (keys.current.l ? 1 : 0);
      step(s, dt, { dir: inputRef.current.dir || dir, targetX: inputRef.current.targetX });
      for (const ev of s.events) {
        if (ev.type === "catch") sfx(ev.pts > 10 ? "gold" : "catch");
        else if (ev.type === "miss") sfx("miss");
      }
      render();
      const left = Math.max(0, Math.ceil(DURATION - s.t));
      if (s.score !== shownScore || left !== shownLeft) { shownScore = s.score; shownLeft = left; setHud({ score: s.score, left }); }
      if (s.over) {
        phaseRef.current = "over";
        setHud({ score: s.score, left: 0 });
        setSum({ score: s.score, caught: s.caught, missed: s.missed });
        setPhase("over");
        sfx("over");
        return;
      }
      raf.current = requestAnimationFrame(frame);
    };
    raf.current = requestAnimationFrame(frame);
  }, [render]);

  // keyboard (desktop)
  useEffect(() => {
    const map = (e) => (["ArrowLeft", "a", "A"].includes(e.key) ? "l" : ["ArrowRight", "d", "D"].includes(e.key) ? "r" : null);
    const down = (e) => { const k = map(e); if (k) { keys.current[k] = true; if (phaseRef.current === "playing") e.preventDefault(); } };
    const up = (e) => { const k = map(e); if (k) keys.current[k] = false; };
    window.addEventListener("keydown", down); window.addEventListener("keyup", up);
    return () => { window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); cancelAnimationFrame(raf.current); };
  }, []);

  // test hook (only with ?test=1): lets the automated test read the game and steer the basket
  useEffect(() => {
    if (typeof location !== "undefined" && /[?&]test=1/.test(location.search)) {
      window.__SS_TEST__ = { state: () => sRef.current, setTarget: (x) => { inputRef.current.targetX = x; } };
      return () => { delete window.__SS_TEST__; };
    }
  }, []);

  // touch / mouse dragging on the playfield
  const toX = (e) => { const r = canvasRef.current.getBoundingClientRect(); return ((e.clientX - r.left) / r.width) * W; };
  const onDown = (e) => { if (phaseRef.current !== "playing") return; canvasRef.current.setPointerCapture?.(e.pointerId); inputRef.current.targetX = toX(e); };
  const onMove = (e) => { if (inputRef.current.targetX !== null) inputRef.current.targetX = toX(e); };
  const onUp = () => { inputRef.current.targetX = null; };
  const hold = (d) => ({
    onPointerDown: (e) => { e.preventDefault(); inputRef.current.dir = d; e.currentTarget.setPointerCapture?.(e.pointerId); },
    onPointerUp: () => { inputRef.current.dir = 0; },
    onPointerCancel: () => { inputRef.current.dir = 0; },
    onLostPointerCapture: () => { inputRef.current.dir = 0; },
    onContextMenu: (e) => e.preventDefault(),
  });

  return (
    <section className="game" aria-label={t("Gift Catcher")}>
      <div className="hudbar">
        <div className="hud"><span>{t("Skor")}</span><b data-testid="score">{hud.score}</b></div>
        <div className="hud"><span>{t("Masa")}</span><b data-testid="time">{hud.left}s</b></div>
        <button type="button" className="btn small ghost" aria-pressed={!muted} onClick={audio.toggle}>
          {muted ? t("🔇 Bunyi: Mati") : t("🔊 Bunyi: Hidup")}
        </button>
      </div>

      <div className="stage" ref={wrapRef}>
        <canvas
          ref={canvasRef}
          className="playfield"
          role="img"
          aria-label={t("Padang permainan: gerakkan bakul ke kiri dan kanan untuk menangkap hadiah")}
          onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
        />
        {phase === "ready" && (
          <div className="overlay-game">
            <h2>{t("🎁 Gift Catcher")}</h2>
            <p>{t("Gerakkan bakul untuk menangkap hadiah yang jatuh. Anda ada 30 saat!")}</p>
            <p className="small">{t("Seret jari pada skrin, guna butang besar di bawah, atau tekan anak panah ← →.")}</p>
            <button type="button" className="btn block" onClick={start}>{t("▶ Mula Main")}</button>
          </div>
        )}
        {phase === "over" && sum && (
          <div className="overlay-game" data-testid="gameover">
            <h2>{t("⏰ Masa Tamat!")}</h2>
            <p className="bigscore">{sum.score} <small>{t("mata")}</small></p>
            <p>{t("Hadiah ditangkap:")} <b>{sum.caught}</b> {t("· Terlepas:")} <b>{sum.missed}</b></p>
            <button type="button" className="btn block" onClick={start}>{t("↻ Main Semula")}</button>
            <button type="button" className="btn ghost block" onClick={onExit}>{t("← Kembali")}</button>
          </div>
        )}
      </div>

      <div className="pad" aria-label={t("Kawalan pergerakan")}>
        <button type="button" className="padbtn" aria-label={t("Gerak ke kiri")} {...hold(-1)}>◀</button>
        <button type="button" className="padbtn" aria-label={t("Gerak ke kanan")} {...hold(1)}>▶</button>
      </div>

      {phase === "over" && sum && <ScoreBox game="catcher" score={sum.score} ms={Math.round(DURATION * 1000)} />}
      {phase !== "over" && <button type="button" className="btn ghost block" onClick={onExit}>{t("← Kembali")}</button>}
    </section>
  );
}
