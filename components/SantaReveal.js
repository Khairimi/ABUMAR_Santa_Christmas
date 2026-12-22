"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { parts, formatKLMalay } from "../lib/countdown";
import { GiftBox } from "./Decor";
import { fireConfetti } from "../lib/confetti";
import { sfx } from "../lib/sound";
import { fmtDur } from "../lib/format";

const AUTO_HIDE_MS = 2 * 60 * 1000;

// "Siapa Secret Santa Saya?": a Mystery Santa reveal that unlocks at a time kept ON THE SERVER.
// The browser only ever receives the unlock time and the server's clock. It never receives a name before the unlock,
// and the button is enabled only after the SERVER itself says "unlocked". The visible countdown runs on a monotonic
// timer (performance.now) anchored to the server clock, so changing the phone's date or time cannot move it.
export default function SantaReveal({ people }) {
  const [info, setInfo] = useState(undefined); // undefined loading | false failed | { atMs, at }
  const [unlocked, setUnlocked] = useState(false); // true only when the server has said so
  const [, setTick] = useState(0);
  const anchor = useRef(null); // { server, perf }: server time at the moment of the last sync
  const lastCheck = useRef(0);

  const [id, setId] = useState("");
  const [pin, setPin] = useState("");
  const [showPin, setShowPin] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [notice, setNotice] = useState("");
  const [stage, setStage] = useState("form"); // form | gift | opened
  const [session, setSession] = useState(null); // { name, token }
  const [result, setResult] = useState(null); // { name, gives, from }
  const [lid, setLid] = useState(false);
  const timer = useRef(null);
  const stageRef = useRef("form");
  stageRef.current = stage;

  const nowServer = () => (anchor.current ? anchor.current.server + (performance.now() - anchor.current.perf) : 0);

  const sync = useCallback(async () => {
    try {
      const r = await fetch("/api/santa", { cache: "no-store" });
      const j = await r.json();
      if (!r.ok) throw new Error();
      anchor.current = { server: j.now, perf: performance.now() };
      setInfo({ atMs: j.atMs, at: j.at });
      setUnlocked(!!j.unlocked);
      return j;
    } catch {
      setInfo((v) => (v === undefined ? false : v));
      return null;
    }
  }, []);
  useEffect(() => { sync(); }, [sync]);

  // 1-second heartbeat. When the countdown reaches zero, ask the server (at most every 2 s) instead of trusting any local clock.
  useEffect(() => {
    if (!info) return;
    const t = setInterval(() => {
      setTick((n) => n + 1);
      if (!unlocked && nowServer() >= info.atMs && performance.now() - lastCheck.current > 2000) {
        lastCheck.current = performance.now();
        sync();
      }
    }, 1000);
    return () => clearInterval(t);
  }, [info, unlocked, sync]);

  const hide = useCallback((message = "") => {
    clearTimeout(timer.current);
    setResult(null); setSession(null); setLid(false); setPin(""); setId(""); setShowPin(false); setErr("");
    setNotice(message); setStage("form");
  }, []);

  useEffect(() => {
    if (stage === "form") return;
    timer.current = setTimeout(() => hide("Keputusan disembunyikan automatik selepas 2 minit. Masukkan kod rahsia untuk melihat semula."), AUTO_HIDE_MS);
    return () => clearTimeout(timer.current);
  }, [stage, hide]);

  useEffect(() => {
    const onVis = () => { if (document.hidden && stageRef.current !== "form") hide("Keputusan disembunyikan kerana anda meninggalkan halaman ini."); };
    const onShow = (e) => { if (e.persisted && stageRef.current !== "form") hide("Keputusan disembunyikan."); };
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("pagehide", onVis);
    window.addEventListener("pageshow", onShow);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("pagehide", onVis);
      window.removeEventListener("pageshow", onShow);
    };
  }, [hide]);

  async function submit(e) {
    e.preventDefault();
    setErr(""); setNotice("");
    if (!unlocked) return;
    if (!id) return setErr("Sila pilih nama anda daripada senarai.");
    if (!/^\d{4}$/.test(pin)) return setErr("Kod rahsia mesti 4 digit nombor sahaja.");
    setBusy(true);
    try {
      const r = await fetch("/api/santa/reveal", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, pin }), cache: "no-store" });
      const j = await r.json().catch(() => ({}));
      if (r.ok) { setPin(""); setSession({ name: j.name, token: j.token }); setStage("gift"); }
      else if (j.locked && r.status === 403) { setUnlocked(false); sync(); setErr("Hadiah misteri belum dibuka. Sila tunggu sehingga masa yang ditetapkan."); }
      else if (r.status === 429 || j.locked) setErr(`Terlalu banyak percubaan salah. Akaun dikunci sementara. Cuba lagi dalam ${fmtDur(j.retryAfterSec || 900)}, atau minta bantuan pentadbir.`);
      else if (r.status === 401) setErr(`Nama atau kod rahsia tidak betul. Baki percubaan: ${j.attemptsLeft ?? 0}.`);
      else setErr(j.error || "Sesuatu tidak kena. Sila cuba lagi.");
    } catch {
      setErr("Tiada sambungan internet. Sila cuba lagi.");
    } finally {
      setBusy(false);
    }
  }

  async function openGift() {
    if (!session || busy) return;
    setErr(""); setBusy(true);
    sfx("shake");
    try {
      const r = await fetch("/api/santa/open", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: session.token }), cache: "no-store" });
      const j = await r.json().catch(() => ({}));
      if (r.ok) {
        setSession(null);
        setResult({ name: j.name, gives: j.gives, from: j.from });
        setStage("opened");
        setTimeout(() => setLid(true), 60);
        sfx("santa");
        fireConfetti({ count: 200, ms: 3200 });
      } else if (j.expired || r.status === 401) hide("Sesi tamat. Sila masukkan kod rahsia semula.");
      else if (j.locked) { hide("Hadiah misteri belum dibuka."); sync(); }
      else setErr(j.error || "Gagal membuka hadiah. Sila cuba lagi.");
    } catch {
      setErr("Tiada sambungan internet. Tekan hadiah sekali lagi.");
    } finally {
      setBusy(false);
    }
  }

  if (info === undefined || info === false) return null; // loading or unavailable: show nothing rather than guess

  if (stage === "gift" && session) {
    return (
      <section className="card reveal santa" aria-live="polite" data-testid="santa-gift">
        <p className="hello">Selamat datang, <strong>{session.name}</strong>! 🎄</p>
        <button type="button" className="giftbtn mystery" onClick={openGift} disabled={busy} aria-label="Tekan hadiah misteri untuk membuka">
          <GiftBox open={false} />
        </button>
        <p className="tap">Tekan hadiah misteri untuk membuka!</p>
        {err && <div className="msg err" role="alert">{err}</div>}
        <button type="button" className="btn ghost block" onClick={() => hide()}>Batal</button>
      </section>
    );
  }

  if (stage === "opened" && result) {
    return (
      <section className="card reveal santa" aria-live="polite" data-testid="santa-result">
        <GiftBox open={lid} />
        <div className={"reveal-card" + (lid ? " show" : "")}>
          <div className="ho">🎅 Ho! Ho! Ho!</div>
          <p><strong>{result.name}</strong>, inilah rahsia Santa anda!</p>
          <div className="santa-pair">
            <div className="santa-box give" data-testid="santa-gives">
              <small>Saya Memberi Hadiah Kepada</small>
              <div className="recipient">🎁 {result.gives}</div>
            </div>
            <div className="santa-box recv" data-testid="santa-from">
              <small>Saya Menerima Hadiah Daripada</small>
              <div className="recipient">🎅 {result.from}</div>
            </div>
          </div>
          <p className="greet">Selamat Hari Krismas, {result.name}! Terima kasih kerana menjadi sebahagian daripada keluarga ABUMAR. 🎄✨</p>
          <button type="button" className="btn green block" onClick={() => hide()}>Sembunyikan Keputusan</button>
          <p className="small">Keputusan akan disembunyikan automatik selepas 2 minit atau jika anda meninggalkan halaman ini.</p>
        </div>
      </section>
    );
  }

  const p = parts(info.atMs, nowServer());
  const tiles = [["Hari", p.days], ["Jam", p.hours], ["Minit", p.minutes], ["Saat", p.seconds]];
  return (
    <section className="card cd santa" aria-label="Siapa Secret Santa Saya?" data-testid="santa-card" data-state={unlocked ? "open" : "locked"}>
      <h2>🎅 Siapa Secret Santa Saya?</h2>
      {!unlocked ? (
        <>
          <div className="lockedbox" data-testid="santa-locked-box" role="img" aria-label="Hadiah misteri yang dikunci">
            <GiftBox open={false} />
            <span className="padlock" aria-hidden="true">🔒</span>
          </div>
          {!p.done ? (
            <div className="cd-tiles" role="timer" aria-label={`Baki ${p.days} hari ${p.hours} jam ${p.minutes} minit ${p.seconds} saat`} data-testid="santa-countdown">
              {tiles.map(([label, v]) => (
                <div className="cd-tile" key={label}><b data-unit={label}>{String(v).padStart(2, "0")}</b><span>{label}</span></div>
              ))}
            </div>
          ) : (
            <p className="cd-done" role="status">Membuka hadiah misteri… 🎁</p>
          )}
          <p className="cd-note" data-testid="santa-when">Dibuka pada {formatKLMalay(info.atMs)} (Waktu Malaysia)</p>
          <button type="button" className="btn block" disabled aria-disabled="true" data-testid="santa-btn">🔒 Buka Hadiah Misteri</button>
          <p className="small">Cari tahu siapa yang akan memberi hadiah kepada anda. Butang ini dibuka secara automatik pada masa di atas, mengikut jam pelayan.</p>
        </>
      ) : (
        <form onSubmit={submit} noValidate data-testid="santa-form">
          <p className="cd-done" role="status">Hadiah misteri sudah dibuka! 🎁🎄</p>
          <label htmlFor="santa-nama">Nama anda</label>
          <select id="santa-nama" className="field" value={id} onChange={(e) => setId(e.target.value)} autoComplete="off">
            <option value="">— Pilih nama anda —</option>
            {people.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
          </select>
          <label htmlFor="santa-kod">Kod rahsia (4 digit)</label>
          <div className="pin-row">
            <input id="santa-kod" className={"field" + (showPin ? " shown" : "")} type={showPin ? "text" : "password"} inputMode="numeric" pattern="[0-9]*" maxLength={4} autoComplete="off" autoCorrect="off" spellCheck={false} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 4))} placeholder="••••" />
            <button type="button" className="btn ghost toggle-pin" onClick={() => setShowPin((s) => !s)} aria-pressed={showPin}>{showPin ? "Sorok" : "Tunjuk"}</button>
          </div>
          <button type="submit" className="btn block" disabled={busy || !people.length} data-testid="santa-btn">🎁 {busy ? "Sila tunggu…" : "Buka Hadiah Misteri"}</button>
          {notice && <div className="msg info" role="status">{notice}</div>}
          {err && <div className="msg err" role="alert">{err}</div>}
        </form>
      )}
    </section>
  );
}
