"use client";
import { createPortal } from "react-dom";
import { useCallback, useEffect, useRef, useState } from "react";
import { loadSession, saveSession, clearSession, post } from "../../lib/rooms/client";
import ParticipantSelect from "../ParticipantSelect";
import ModeBar from "../ModeBar";
import PlayerAvatar from "../PlayerAvatar";
import { useAuth, openLogin } from "../../lib/auth-client";
import { META, roValue } from "../../lib/rooms/meta";
import DiceBoard from "./DiceBoard";
import GiftBoard from "./GiftBoard";
import NumberBoard from "./NumberBoard";
import RoundBoard from "./RoundBoard";
import CustomQuestions from "./CustomQuestions";
import { InviteBar, QrScanner, CountdownOverlay } from "./Invite";
import Art from "../arcade/Art";
import { sfx } from "../../lib/sound";
import Link from "next/link";
import { useSchedule, fmtLeft } from "../../lib/useSchedule";
import { parseInvite, gamePath } from "../../lib/rooms/invite";
import { resolveCode, joinReason } from "../JoinRoomCard";
import { setGameLock } from "../../lib/lock";
import { t } from "../../lib/i18n";
import { useLang } from "../LangProvider";

// One board component per game (add future games here).
const BOARDS = { dice: DiceBoard, gifts: GiftBoard, number: NumberBoard, quiz: RoundBoard, emoji: RoundBoard, birthday: RoundBoard };
const POLL_MS = { lobby: 2500, playing: 1500, finished: 5000 };

// Generic room shell: create/join, shared lobby, polling, reconnection. The game itself is drawn by BOARDS[room.game].
export default function RoomApp({ game = "dice" }) {
  useLang(); // re-render (without remounting) when the language changes
  const sch = useSchedule();
  const [session, setSession] = useState(null); // { code, token }
  const [room, setRoom] = useState(null);
  const [ready, setReady] = useState(false);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const anchor = useRef(null); // server clock anchored to performance.now (phone clock changes do not matter)
  const vRef = useRef(0);

  const sref = useRef(null); // the session currently in use: late responses for an older session are dropped
  useEffect(() => { sref.current = session; }, [session]);
  const restored = useRef(false);
  useEffect(() => { const s = loadSession(game); restored.current = !!s; setSession(s); setReady(true); }, [game]);
  // Navigation is locked only while this browser is in a live (not finished) room.
  const live = !!session && !!room && room.status !== "finished" && !room.closed;
  useEffect(() => { setGameLock(live); }, [live]);
  useEffect(() => () => setGameLock(false), []);
  // A finished match retires the active-session pointer (the result stays on screen, but is never auto-restored).
  useEffect(() => { if (room && room.status === "finished") clearSession(); }, [room && room.status]); // eslint-disable-line react-hooks/exhaustive-deps

  const apply = useCallback((r) => {
    if (r.now) anchor.current = { server: r.now, perf: performance.now() };
    if (r.room) { vRef.current = r.room.v; setRoom(r.room); }
  }, []);
  const leaveLocal = useCallback((m = "") => { clearSession(); sref.current = null; setSession(null); setRoom(null); vRef.current = 0; setMsg(m); }, []);
  const serverNow = () => (anchor.current ? anchor.current.server + (performance.now() - anchor.current.perf) : Date.now());

  // Lightweight polling: only while a room is open and the page is visible; slows down once the game has finished.
  useEffect(() => {
    if (!session) return;
    let dead = false, timer;
    const status = { current: room ? room.status : "lobby" }, countdown = { current: room ? !!room.startAt : false };
    async function poll() {
      if (dead) return;
      if (!document.hidden) {
        try {
          const r = await fetch(`/api/rooms/${session.code}?since=${vRef.current || ""}`, { headers: { Authorization: "Bearer " + session.token }, cache: "no-store" });
          const j = await r.json().catch(() => ({}));
          if (dead) return;
          if (r.status === 403 || r.status === 404) return leaveLocal(t("Bilik sudah tamat, ditutup atau anda telah keluar."));
          if (r.ok) {
            if (j.now) anchor.current = { server: j.now, perf: performance.now() };
            if (j.room) {
              // A restored session must be a LIVE room of THIS game, else drop it silently (never reopen an old result or another game's room).
              if (restored.current && (j.room.game !== game || j.room.status === "finished" || (j.room.you && j.room.you.id !== session.pid))) return leaveLocal();
              restored.current = false;
              vRef.current = j.room.v; status.current = j.room.status; countdown.current = !!j.room.startAt; setRoom(j.room);
              if (j.room.status === "finished") return; // stop polling: the result is final
            }
          }
        } catch {}
      }
      timer = setTimeout(poll, countdown.current ? 350 : POLL_MS[status.current] || 2500);
    }
    poll();
    const vis = () => { if (!document.hidden) { clearTimeout(timer); poll(); } };
    document.addEventListener("visibilitychange", vis);
    return () => { dead = true; clearTimeout(timer); document.removeEventListener("visibilitychange", vis); };
  }, [session, leaveLocal, game]); // eslint-disable-line react-hooks/exhaustive-deps

  const act = useCallback(async (body) => {
    if (!session) return null;
    setBusy(true); setMsg("");
    const r = await post(`/api/rooms/${session.code}`, body, session.token);
    setBusy(false);
    if (sref.current !== session) return r; // the player left this room while the request was in flight: ignore
    if (r.closed) { leaveLocal(t("Bilik ditutup.")); return r; }
    if (r.status === 403 || r.status === 404) { leaveLocal(t("Bilik sudah tamat, ditutup atau anda telah keluar.")); return r; }
    if (r.ok) apply(r); else if (!r.stale && !r.notYourTurn) setMsg(t(r.error || t("Tindakan gagal.")));
    return r;
  }, [session, apply, leaveLocal]);

  async function enter(body) {
    setBusy(true); setMsg("");
    const r = await post("/api/rooms", body);
    setBusy(false);
    if (!r.ok) { if (r.needLogin) openLogin("Bilik bermarkah: log masuk dengan kod rahsia anda untuk menyertai atau mencipta."); return setMsg(t(r.error || t("Gagal.")) + (r.full || r.nameTaken ? " " + t("Jika anda sudah berada dalam bilik ini, kembali ke tab atau telefon asal. Tanpa log masuk, bilik ini tidak boleh dipulihkan dari peranti lain; cipta atau sertai bilik baharu.") : "")); }
    const ns = { code: r.code, token: r.token, game, pid: body.pid };
    saveSession(ns); restored.current = false; sref.current = ns;
    apply(r); setSession(ns);
  }

  if (!ready) return null;
  if (!session && sch.locked(game)) return (
    <section className="card center" data-testid="game-locked">
      <h2>🔒 {t("Belum dibuka")}</h2>
      <p>{t("Permainan ini dibuka Sabtu 26 Dis 2026, 4:00 PM (waktu Malaysia).")}</p>
      <p className="bigcount" data-testid="locked-count">{sch.ready ? fmtLeft(sch.msLeft) : "…"}</p>
      <Link href="/bermain" className="btn block">{t("Kembali ke Arcade")}</Link>
    </section>
  );
  if (!session) return <Entry game={game} icon={(META[game] || META.dice).icon} onCreate={(pid, mode) => enter({ action: "create", game, pid, mode, requireReady: true })} onJoin={(code, pid, inv) => enter({ action: "join", code, pid, inv: inv || undefined })} busy={busy} msg={msg} />;
  if (!room) return <section className="card center" role="status"><p>{t("Memuatkan bilik…")}</p><button className="btn ghost" onClick={() => leaveLocal()}>{t("Batal")}</button></section>;

  const Board = BOARDS[room.game];
  return (
    <>
      <RoomHeader room={room} onExit={async () => { await act({ action: "leave" }); leaveLocal(); }} busy={busy} />
      {msg && <div className="msg err" role="alert">{msg}</div>}
      {room.status === "lobby" ? <Lobby room={room} act={act} busy={busy} serverNow={serverNow} /> : <Board room={room} act={act} busy={busy} serverNow={serverNow} />}
      {room.status !== "finished" && <PlayerFooter room={room} act={act} busy={busy} />}
    </>
  );
}

function OpenRooms({ game, pid, onJoin, busy }) {
  const [rooms, setRooms] = useState(null);
  const load = useCallback(async () => {
    try { const r = await fetch("/api/rooms?game=" + encodeURIComponent(game), { cache: "no-store" }); const j = await r.json(); setRooms(r.ok ? j.rooms || [] : []); } catch { setRooms([]); }
  }, [game]);
  useEffect(() => { load(); const iv = setInterval(() => { if (!document.hidden) load(); }, 6000); return () => clearInterval(iv); }, [load]); // light: every 6 s, only while visible
  return (
    <section className="card" data-testid="open-rooms">
      <h2>{t("Bilik Terbuka")}</h2>
      {rooms && rooms.length === 0 && <p className="small" style={{ marginTop: 0 }}>{t("Tiada bilik terbuka sekarang. Cipta bilik awam atau masukkan kod.")}</p>}
      <ul className="plist">
        {(rooms || []).map((r) => (
          <li key={r.code} data-code={r.code}><span>{t("{host} · {n}/{m} pemain", { host: r.host, n: r.players, m: r.max })}</span>
            <button type="button" className="btn small green" disabled={busy || !pid} onClick={() => onJoin(r.code, pid)} data-testid={"open-join-" + r.code}>{t("Sertai {code}", { code: r.code })}</button></li>
        ))}
      </ul>
      <button type="button" className="btn small ghost" onClick={load}>{t("↻ Muat semula senarai")}</button>
    </section>
  );
}

const GAME_NAMES = { dice: "Family Dice Race", gifts: "Mystery Gift Battle", number: "Guess the Secret Number", quiz: "ABUMAR Family Quiz", emoji: "Emoji Challenge", birthday: "Guess Family Birthday" };
async function checkInvite(code, inv) {
  try { const r = await fetch(`/api/rooms?invite=1&code=${encodeURIComponent(code)}&inv=${encodeURIComponent(inv)}`, { cache: "no-store" }); return r.ok ? await r.json() : { valid: false, reason: "gone" }; } catch { return { valid: false, reason: "gone" }; }
}

function Entry({ game, icon, onCreate, onJoin, busy, msg }) {
  useLang();
  const auth = useAuth();
  const [pick, setPid] = useState(""); // practice only: the family member picked from the dropdown (display name; not authentication)
  const official = game === "birthday";
  const pid = auth.ranked || auth.family ? auth.pid : pick; // ranked: the VERIFIED participant, never the dropdown
  const [code, setCode] = useState("");
  const [inv, setInv] = useState("");
  const [note, setNote] = useState(null); // { kind: "ok"|"err", text, href? }
  // An invite link (?r=CODE&i=INVITE): validated on the server; opens the correct game or explains why it no longer works.
  useEffect(() => {
    const sp = new URLSearchParams(window.location.search), r = sp.get("r"), i = sp.get("i");
    if (!r) return;
    const clean = () => { try { window.history.replaceState(null, "", window.location.pathname); } catch {} };
    const p = parseInvite(window.location.href, window.location.origin, null);
    if (!p.ok) { clean(); setNote({ kind: "err", text: t("Pautan jemputan tidak sah. Masukkan kod bilik secara manual.") }); return; }
    // The server decides the game and whether this room can still be joined (a bare code works; the invite part is optional).
    resolveCode(p.code).then(async (v) => {
      if (v.valid && v.game !== game) { window.location.replace(gamePath(v.game) + window.location.search); return; }
      clean();
      if (!v.valid) { setNote({ kind: "err", text: joinReason(v.reason) }); return; }
      let useInv = "";
      if (p.inv) { const iv = await checkInvite(p.code, p.inv); if (iv.valid) useInv = p.inv; }
      setCode(p.code); setInv(useInv); setNote({ kind: "ok", text: t("Jemputan sah untuk bilik {c}. Pilih nama anda dan tekan Sertai.", { c: p.code }) });
    });
  }, [game]);
  async function onScan(p) {
    if (!p.ok) { setNote({ kind: "err", text: t("QR ini untuk permainan lain: {g}.", { g: GAME_NAMES[p.game] }), href: gamePath(p.game) + `?r=${p.code}${p.inv ? "&i=" + p.inv : ""}` }); return; }
    if (!p.inv) { setCode(p.code); setInv(""); setNote({ kind: "ok", text: t("Kod bilik {c} diisi. Pilih nama anda dan tekan Sertai.", { c: p.code }) }); return; }
    const v = await checkInvite(p.code, p.inv);
    if (v.valid) { setCode(p.code); setInv(p.inv); setNote({ kind: "ok", text: t("Jemputan sah untuk bilik {c}. Pilih nama anda dan tekan Sertai.", { c: p.code }) }); }
    else setNote({ kind: "err", text: t("Jemputan ini sudah tamat atau bilik sudah bermula. Cipta bilik baharu atau minta kod daripada hos.") });
  }
  return (
    <>
      {msg && <div className="msg info" role="status">{msg}</div>}
      {note && <div className={"msg " + (note.kind === "ok" ? "info" : "err")} role="status" data-testid="invite-note">{note.text}{note.href && <> <a href={note.href} className="btnlink" data-testid="invite-goto">{t("Buka permainan itu")}</a></>}</div>}
      <ModeBar compact />
      {official && auth.family && <section className="card" data-testid="official-family"><p className="msg info" style={{ margin: 0 }}>{t("Permainan ini Bermarkah sahaja untuk peserta acara. Akaun ahli keluarga hanya untuk Mod Latihan.")}</p></section>}
      {official && !auth.ranked && !auth.family && (
        <section className="card" data-testid="official-only"><p className="msg info" style={{ marginTop: 0 }}>{t("Permainan ini rasmi dan peribadi: hanya pemain yang telah log masuk boleh mencipta atau menyertai bilik.")}</p>
          <button type="button" className="btn block" onClick={() => openLogin("Log masuk untuk bermain Guess Family Birthday.")} data-testid="official-login">{t("Log masuk")}</button></section>
      )}
      {!official && !auth.ranked && !auth.family && (
        <section className="card">
          <ParticipantSelect id="r-pid" label={t("Nama anda")} value={pick} onChange={setPid} />
          <p className="small" style={{ marginBottom: 0 }}>{t("Mod latihan: nama ini hanya untuk paparan dan tidak mengesahkan identiti.")}</p>
        </section>
      )}
      <section className="card">
        <h2>{t("Cipta Bilik Baharu")}</h2>
        <p className="small" style={{ marginTop: 0 }}>{t("Anda menjadi hos dan memilih tetapan permainan. Kongsi kod bilik dengan keluarga.")}</p>
        <button className="btn block" disabled={busy || !pid || (official && !auth.ranked)} onClick={() => onCreate(pid, auth.ranked ? "ranked" : "practice")} data-testid="room-create">{icon} {t("Cipta Bilik")}</button>
      </section>
      {!official && <OpenRooms game={game} pid={pid} onJoin={onJoin} busy={busy} />}
      <section className="card">
        <h2>{t("Sertai Bilik")}</h2>
        <label htmlFor="r-code">{t("Kod bilik (5 aksara)")}</label>
        <input id="r-code" className="field mono-in" maxLength={5} autoComplete="off" autoCapitalize="characters" value={code} onChange={(e) => { setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "")); setInv(""); }} placeholder={t("ABCDE")} />
        <button className="btn green block" disabled={busy || code.length !== 5 || !pid || (official && !auth.ranked)} onClick={() => onJoin(code, pid, inv)} data-testid="room-join">{t("🎁 Sertai")}</button>
        <div style={{ marginTop: 8 }}><QrScanner game={game} onFound={onScan} /></div>
      </section>
    </>
  );
}

function ExitDialog({ room, onCancel, onConfirm, busy }) {
  const ref = useRef(null);
  useEffect(() => { ref.current && ref.current.focus(); const k = (e) => { if (e.key === "Escape") onCancel(); }; document.addEventListener("keydown", k); return () => document.removeEventListener("keydown", k); }, [onCancel]);
  return (
    createPortal(
    <div className="modal-back" role="dialog" aria-modal="true" aria-labelledby="exit-h" data-testid="exit-dialog">
      <div className="modal-box">
        <h2 id="exit-h">{t("Keluar dari bilik?")}</h2>
        <p>{room.status === "lobby" ? t("Anda akan meninggalkan bilik ini. Anda boleh menyertai semula dengan kod bilik selagi permainan belum bermula.") : t("Jika anda keluar semasa permainan sedang berlangsung, anda mungkin kehilangan tempat dan kemajuan anda dalam perlawanan ini.")}</p>
        <div className="toolbar" style={{ justifyContent: "center" }}>
          <button type="button" className="btn ghost" ref={ref} onClick={onCancel} data-testid="exit-cancel">{t("Batal")}</button>
          <button type="button" className="btn" disabled={busy} onClick={onConfirm} data-testid="exit-confirm">{t("Ya, Keluar")}</button>
        </div>
      </div>
    </div>,
    document.body)
  );
}

function RoomHeader({ room, onExit, busy }) {
  const [copied, setCopied] = useState(false);
  const [asking, setAsking] = useState(false);
  async function copy() { try { await navigator.clipboard.writeText(room.code); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch {} }
  return (
    <section className="card center" style={{ position: "relative" }}>
      {room.status !== "finished" && <button type="button" className="exitbtn" onClick={() => setAsking(true)} data-testid="room-exit" aria-label={t("Keluar")}>← {t("Keluar")}</button>}
      {asking && <ExitDialog room={room} busy={busy} onCancel={() => setAsking(false)} onConfirm={() => { setAsking(false); onExit(); }} />}
      <p className="small" style={{ margin: 0 }}>{room.gameName} · {t("Pusingan {n}", { n: room.round })}</p>
      <div className="rcode" data-testid="room-code" aria-label={t("Kod bilik {c}", { c: room.code.split("").join(" ") })}>{room.code}</div>
      <button type="button" className="btn small ghost" onClick={copy}>{copied ? t("✔ Disalin") : t("Salin Kod")}</button>
    </section>
  );
}

function Lobby({ room, act, busy, serverNow }) {
  const host = room.you.isHost;
  const [cfg, setCfg] = useState(room.cfg);
  useEffect(() => { setCfg(room.cfg); }, [room.cfg]);
  const fields = (META[room.game] || META.dice).fields;
  const live = room.players.filter((p) => !p.left);
  const set = (k, v) => setCfg((c) => ({ ...c, [k]: v }));
  const [, tick] = useState(0);
  const counting = !!room.startAt;
  useEffect(() => { if (!counting) return; const iv = setInterval(() => tick((n) => n + 1), 200); return () => clearInterval(iv); }, [counting]);
  const others = live.filter((p) => !p.isHost), readyN = others.filter((p) => p.ready).length;
  const meP = live.find((p) => p.id === room.you.id);
  const contribOk = room.game !== "quiz" || live.every((p) => ((room.contrib || {})[p.id] || 0) >= 1);
  return (
    <>
      {counting && !host && <CountdownOverlay startAt={room.startAt} serverNow={serverNow} isHost={false} sfx={sfx} />}
      <section className="card lobbyhero" data-testid="lobby-hero">
        <div className="lh-art" aria-hidden="true"><Art id={room.game} /></div>
        <div className="lh-txt">
          <b className="lh-title">{t(room.gameName)}</b>
          <span className="small">{host ? t("Anda ialah Hos") : t("Hos: {name}", { name: (room.players.find((p) => p.isHost) || {}).name || "" })} · {t("{n}/{m} pemain", { n: live.length, m: room.cfg.maxPlayers })}</span>
          <span className="waiting" aria-hidden="true"><i /><i /><i /></span>
        </div>
      </section>
      <p className="small center" data-testid="lobby-guide">{t("Permainan akan bermula apabila semua pemain bersedia dan hos menekan Mula Permainan.")}</p>
      <div className="lobcols">
      {host && <InviteBar room={room} />}
      <section className="card" data-testid="lobby">
        <h2>{t("Lobi")} ({live.length}/{room.cfg.maxPlayers})</h2>
        <ul className="plist" aria-label={t("Senarai pemain")}>
          {live.map((p) => (
            <li key={p.id} className={p.id === room.you.id ? "me" : ""} data-ready={p.ready ? "1" : "0"}>
              <span className="nmav"><PlayerAvatar pid={p.id} name={p.name} size={28} /> <span>{p.name}{p.id === room.you.id ? " " + t("(anda)") : ""}</span></span>
              <span className="lobrow">
                {p.isHost ? <span className="badge yes">{t("Hos")}</span> : <span className={"badge " + (p.ready ? "yes" : "no")} data-testid={"ready-" + p.id}>{p.ready ? "✔ " + t("Bersedia") : t("Belum Bersedia")}</span>}
                {host && !p.isHost && !counting && <button type="button" className="btn small ghost" disabled={busy} aria-label={t("Keluarkan {name}", { name: p.name })} data-testid={"kick-" + p.id} onClick={() => { if (window.confirm(t("Keluarkan {name} daripada bilik?", { name: p.name }))) act({ action: "kick", pid: p.id }); }}>🚫</button>}
              </span>
            </li>
          ))}
        </ul>
        {others.length > 0 && <p className="small" data-testid="ready-count">{t("{a} daripada {n} bersedia", { a: readyN, n: others.length })}</p>}
        {!host && !counting && <button type="button" className={"btn block" + (meP && meP.ready ? " ghost" : " green")} disabled={busy} onClick={() => act({ action: "ready", ready: !(meP && meP.ready) })} data-testid="ready-toggle" aria-pressed={!!(meP && meP.ready)}>{meP && meP.ready ? t("Belum Bersedia") : t("✔ Saya Bersedia")}</button>}
        {counting && host && <CountdownOverlay startAt={room.startAt} serverNow={serverNow} isHost sfx={sfx} />}
        {!host && !counting && <p className="small">{t("Menunggu hos memulakan permainan…")}</p>}
      </section>
      {room.game === "quiz" && <CustomQuestions room={room} act={act} busy={busy} />}
      <section className="card" data-testid="room-settings">
        <h2>{t("Tetapan")}</h2>
        {host ? (
          <>
            <fieldset disabled={counting} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
            {fields.map((f) => f.type === "select" ? (
              <div key={f.k}>
                <label htmlFor={f.id}>{t(f.label)}</label>
                <select id={f.id} className="field" value={cfg[f.k]} onChange={(e) => set(f.k, e.target.value)}>
                  {Object.entries(f.options).map(([k, v]) => <option key={k} value={k}>{t(v)}</option>)}
                </select>
              </div>
            ) : (
              <div key={f.k}>
                <label htmlFor={f.id}>{t(f.label)} ({f.lim[0]}–{f.lim[1]})</label>
                <input id={f.id} className="field" type="number" inputMode="numeric" min={f.lim[0]} max={f.lim[1]} value={cfg[f.k]} onChange={(e) => set(f.k, e.target.value)} />
              </div>
            ))}
            <label htmlFor="s-vis">{t("Jenis bilik")}</label>
            <select id="s-vis" className="field" value={room.visibility} onChange={(e) => act({ action: "roomopts", visibility: e.target.value })} data-testid="s-vis">
              <option value="private">{t("Bilik persendirian (kod sahaja)")}</option>
              <option value="public">{t("Bilik awam (muncul dalam Bilik Terbuka)")}</option>
            </select>
            <label className="chkrow"><input type="checkbox" checked={room.requireReady} onChange={(e) => act({ action: "roomopts", requireReady: e.target.checked })} data-testid="s-req" /> {t("Semua pemain mesti Bersedia sebelum mula")}</label>
            </fieldset>
            <div className="toolbar" style={{ marginTop: 12 }}>
              <button className="btn ghost" disabled={busy || counting} onClick={() => act({ action: "config", cfg })} data-testid="room-save">{t("Simpan Tetapan")}</button>
              {counting
                ? <button className="btn ghost" disabled={busy} onClick={() => act({ action: "cancelstart" })} data-testid="room-cancelstart">{t("Batal Kiraan")}</button>
                : <button className="btn" disabled={busy || live.length < 2 || (room.requireReady && readyN < others.length) || !contribOk} onClick={() => act({ action: "start", countdown: true })} data-testid="room-start">{t("▶ Mula Permainan")}</button>}
            </div>
            {!contribOk && <p className="small" data-testid="need-contrib">{t("Menunggu semua pemain menghantar soalan keluarga…")}</p>}
            {live.length < 2 && <p className="small">{t("Perlu sekurang-kurangnya 2 pemain untuk bermula.")}</p>}
            {room.requireReady && readyN < others.length && live.length >= 2 && <p className="small">{t("Menunggu pemain menekan Bersedia…")}</p>}
          </>
        ) : (
          <ul className="plist">
            {fields.map((f) => <li key={f.k}><span>{t(f.ro)}</span><b>{roValue(f, room.cfg[f.k])}</b></li>)}
          </ul>
        )}
      </section>
      </div>
    </>
  );
}

function PlayerFooter({ room, act, busy }) {
  const host = room.you.isHost;
  return (
    <div className="toolbar" style={{ justifyContent: "center", marginTop: 8 }}>
      {host && <button className="btn ghost" disabled={busy} onClick={() => { if (window.confirm(t("Tutup bilik untuk semua pemain?"))) act({ action: "close" }); }} data-testid="room-close">{t("Tutup Bilik")}</button>}
    </div>
  );
}
