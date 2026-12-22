"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import PlayerAvatar from "../../components/PlayerAvatar";
import TvFx from "../../components/TvFx";
import { fmtLeft } from "../../lib/useSchedule";
import { t, getLang } from "../../lib/i18n";
import { useLang } from "../../components/LangProvider";
import { createTvMusic } from "../../lib/tvmusic";
import { fireConfetti } from "../../lib/confetti";
import { pauseAppMusic } from "../../lib/sound";

// Event TV: a LIVE, read-only family game-show board of SAFE aggregates. No login, no controls for the public, no room codes, questions,
// birthdays, gift information or private photos. Official data polls every 7 s (lightly, never overlapping, paused while the tab is hidden)
// and countdowns run on the SERVER clock. An admin can switch to a clearly marked REHEARSAL fed by one practice room (nothing is recorded).
const POLL_MS = 7000, REH_MS = 4000, STALE_MS = 25000, PAGE = 5, GIFT_DEFAULT = Date.parse("2026-12-26T15:00:00+08:00");
const PREF_KEY = "abumar_tv_prefs";
const readPrefs = () => { try { const p = JSON.parse(localStorage.getItem(PREF_KEY) || "{}"); return { fx: p.fx !== false, vol: typeof p.vol === "number" ? Math.min(1, Math.max(0, p.vol)) : 0.25, muted: !!p.muted }; } catch { return { fx: true, vol: 0.25, muted: false }; } };
const hhmm = (ms) => new Date(ms).toLocaleTimeString("en-GB", { timeZone: "Asia/Kuala_Lumpur", hour: "2-digit", minute: "2-digit" });
const avUrl = (r) => (r.av ? `/api/avatar/${r.pid}?v=${r.av}` : undefined);
const MEDAL = ["🥇", "🥈", "🥉"];

function useWide() {
  const [w, setW] = useState(true);
  useEffect(() => { const m = window.matchMedia("(min-width: 1101px)"), f = () => setW(m.matches); f(); m.addEventListener("change", f); return () => m.removeEventListener("change", f); }, []);
  return w;
}

export default function EventTV() {
  useLang();
  const [host, setHost] = useState(null), [fs, setFs] = useState(false), [, tick] = useState(0);
  const [d, setD] = useState(null), [err, setErr] = useState(false), [lastOk, setLastOk] = useState(0);
  const [admin, setAdmin] = useState(false), [mode, setMode] = useState("official"), [rcode, setRcode] = useState(""), [rin, setRin] = useState(""), [rd, setRd] = useState(null), [rpanel, setRpanel] = useState(false);
  const [prefs, setPrefs] = useState({ fx: true, vol: 0.25, muted: false }), [music, setMusic] = useState({ playing: false });
  const [win, setWin] = useState(null), [page, setPage] = useState(0);
  const wide = useWide();
  const clock = useRef(null), seen = useRef({ official: null, rehearsal: null }), fired = useRef(new Set()), winRef = useRef(null), queue = useRef([]), tv = useRef(null), crossed = useRef(new Set());
  const modeRef = useRef(mode), rcodeRef = useRef(rcode);
  modeRef.current = mode; rcodeRef.current = rcode;
  if (!tv.current && typeof window !== "undefined") tv.current = createTvMusic();
  const nowMs = () => (clock.current ? clock.current.server + (performance.now() - clock.current.perf) : 0); // server time, immune to device clock changes

  // presentation mode: rendered into <body> (outside the animated page wrapper); normal chrome hidden; prefs and sound set up
  useEffect(() => {
    document.body.classList.add("tvmode"); setHost(document.body); setPrefs(readPrefs()); pauseAppMusic();
    const f = () => setFs(!!document.fullscreenElement); document.addEventListener("fullscreenchange", f);
    const off = tv.current.subscribe((s) => setMusic({ playing: s.playing }));
    return () => { document.body.classList.remove("tvmode"); document.removeEventListener("fullscreenchange", f); off(); tv.current && tv.current.stop(); };
  }, []);
  useEffect(() => { tv.current && (tv.current.setVolume(prefs.vol), tv.current.setMuted(prefs.muted)); try { localStorage.setItem(PREF_KEY, JSON.stringify(prefs)); } catch {} }, [prefs]);
  useEffect(() => { fetch("/api/admin/session", { cache: "no-store" }).then((r) => r.json()).then((j) => setAdmin(!!(j && j.admin === true))).catch(() => {}); }, []);

  // new official match(es) -> one highlight (and confetti + cue) per match reference; the first load only records what is already there
  const celebrate = useCallback((list, key) => {
    const s = seen.current;
    if (s[key] === null) { s[key] = new Set(list.map((m) => m.ref)); return; }
    const fresh = list.filter((m) => !s[key].has(m.ref) && !fired.current.has(key + m.ref));
    list.forEach((m) => s[key].add(m.ref));
    fresh.sort((a, b) => a.at - b.at).forEach((m) => { fired.current.add(key + m.ref); if (m.winners && m.winners.length) queue.current.push(m); });
    if (queue.current.length && !winRef.current) { const nx = queue.current.shift(); winRef.current = nx; setWin(nx); } // shift outside any state updater (updaters may run twice)
  }, []);
  useEffect(() => {
    if (!win) return;
    if (prefs.fx) fireConfetti({ count: 90, ms: 2400, z: 10001, palette: ["#D9BA76", "#691A2C", "#173F30", "#FFE1D2", "#D8F3E4"] });
    tv.current && tv.current.cue();
    const to = setTimeout(() => { const nx = queue.current.length ? queue.current.shift() : null; winRef.current = nx; setWin(nx); }, 5200);
    return () => clearTimeout(to);
  }, [win]); // eslint-disable-line react-hooks/exhaustive-deps

  // polling: one request at a time, chained timers (no overlap), paused while hidden, resumed on visibility / reconnect
  // (an unfinished rehearsal room counts as 'nothing yet', so its later result fires once)
  const kick = useRef(null); // lets entering rehearsal fetch at once instead of waiting for the next poll
  useEffect(() => {
    let dead = false, timer = null, busy = false; // per-effect flag: one request at a time, and a remount never inherits a stale one
    const run = async () => {
      if (dead || document.hidden || busy) return;
      busy = true;
      const reh = modeRef.current === "rehearsal" && rcodeRef.current;
      try {
        const t0 = performance.now();
        if (reh) {
          const r = await fetch("/api/admin/rehearsal?code=" + encodeURIComponent(rcodeRef.current), { cache: "no-store" });
          if (r.status === 401) { if (!dead) { setAdmin(false); setMode("official"); setRd(null); } }
          else { const j = await r.json(); if (!dead && r.ok && j.ok) { setRd(j); celebrate(j.top ? j.recent : [], "rehearsal"); } }
        }
        const r2 = await fetch("/api/event-tv", { cache: "no-store" }), j2 = await r2.json();
        if (!dead && r2.ok && j2.ok) {
          clock.current = { server: j2.now + (performance.now() - t0) / 2, perf: performance.now() };
          setD(j2); setErr(false); setLastOk(Date.now()); celebrate(j2.recent, "official");
        } else if (!dead) setErr(true);
      } catch { if (!dead) setErr(true); }
      busy = false;
    };
    const loop = async () => { await run(); if (!dead) timer = setTimeout(loop, modeRef.current === "rehearsal" ? REH_MS : POLL_MS); };
    const wake = () => { if (!document.hidden) { clearTimeout(timer); loop(); } };
    kick.current = wake; loop();
    const sec = setInterval(() => tick((n) => n + 1), 1000);
    const vis = () => { if (document.hidden) { tv.current && tv.current.pause(); } else { tv.current && music.playing && tv.current.resume(); wake(); } };
    document.addEventListener("visibilitychange", vis); window.addEventListener("online", wake);
    return () => { dead = true; clearTimeout(timer); clearInterval(sec); document.removeEventListener("visibilitychange", vis); window.removeEventListener("online", wake); };
  }, [celebrate]); // eslint-disable-line react-hooks/exhaustive-deps
  const hidden = typeof document !== "undefined" && document.hidden;
  // when a countdown reaches zero, fetch the server's new schedule/lock state right away instead of waiting for the next poll
  const targets = d ? [Date.parse(d.giftAt || "") || GIFT_DEFAULT, d.eventStart, d.santaAt] : [];
  const now = nowMs();
  targets.forEach((at) => { if (at && now >= at && !crossed.current.has(at)) { crossed.current.add(at); fetch("/api/event-tv", { cache: "no-store" }).then((r) => r.json()).then((j) => { if (j && j.ok) { clock.current = { server: j.now, perf: performance.now() }; setD(j); } }).catch(() => {}); } });

  const reh = mode === "rehearsal";
  const view = reh ? (rd && rd.top ? rd : null) : d;
  const top = (view && view.top) || [], recent = (view && view.recent) || [];
  const totals = view && view.totals;
  const stale = !!(err || (lastOk && Date.now() - lastOk > STALE_MS));
  const allLocked = d && d.games.every((g) => g.locked);
  const emptyMsg = reh ? t("Menunggu perlawanan latihan selesai") : allLocked ? t("Pertandingan belum bermula") : t("Menunggu keputusan pertama");
  const pages = wide ? Math.max(1, Math.ceil(recent.length / PAGE)) : 1;
  useEffect(() => { if (pages < 2) { setPage(0); return; } const iv = setInterval(() => setPage((p) => (p + 1) % pages), 8000); return () => clearInterval(iv); }, [pages]);
  const shown = wide ? recent.slice((page % pages) * PAGE, (page % pages) * PAGE + PAGE) : recent;
  const lang = getLang();
  const startMusic = () => { if (music.playing) tv.current.stop(); else tv.current.start(); };
  const enterRehearsal = () => { const c = rin.trim().toUpperCase(); if (!/^[A-HJ-NP-Z2-9]{5}$/.test(c)) return; seen.current.rehearsal = null; setRd(null); setRcode(c); setMode("rehearsal"); setTimeout(() => kick.current && kick.current(), 60); };
  const exitRehearsal = () => { setMode("official"); setRcode(""); setRd(null); seen.current.rehearsal = null; };

  const slot = (k) => top.filter((r) => r.rank === k);
  const ui = (
    <div className={"tvwrap" + (hidden ? " paused" : "") + (reh ? " reh" : "")} data-testid="event-tv" data-mode={mode} data-fx={prefs.fx ? "on" : "off"}>
      {prefs.fx && <TvFx />}
      <div className="tvin">
        <header className="tvhead">
          <div><p className="tvbrand">ABUMAR Gift Exchange · Family Gathering 2026</p><h1>{t("Siaran Acara Keluarga")}</h1></div>
          <div className="tvtools" role="toolbar" aria-label={t("Kawalan paparan TV")}>
            <Link href="/" className="tvbtn" data-testid="tv-exit">← {t("Keluar")}</Link>
            {host && document.fullscreenEnabled && <button type="button" className="tvbtn" onClick={() => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => {}))} data-testid="tv-fs" aria-pressed={fs}>{fs ? t("Tutup skrin penuh") : t("Skrin penuh")}</button>}
            <button type="button" className="tvbtn" aria-pressed={prefs.fx} onClick={() => setPrefs({ ...prefs, fx: !prefs.fx })} data-testid="tv-fx-toggle">❄ {prefs.fx ? t("Kesan: Hidup") : t("Kesan: Mati")}</button>
            <button type="button" className="tvbtn" aria-pressed={music.playing} onClick={startMusic} data-testid="tv-music">{music.playing ? "⏸ " + t("Jeda Muzik") : "▶ " + t("Main Muzik")}</button>
            <button type="button" className="tvbtn" aria-pressed={prefs.muted} onClick={() => setPrefs({ ...prefs, muted: !prefs.muted })} data-testid="tv-mute">{prefs.muted ? "🔇 " + t("Senyap") : "🔊 " + t("Bunyi")}</button>
            <label className="tvvol"><span className="sr-only">{t("Kelantangan")}</span><input type="range" min="0" max="100" value={Math.round(prefs.vol * 100)} onChange={(e) => setPrefs({ ...prefs, vol: Number(e.target.value) / 100 })} data-testid="tv-vol" aria-label={t("Kelantangan")} /></label>
            {admin && <button type="button" className="tvbtn tvadm" aria-pressed={rpanel || reh} onClick={() => setRpanel((v) => !v)} data-testid="tv-reh-open">🧪 {t("Ujian")}</button>}
          </div>
        </header>
        {admin && (rpanel || reh) && (
          <section className="tvreh" data-testid="tv-reh-panel" aria-label={t("Mod ujian (admin)")}>
            <b className="tvrehtag" data-testid="tv-reh-tag">REHEARSAL / UJIAN</b>
            <span>{t("Bukan keputusan rasmi. Bilik latihan sahaja; tiada markah, XP, pingat atau rekod disimpan.")}</span>
            {!reh ? (
              <form className="tvrehform" onSubmit={(e) => { e.preventDefault(); enterRehearsal(); }}>
                <label className="sr-only" htmlFor="tv-reh-code">{t("Kod bilik latihan")}</label>
                <input id="tv-reh-code" className="tvcode" maxLength={5} value={rin} onChange={(e) => setRin(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))} placeholder="ABCDE" autoComplete="off" data-testid="tv-reh-code" />
                <button type="submit" className="tvbtn" disabled={rin.length !== 5} data-testid="tv-reh-start">{t("Mula ujian")}</button>
              </form>
            ) : (
              <span className="tvrehform" data-testid="tv-reh-status">{rcode} · {rd ? (rd.found ? (rd.status === "finished" ? t("selesai") : rd.status === "lobby" ? t("menunggu pemain") : t("sedang bermain")) + " · " + t("{n} pemain", { n: rd.players }) : rd.reason === "ranked" ? t("Bilik bermarkah tidak boleh digunakan untuk ujian.") : t("Bilik tidak ditemui.")) : "…"}
                <button type="button" className="tvbtn" onClick={exitRehearsal} data-testid="tv-reh-exit">{t("Keluar ujian")}</button></span>
            )}
          </section>
        )}
        {stale && <p className="tvwarn" role="status" data-testid="tv-stale">{t("Sambungan terputus. Mencuba semula…")}{lastOk ? " · " + t("Data terakhir {x}", { x: new Date(lastOk).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit" }) }) : ""}</p>}
        {win && (
          <div className="tvwin" role="status" aria-live="polite" data-testid="tv-win" key={win.ref}>
            <span className="tvwinicon">🏆</span><span><b>{win.gameName}</b> · {win.winners.map((w) => w.name).join(" & ")}{win.winners[0] && typeof win.winners[0].score === "number" ? " · " + win.winners[0].score : ""}</span>
          </div>
        )}
        {!d ? <p className="tvbig" aria-busy="true">{t("Memuatkan…")}</p> : (
          <div className="tvgrid">
            <section className="tvcard tvsched" data-testid="tv-clock">
              <h2>{t("Jadual")}</h2>
              {[[Date.parse(d.giftAt || "") || GIFT_DEFAULT, t("Pertukaran hadiah"), "tv-gift"], [d.eventStart, t("Permainan baharu dibuka"), "tv-open"], [d.santaAt, t("Siapa Pemberi Hadiah Saya?"), "tv-reveal"]].sort((x, y) => x[0] - y[0]).map(([at, label, id]) => (
                <div className="tvrow" key={id} data-testid={id} data-at={at}><span className="tvlabel"><small className="tvtime">{hhmm(at)}</small><span>{label}</span></span><b>{at - now > 0 ? fmtLeft(at - now) : t("Sudah bermula")}</b></div>))}
              <ul className="tvgames">{d.games.map((g) => <li key={g.id} data-testid={"tv-game-" + g.id} data-locked={g.locked ? "1" : "0"}><span>{g.name}</span><em className={"tvlock " + (g.locked ? "lock" : "open")}>{g.locked ? "🔒 " + t("Belum dibuka") : "✅ " + t("Dibuka")}</em></li>)}</ul>
            </section>
            <section className="tvcard tvpodium" data-testid="tv-board">
              <h2>{t("Juara Keluarga")}</h2>
              <div className="tvpod" data-testid="tv-podium">
                {[2, 1, 3].map((k) => { const es = slot(k); return (
                  <div className={"tvslot s" + k} key={k} data-testid={"tv-slot-" + k}>
                    <div className="tvslotpeople">
                      {es.slice(0, 3).map((r) => (
                        <div className="tvwinner" key={r.pid} data-testid={"tv-pod-" + r.pid}>
                          <PlayerAvatar pid={r.pid} name={r.name} size={k === 1 ? 84 : 64} preset="" src={avUrl(r)} only ring={k === 1 ? "#D9BA76" : undefined} />
                          <b className="tvname">{r.name}</b>
                          <span className="tvcounts">🥇{r.gold} 🥈{r.silver} 🥉{r.bronze}</span>
                        </div>))}
                      {es.length > 3 && <span className="tvmore">+{es.length - 3}</span>}
                      {!es.length && <span className="tvempty" aria-label={t("Tempat kosong")}>—</span>}
                    </div>
                    <div className="tvped" aria-hidden="true"><span>{MEDAL[k - 1]}</span><b>{k}</b></div>
                  </div>); })}
              </div>
              {!top.length && <p className="tvmuted tvnote" data-testid="tv-empty">{emptyMsg}</p>}
              <p className="tvmuted tvtotal" data-testid="tv-totals">{totals ? t("{m} perlawanan selesai · {p} pemain telah bermain", { m: totals.matches, p: totals.players }) : ""}{!reh && d.totals.participants ? " · " + t("{n} peserta acara", { n: d.totals.participants }) : ""}</p>
            </section>
            <section className="tvcard tvrecent" data-testid="tv-recent">
              <h2>{t("Pemenang Terkini")}</h2>
              {!recent.length ? <p className="tvmuted" data-testid="tv-recent-empty">{reh ? emptyMsg : allLocked ? t("Pertandingan belum bermula") : t("Menunggu keputusan pertama")}</p> : (
                <>
                  <ul className="tvlist" data-testid="tv-recent-list">{shown.map((m) => (
                    <li key={m.ref} data-testid="tv-match" data-ref={m.ref}>
                      <span className="tvgame">{m.gameName}</span>
                      <span className="tvwho">🏆 {m.winners.length ? m.winners.map((w) => w.name).join(" & ") : "—"}{m.winners[0] && typeof m.winners[0].score === "number" ? <small> · {m.winners[0].score}</small> : null}</span>
                      <span className="tvmuted">{t("{n} pemain", { n: m.players })}</span>
                    </li>))}</ul>
                  {pages > 1 && <p className="tvmuted tvpages" data-testid="tv-pages">{(page % pages) + 1} / {pages}</p>}
                </>
              )}
            </section>
          </div>
        )}
        <footer>{lang === "en" ? "One Family. One Gathering. Endless Memories." : "Satu Keluarga. Satu Perhimpunan. Kenangan Tanpa Hujung."}</footer>
      </div>
    </div>
  );
  return host ? createPortal(ui, host) : null;
}
