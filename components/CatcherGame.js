"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { W, H, DURATION, SANTA_W, SANTA_Y, GIFT, createState, step } from "../lib/catcher";
import { sfx, useAudio } from "../lib/sound";
import ScoreBox from "./ScoreBox";
import { beginRun } from "../lib/clientScores";
import { t } from "../lib/i18n";
import { useLang } from "./LangProvider";

function drawScene(ctx, s) {
  // night sky
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, "#12362A"); g.addColorStop(1, "#20543C");
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "rgba(249,245,235,.55)";
  for (let i = 0; i < 26; i++) { ctx.beginPath(); ctx.arc((i * 83) % W, (i * 47) % (H - 120) + 6, 1.4 + (i % 3) * 0.5, 0, 7); ctx.fill(); }
  ctx.fillStyle = "#E8C97A"; ctx.beginPath(); ctx.arc(W - 52, 54, 22, 0, 7); ctx.fill();
  ctx.fillStyle = "#12362A"; ctx.beginPath(); ctx.arc(W - 44, 48, 20, 0, 7); ctx.fill();
  // snowy ground
  ctx.fillStyle = "#F9F5EB";
  ctx.beginPath(); ctx.moveTo(0, H - 24); ctx.quadraticCurveTo(W * 0.3, H - 40, W * 0.6, H - 26); ctx.quadraticCurveTo(W * 0.85, H - 16, W, H - 30); ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.fill();

  // gifts
  for (const gf of s.gifts) {
    ctx.save(); ctx.translate(gf.x, gf.y); ctx.rotate(gf.rot);
    const h = GIFT / 2;
    ctx.fillStyle = gf.type.body; ctx.fillRect(-h, -h, GIFT, GIFT);
    ctx.fillStyle = gf.type.ribbon; ctx.fillRect(-3, -h, 6, GIFT); ctx.fillRect(-h, -3, GIFT, 6);
    ctx.beginPath(); ctx.arc(-5, -h - 2, 5, 0, 7); ctx.arc(5, -h - 2, 5, 0, 7); ctx.fill();
    ctx.restore();
  }

  // Santa with his sack (original character)
  const x = s.santaX, y = SANTA_Y;
  ctx.fillStyle = "#7A4A2A"; ctx.beginPath(); ctx.ellipse(x, y + 24, SANTA_W / 2, 12, 0, 0, 7); ctx.fill(); // sack rim
  ctx.fillStyle = "#A43131"; ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x - 22, y + 2, 44, 36, 14); else ctx.rect(x - 22, y + 2, 44, 36); ctx.fill(); // coat
  ctx.fillStyle = "#222"; ctx.fillRect(x - 22, y + 24, 44, 6); // belt
  ctx.fillStyle = "#C9A45C"; ctx.fillRect(x - 5, y + 23, 10, 8);
  ctx.fillStyle = "#F2C9A5"; ctx.beginPath(); ctx.arc(x, y - 8, 15, 0, 7); ctx.fill(); // face
  ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(x, y + 1, 12, 0, Math.PI); ctx.fill(); // beard
  ctx.fillStyle = "#A43131"; ctx.beginPath(); ctx.moveTo(x - 16, y - 14); ctx.quadraticCurveTo(x, y - 46, x + 18, y - 22); ctx.lineTo(x + 16, y - 12); ctx.closePath(); ctx.fill(); // hat
  ctx.fillStyle = "#fff"; ctx.fillRect(x - 17, y - 16, 34, 7); ctx.beginPath(); ctx.arc(x + 19, y - 22, 5, 0, 7); ctx.fill();
  ctx.fillStyle = "#222"; ctx.beginPath(); ctx.arc(x - 5, y - 9, 1.8, 0, 7); ctx.arc(x + 5, y - 9, 1.8, 0, 7); ctx.fill();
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

  // test hook (only with ?test=1): lets the automated test read the game and steer Santa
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
    <section className="game" aria-label={t("Santa Gift Catcher")}>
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
          aria-label={t("Padang permainan: gerakkan Santa ke kiri dan kanan untuk menangkap hadiah")}
          onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
        />
        {phase === "ready" && (
          <div className="overlay-game">
            <h2>{t("🎅 Santa Gift Catcher")}</h2>
            <p>{t("Gerakkan Santa untuk menangkap hadiah yang jatuh. Anda ada 30 saat!")}</p>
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
