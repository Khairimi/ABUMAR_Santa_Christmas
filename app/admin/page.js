"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { fmtDur } from "../../lib/format";
import { formatKL, formatKLMalay, isoToKlInputs, parts } from "../../lib/countdown";
import { GAMES } from "../../lib/scores";

const fmt = (t) =>
  new Date(t).toLocaleString("ms-MY", { timeZone: "Asia/Kuala_Lumpur", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

const eventLink = () => (typeof window !== "undefined" ? window.location.origin + "/" : "");

function waMessage(name, pin) {
  return `🎄 ABUMAR Secret Santa 2026

Hai ${name}!

Kod rahsia anda ialah: ${pin}

Buka link yang dikongsikan dalam group keluarga, pilih nama anda dan masukkan kod rahsia ini untuk mengetahui penerima hadiah anda.

Bajet hadiah: RM10.

Jangan kongsi kod ini dengan orang lain ya! 🎁`;
}

const reminderMsg = (name) => `🎄 ABUMAR Secret Santa 2026

Hai ${name}! Peringatan mesra: anda belum membuka hadiah rahsia anda 🎁

Buka ${eventLink()}, pilih nama anda dan masukkan kod rahsia 4 digit yang telah dihantar kepada anda.

Bajet hadiah: RM10.
Kod hilang? Beritahu pentadbir ya!`;

const groupReminderMsg = (names) => `🎄 ABUMAR Secret Santa 2026

Peringatan mesra kepada yang belum membuka hadiah rahsia: ${names.join(", ")} 🎁

Buka ${eventLink()}, pilih nama anda dan masukkan kod rahsia 4 digit yang dihantar kepada anda secara peribadi.

Bajet hadiah: RM10. Kod hilang? Beritahu pentadbir ya!`;

const repairMsg = (name, removedNames, wasRevealed) => `🎄 ABUMAR Secret Santa 2026

Hai ${name}! Maklumat penting:

${removedNames.join(" dan ")} tidak lagi menyertai pertukaran hadiah tahun ini, jadi penerima hadiah anda telah dikemas kini.

Kod rahsia anda TIDAK berubah. Buka ${eventLink()}, pilih nama anda, masukkan kod rahsia yang sama dan tekan hadiah untuk melihat penerima baharu anda.
${wasRevealed ? "\nPenerima yang anda lihat sebelum ini tidak lagi sah. Sila abaikannya.\n" : ""}
Bajet hadiah kekal RM10. Terima kasih atas kefahaman anda! 🎁`;

const repairGroupMsg = (removedNames, n) => `🎄 ABUMAR Secret Santa 2026: Pengumuman

${removedNames.join(" dan ")} tidak lagi menyertai pertukaran hadiah tahun ini. Peserta kini seramai ${n} orang (bajet RM10 seorang).

Hanya beberapa peserta yang terkesan dan mereka akan dimaklumkan secara peribadi. Kod rahsia peserta lain TIDAK berubah dan penerima hadiah anda kekal sama melainkan anda dimaklumkan.

Terima kasih! 🎁`;

const fullResultsMsg = (rows) => `🎄 ABUMAR Secret Santa 2026: Keputusan Penuh Undian

${rows.map((r) => `${r.no}. ${r.giver} → ${r.recipient}`).join("\n")}

🔒 RAHSIA. Jangan kongsi senarai ini dengan peserta lain. Bajet RM10 seorang.`;

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  }
}

function Modal({ title, children, onClose }) {
  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label={title} onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h2>{title}</h2>
        {children}
      </div>
    </div>
  );
}

export default function Admin() {
  const [phase, setPhase] = useState("loading"); // loading | login | dash
  const [pw, setPw] = useState("");
  const [loginErr, setLoginErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [data, setData] = useState(null);
  const [stale, setStale] = useState(false); // last refresh failed: data may be old
  const [updatedAt, setUpdatedAt] = useState(0);
  const [tick, setTick] = useState(Date.now());
  const [pins, setPins] = useState({}); // plaintext PINs live ONLY here, in memory, until the page closes or the session ends
  const [shownPins, setShownPins] = useState({});
  const [showRecipients, setShowRecipients] = useState(false);
  const [note, setNote] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [manual, setManual] = useState(null);
  const [rename, setRename] = useState(null);
  const [tab, setTab] = useState("ringkasan");
  const [q, setQ] = useState("");
  const [fView, setFView] = useState("semua");
  const [fPin, setFPin] = useState("semua");
  const [integrity, setIntegrity] = useState(null);
  const [full, setFull] = useState(null); // full draw result: only held in memory while the admin has chosen to reveal it
  const [boards, setBoards] = useState(null);
  const [evDate, setEvDate] = useState("");
  const [evTime, setEvTime] = useState("");
  const offset = useRef(0);
  const [sd, setSd] = useState({ date: "", time: "", phrase: "" }); // Mystery Santa schedule editor
  const [sNow, setSNow] = useState(0);
  const [rm, setRm] = useState({ sel: [], plan: null, phrase: "", busy: false });

  // Ends the admin session on screen: wipes every piece of admin data held in memory.
  const expire = useCallback((msg) => {
    setData(null); setPins({}); setShownPins({}); setIntegrity(null); setBoards(null); setFull(null);
    setShowRecipients(false); setConfirm(null); setRename(null); setManual(null); setNote(null);
    setRm({ sel: [], plan: null, phrase: "", busy: false });
    setLoginErr(msg || "Sesi tamat. Sila log masuk semula.");
    setPhase("login");
  }, []);

  // One place for every request: network failures and expired sessions are handled here.
  const call = useCallback(async (path, body) => {
    try {
      const r = await fetch(path, {
        method: body ? "POST" : "GET",
        headers: body ? { "Content-Type": "application/json" } : undefined,
        body: body ? JSON.stringify(body) : undefined,
        cache: "no-store",
      });
      const j = await r.json().catch(() => ({}));
      if (r.status === 401 && path.startsWith("/api/admin/") && !path.endsWith("/login")) { expire("Sesi pentadbir telah tamat. Data dipadam daripada skrin. Sila log masuk semula."); return { ok: false, status: 401, expired: true }; }
      return { ok: r.ok, status: r.status, ...j };
    } catch {
      return { ok: false, status: 0, network: true, error: "Tiada sambungan internet. Semak rangkaian anda dan cuba lagi." };
    }
  }, [expire]);

  const refresh = useCallback(async (silent) => {
    const r = await call("/api/admin/state");
    if (r.expired) return;
    if (r.status === 401) { setPhase("login"); return; }
    if (!r.ok) {
      setStale(true);
      if (!silent) setNote({ kind: "err", text: r.error || "Gagal memuatkan data." });
      return;
    }
    offset.current = r.serverNow - Date.now();
    setData(r);
    setStale(false);
    setUpdatedAt(Date.now());
    setEvDate((d) => d || isoToKlInputs(r.event || "").date);
    setEvTime((t) => t || isoToKlInputs(r.event || "").time);
    setSd((x) => (x.date ? x : { ...x, ...isoToKlInputs(r.santa.at) }));
    setPhase("dash");
  }, [call]);

  useEffect(() => { refresh(); }, [refresh]);

  // session lifetime: when the cookie runs out the screen is cleared even if the admin did nothing
  useEffect(() => {
    if (!data) return;
    const ms = data.sessionExpiresAt - (Date.now() + offset.current);
    const t = setTimeout(() => expire("Sesi pentadbir telah tamat. Sila log masuk semula."), Math.max(0, ms));
    return () => clearTimeout(t);
  }, [data?.sessionExpiresAt, expire]); // eslint-disable-line react-hooks/exhaustive-deps

  // quiet auto-refresh every minute, and when the phone comes back to this tab
  useEffect(() => {
    if (phase !== "dash") return;
    const t = setInterval(() => { if (!document.hidden) refresh(true); }, 60000);
    const v = () => { if (!document.hidden) refresh(true); };
    document.addEventListener("visibilitychange", v);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", v); };
  }, [phase, refresh]);

  // live lockout countdown
  const anyLocked = data && data.lockedCount > 0;
  useEffect(() => {
    if (!anyLocked) return;
    const t = setInterval(() => setTick(Date.now()), 1000);
    return () => clearInterval(t);
  }, [anyLocked]);

  const loadIntegrity = useCallback(async () => {
    const r = await call("/api/admin/integrity");
    if (r.ok) setIntegrity(r); else if (!r.expired) setNote({ kind: "err", text: r.error || "Semakan gagal." });
  }, [call]);
  const loadBoards = useCallback(async () => {
    const r = await call("/api/admin/leaderboard");
    if (r.ok) setBoards(r.boards); else if (!r.expired) setNote({ kind: "err", text: r.error || "Gagal memuatkan papan markah." });
  }, [call]);
  useEffect(() => {
    if (phase !== "dash") return;
    if (tab === "integriti") loadIntegrity();
    if (tab === "markah") loadBoards();
  }, [tab, phase, loadIntegrity, loadBoards]);

  const revealFull = useCallback(async () => {
    const r = await call("/api/admin/results");
    if (r.ok) setFull(r); else if (!r.expired) setNote({ kind: "err", text: r.noDraw ? "Undian belum dibuat." : r.error || "Gagal memuatkan keputusan." });
  }, [call]);
  useEffect(() => { if (tab !== "keputusan") setFull(null); }, [tab]); // leaving the tab hides the results again

  useEffect(() => {
    if (tab !== "santa") return;
    const t = setInterval(() => setSNow(Date.now() + offset.current), 1000);
    setSNow(Date.now() + offset.current);
    return () => clearInterval(t);
  }, [tab]);

  async function login(e) {
    e.preventDefault();
    setLoginErr("");
    setBusy(true);
    const r = await call("/api/admin/login", { password: pw });
    setBusy(false);
    if (r.ok) { setPw(""); await refresh(); return; }
    setLoginErr(r.status === 429 ? `Terlalu banyak percubaan. Cuba lagi dalam ${fmtDur(r.retryAfterSec || 900)}.` : r.error || "Gagal log masuk.");
  }

  async function logout() {
    await call("/api/admin/logout", {});
    expire("Anda telah log keluar.");
  }

  async function act(body, okText) {
    setBusy(true);
    const r = await call("/api/admin/action", body);
    setBusy(false);
    if (r.expired) return null;
    if (!r.ok) { setNote({ kind: "err", text: r.error || "Tindakan gagal." }); await refresh(true); return null; }
    if (okText) setNote({ kind: "ok", text: okText });
    await refresh(true);
    return r;
  }

  const doDraw = () => setConfirm({
    title: "Buat undian sekarang?",
    text: "Undian dibuat SEKALI SAHAJA dan dikunci. Selepas ini ia tidak boleh diundi semula.",
    run: () => act({ action: "draw", confirm: "UNDI" }, "Undian selesai dan dikunci. Sekarang jana kod rahsia dan hantar melalui WhatsApp."),
  });

  const genAll = () => setConfirm({
    title: "Jana semua kod rahsia?",
    text: (data && data.pinCount > 0 ? "AMARAN: kod rahsia sudah dijana dan mungkin sudah dihantar. Jika diteruskan, SEMUA kod lama akan tidak sah dan semua orang perlu dihantar kod baharu. Jika hanya seorang perlu kod baharu, gunakan Jana Semula untuk orang itu di tab Peserta. " : "") + `Semua kod lama akan tidak sah dan ${data ? data.total : ""} kod baharu dijana. Penerima hadiah TIDAK berubah. Kod hanya dipaparkan sekali di halaman ini.`,
    run: async () => {
      const r = await act({ action: "pin", all: true }, `${data ? data.total : ""} kod rahsia baharu dijana. Salin mesej WhatsApp untuk setiap orang sebelum menutup halaman ini.`);
      if (r) setPins(r.pins);
    },
  });

  const togglePick = (id) => setRm((s) => ({ ...s, plan: null, phrase: "", sel: s.sel.includes(id) ? s.sel.filter((x) => x !== id) : [...s.sel, id] }));

  async function previewRemoval() {
    setRm((s) => ({ ...s, busy: true }));
    const r = await call("/api/admin/action", { action: "repair-preview", remove: rm.sel });
    if (r.expired) return;
    if (!r.ok) { setRm((s) => ({ ...s, busy: false, plan: null })); setNote({ kind: "err", text: r.error || "Pratonton gagal." }); return; }
    setRm((s) => ({ ...s, busy: false, plan: r, phrase: "" }));
  }

  async function applyRemoval() {
    const plan = rm.plan;
    setRm((s) => ({ ...s, busy: true }));
    const r = await call("/api/admin/action", { action: "repair-apply", planId: plan.planId, confirm: rm.phrase });
    if (r.expired) return;
    if (!r.ok) {
      setRm((s) => ({ ...s, busy: false, plan: r.stale ? null : s.plan, phrase: "" }));
      setNote({ kind: "err", text: r.error || "Perubahan gagal. Tiada apa-apa diubah." });
      await refresh(true);
      return;
    }
    setPins((p) => { const n = { ...p }; plan.removed.forEach((x) => delete n[x.id]); return n; });
    setRm({ sel: [], plan: null, phrase: "", busy: false });
    setNote({ kind: "ok", text: `Selesai. ${r.activeCount} peserta aktif, bajet dirancang RM${r.plannedBudget}. ${r.changed.length} penugasan berubah. Salin mesej pemberitahuan di bawah.` });
    await refresh(true);
    setIntegrity(null);
  }

  const genOne = (row) => setConfirm({
    title: `${row.hasPin ? "Jana semula" : "Jana"} kod untuk ${row.name}?`,
    text: "Kod lama (jika ada) akan tidak sah dan akaun dibuka kuncinya. Penerima hadiah tidak berubah.",
    run: async () => {
      const r = await act({ action: "pin", id: row.id }, `Kod baharu untuk ${row.name} dijana.`);
      if (r) setPins((p) => ({ ...p, ...r.pins }));
    },
  });

  async function copy(text, okText) {
    if (await copyText(text)) setNote({ kind: "ok", text: okText });
    else setManual(text);
  }

  async function exportCsv() {
    setBusy(true);
    try {
      const r = await fetch("/api/admin/export", { cache: "no-store" });
      if (r.status === 401) { expire("Sesi pentadbir telah tamat. Sila log masuk semula."); return; }
      if (!r.ok) throw new Error();
      const url = URL.createObjectURL(await r.blob());
      const a = document.createElement("a");
      a.href = url; a.download = "abumar-secret-santa-status.csv";
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      setNote({ kind: "ok", text: "Fail CSV dimuat turun. Simpan dengan selamat." });
    } catch {
      setNote({ kind: "err", text: "Gagal memuat turun fail. Cuba lagi." });
    } finally {
      setBusy(false);
    }
  }

  async function exportResultsCsv() {
    setBusy(true);
    try {
      const r = await fetch("/api/admin/results?format=csv", { cache: "no-store" });
      if (r.status === 401) { expire("Sesi pentadbir telah tamat. Sila log masuk semula."); return; }
      if (!r.ok) throw new Error();
      const url = URL.createObjectURL(await r.blob());
      const a = document.createElement("a");
      a.href = url; a.download = "abumar-secret-santa-keputusan-penuh.csv";
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      setNote({ kind: "ok", text: "CSV keputusan dimuat turun. Fail ini mengandungi SEMUA penerima, simpan dengan selamat." });
    } catch {
      setNote({ kind: "err", text: "Gagal memuat turun fail. Cuba lagi." });
    } finally {
      setBusy(false);
    }
  }

  const rows = useMemo(() => {
    if (!data) return [];
    const n = q.trim().toLowerCase();
    return data.rows.filter((r) =>
      (!n || r.name.toLowerCase().includes(n)) &&
      (fView === "semua" || (fView === "dibuka" ? !!r.viewedAt : !r.viewedAt)) &&
      (fPin === "semua" || (fPin === "dijana" ? r.hasPin : !r.hasPin)));
  }, [data, q, fView, fPin]);

  // ---------------- screens ----------------
  if (phase === "loading") return <div className="wrap" style={{ padding: 40, textAlign: "center" }}>Memuatkan…</div>;

  if (phase === "login") {
    return (
      <>
        <div className="adminbar"><div className="wrap"><h1>🔐 Pentadbir — Secure Admin Console</h1></div></div>
        <main className="wrap">
          <form className="card" onSubmit={login} style={{ marginTop: 20 }}>
            <h2>Log Masuk Pentadbir</h2>
            <label htmlFor="pw">Kata laluan pentadbir</label>
            <input id="pw" className="field" type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} />
            <button className="btn block" disabled={busy || !pw}>{busy ? "Sila tunggu…" : "Log Masuk"}</button>
            {loginErr && <div className="msg err" role="alert">{loginErr}</div>}
          </form>
        </main>
      </>
    );
  }

  const d = data;
  const lockedLeft = (r) => Math.max(0, r.lockedSec - Math.floor((tick - updatedAt) / 1000));
  const notViewed = d.rows.filter((r) => !r.viewedAt);

  return (
    <>
      <div className="adminbar">
        <div className="wrap wide">
          <h1>🔐 Pentadbir — Secure Admin Console</h1>
          <div className="right">
            <p className="small">{updatedAt ? "Dikemas kini " + fmt(updatedAt) : ""}</p>
            <button className="btn small ghost" onClick={() => refresh(false)} disabled={busy}>↻ Segarkan</button>
            <button className="btn small ghost" onClick={logout}>Log Keluar</button>
          </div>
        </div>
      </div>

      <main className="wrap wide">
        {stale && <div className="stale" role="status">⚠ Data mungkin lapuk — sambungan gagal pada penyegaran terakhir. Tekan Segarkan.</div>}
        {note && <div className={"msg " + (note.kind === "ok" ? "ok" : "err")} role="status" onClick={() => setNote(null)}>{note.text}</div>}

        <div className="atabs" role="tablist" aria-label="Bahagian pentadbir">
          {[["ringkasan", "Ringkasan"], ["peserta", "Peserta"], ["integriti", "Integriti"], ["keputusan", "Keputusan"], ["santa", "Santa Misteri"], ["markah", "Skor Game"]].map(([k, l]) => (
            <button key={k} role="tab" aria-selected={tab === k} className={"atab" + (tab === k ? " on" : "")} onClick={() => setTab(k)}>{l}</button>
          ))}
        </div>

        {tab === "ringkasan" && (
          <>
            <div className="stats" data-testid="stats">
              <div className="stat"><b data-k="total">{d.total}</b><span>Jumlah Peserta</span></div>
              <div className="stat"><b data-k="assigned">{d.assignedCount}</b><span>Jumlah Penugasan</span></div>
              <div className="stat"><b data-k="revealed">{d.viewedCount}</b><span>Sudah Buka Hadiah</span></div>
              <div className="stat"><b data-k="notrevealed">{d.notViewedCount}</b><span>Belum Buka</span></div>
              <div className="stat"><b data-k="pins">{d.pinCount}</b><span>Kod Rahsia Dijana</span></div>
              <div className={"stat" + (d.lockedCount ? " warn" : "")}><b data-k="locked">{d.lockedCount}</b><span>Akaun Terkunci</span></div>
              <div className="stat wide">
                <b data-k="pct">{d.completionPct}%</b><span>Kemajuan Keseluruhan (sudah buka hadiah)</span>
                <div className="bar" role="progressbar" aria-valuenow={d.completionPct} aria-valuemin={0} aria-valuemax={100}><i style={{ width: d.completionPct + "%" }} /></div>
              </div>
              <div className="stat wide"><b data-k="budget">RM{d.plannedBudget}</b><span>Bajet Dirancang ({d.total} × RM10)</span><small>Anggaran rancangan sahaja, bukan perbelanjaan sebenar.</small></div>
            </div>

            <section className="card">
              <h2>Langkah Pentadbir</h2>
              <ol className="steps">
                <li><span>Tekan <b>Buat Undian</b> (sekali sahaja).</span></li>
                <li><span>Tekan <b>Jana Semua Kod Rahsia</b>.</span></li>
                <li><span>Di tab <b>Peserta</b>, tekan <b>Salin Mesej</b> dan hantar melalui WhatsApp peribadi.</span></li>
                <li><span>Kongsi pautan acara dalam group keluarga.</span></li>
              </ol>
              <div className="toolbar" style={{ marginTop: 14 }}>
                <button className="btn" onClick={doDraw} disabled={busy || d.drawn}>{d.drawn ? `✔ Undian dikunci (${fmt(d.drawnAt)})` : "🎲 Buat Undian"}</button>
                <button className="btn green" onClick={genAll} disabled={busy}>🔑 Jana Semua Kod Rahsia</button>
                <button className="btn ghost" onClick={() => setShowRecipients((s) => !s)}>{showRecipients ? "Sorok Penerima" : "Tunjuk Penerima"}</button>
              </div>
              <div className="msg info">Kod rahsia disimpan secara selamat (tidak boleh dibaca semula) dan hanya kelihatan sekali selepas dijana. Jika hilang, tekan <b>Jana Semula</b> untuk orang itu — penerima hadiah tidak berubah.</div>
            </section>

            <section className="card">
              <h2>Tarikh Pertukaran Hadiah</h2>
              <p className="small" style={{ marginTop: 0 }}>{d.event ? `Ditetapkan: ${formatKL(Date.parse(d.event))} (Waktu Malaysia)` : "Belum ditetapkan — kiraan detik tidak dipaparkan kepada keluarga."}</p>
              <div className="evrow">
                <div><label htmlFor="evd">Tarikh</label><input id="evd" className="field" type="date" value={evDate} onChange={(e) => setEvDate(e.target.value)} /></div>
                <div><label htmlFor="evt">Masa</label><input id="evt" className="field" type="time" value={evTime} onChange={(e) => setEvTime(e.target.value)} /></div>
              </div>
              <div className="toolbar" style={{ marginTop: 12 }}>
                <button className="btn green" disabled={busy || !evDate || !evTime} onClick={() => act({ action: "set-event", date: evDate, time: evTime }, "Tarikh pertukaran hadiah disimpan.")}>Simpan Tarikh</button>
                <button className="btn ghost" disabled={busy || !d.event} onClick={() => setConfirm({ title: "Padam tarikh?", text: "Kiraan detik akan disembunyikan daripada keluarga.", run: async () => { await act({ action: "clear-event" }, "Tarikh dipadam."); setEvDate(""); setEvTime(""); } })}>Padam Tarikh</button>
              </div>
            </section>

            <section className="card" data-testid="repair-card">
              <h2>Peserta Menarik Diri</h2>
              {d.withdrawn.length > 0 && <p className="small" style={{ marginTop: 0 }}>Telah keluar: <b>{d.withdrawn.map((w) => w.name).join(", ")}</b></p>}
              <p className="small" style={{ marginTop: 0 }}>Pilih peserta yang keluar. Undian TIDAK diulang dan kod rahsia peserta lain TIDAK berubah. Hanya penugasan yang perlu dibetulkan akan diubah. Anda akan melihat pratonton dahulu; tiada apa-apa diubah sehingga anda mengesahkan.</p>
              <div className="pickgrid" role="group" aria-label="Pilih peserta yang keluar">
                {d.rows.map((r) => (
                  <label key={r.id} className={"pick" + (rm.sel.includes(r.id) ? " on" : "")}>
                    <input type="checkbox" checked={rm.sel.includes(r.id)} onChange={() => togglePick(r.id)} data-pick={r.id} />
                    <span>{r.name}</span>
                  </label>
                ))}
              </div>
              <div className="toolbar" style={{ marginTop: 12 }}>
                <button className="btn" disabled={rm.busy || !rm.sel.length} onClick={previewRemoval} data-testid="repair-preview-btn">{rm.busy && !rm.plan ? "Sila tunggu…" : `🔍 Pratonton Perubahan (${rm.sel.length})`}</button>
              </div>

              {rm.plan && (
                <div className="repairbox" data-testid="repair-preview">
                  <h3>Pratonton (BELUM diubah)</h3>
                  <p>Keluar: <b>{rm.plan.removed.map((x) => x.name).join(", ")}</b>. Peserta aktif: <b>{rm.plan.activeBefore} → {rm.plan.activeAfter}</b>. Bajet dirancang: <b>RM{rm.plan.plannedBudgetAfter}</b>.</p>
                  {rm.plan.noDraw ? (
                    <p>Undian belum dibuat, jadi hanya senarai peserta dikemas kini.</p>
                  ) : (
                    <>
                      <ul className="rstats">
                        <li><b data-k="r-changed">{rm.plan.changed.length}</b><span>Penugasan berubah</span></li>
                        <li><b data-k="r-unchanged">{rm.plan.unchangedCount}</b><span>Penugasan kekal</span></li>
                        <li><b data-k="r-kept">{rm.plan.revealedKept}</b><span>Sudah buka &amp; kekal</span></li>
                        <li><b data-k="r-reset">{rm.plan.revealedReset}</b><span>Status buka ditetapkan semula</span></li>
                      </ul>
                      <p className="small">{rm.plan.forced} wajib berubah kerana penerima mereka keluar{rm.plan.extra > 0 ? `, ${rm.plan.extra} pelarasan tambahan supaya tiada sesiapa mendapat diri sendiri (peserta belum buka diutamakan)` : ""}.</p>
                      {rm.plan.changed.length > 0 && (
                        <ul className="affected" data-testid="repair-affected">
                          {rm.plan.changed.map((c) => (
                            <li key={c.id}>
                              <b>{c.name}</b>
                              <span className="why">{c.forced ? "Penerima lama telah keluar" : "Pelarasan tambahan"}{c.wasRevealed ? " · sudah buka (akan ditetapkan semula)" : " · belum buka"}</span>
                              {showRecipients ? <span className="ft">{c.from} → <b>{c.to}</b></span> : <span className="ft">🔒 Penerima disembunyikan</span>}
                            </li>
                          ))}
                        </ul>
                      )}
                    </>
                  )}
                  <div className="msg info">Ini akan mengubah data PRODUKSI secara kekal. Kod rahsia {rm.plan.removed.map((x) => x.name).join(" dan ")} dibatalkan. Token pendedahan yang belum digunakan akan tamat. Pendedahan berhenti beberapa saat semasa pengemaskinian.</div>
                  <label htmlFor="rmphrase">Taip <b>KELUARKAN</b> untuk mengesahkan</label>
                  <input id="rmphrase" className="field" autoComplete="off" autoCapitalize="characters" value={rm.phrase} onChange={(e) => setRm((s) => ({ ...s, phrase: e.target.value }))} />
                  <div className="toolbar" style={{ marginTop: 10 }}>
                    <button className="btn" disabled={rm.busy || rm.phrase !== "KELUARKAN"} onClick={applyRemoval} data-testid="repair-apply-btn">{rm.busy ? "Sedang mengemas kini…" : "Sahkan dan Ubah Data Produksi"}</button>
                    <button className="btn ghost" disabled={rm.busy} onClick={() => setRm((s) => ({ ...s, plan: null, phrase: "" }))}>Batal</button>
                  </div>
                </div>
              )}
            </section>

            {d.repair && (
              <section className="card" data-testid="repair-notify">
                <h2>Pemberitahuan Perubahan</h2>
                <p className="small" style={{ marginTop: 0 }}>{d.repair.removed.map((x) => x.name).join(" dan ")} telah keluar ({fmt(d.repair.at)}). Hantar mesej ini secara peribadi. Mesej tidak mengandungi nama penerima dan kod rahsia kekal sama.</p>
                <div className="toolbar"><button className="btn green" onClick={() => copy(repairGroupMsg(d.repair.removed.map((x) => x.name), d.repair.activeCount), "Pengumuman kumpulan disalin.")}>📣 Salin Pengumuman Kumpulan</button></div>
                {d.repair.changed.length === 0 ? <p className="small">Tiada peserta lain terkesan.</p> : (
                  <ul className="affected">
                    {d.repair.changed.map((c) => (
                      <li key={c.id}>
                        <b>{c.name}</b>
                        <span className="why">{c.wasRevealed ? "Sudah buka sebelum ini" : "Belum buka"}</span>
                        <button className="btn small" onClick={() => copy(repairMsg(c.name, d.repair.removed.map((x) => x.name), c.wasRevealed), `Mesej untuk ${c.name} disalin.`)}>Salin Mesej</button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )}

            <section className="card">
              <h2>Kongsi &amp; Peringatan</h2>
              <div className="toolbar">
                <button className="btn" onClick={() => copy(eventLink(), "Pautan acara disalin. Tampal dalam group keluarga.")}>🔗 Salin Pautan Acara</button>
                <button className="btn green" disabled={!notViewed.length} onClick={() => copy(groupReminderMsg(notViewed.map((r) => r.name)), `Peringatan kumpulan (${notViewed.length} orang) disalin.`)}>📣 Salin Peringatan Kumpulan ({notViewed.length})</button>
              </div>
              <p className="small">Peringatan tidak mengandungi kod rahsia atau nama penerima. Untuk peringatan peribadi, guna butang di tab Peserta.</p>
              <div className="msg info">Sesiapa yang memperoleh pautan awam boleh melihat gambar keluarga dan senarai nama peserta. Keputusan dilindungi oleh kod rahsia 4 digit. Pengindeksan enjin carian dimatikan.</div>
              <div className="toolbar" style={{ marginTop: 10 }}>
                <button className="btn ghost" disabled={busy} onClick={() => setConfirm({ title: "Muat turun CSV status?", text: "Fail mengandungi nama peserta dan status sahaja (kod dijana, sudah dibuka, terkunci). Tiada kod rahsia dan tiada nama penerima. Simpan dengan selamat dan jangan kongsi.", run: exportCsv })}>⬇ Eksport CSV Status</button>
              </div>
            </section>
          </>
        )}

        {tab === "peserta" && (
          <>
            <div className="filters">
              <input className="field" type="search" placeholder="Cari nama…" aria-label="Cari nama peserta" value={q} onChange={(e) => setQ(e.target.value)} />
              <select className="field" aria-label="Tapis status buka" value={fView} onChange={(e) => setFView(e.target.value)}>
                <option value="semua">Semua status</option><option value="dibuka">Sudah buka</option><option value="belum">Belum buka</option>
              </select>
              <select className="field" aria-label="Tapis status kod" value={fPin} onChange={(e) => setFPin(e.target.value)}>
                <option value="semua">Semua kod</option><option value="dijana">Kod sudah dijana</option><option value="belum">Kod belum dijana</option>
              </select>
            </div>
            <p className="small" data-testid="count">Menunjukkan {rows.length} daripada {d.rows.length} peserta.</p>
            {d.withdrawn.length > 0 && <p className="small">Telah keluar (akses dibatalkan): {d.withdrawn.map((w) => w.name).join(", ")}</p>}
            <table className="t">
              <thead>
                <tr><th>Nama Peserta</th><th>Kod Rahsia</th><th>Penerima Hadiah</th><th>Status Semakan</th><th>Tindakan</th></tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id}>
                    <td className="name" data-label="Nama Peserta">{row.name}</td>
                    <td data-label="Kod Rahsia">
                      {pins[row.id] ? (
                        <span className="mono">
                          {shownPins[row.id] ? pins[row.id] : "••••"}{" "}
                          <button className="btn small ghost" onClick={() => setShownPins((s) => ({ ...s, [row.id]: !s[row.id] }))}>{shownPins[row.id] ? "Sorok" : "Tunjuk"}</button>
                        </span>
                      ) : row.hasPin ? <span>Disimpan selamat</span> : <span className="badge no">Belum dijana</span>}
                    </td>
                    <td data-label="Penerima Hadiah">
                      {row.recipient ? (showRecipients ? <b>{row.recipient}</b> : <span>🔒 Disembunyikan</span>) : <span className="badge no">Belum diundi</span>}
                    </td>
                    <td data-label="Status Semakan">
                      {lockedLeft(row) > 0 && <span className="badge lock" data-testid="locked-badge">Terkunci · baki {fmtDur(lockedLeft(row))}</span>}{" "}
                      {row.viewedAt ? <span className="badge yes">Sudah buka · {fmt(row.viewedAt)}</span> : <span className="badge no">Belum buka</span>}
                    </td>
                    <td data-label="Tindakan"><div className="actions">
                      <button className="btn small green" onClick={() => genOne(row)} disabled={busy}>{row.hasPin ? "Jana Semula" : "Jana Kod"}</button>
                      <button className="btn small" onClick={() => copy(waMessage(row.name, pins[row.id]), `Mesej untuk ${row.name} disalin. Tampal dalam WhatsApp peribadi.`)} disabled={!pins[row.id]} title={pins[row.id] ? "" : "Jana kod dahulu"}>Salin Mesej</button>
                      {!row.viewedAt && <button className="btn small ghost" onClick={() => copy(reminderMsg(row.name), `Peringatan untuk ${row.name} disalin.`)}>Peringatan</button>}
                      {lockedLeft(row) > 0 && <button className="btn small ghost" onClick={() => act({ action: "unlock", id: row.id }, `${row.name} dibuka kunci.`)}>Buka Kunci</button>}
                      <button className="btn small ghost" onClick={() => setRename({ id: row.id, name: row.name })}>Ubah Nama</button>
                    </div></td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!rows.length && <p className="center">Tiada peserta sepadan dengan carian.</p>}
            <p className="small">Mesej WhatsApp hanya mengandungi kod rahsia — tidak pernah memaparkan nama penerima.</p>
          </>
        )}

        {tab === "integriti" && (
          <section className="card" data-testid="integrity">
            <h2>Semakan Integriti Undian</h2>
            <p className="small" style={{ marginTop: 0 }}>Dikira oleh pelayan daripada data undian sebenar setiap kali halaman ini dibuka. Tiada keputusan yang ditetapkan terlebih dahulu.</p>
            {!integrity ? <p>Memuatkan…</p> : (
              <ul className="chk">
                {integrity.checks.map((c) => (
                  <li key={c.key} data-check={c.key}>
                    <div><div>{c.label}</div><div className="det">{c.detail}</div></div>
                    <span className={"pill " + (c.status === "NOT RUN" ? "NOT" : c.status)} data-status={c.status}>{c.status === "PASS" ? "✔ PASS" : c.status === "FAIL" ? "✖ FAIL" : "○ NOT RUN"}</span>
                  </li>
                ))}
              </ul>
            )}
            <div className="toolbar" style={{ marginTop: 12 }}><button className="btn green" onClick={loadIntegrity}>↻ Jalankan Semula</button></div>
            {integrity && <p className="small">Disemak pada {fmt(integrity.checkedAt)}</p>}
          </section>
        )}

        {tab === "keputusan" && (
          <section className="card" data-testid="full-results">
            <h2>Keputusan Penuh Undian</h2>
            <div className="msg info">⚠ Halaman ini menunjukkan SEMUA pemberi dan penerima hadiah. Pastikan tiada orang lain melihat skrin anda. Paparan ini hanya membaca data; tiada penugasan, kod rahsia atau status buka diubah.</div>
            {!full ? (
              <div className="toolbar" style={{ marginTop: 12 }}>
                <button className="btn" onClick={() => setConfirm({ title: "Tunjuk semua keputusan?", text: "Semua pemberi dan penerima hadiah akan dipaparkan. Pastikan tiada orang lain melihat skrin anda.", run: revealFull })} data-testid="full-reveal-btn">👁 Tunjuk Keputusan</button>
              </div>
            ) : (
              <>
                <ul className="chk" data-testid="full-checks">
                  <li data-check="givers"><div><div>{full.summary.total} pemberi unik</div><div className="det">{full.summary.uniqueGivers}/{full.summary.total} pemberi</div></div><span className={"pill " + (full.summary.uniqueGivers === full.summary.total ? "PASS" : "FAIL")}>{full.summary.uniqueGivers === full.summary.total ? "✔ PASS" : "✖ FAIL"}</span></li>
                  <li data-check="recipients"><div><div>{full.summary.total} penerima unik</div><div className="det">{full.summary.uniqueRecipients}/{full.summary.total} penerima</div></div><span className={"pill " + (full.summary.uniqueRecipients === full.summary.total ? "PASS" : "FAIL")}>{full.summary.uniqueRecipients === full.summary.total ? "✔ PASS" : "✖ FAIL"}</span></li>
                  <li data-check="selfzero"><div><div>Tiada peserta mendapat diri sendiri</div><div className="det">{full.summary.selfAssignments} penugasan kepada diri sendiri</div></div><span className={"pill " + (full.summary.selfAssignments === 0 ? "PASS" : "FAIL")}>{full.summary.selfAssignments === 0 ? "✔ PASS" : "✖ FAIL"}</span></li>
                  {full.checks.filter((c) => c.key === "dupes" || c.key === "locked").map((c) => (
                    <li key={c.key} data-check={c.key}><div><div>{c.label}</div><div className="det">{c.detail}</div></div><span className={"pill " + (c.status === "PASS" ? "PASS" : "FAIL")}>{c.status === "PASS" ? "✔ PASS" : "✖ FAIL"}</span></li>
                  ))}
                </ul>
                <div style={{ marginTop: 12 }}>
                  <table className="t flat" data-testid="full-table">
                    <thead><tr><th>No.</th><th>Pemberi Hadiah</th><th>Penerima Hadiah</th></tr></thead>
                    <tbody>{full.rows.map((r) => <tr key={r.no}><td>{r.no}</td><td>{r.giver}</td><td><b>{r.recipient}</b></td></tr>)}</tbody>
                  </table>
                </div>
                <div className="toolbar" style={{ marginTop: 12 }}>
                  <button className="btn green" onClick={() => copy(fullResultsMsg(full.rows), "Semua keputusan disalin. Hantar kepada orang yang dipercayai sahaja.")} data-testid="full-copy-btn">📋 Salin Semua Keputusan</button>
                  <button className="btn ghost" disabled={busy} onClick={() => setConfirm({ title: "Muat turun CSV keputusan penuh?", text: "Fail mengandungi SEMUA pemberi dan penerima hadiah (tiada kod rahsia). Simpan dengan selamat dan jangan kongsi.", run: exportResultsCsv })} data-testid="full-csv-btn">⬇ Eksport Keputusan CSV</button>
                  <button className="btn ghost" onClick={() => setFull(null)} data-testid="full-hide-btn">🙈 Sorok Keputusan</button>
                </div>
                <p className="small">Disemak pada {fmt(full.checkedAt)}</p>
              </>
            )}
          </section>
        )}

        {tab === "santa" && (() => {
          const sa = d.santa;
          const left = parts(sa.atMs, sNow || Date.now() + offset.current);
          const open = sa.unlocked || left.done;
          return (
            <section className="card" data-testid="santa-admin">
              <h2>Mystery Santa Reveal</h2>
              <p className="small" style={{ marginTop: 0 }}>Ciri "Siapa Secret Santa Saya?". Dikawal oleh jam pelayan dan berasingan daripada tarikh pertukaran hadiah dan status buka penerima.</p>
              <ul className="rstats">
                <li><b data-k="santa-seen">{sa.seenCount}</b><span>Sudah buka Santa</span></li>
                <li><b data-k="santa-notseen">{d.total - sa.seenCount}</b><span>Belum buka</span></li>
              </ul>
              <p data-testid="santa-admin-when"><b>Dibuka pada:</b> {formatKLMalay(sa.atMs)} (Waktu Malaysia){sa.isDefault ? " · tetapan asal" : " · telah diubah oleh admin"}</p>
              {!sa.isDefault && <p className="small" data-testid="santa-admin-default">Tetapan asal ialah {formatKLMalay(sa.defaultAtMs)}. Tekan "Kembalikan Tetapan Asal" untuk menggunakannya.</p>}
              <p data-testid="santa-admin-status"><b>Status:</b> {open ? <span className="badge yes">Sudah dibuka</span> : <span className="badge lock">Terkunci</span>}{" "}
                {!open && <span data-testid="santa-admin-left">Baki {left.days} hari {left.hours} jam {left.minutes} minit {left.seconds} saat</span>}</p>

              <h3 style={{ marginTop: 16 }}>Ubah tarikh dan masa buka</h3>
              <div className="msg info">Mengubah masa ini mengubah bila SEMUA peserta boleh membuka Santa mereka. Jika anda pilih masa yang sudah berlalu, ia terbuka serta-merta.</div>
              <div className="evrow">
                <div><label htmlFor="sd-date">Tarikh</label><input id="sd-date" type="date" className="field" value={sd.date} onChange={(e) => setSd((x) => ({ ...x, date: e.target.value }))} /></div>
                <div><label htmlFor="sd-time">Masa (Waktu Malaysia)</label><input id="sd-time" type="time" className="field" value={sd.time} onChange={(e) => setSd((x) => ({ ...x, time: e.target.value }))} /></div>
              </div>
              <label htmlFor="sd-phrase">Taip <b>UBAH</b> untuk mengesahkan</label>
              <input id="sd-phrase" className="field" autoComplete="off" autoCapitalize="characters" value={sd.phrase} onChange={(e) => setSd((x) => ({ ...x, phrase: e.target.value }))} />
              <div className="toolbar" style={{ marginTop: 10 }}>
                <button className="btn green" disabled={busy || !sd.date || !sd.time || sd.phrase !== "UBAH"} data-testid="santa-save-btn"
                  onClick={async () => { const r = await act({ action: "santa-set-time", date: sd.date, time: sd.time, confirm: "UBAH" }, "Masa buka Santa Misteri disimpan."); if (r) setSd((x) => ({ ...x, phrase: "" })); }}>Simpan Masa Buka</button>
                <button className="btn ghost" disabled={busy || sd.phrase !== "UBAH" || sa.isDefault} data-testid="santa-reset-btn"
                  onClick={async () => { const r = await act({ action: "santa-reset-time", confirm: "UBAH" }, "Dikembalikan kepada tetapan asal: 26 Disember 2026, 6:00 petang."); if (r) setSd({ date: "", time: "", phrase: "" }); }}>Kembalikan Tetapan Asal</button>
              </div>

              <h3 style={{ marginTop: 18 }}>Status buka setiap peserta</h3>
              <p className="small" style={{ marginTop: 0 }}>Hanya status. Tiada nama Santa dipaparkan di sini.</p>
              <ul className="affected" data-testid="santa-rows">
                {d.rows.map((r) => (
                  <li key={r.id} data-santa-row={r.id}>
                    <b>{r.name}</b>
                    <span className="why">{r.santaSeenAt ? `Sudah buka · ${fmt(r.santaSeenAt)}` : "Belum buka"}</span>
                  </li>
                ))}
              </ul>
            </section>
          );
        })()}

        {tab === "markah" && (
          <>
            <div className="msg info">Skor permainan disimpan berasingan daripada Secret Santa. Anda boleh memadam nama yang tidak sesuai atau mengosongkan papan.</div>
            {!boards ? <p>Memuatkan…</p> : Object.entries(GAMES).map(([g, meta]) => (
              <section className="card" key={g} data-testid={"admin-board-" + g}>
                <div className="lbhead">
                  <h2>{meta.label}</h2>
                  <button className="btn small ghost" disabled={!boards[g].length} onClick={() => setConfirm({ title: `Kosongkan papan ${meta.label}?`, text: "Semua skor permainan ini akan dipadam. Tidak boleh dibatalkan.", run: async () => { await act({ action: "lb-clear", game: g, confirm: "KOSONGKAN" }, "Papan markah dikosongkan."); loadBoards(); } })}>Kosongkan</button>
                </div>
                {!boards[g].length && <p className="center">Belum ada skor.</p>}
                <table className="lbadm"><tbody>
                  {boards[g].map((e, i) => (
                    <tr key={e.key}><td>{i + 1}</td><td>{e.nick}</td><td><b>{e.score}</b></td><td style={{ textAlign: "right" }}><button className="btn small ghost" onClick={async () => { await act({ action: "lb-delete", game: g, key: e.key }, `${e.nick} dipadam.`); loadBoards(); }}>Padam</button></td></tr>
                  ))}
                </tbody></table>
              </section>
            ))}
          </>
        )}
      </main>

      {confirm && (
        <Modal title={confirm.title} onClose={() => setConfirm(null)}>
          <p>{confirm.text}</p>
          <div className="row">
            <button className="btn ghost" onClick={() => setConfirm(null)}>Batal</button>
            <button className="btn" onClick={() => { const c = confirm; setConfirm(null); c.run(); }}>Ya, Teruskan</button>
          </div>
        </Modal>
      )}

      {manual && (
        <Modal title="Salin mesej ini" onClose={() => setManual(null)}>
          <p>Penyalinan automatik tidak berjaya. Tekan lama pada teks, pilih semua, kemudian salin.</p>
          <textarea readOnly value={manual} onFocus={(e) => e.target.select()} />
          <div className="row"><button className="btn green" onClick={() => setManual(null)}>Tutup</button></div>
        </Modal>
      )}

      {rename && (
        <Modal title="Ubah nama paparan" onClose={() => setRename(null)}>
          <label htmlFor="rn">Nama baharu</label>
          <input id="rn" className="field" maxLength={30} value={rename.name} onChange={(e) => setRename({ ...rename, name: e.target.value })} />
          <div className="row">
            <button className="btn ghost" onClick={() => setRename(null)}>Batal</button>
            <button className="btn" onClick={async () => { const r = rename; setRename(null); await act({ action: "rename", id: r.id, name: r.name }, "Nama dikemas kini."); }}>Simpan</button>
          </div>
        </Modal>
      )}
    </>
  );
}
