"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { loadSession, saveSession, clearSession, loadName, saveName, post } from "../../lib/rooms/client";
import { FORMATS, LIMITS } from "../../lib/rooms/dice";
import DiceBoard from "./DiceBoard";

// One board component per game (add future games here).
const BOARDS = { dice: DiceBoard };
const POLL_MS = { lobby: 2500, playing: 1500, finished: 5000 };

// Generic room shell: create/join, shared lobby, polling, reconnection. The game itself is drawn by BOARDS[room.game].
export default function RoomApp({ game = "dice" }) {
  const [session, setSession] = useState(null); // { code, token }
  const [room, setRoom] = useState(null);
  const [ready, setReady] = useState(false);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const anchor = useRef(null); // server clock anchored to performance.now (phone clock changes do not matter)
  const vRef = useRef(0);

  useEffect(() => { setSession(loadSession()); setReady(true); }, []);

  const apply = useCallback((r) => {
    if (r.now) anchor.current = { server: r.now, perf: performance.now() };
    if (r.room) { vRef.current = r.room.v; setRoom(r.room); }
  }, []);
  const leaveLocal = useCallback((m = "") => { clearSession(); setSession(null); setRoom(null); vRef.current = 0; setMsg(m); }, []);
  const serverNow = () => (anchor.current ? anchor.current.server + (performance.now() - anchor.current.perf) : Date.now());

  // Lightweight polling: only while a room is open and the page is visible; slows down once the game has finished.
  useEffect(() => {
    if (!session) return;
    let dead = false, timer;
    const status = { current: room ? room.status : "lobby" };
    async function poll() {
      if (dead) return;
      if (!document.hidden) {
        try {
          const r = await fetch(`/api/rooms/${session.code}?since=${vRef.current || ""}`, { headers: { Authorization: "Bearer " + session.token }, cache: "no-store" });
          const j = await r.json().catch(() => ({}));
          if (dead) return;
          if (r.status === 403 || r.status === 404) return leaveLocal("Bilik sudah tamat, ditutup atau anda telah keluar.");
          if (r.ok) { if (j.now) anchor.current = { server: j.now, perf: performance.now() }; if (j.room) { vRef.current = j.room.v; status.current = j.room.status; setRoom(j.room); } }
        } catch {}
      }
      timer = setTimeout(poll, POLL_MS[status.current] || 2500);
    }
    poll();
    const vis = () => { if (!document.hidden) { clearTimeout(timer); poll(); } };
    document.addEventListener("visibilitychange", vis);
    return () => { dead = true; clearTimeout(timer); document.removeEventListener("visibilitychange", vis); };
  }, [session, leaveLocal]); // eslint-disable-line react-hooks/exhaustive-deps

  const act = useCallback(async (body) => {
    if (!session) return null;
    setBusy(true); setMsg("");
    const r = await post(`/api/rooms/${session.code}`, body, session.token);
    setBusy(false);
    if (r.closed) { leaveLocal("Bilik ditutup."); return r; }
    if (r.status === 403 || r.status === 404) { leaveLocal("Bilik sudah tamat, ditutup atau anda telah keluar."); return r; }
    if (r.ok) apply(r); else if (!r.stale && !r.notYourTurn) setMsg(r.error || "Tindakan gagal.");
    return r;
  }, [session, apply, leaveLocal]);

  async function enter(body) {
    setBusy(true); setMsg("");
    const r = await post("/api/rooms", body);
    setBusy(false);
    if (!r.ok) return setMsg(r.error || "Gagal.");
    saveName(body.name); saveSession({ code: r.code, token: r.token });
    apply(r); setSession({ code: r.code, token: r.token });
  }

  if (!ready) return null;
  if (!session) return <Entry game={game} onCreate={(name) => enter({ action: "create", game, name })} onJoin={(code, name) => enter({ action: "join", code, name })} busy={busy} msg={msg} />;
  if (!room) return <section className="card center" role="status"><p>Memuatkan bilik…</p><button className="btn ghost" onClick={() => leaveLocal()}>Batal</button></section>;

  const Board = BOARDS[room.game];
  return (
    <>
      <RoomHeader room={room} />
      {msg && <div className="msg err" role="alert">{msg}</div>}
      {room.status === "lobby" ? <Lobby room={room} act={act} busy={busy} /> : <Board room={room} act={act} busy={busy} serverNow={serverNow} />}
      <PlayerFooter room={room} act={act} busy={busy} />
    </>
  );
}

function Entry({ onCreate, onJoin, busy, msg }) {
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  useEffect(() => { setName(loadName()); }, []);
  return (
    <>
      {msg && <div className="msg info" role="status">{msg}</div>}
      <section className="card">
        <h2>Cipta Bilik Baharu</h2>
        <p className="small" style={{ marginTop: 0 }}>Anda menjadi hos dan memilih tetapan permainan. Kongsi kod bilik dengan keluarga.</p>
        <label htmlFor="r-name1">Nama anda</label>
        <input id="r-name1" className="field" maxLength={20} autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} placeholder="Contoh: Aunty Teya" />
        <button className="btn block" disabled={busy || !name.trim()} onClick={() => onCreate(name)} data-testid="room-create">🎲 Cipta Bilik</button>
      </section>
      <section className="card">
        <h2>Sertai Bilik</h2>
        <label htmlFor="r-code">Kod bilik (5 aksara)</label>
        <input id="r-code" className="field mono-in" maxLength={5} autoComplete="off" autoCapitalize="characters" value={code} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))} placeholder="ABCDE" />
        <label htmlFor="r-name2">Nama anda</label>
        <input id="r-name2" className="field" maxLength={20} autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} />
        <button className="btn green block" disabled={busy || code.length !== 5 || !name.trim()} onClick={() => onJoin(code, name)} data-testid="room-join">🎁 Sertai</button>
      </section>
    </>
  );
}

function RoomHeader({ room }) {
  const [copied, setCopied] = useState(false);
  async function copy() { try { await navigator.clipboard.writeText(room.code); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch {} }
  return (
    <section className="card center">
      <p className="small" style={{ margin: 0 }}>{room.gameName} · Pusingan {room.round}</p>
      <div className="rcode" data-testid="room-code" aria-label={`Kod bilik ${room.code.split("").join(" ")}`}>{room.code}</div>
      <button type="button" className="btn small ghost" onClick={copy}>{copied ? "✔ Disalin" : "Salin Kod"}</button>
    </section>
  );
}

function Lobby({ room, act, busy }) {
  const host = room.you.isHost;
  const [cfg, setCfg] = useState(room.cfg);
  useEffect(() => { setCfg(room.cfg); }, [room.cfg]);
  const live = room.players.filter((p) => !p.left);
  const set = (k, v) => setCfg((c) => ({ ...c, [k]: v }));
  return (
    <>
      <section className="card" data-testid="lobby">
        <h2>Lobi ({live.length}/{room.cfg.maxPlayers})</h2>
        <ul className="plist" aria-label="Senarai pemain">
          {live.map((p) => <li key={p.id} className={p.id === room.you.id ? "me" : ""}><span>{p.name}{p.id === room.you.id ? " (anda)" : ""}</span>{p.isHost && <span className="badge yes">Hos</span>}</li>)}
        </ul>
        {!host && <p className="small">Menunggu hos memulakan permainan…</p>}
      </section>
      <section className="card" data-testid="room-settings">
        <h2>Tetapan</h2>
        {host ? (
          <>
            <label htmlFor="s-target">Mata sasaran ({LIMITS.target[0]}–{LIMITS.target[1]})</label>
            <input id="s-target" className="field" type="number" inputMode="numeric" min={LIMITS.target[0]} max={LIMITS.target[1]} value={cfg.target} onChange={(e) => set("target", e.target.value)} />
            <label htmlFor="s-max">Bilangan pemain maksimum ({LIMITS.maxPlayers[0]}–{LIMITS.maxPlayers[1]})</label>
            <input id="s-max" className="field" type="number" inputMode="numeric" min={LIMITS.maxPlayers[0]} max={LIMITS.maxPlayers[1]} value={cfg.maxPlayers} onChange={(e) => set("maxPlayers", e.target.value)} />
            <label htmlFor="s-turn">Masa setiap giliran (saat, {LIMITS.turnSec[0]}–{LIMITS.turnSec[1]})</label>
            <input id="s-turn" className="field" type="number" inputMode="numeric" min={LIMITS.turnSec[0]} max={LIMITS.turnSec[1]} value={cfg.turnSec} onChange={(e) => set("turnSec", e.target.value)} />
            <label htmlFor="s-fmt">Format pemenang</label>
            <select id="s-fmt" className="field" value={cfg.format} onChange={(e) => set("format", e.target.value)}>
              {Object.entries(FORMATS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            <div className="toolbar" style={{ marginTop: 12 }}>
              <button className="btn ghost" disabled={busy} onClick={() => act({ action: "config", cfg })} data-testid="room-save">Simpan Tetapan</button>
              <button className="btn" disabled={busy || live.length < 2} onClick={() => act({ action: "start" })} data-testid="room-start">▶ Mula Permainan</button>
            </div>
            {live.length < 2 && <p className="small">Perlu sekurang-kurangnya 2 pemain untuk bermula.</p>}
          </>
        ) : (
          <ul className="plist">
            <li><span>Mata sasaran</span><b>{room.cfg.target}</b></li>
            <li><span>Pemain maksimum</span><b>{room.cfg.maxPlayers}</b></li>
            <li><span>Masa giliran</span><b>{room.cfg.turnSec} saat</b></li>
            <li><span>Format pemenang</span><b>{FORMATS[room.cfg.format]}</b></li>
          </ul>
        )}
      </section>
    </>
  );
}

function PlayerFooter({ room, act, busy }) {
  const host = room.you.isHost;
  return (
    <div className="toolbar" style={{ justifyContent: "center", marginTop: 8 }}>
      <button className="btn ghost" disabled={busy} onClick={() => act({ action: "leave" })} data-testid="room-leave">Keluar Bilik</button>
      {host && <button className="btn ghost" disabled={busy} onClick={() => { if (window.confirm("Tutup bilik untuk semua pemain?")) act({ action: "close" }); }} data-testid="room-close">Tutup Bilik</button>}
    </div>
  );
}
