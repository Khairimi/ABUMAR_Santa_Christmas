"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { fmtDur } from "../../lib/format";
import { formatKL, formatKLMalay, isoToKlInputs, parts } from "../../lib/countdown";
import { GAMES } from "../../lib/scores";
import { t, getLang } from "../../lib/i18n";
import { useLang } from "../../components/LangProvider";
import AdminFamily from "../../components/AdminFamily";
import Dialog from "../../components/Dialog";

const fmt = (t) =>
  new Date(t).toLocaleString("ms-MY", { timeZone: "Asia/Kuala_Lumpur", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

const eventLink = () => (typeof window !== "undefined" ? window.location.origin + "/" : "");

function waMessage(name, pin) {
  return `✨ ABUMAR Gift Exchange 2026

Hai ${name}!

Kod rahsia anda ialah: ${pin}

Buka link yang dikongsikan dalam group keluarga, pilih nama anda dan masukkan kod rahsia ini untuk mengetahui penerima hadiah anda.

Bajet hadiah: RM10.

Jangan kongsi kod ini dengan orang lain ya! 🎁`;
}

const reminderMsg = (name) => `✨ ABUMAR Gift Exchange 2026

Hai ${name}! Peringatan mesra: anda belum membuka hadiah rahsia anda 🎁

Buka ${eventLink()}, pilih nama anda dan masukkan kod rahsia 4 digit yang telah dihantar kepada anda.

Bajet hadiah: RM10.
Kod hilang? Beritahu pentadbir ya!`;

const groupReminderMsg = (names) => `✨ ABUMAR Gift Exchange 2026

Peringatan mesra kepada yang belum membuka hadiah rahsia: ${names.join(", ")} 🎁

Buka ${eventLink()}, pilih nama anda dan masukkan kod rahsia 4 digit yang dihantar kepada anda secara peribadi.

Bajet hadiah: RM10. Kod hilang? Beritahu pentadbir ya!`;

const repairMsg = (name, removedNames, wasRevealed) => `✨ ABUMAR Gift Exchange 2026

Hai ${name}! Maklumat penting:

${removedNames.join(t(" dan "))} tidak lagi menyertai pertukaran hadiah tahun ini, jadi penerima hadiah anda telah dikemas kini.

Kod rahsia anda TIDAK berubah. Buka ${eventLink()}, pilih nama anda, masukkan kod rahsia yang sama dan tekan hadiah untuk melihat penerima baharu anda.
${wasRevealed ? "\nPenerima yang anda lihat sebelum ini tidak lagi sah. Sila abaikannya.\n" : ""}
Bajet hadiah kekal RM10. Terima kasih atas kefahaman anda! 🎁`;

const repairGroupMsg = (removedNames, n) => `✨ ABUMAR Gift Exchange 2026: Pengumuman

${removedNames.join(t(" dan "))} tidak lagi menyertai pertukaran hadiah tahun ini. Peserta kini seramai ${n} orang (bajet RM10 seorang).

Hanya beberapa peserta yang terkesan dan mereka akan dimaklumkan secara peribadi. Kod rahsia peserta lain TIDAK berubah dan penerima hadiah anda kekal sama melainkan anda dimaklumkan.

Terima kasih! 🎁`;

const fullResultsMsg = (rows) => `✨ ABUMAR Gift Exchange 2026: Keputusan Penuh Undian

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

function Modal({ title, children, onClose, testid }) { return <Dialog title={title} onClose={onClose} testid={testid}>{children}</Dialog>; }

export default function Admin() {
  useLang(); // re-render (without remounting) when the language changes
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
  const [pinShow, setPinShow] = useState(null); // {id,name,pin}: the freshly generated code, shown in a dialog until closed (memory only, never persisted)
  const [manual, setManual] = useState(null);
  const [rename, setRename] = useState(null);
  const [tab, setTab] = useState("ringkasan");
  const [q, setQ] = useState("");
  const [fView, setFView] = useState("semua");
  const [fPin, setFPin] = useState("semua");
  const [integrity, setIntegrity] = useState(null);
  const [full, setFull] = useState(null); // full draw result: only held in memory while the admin has chosen to reveal it
  const [boards, setBoards] = useState(null);
  const [matches, setMatches] = useState([]); // completed Dice Race matches
  const [people, setPeople] = useState([]); // roster for fixing old nickname scores
  const [assignSel, setAssignSel] = useState({});
  const [evDate, setEvDate] = useState("");
  const [evTime, setEvTime] = useState("");
  const offset = useRef(0);
  const [sd, setSd] = useState({ date: "", time: "", phrase: "" }); // Mystery Giver schedule editor
  const [sNow, setSNow] = useState(0);
  const [rm, setRm] = useState({ sel: [], plan: null, phrase: "", busy: false });

  // Ends the admin session on screen: wipes every piece of admin data held in memory.
  const expire = useCallback((msg) => {
    setData(null); setPins({}); setShownPins({}); setIntegrity(null); setBoards(null); setFull(null);
    setShowRecipients(false); setConfirm(null); setRename(null); setManual(null); setNote(null);
    setRm({ sel: [], plan: null, phrase: "", busy: false });
    setLoginErr(msg || t("Sesi tamat. Sila log masuk semula."));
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
      if (r.status === 401 && path.startsWith("/api/admin/") && !path.endsWith("/login")) { expire(t("Sesi pentadbir telah tamat. Data dipadam daripada skrin. Sila log masuk semula.")); return { ok: false, status: 401, expired: true }; }
      return { ok: r.ok, status: r.status, ...j };
    } catch {
      return { ok: false, status: 0, network: true, error: t("Tiada sambungan internet. Semak rangkaian anda dan cuba lagi.") };
    }
  }, [expire]);

  const refresh = useCallback(async (silent) => {
    const r = await call("/api/admin/state");
    if (r.expired) return;
    if (r.status === 401) { setPhase("login"); return; }
    if (!r.ok) {
      setStale(true);
      if (!silent) setNote({ kind: "err", text: t(r.error) || t("Gagal memuatkan data.") });
      return;
    }
    offset.current = r.serverNow - Date.now();
    setData(r);
    setStale(false);
    setUpdatedAt(Date.now()); setTick(Date.now());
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
    const t = setTimeout(() => expire(t("Sesi pentadbir telah tamat. Sila log masuk semula.")), Math.max(0, ms));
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

  // Reconcile expired locks with the server: refresh at the moment the soonest lock runs out, and whenever the page wakes up
  // (iOS freezes timers in the background, which left a stale "Terkunci · baki 1 saat" on screen).
  const lockLeftMin = data ? Math.min(...data.rows.map((r) => (r.lockedSec > 0 ? Math.max(0, r.lockedSec - Math.max(0, Math.floor((tick - updatedAt) / 1000))) : Infinity))) : Infinity;
  useEffect(() => {
    if (!isFinite(lockLeftMin)) return;
    const to = setTimeout(() => refresh(true), Math.max(300, lockLeftMin * 1000 + 600));
    return () => clearTimeout(to);
  }, [lockLeftMin, updatedAt, refresh]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const wake = () => { if (!document.hidden) { setTick(Date.now()); refresh(true); } };
    window.addEventListener("pageshow", wake); window.addEventListener("focus", wake);
    return () => { window.removeEventListener("pageshow", wake); window.removeEventListener("focus", wake); };
  }, [refresh]);

  const loadIntegrity = useCallback(async () => {
    const r = await call("/api/admin/integrity");
    if (r.ok) setIntegrity(r); else if (!r.expired) setNote({ kind: "err", text: t(r.error) || t("Semakan gagal.") });
  }, [call]);
  const [centre, setCentre] = useState(null), [bd, setBd] = useState(null), [bdText, setBdText] = useState(""), [bdConsent, setBdConsent] = useState(false);
  const loadCentre = useCallback(async () => {
    const [a, b] = await Promise.all([call("/api/admin/event-centre"), call("/api/admin/birthdays")]);
    if (a.ok) setCentre(a); if (b.ok) setBd(b);
    const f = await call("/api/admin/feedback"); if (f.ok) setFb(f);
  }, [call]);
  const [bdPrev, setBdPrev] = useState(null), [bdOw, setBdOw] = useState({}), [bdSure, setBdSure] = useState("");
  const BADMSG = { format: t("format salah (guna Nama,YYYY-MM-DD)"), name: t("nama kosong"), date: t("tarikh tidak sah"), leap: t("29 Feb pada tahun bukan lompat"), year: t("tahun di luar 1900–2026"), dup: t("nama berulang") };
  const previewBd = async () => { setBdPrev(null); const r = await act({ action: "preview", csv: bdText }, null, "/api/admin/birthdays"); if (r) { setBdPrev(r); setBdOw({}); setBdSure(""); } };
  const upsertBd = async () => {
    const r = await act({ action: "upsert", csv: bdText, consent: bdConsent, confirm: bdSure, overwrite: Object.keys(bdOw).filter((k) => bdOw[k]) }, null, "/api/admin/birthdays");
    if (r) { setNote({ kind: "ok", text: t("Ditambah {a}, dikemas kini {u}, dilangkau {s}.", { a: r.added, u: r.updated, s: r.skipped }) }); setBdText(""); setBdPrev(null); setBdSure(""); loadCentre(); }
  };
  const [fb, setFb] = useState(null);
  const [avatars, setAvatars] = useState(null);
  const loadAvatars = useCallback(async () => {
    const r = await call("/api/admin/avatars");
    if (r.ok) setAvatars(r.rows || []); else if (!r.expired) setNote({ kind: "err", text: t(r.error) || t("Gagal memuatkan data.") });
  }, [call]);
  const loadBoards = useCallback(async () => {
    const r = await call("/api/admin/leaderboard");
    const pr = await call("/api/participants");
    if (pr.ok) setPeople(pr.participants || []);
    if (r.ok) { setBoards(r.boards); setMatches(r.matches || []); } else if (!r.expired) setNote({ kind: "err", text: t(r.error) || t("Gagal memuatkan papan markah.") });
  }, [call]);
  useEffect(() => {
    if (phase !== "dash") return;
    if (tab === "integriti") loadIntegrity();
    if (tab === "markah") loadBoards();
    if (tab === "avatar") loadAvatars();
    if (tab === "acara") loadCentre();
  }, [tab, phase, loadIntegrity, loadBoards, loadAvatars, loadCentre]);

  const revealFull = useCallback(async () => {
    const r = await call("/api/admin/results");
    if (r.ok) setFull(r); else if (!r.expired) setNote({ kind: "err", text: r.noDraw ? t("Undian belum dibuat.") : t(r.error) || t("Gagal memuatkan keputusan.") });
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
    try { window.dispatchEvent(new Event("abumar-admin")); } catch {}
    setBusy(false);
    if (r.ok) { setPw(""); await refresh(); return; }
    setLoginErr(r.status === 429 ? t("Terlalu banyak percubaan. Cuba lagi dalam {d}.", { d: fmtDur(r.retryAfterSec || 900) }) : t(r.error) || t("Gagal log masuk."));
  }

  async function logout() {
    await call("/api/admin/logout", {});
    try { window.dispatchEvent(new Event("abumar-admin")); } catch {}
    expire(t("Anda telah log keluar."));
  }

  async function act(body, okText, path = "/api/admin/action") {
    setBusy(true);
    const r = await call(path, body);
    setBusy(false);
    if (r.expired) return null;
    if (!r.ok) { setNote({ kind: "err", text: t(r.error) || t("Tindakan gagal.") }); await refresh(true); return null; }
    if (okText) setNote({ kind: "ok", text: okText });
    await refresh(true);
    return r;
  }

  const doDraw = () => setConfirm({
    title: t("Buat undian sekarang?"),
    text: t("Undian dibuat SEKALI SAHAJA dan dikunci. Selepas ini ia tidak boleh diundi semula."),
    run: () => act({ action: "draw", confirm: "UNDI" }, t("Undian selesai dan dikunci. Sekarang jana kod rahsia dan hantar melalui WhatsApp.")),
  });

  const genAll = () => setConfirm({
    title: t("Jana semua kod rahsia?"),
    text: (data && data.pinCount > 0 ? t("AMARAN: kod rahsia sudah dijana dan mungkin sudah dihantar. Jika diteruskan, SEMUA kod lama akan tidak sah dan semua orang perlu dihantar kod baharu. Jika hanya seorang perlu kod baharu, gunakan Jana Semula untuk orang itu di tab Peserta. ") : "") + t("Semua kod lama akan tidak sah dan {n} kod baharu dijana. Penerima hadiah TIDAK berubah. Kod hanya dipaparkan sekali di halaman ini.", { n: data ? data.total : "" }),
    run: async () => {
      const r = await act({ action: "pin", all: true }, t("{n} kod rahsia baharu dijana. Salin mesej WhatsApp untuk setiap orang sebelum menutup halaman ini.", { n: data ? data.total : "" }));
      if (r) setPins(r.pins);
    },
  });

  const togglePick = (id) => setRm((s) => ({ ...s, plan: null, phrase: "", sel: s.sel.includes(id) ? s.sel.filter((x) => x !== id) : [...s.sel, id] }));

  async function previewRemoval() {
    setRm((s) => ({ ...s, busy: true }));
    const r = await call("/api/admin/action", { action: "repair-preview", remove: rm.sel });
    if (r.expired) return;
    if (!r.ok) { setRm((s) => ({ ...s, busy: false, plan: null })); setNote({ kind: "err", text: t(r.error) || t("Pratonton gagal.") }); return; }
    setRm((s) => ({ ...s, busy: false, plan: r, phrase: "" }));
  }

  async function applyRemoval() {
    const plan = rm.plan;
    setRm((s) => ({ ...s, busy: true }));
    const r = await call("/api/admin/action", { action: "repair-apply", planId: plan.planId, confirm: rm.phrase });
    if (r.expired) return;
    if (!r.ok) {
      setRm((s) => ({ ...s, busy: false, plan: r.stale ? null : s.plan, phrase: "" }));
      setNote({ kind: "err", text: t(r.error) || t("Perubahan gagal. Tiada apa-apa diubah.") });
      await refresh(true);
      return;
    }
    setPins((p) => { const n = { ...p }; plan.removed.forEach((x) => delete n[x.id]); return n; });
    setRm({ sel: [], plan: null, phrase: "", busy: false });
    setNote({ kind: "ok", text: t("Selesai. {a} peserta aktif, bajet dirancang RM{b}. {c} penugasan berubah. Salin mesej pemberitahuan di bawah.", { a: r.activeCount, b: r.plannedBudget, c: r.changed.length }) });
    await refresh(true);
    setIntegrity(null);
  }

  const genOne = (row) => setConfirm({
    title: t(row.hasPin ? "Jana semula kod untuk {name}?" : "Jana kod untuk {name}?", { name: row.name }),
    text: t("Kod lama (jika ada) akan tidak sah dan akaun dibuka kuncinya. Penerima hadiah tidak berubah."),
    run: async () => {
      const r = await act({ action: "pin", id: row.id }, t("Kod baharu untuk {name} dijana.", { name: row.name }));
      if (r) { setPins((p) => ({ ...p, ...r.pins })); if (r.pins && r.pins[row.id]) setPinShow({ id: row.id, name: row.name, pin: r.pins[row.id] }); }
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
      if (r.status === 401) { expire(t("Sesi pentadbir telah tamat. Sila log masuk semula.")); return; }
      if (!r.ok) throw new Error();
      const url = URL.createObjectURL(await r.blob());
      const a = document.createElement("a");
      a.href = url; a.download = "abumar-secret-santa-status.csv";
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      setNote({ kind: "ok", text: t("Fail CSV dimuat turun. Simpan dengan selamat.") });
    } catch {
      setNote({ kind: "err", text: t("Gagal memuat turun fail. Cuba lagi.") });
    } finally {
      setBusy(false);
    }
  }

  async function exportResultsCsv() {
    setBusy(true);
    try {
      const r = await fetch("/api/admin/results?format=csv", { cache: "no-store" });
      if (r.status === 401) { expire(t("Sesi pentadbir telah tamat. Sila log masuk semula.")); return; }
      if (!r.ok) throw new Error();
      const url = URL.createObjectURL(await r.blob());
      const a = document.createElement("a");
      a.href = url; a.download = "abumar-secret-santa-keputusan-penuh.csv";
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      setNote({ kind: "ok", text: t("CSV keputusan dimuat turun. Fail ini mengandungi SEMUA penerima, simpan dengan selamat.") });
    } catch {
      setNote({ kind: "err", text: t("Gagal memuat turun fail. Cuba lagi.") });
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
  if (phase === "loading") return <div className="wrap" style={{ padding: 40, textAlign: "center" }}>{t("Memuatkan…")}</div>;

  if (phase === "login") {
    return (
      <>
        <div className="adminbar"><div className="wrap"><h1>{t("🔐 Pentadbir — Secure Admin Console")}</h1></div></div>
        <main className="wrap">
          <form className="card" onSubmit={login} style={{ marginTop: 20 }}>
            <h2>{t("Log Masuk Pentadbir")}</h2>
            <label htmlFor="pw">{t("Kata laluan pentadbir")}</label>
            <input id="pw" className="field" type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} />
            <button className="btn block" disabled={busy || !pw}>{busy ? t("Sila tunggu…") : t("Log Masuk")}</button>
            {loginErr && <div className="msg err" role="alert">{loginErr}</div>}
          </form>
        </main>
      </>
    );
  }

  const d = data;
  // Root cause of the stale "Terkunci · baki 1 saat": tick only runs while something is locked, so after a refresh tick < updatedAt, elapsed went NEGATIVE
  // and every UNLOCKED row (lockedSec 0) computed 0 - (-1) = 1. Never count a lock that the server did not report, and never use negative elapsed time.
  const lockedLeft = (r) => (r.lockedSec > 0 ? Math.max(0, r.lockedSec - Math.max(0, Math.floor((tick - updatedAt) / 1000))) : 0);
  const notViewed = d.rows.filter((r) => !r.viewedAt);

  return (
    <>
      <div className="adminbar">
        <div className="wrap wide">
          <h1>{t("🔐 Pentadbir — Secure Admin Console")}</h1>
          <div className="right">
            <p className="small">{updatedAt ? t("Dikemas kini ") + fmt(updatedAt) : ""}</p>
            <button className="btn small ghost" onClick={() => refresh(false)} disabled={busy}>{t("↻ Segarkan")}</button>
            <button className="btn small ghost" onClick={logout}>{t("Log Keluar")}</button>
          </div>
        </div>
      </div>

      <main className="wrap wide">
        {stale && <div className="stale" role="status">{t("⚠ Data mungkin lapuk — sambungan gagal pada penyegaran terakhir. Tekan Segarkan.")}</div>}
        {note && <div className={"msg " + (note.kind === "ok" ? "ok" : "err")} role="status" onClick={() => setNote(null)}>{note.text}</div>}

        <div className="atabs" role="tablist" aria-label={t("Bahagian pentadbir")}>
          {[["ringkasan", t("Ringkasan")], ["peserta", t("Peserta")], ["integriti", t("Integriti")], ["keputusan", t("Keputusan")], ["santa", t("Pemberi Misteri")], ["markah", t("Skor Game")], ["avatar", t("Gambar Profil")], ["acara", t("Acara")]].map(([k, l]) => (
            <button key={k} role="tab" aria-selected={tab === k} className={"atab" + (tab === k ? " on" : "")} onClick={() => setTab(k)}>{l}</button>
          ))}
        </div>

        {tab === "ringkasan" && (
          <>
            <div className="stats" data-testid="stats">
              <div className="stat"><b data-k="total">{d.total}</b><span>{t("Jumlah Peserta")}</span></div>
              <div className="stat"><b data-k="assigned">{d.assignedCount}</b><span>{t("Jumlah Penugasan")}</span></div>
              <div className="stat"><b data-k="revealed">{d.viewedCount}</b><span>{t("Sudah Buka Hadiah")}</span></div>
              <div className="stat"><b data-k="notrevealed">{d.notViewedCount}</b><span>{t("Belum Buka")}</span></div>
              <div className="stat"><b data-k="pins">{d.pinCount}</b><span>{t("Kod Rahsia Dijana")}</span></div>
              <div className={"stat" + (d.lockedCount ? " warn" : "")}><b data-k="locked">{d.lockedCount}</b><span>{t("Akaun Terkunci")}</span></div>
              <div className="stat wide">
                <b data-k="pct">{d.completionPct}%</b><span>{t("Kemajuan Keseluruhan (sudah buka hadiah)")}</span>
                <div className="bar" role="progressbar" aria-valuenow={d.completionPct} aria-valuemin={0} aria-valuemax={100}><i style={{ width: d.completionPct + "%" }} /></div>
              </div>
              <div className="stat wide"><b data-k="budget">RM{d.plannedBudget}</b><span>{t("Bajet Dirancang ({n} × RM10)", { n: d.total })}</span><small>{t("Anggaran rancangan sahaja, bukan perbelanjaan sebenar.")}</small></div>
            </div>

            <section className="card">
              <h2>{t("Langkah Pentadbir")}</h2>
              <ol className="steps">
                <li><span>{t("Tekan")} <b>{t("Buat Undian")}</b> {t("(sekali sahaja).")}</span></li>
                <li><span>{t("Tekan")} <b>{t("Jana Semua Kod Rahsia")}</b>.</span></li>
                <li><span>{t("Di tab")} <b>{t("Peserta")}</b>{t(", tekan")} <b>{t("Salin Mesej")}</b> {t("dan hantar melalui WhatsApp peribadi.")}</span></li>
                <li><span>{t("Kongsi pautan acara dalam group keluarga.")}</span></li>
              </ol>
              <div className="toolbar" style={{ marginTop: 14 }}>
                <button className="btn" onClick={doDraw} disabled={busy || d.drawn}>{d.drawn ? t("✔ Undian dikunci ({when})", { when: fmt(d.drawnAt) }) : t("🎲 Buat Undian")}</button>
                <button className="btn green" onClick={genAll} disabled={busy}>{t("🔑 Jana Semua Kod Rahsia")}</button>
                <button className="btn ghost" onClick={() => setShowRecipients((s) => !s)}>{showRecipients ? t("Sorok Penerima") : t("Tunjuk Penerima")}</button>
              </div>
              <div className="msg info">{t("Kod rahsia disimpan secara selamat (tidak boleh dibaca semula) dan hanya kelihatan sekali selepas dijana. Jika hilang, tekan")} <b>{t("Jana Semula")}</b> {t("untuk orang itu — penerima hadiah tidak berubah.")}</div>
            </section>

            <section className="card">
              <h2>{t("Tarikh Pertukaran Hadiah")}</h2>
              <p className="small" style={{ marginTop: 0 }}>{d.event ? t("Ditetapkan: {when} (Waktu Malaysia)", { when: formatKL(Date.parse(d.event), getLang()) }) : t("Belum ditetapkan — kiraan detik tidak dipaparkan kepada keluarga.")}</p>
              <div className="evrow">
                <div><label htmlFor="evd">{t("Tarikh")}</label><input id="evd" className="field" type="date" value={evDate} onChange={(e) => setEvDate(e.target.value)} /></div>
                <div><label htmlFor="evt">{t("Masa")}</label><input id="evt" className="field" type="time" value={evTime} onChange={(e) => setEvTime(e.target.value)} /></div>
              </div>
              <div className="toolbar" style={{ marginTop: 12 }}>
                <button className="btn green" disabled={busy || !evDate || !evTime} onClick={() => act({ action: "set-event", date: evDate, time: evTime }, t("Tarikh pertukaran hadiah disimpan."))}>{t("Simpan Tarikh")}</button>
                <button className="btn ghost" disabled={busy || !d.event} onClick={() => setConfirm({ title: t("Padam tarikh?"), text: t("Kiraan detik akan disembunyikan daripada keluarga."), run: async () => { await act({ action: "clear-event" }, t("Tarikh dipadam.")); setEvDate(""); setEvTime(""); } })}>{t("Padam Tarikh")}</button>
              </div>
            </section>

            <section className="card" data-testid="repair-card">
              <h2>{t("Peserta Menarik Diri")}</h2>
              {d.withdrawn.length > 0 && <p className="small" style={{ marginTop: 0 }}>{t("Telah keluar:")} <b>{d.withdrawn.map((w) => w.name).join(", ")}</b></p>}
              <p className="small" style={{ marginTop: 0 }}>{t("Pilih peserta yang keluar. Undian TIDAK diulang dan kod rahsia peserta lain TIDAK berubah. Hanya penugasan yang perlu dibetulkan akan diubah. Anda akan melihat pratonton dahulu; tiada apa-apa diubah sehingga anda mengesahkan.")}</p>
              <div className="pickgrid" role="group" aria-label={t("Pilih peserta yang keluar")}>
                {d.rows.map((r) => (
                  <label key={r.id} className={"pick" + (rm.sel.includes(r.id) ? " on" : "")}>
                    <input type="checkbox" checked={rm.sel.includes(r.id)} onChange={() => togglePick(r.id)} data-pick={r.id} />
                    <span>{r.name}</span>
                  </label>
                ))}
              </div>
              <div className="toolbar" style={{ marginTop: 12 }}>
                <button className="btn" disabled={rm.busy || !rm.sel.length} onClick={previewRemoval} data-testid="repair-preview-btn">{rm.busy && !rm.plan ? t("Sila tunggu…") : t("🔍 Pratonton Perubahan ({n})", { n: rm.sel.length })}</button>
              </div>

              {rm.plan && (
                <div className="repairbox" data-testid="repair-preview">
                  <h3>{t("Pratonton (BELUM diubah)")}</h3>
                  <p>{t("Keluar:")} <b>{rm.plan.removed.map((x) => x.name).join(", ")}</b>{t(". Peserta aktif:")} <b>{rm.plan.activeBefore} → {rm.plan.activeAfter}</b>{t(". Bajet dirancang:")} <b>RM{rm.plan.plannedBudgetAfter}</b>.</p>
                  {rm.plan.noDraw ? (
                    <p>{t("Undian belum dibuat, jadi hanya senarai peserta dikemas kini.")}</p>
                  ) : (
                    <>
                      <ul className="rstats">
                        <li><b data-k="r-changed">{rm.plan.changed.length}</b><span>{t("Penugasan berubah")}</span></li>
                        <li><b data-k="r-unchanged">{rm.plan.unchangedCount}</b><span>{t("Penugasan kekal")}</span></li>
                        <li><b data-k="r-kept">{rm.plan.revealedKept}</b><span>{t("Sudah buka & kekal")}</span></li>
                        <li><b data-k="r-reset">{rm.plan.revealedReset}</b><span>{t("Status buka ditetapkan semula")}</span></li>
                      </ul>
                      <p className="small">{t("{n} wajib berubah kerana penerima mereka keluar", { n: rm.plan.forced })}{rm.plan.extra > 0 ? t(", {n} pelarasan tambahan supaya tiada sesiapa mendapat diri sendiri (peserta belum buka diutamakan)", { n: rm.plan.extra }) : ""}.</p>
                      {rm.plan.changed.length > 0 && (
                        <ul className="affected" data-testid="repair-affected">
                          {rm.plan.changed.map((c) => (
                            <li key={c.id}>
                              <b>{c.name}</b>
                              <span className="why">{c.forced ? t("Penerima lama telah keluar") : t("Pelarasan tambahan")}{c.wasRevealed ? t(" · sudah buka (akan ditetapkan semula)") : t(" · belum buka")}</span>
                              {showRecipients ? <span className="ft">{c.from} → <b>{c.to}</b></span> : <span className="ft">{t("🔒 Penerima disembunyikan")}</span>}
                            </li>
                          ))}
                        </ul>
                      )}
                    </>
                  )}
                  <div className="msg info">{t("Ini akan mengubah data PRODUKSI secara kekal. Kod rahsia {names} dibatalkan. Token pendedahan yang belum digunakan akan tamat. Pendedahan berhenti beberapa saat semasa pengemaskinian.", { names: rm.plan.removed.map((x) => x.name).join(t(" dan ")) })}</div>
                  <label htmlFor="rmphrase">{t("Taip")} <b>{t("KELUARKAN")}</b> {t("untuk mengesahkan")}</label>
                  <input id="rmphrase" className="field" autoComplete="off" autoCapitalize="characters" value={rm.phrase} onChange={(e) => setRm((s) => ({ ...s, phrase: e.target.value }))} />
                  <div className="toolbar" style={{ marginTop: 10 }}>
                    <button className="btn" disabled={rm.busy || rm.phrase !== "KELUARKAN"} onClick={applyRemoval} data-testid="repair-apply-btn">{rm.busy ? t("Sedang mengemas kini…") : t("Sahkan dan Ubah Data Produksi")}</button>
                    <button className="btn ghost" disabled={rm.busy} onClick={() => setRm((s) => ({ ...s, plan: null, phrase: "" }))}>{t("Batal")}</button>
                  </div>
                </div>
              )}
            </section>

            {d.repair && (
              <section className="card" data-testid="repair-notify">
                <h2>{t("Pemberitahuan Perubahan")}</h2>
                <p className="small" style={{ marginTop: 0 }}>{t("{names} telah keluar ({when}). Hantar mesej ini secara peribadi. Mesej tidak mengandungi nama penerima dan kod rahsia kekal sama.", { names: d.repair.removed.map((x) => x.name).join(t(" dan ")), when: fmt(d.repair.at) })}</p>
                <div className="toolbar"><button className="btn green" onClick={() => copy(repairGroupMsg(d.repair.removed.map((x) => x.name), d.repair.activeCount), t("Pengumuman kumpulan disalin."))}>{t("📣 Salin Pengumuman Kumpulan")}</button></div>
                {d.repair.changed.length === 0 ? <p className="small">{t("Tiada peserta lain terkesan.")}</p> : (
                  <ul className="affected">
                    {d.repair.changed.map((c) => (
                      <li key={c.id}>
                        <b>{c.name}</b>
                        <span className="why">{c.wasRevealed ? t("Sudah buka sebelum ini") : t("Belum buka")}</span>
                        <button className="btn small" onClick={() => copy(repairMsg(c.name, d.repair.removed.map((x) => x.name), c.wasRevealed), t("Mesej untuk {name} disalin.", { name: c.name }))}>{t("Salin Mesej")}</button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )}

            <section className="card">
              <h2>{t("Kongsi & Peringatan")}</h2>
              <div className="toolbar">
                <button className="btn" onClick={() => copy(eventLink(), t("Pautan acara disalin. Tampal dalam group keluarga."))}>{t("🔗 Salin Pautan Acara")}</button>
                <button className="btn green" disabled={!notViewed.length} onClick={() => copy(groupReminderMsg(notViewed.map((r) => r.name)), t("Peringatan kumpulan ({n} orang) disalin.", { n: notViewed.length }))}>{t("📣 Salin Peringatan Kumpulan ({n})", { n: notViewed.length })}</button>
              </div>
              <p className="small">{t("Peringatan tidak mengandungi kod rahsia atau nama penerima. Untuk peringatan peribadi, guna butang di tab Peserta.")}</p>
              <div className="msg info">{t("Sesiapa yang memperoleh pautan awam boleh melihat gambar keluarga dan senarai nama peserta. Keputusan dilindungi oleh kod rahsia 4 digit. Pengindeksan enjin carian dimatikan.")}</div>
              <div className="toolbar" style={{ marginTop: 10 }}>
                <button className="btn ghost" disabled={busy} onClick={() => setConfirm({ title: t("Muat turun CSV status?"), text: t("Fail mengandungi nama peserta dan status sahaja (kod dijana, sudah dibuka, terkunci). Tiada kod rahsia dan tiada nama penerima. Simpan dengan selamat dan jangan kongsi."), run: exportCsv })}>{t("⬇ Eksport CSV Status")}</button>
              </div>
            </section>
          </>
        )}

        {tab === "peserta" && (
          <>
            <div className="filters">
              <input className="field" type="search" placeholder={t("Cari nama…")} aria-label={t("Cari nama peserta")} value={q} onChange={(e) => setQ(e.target.value)} />
              <select className="field" aria-label={t("Tapis status buka")} value={fView} onChange={(e) => setFView(e.target.value)}>
                <option value="semua">{t("Semua status")}</option><option value="dibuka">{t("Sudah buka")}</option><option value="belum">{t("Belum buka")}</option>
              </select>
              <select className="field" aria-label={t("Tapis status kod")} value={fPin} onChange={(e) => setFPin(e.target.value)}>
                <option value="semua">{t("Semua kod")}</option><option value="dijana">{t("Kod sudah dijana")}</option><option value="belum">{t("Kod belum dijana")}</option>
              </select>
            </div>
            <p className="small" data-testid="count">{t("Menunjukkan {a} daripada {b} peserta.", { a: rows.length, b: d.rows.length })}</p>
            {d.withdrawn.length > 0 && <p className="small">{t("Telah keluar (akses dibatalkan):")} {d.withdrawn.map((w) => w.name).join(", ")}</p>}
            <table className="t">
              <thead>
                <tr><th>{t("Nama Peserta")}</th><th>{t("Kod Rahsia")}</th><th>{t("Penerima Hadiah")}</th><th>{t("Status Semakan")}</th><th>{t("Tindakan")}</th></tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id}>
                    <td className="name" data-label="Nama Peserta">{row.name}</td>
                    <td data-label="Kod Rahsia">
                      {pins[row.id] ? (
                        <span className="mono">
                          {shownPins[row.id] ? pins[row.id] : "••••"}{" "}
                          <button className="btn small ghost" onClick={() => setShownPins((s) => ({ ...s, [row.id]: !s[row.id] }))}>{shownPins[row.id] ? t("Sorok") : t("Tunjuk")}</button>
                        </span>
                      ) : row.hasPin ? <span>{t("Disimpan selamat")}</span> : <span className="badge no">{t("Belum dijana")}</span>}
                    </td>
                    <td data-label="Penerima Hadiah">
                      {row.recipient ? (showRecipients ? <b>{row.recipient}</b> : <span>{t("🔒 Disembunyikan")}</span>) : <span className="badge no">{t("Belum diundi")}</span>}
                    </td>
                    <td data-label="Status Semakan">
                      {lockedLeft(row) > 0 && <span className="badge lock" data-testid="locked-badge">{t("Terkunci · baki {d}", { d: fmtDur(lockedLeft(row)) })}</span>}{" "}
                      {row.viewedAt ? <span className="badge yes">{t("Sudah buka · {when}", { when: fmt(row.viewedAt) })}</span> : <span className="badge no">{t("Belum buka")}</span>}
                    </td>
                    <td data-label="Tindakan"><div className="actions">
                      <button className="btn small green" data-testid={"gen-" + row.id} onClick={() => genOne(row)} disabled={busy}>{row.hasPin ? t("Jana Semula") : t("Jana Kod")}</button>
                      <button className="btn small" onClick={() => copy(waMessage(row.name, pins[row.id]), t("Mesej untuk {name} disalin. Tampal dalam WhatsApp peribadi.", { name: row.name }))} disabled={!pins[row.id]} title={pins[row.id] ? "" : t("Jana kod dahulu")}>{t("Salin Mesej")}</button>
                      {!row.viewedAt && <button className="btn small ghost" onClick={() => copy(reminderMsg(row.name), t("Peringatan untuk {name} disalin.", { name: row.name }))}>{t("Peringatan")}</button>}
                      {lockedLeft(row) > 0 && <button className="btn small ghost" data-testid={"unlock-" + row.id} onClick={() => setConfirm({ title: t("Buka kunci {name}?", { name: row.name }), text: t("Akaun ini boleh cuba log masuk semula serta-merta. Kod tidak berubah."), run: () => act({ action: "unlock", id: row.id }, t("{name} dibuka kunci.", { name: row.name })) })}>{t("Buka Kunci")}</button>}
                      <button className="btn small ghost" onClick={() => setRename({ id: row.id, name: row.name })}>{t("Ubah Nama")}</button>
                    </div></td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!rows.length && <p className="center">{t("Tiada peserta sepadan dengan carian.")}</p>}
            <p className="small">{t("Mesej WhatsApp hanya mengandungi kod rahsia — tidak pernah memaparkan nama penerima.")}</p>
          </>
        )}

        {tab === "integriti" && (
          <section className="card" data-testid="integrity">
            <h2>{t("Semakan Integriti Undian")}</h2>
            <p className="small" style={{ marginTop: 0 }}>{t("Dikira oleh pelayan daripada data undian sebenar setiap kali halaman ini dibuka. Tiada keputusan yang ditetapkan terlebih dahulu.")}</p>
            {!integrity ? <p>{t("Memuatkan…")}</p> : (
              <ul className="chk">
                {integrity.checks.map((c) => (
                  <li key={c.key} data-check={c.key}>
                    <div><div>{t(c.label)}</div><div className="det">{t(c.detail)}</div></div>
                    <span className={"pill " + (c.status === "NOT RUN" ? "NOT" : c.status)} data-status={c.status}>{c.status === "PASS" ? "✔ PASS" : c.status === "FAIL" ? "✖ FAIL" : "○ NOT RUN"}</span>
                  </li>
                ))}
              </ul>
            )}
            <div className="toolbar" style={{ marginTop: 12 }}><button className="btn green" onClick={loadIntegrity}>{t("↻ Jalankan Semula")}</button></div>
            {integrity && <p className="small">{t("Disemak pada {when}", { when: fmt(integrity.checkedAt) })}</p>}
          </section>
        )}

        {tab === "keputusan" && (
          <section className="card" data-testid="full-results">
            <h2>{t("Keputusan Penuh Undian")}</h2>
            <div className="msg info">{t("⚠ Halaman ini menunjukkan SEMUA pemberi dan penerima hadiah. Pastikan tiada orang lain melihat skrin anda. Paparan ini hanya membaca data; tiada penugasan, kod rahsia atau status buka diubah.")}</div>
            {!full ? (
              <div className="toolbar" style={{ marginTop: 12 }}>
                <button className="btn" onClick={() => setConfirm({ title: t("Tunjuk semua keputusan?"), text: t("Semua pemberi dan penerima hadiah akan dipaparkan. Pastikan tiada orang lain melihat skrin anda."), run: revealFull })} data-testid="full-reveal-btn">{t("👁 Tunjuk Keputusan")}</button>
              </div>
            ) : (
              <>
                <ul className="chk" data-testid="full-checks">
                  <li data-check="givers"><div><div>{t("{n} pemberi unik", { n: full.summary.total })}</div><div className="det">{t("{a}/{b} pemberi", { a: full.summary.uniqueGivers, b: full.summary.total })}</div></div><span className={"pill " + (full.summary.uniqueGivers === full.summary.total ? "PASS" : "FAIL")}>{full.summary.uniqueGivers === full.summary.total ? "✔ PASS" : "✖ FAIL"}</span></li>
                  <li data-check="recipients"><div><div>{t("{n} penerima unik", { n: full.summary.total })}</div><div className="det">{t("{a}/{b} penerima", { a: full.summary.uniqueRecipients, b: full.summary.total })}</div></div><span className={"pill " + (full.summary.uniqueRecipients === full.summary.total ? "PASS" : "FAIL")}>{full.summary.uniqueRecipients === full.summary.total ? "✔ PASS" : "✖ FAIL"}</span></li>
                  <li data-check="selfzero"><div><div>{t("Tiada peserta mendapat diri sendiri")}</div><div className="det">{t("{n} penugasan kepada diri sendiri", { n: full.summary.selfAssignments })}</div></div><span className={"pill " + (full.summary.selfAssignments === 0 ? "PASS" : "FAIL")}>{full.summary.selfAssignments === 0 ? "✔ PASS" : "✖ FAIL"}</span></li>
                  {full.checks.filter((c) => c.key === "dupes" || c.key === "locked").map((c) => (
                    <li key={c.key} data-check={c.key}><div><div>{t(c.label)}</div><div className="det">{t(c.detail)}</div></div><span className={"pill " + (c.status === "PASS" ? "PASS" : "FAIL")}>{c.status === "PASS" ? "✔ PASS" : "✖ FAIL"}</span></li>
                  ))}
                </ul>
                <div style={{ marginTop: 12 }}>
                  <table className="t flat" data-testid="full-table">
                    <thead><tr><th>{t("No.")}</th><th>{t("Pemberi Hadiah")}</th><th>{t("Penerima Hadiah")}</th></tr></thead>
                    <tbody>{full.rows.map((r) => <tr key={r.no}><td>{r.no}</td><td>{r.giver}</td><td><b>{r.recipient}</b></td></tr>)}</tbody>
                  </table>
                </div>
                <div className="toolbar" style={{ marginTop: 12 }}>
                  <button className="btn green" onClick={() => copy(fullResultsMsg(full.rows), t("Semua keputusan disalin. Hantar kepada orang yang dipercayai sahaja."))} data-testid="full-copy-btn">{t("📋 Salin Semua Keputusan")}</button>
                  <button className="btn ghost" disabled={busy} onClick={() => setConfirm({ title: t("Muat turun CSV keputusan penuh?"), text: t("Fail mengandungi SEMUA pemberi dan penerima hadiah (tiada kod rahsia). Simpan dengan selamat dan jangan kongsi."), run: exportResultsCsv })} data-testid="full-csv-btn">{t("⬇ Eksport Keputusan CSV")}</button>
                  <button className="btn ghost" onClick={() => setFull(null)} data-testid="full-hide-btn">{t("🙈 Sorok Keputusan")}</button>
                </div>
                <p className="small">{t("Disemak pada {when}", { when: fmt(full.checkedAt) })}</p>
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
              <h2>{t("Mystery Giver Reveal")}</h2>
              <p className="small" style={{ marginTop: 0 }}>{t("Ciri Siapa Pemberi Hadiah Saya?. Dikawal oleh jam pelayan dan berasingan daripada tarikh pertukaran hadiah dan status buka penerima.")}</p>
              <ul className="rstats">
                <li><b data-k="santa-seen">{sa.seenCount}</b><span>{t("Sudah buka pemberi")}</span></li>
                <li><b data-k="santa-notseen">{d.total - sa.seenCount}</b><span>{t("Belum buka")}</span></li>
              </ul>
              <p data-testid="santa-admin-when"><b>{t("Dibuka pada:")}</b> {formatKLMalay(sa.atMs, getLang())} {t("(Waktu Malaysia)")}{sa.isDefault ? t(" · tetapan asal") : t(" · telah diubah oleh admin")}</p>
              {!sa.isDefault && <p className="small" data-testid="santa-admin-default">{t("Tetapan asal ialah {when}. Tekan Kembalikan Tetapan Asal untuk menggunakannya.", { when: formatKLMalay(sa.defaultAtMs, getLang()) })}</p>}
              <p data-testid="santa-admin-status"><b>{t("Status:")}</b> {open ? <span className="badge yes">{t("Sudah dibuka")}</span> : <span className="badge lock">{t("Terkunci")}</span>}{" "}
                {!open && <span data-testid="santa-admin-left">{t("Baki {d} hari {h} jam {m} minit {s} saat", { d: left.days, h: left.hours, m: left.minutes, s: left.seconds })}</span>}</p>

              <h3 style={{ marginTop: 16 }}>{t("Ubah tarikh dan masa buka")}</h3>
              <div className="msg info">{t("Mengubah masa ini mengubah bila SEMUA peserta boleh membuka pemberi hadiah mereka. Jika anda pilih masa yang sudah berlalu, ia terbuka serta-merta.")}</div>
              <div className="evrow">
                <div><label htmlFor="sd-date">{t("Tarikh")}</label><input id="sd-date" type="date" className="field" value={sd.date} onChange={(e) => setSd((x) => ({ ...x, date: e.target.value }))} /></div>
                <div><label htmlFor="sd-time">{t("Masa (Waktu Malaysia)")}</label><input id="sd-time" type="time" className="field" value={sd.time} onChange={(e) => setSd((x) => ({ ...x, time: e.target.value }))} /></div>
              </div>
              <label htmlFor="sd-phrase">{t("Taip")} <b>{t("UBAH")}</b> {t("untuk mengesahkan")}</label>
              <input id="sd-phrase" className="field" autoComplete="off" autoCapitalize="characters" value={sd.phrase} onChange={(e) => setSd((x) => ({ ...x, phrase: e.target.value }))} />
              <div className="toolbar" style={{ marginTop: 10 }}>
                <button className="btn green" disabled={busy || !sd.date || !sd.time || sd.phrase !== "UBAH"} data-testid="santa-save-btn"
                  onClick={async () => { const r = await act({ action: "santa-set-time", date: sd.date, time: sd.time, confirm: "UBAH" }, t("Masa buka Pemberi Misteri disimpan.")); if (r) setSd((x) => ({ ...x, phrase: "" })); }}>{t("Simpan Masa Buka")}</button>
                <button className="btn ghost" disabled={busy || sd.phrase !== "UBAH" || sa.isDefault} data-testid="santa-reset-btn"
                  onClick={async () => { const r = await act({ action: "santa-reset-time", confirm: "UBAH" }, t("Dikembalikan kepada tetapan asal: 26 Disember 2026, 6:00 petang.")); if (r) setSd({ date: "", time: "", phrase: "" }); }}>{t("Kembalikan Tetapan Asal")}</button>
              </div>

              <h3 style={{ marginTop: 18 }}>{t("Status buka setiap peserta")}</h3>
              <p className="small" style={{ marginTop: 0 }}>{t("Hanya status. Tiada nama pemberi dipaparkan di sini.")}</p>
              <ul className="affected" data-testid="santa-rows">
                {d.rows.map((r) => (
                  <li key={r.id} data-santa-row={r.id}>
                    <b>{r.name}</b>
                    <span className="why">{r.santaSeenAt ? t("Sudah buka · {when}", { when: fmt(r.santaSeenAt) }) : t("Belum buka")}</span>
                  </li>
                ))}
              </ul>
            </section>
          );
        })()}

        {tab === "acara" && (
          <>
            <section className="card" data-testid="event-centre">
              <h2>{t("Pusat Kawalan Acara")}</h2>
              {!centre ? <p>{t("Memuatkan…")}</p> : (
                <>
                  <p className="small">{t("Paparan baca sahaja. Tiada kod bilik, soalan, tarikh lahir atau maklumat hadiah dipaparkan di sini.")}</p>
                  <ul className="small">
                    <li>{t("Permainan baharu dibuka: {x}", { x: new Date(centre.eventStart).toLocaleString("en-GB", { timeZone: "Asia/Kuala_Lumpur" }) })}</li>
                    <li>{t("Pemberi Misteri dibuka: {x}", { x: new Date(centre.santaAt).toLocaleString("en-GB", { timeZone: "Asia/Kuala_Lumpur" }) })}</li>
                    {centre.games.map((g) => <li key={g.id}>{g.locked ? "🔒" : "✅"} {g.name}</li>)}
                    <li data-testid="ec-totals">{t("{m} perlawanan acara · {p} pemain", { m: centre.totals.matches, p: centre.totals.players })}</li>
                    <li>{t("Gambar menunggu kelulusan: {n}", { n: centre.admin.pendingAvatars })} · {t("Penilaian diterima: {n}", { n: centre.admin.feedbackCount })}</li>
                  </ul>
                  <p><a className="btnlink" href="/event-tv" target="_blank" rel="noreferrer" data-testid="open-tv">{t("Buka Siaran TV")}</a> <button className="btn small ghost" onClick={loadCentre}>{t("Segarkan")}</button></p>
                </>
              )}
            </section>
            <section className="card" data-testid="fb-admin">
              <h2>{t("Penilaian Pengguna")}</h2>
              {!fb ? <p>{t("Memuatkan…")}</p> : !fb.count ? <p className="small" data-testid="fb-empty">{t("Belum ada penilaian.")}</p> : (
                <>
                  <p data-testid="fb-summary">{t("{n} penilaian · purata {a} / 5", { n: fb.count, a: fb.avg })} · {fb.dist.map((c, i) => `${i + 1}★ ${c}`).join("  ")}</p>
                  <ul className="small">{fb.items.filter((i) => i.message).map((i, k) => <li key={k}><b>{i.name}</b> ({i.rating}★): {i.message}</li>)}</ul>
                  <a className="btnlink" href="/api/admin/feedback?format=csv" data-testid="fb-csv">{t("Eksport CSV")}</a>
                </>
              )}
            </section>
            <section className="card" data-testid="bday-admin">
              <h2>{t("Data Guess Family Birthday")}</h2>
              <p className="small">{t("Hanya pentadbir. Import hanya dengan persetujuan setiap orang. Tarikh disimpan di pelayan sahaja dan tidak pernah dipaparkan semula di sini atau kepada pemain, kecuali sebagai satu soalan.")}</p>
              <p data-testid="bday-count">{bd ? t("Disimpan: {n} orang ({y} dengan tahun)", { n: bd.count, y: bd.withYear }) : t("Memuatkan…")}</p>
              {bd && bd.items.length > 0 && <p className="small">{bd.items.map((i) => i.name).join(", ")}</p>}
              <label htmlFor="bd-text">{t("Tampal CSV peribadi: satu baris setiap orang, Nama,YYYY-MM-DD (cth Ahmad Contoh,1990-05-17). Tanpa tahun: Nama,MM-DD (umur tidak disahkan). Tarikh tidak pernah dipaparkan semula.")}</label>
              <textarea id="bd-text" className="field" rows={6} value={bdText} onChange={(e) => { setBdText(e.target.value); setBdPrev(null); }} data-testid="bd-text" spellCheck={false} autoComplete="off" />
              <div className="row"><button className="btn ghost" disabled={busy || !bdText.trim()} onClick={previewBd} data-testid="bd-preview">{t("Semak (tiada perubahan)")}</button></div>
              {bdPrev && (
                <div className="msg info" data-testid="bd-preview-box">
                  <p style={{ margin: "0 0 6px" }} data-testid="bd-preview-sum">{t("Baris: {r} · sah: {v} · baharu: {n} · sama: {s} · tanpa tahun: {y}", { r: bdPrev.rows, v: bdPrev.valid, n: bdPrev.new, s: bdPrev.same, y: bdPrev.noYear })}<br />{t("Jumlah selepas import: {n} subjek · belum dipautkan: {u}. Tiada pautan dibuat secara automatik.", { n: bdPrev.totalAfter, u: bdPrev.unlinkedAfter })}</p>
                  {bdPrev.invalid.length > 0 && <ul className="small" data-testid="bd-invalid">{bdPrev.invalid.map((x) => <li key={x.line}>{t("Baris {l}", { l: x.line })}: {BADMSG[x.code] || x.code}</li>)}</ul>}
                  {bdPrev.conflicts.length > 0 && <div data-testid="bd-conflicts"><p className="small" style={{ margin: "4px 0" }}>{t("Nama ini sudah ada dengan tarikh berbeza. Tandakan untuk menimpa; yang tidak ditanda dilangkau:")}</p>{bdPrev.conflicts.map((c) => <label key={c.name} className="chk"><input type="checkbox" checked={!!bdOw[c.name]} onChange={(e) => setBdOw({ ...bdOw, [c.name]: e.target.checked })} /> {c.name}</label>)}</div>}
                  <label className="chk"><input type="checkbox" checked={bdConsent} onChange={(e) => setBdConsent(e.target.checked)} data-testid="bd-consent" /> {t("Saya sahkan setiap orang dalam senarai ini telah memberi persetujuan.")}</label>
                  <label htmlFor="bd-sure" className="small">{t("Taip SAHKAN untuk menambah/mengemas kini (tiada apa dipadam):")}</label>
                  <input id="bd-sure" className="field" value={bdSure} onChange={(e) => setBdSure(e.target.value)} data-testid="bd-sure" autoComplete="off" />
                  <div className="row"><button className="btn" disabled={busy || !bdConsent || bdSure !== "SAHKAN" || bdPrev.invalid.length > 0 || !bdPrev.valid} onClick={upsertBd} data-testid="bd-upsert">{t("Import (tambah/kemas kini)")}</button></div>
                </div>
              )}
              <div className="row">
                <button className="btn ghost" disabled={busy || !bd || !bd.count} onClick={() => setConfirm({ title: t("Padam data tarikh lahir?"), text: t("Semua tarikh lahir yang diimport dipadam. Tidak boleh dibatalkan."), run: async () => { await act({ action: "clear", confirm: "PADAM" }, t("Data dipadam."), "/api/admin/birthdays"); loadCentre(); } })} data-testid="bd-clear">{t("Padam semua")}</button></div>
            </section>
            <AdminFamily bd={bd} reloadBd={loadCentre} />
          </>
        )}

        {tab === "avatar" && (
          <section className="card" data-testid="admin-avatars">
            <h2>{t("Gambar Profil")}</h2>
            <p className="small">{t("Gambar yang lulus pengesahan pelayan diluluskan secara automatik, tetapi tetap peribadi sehingga pemilik membenarkan paparan. Anda boleh menarik balik atau membuang mana-mana gambar; gambar yang ditarik balik atau dibuang tidak diluluskan semula secara automatik. Untuk Event TV awam, kanak-kanak atau umur yang belum disahkan memerlukan pengesahan anda di tab Acara.")}</p>
            {avatars && avatars.some((a) => a.pending) && (
              <div className="msg info" data-testid="av-pending-box">
                <p style={{ margin: "0 0 6px" }}>{t("Gambar lama menunggu kelulusan:")} <b data-testid="av-pending-count">{avatars.filter((a) => a.pending).length}</b> — {avatars.filter((a) => a.pending).map((a) => a.name).join(", ")}</p>
                <button className="btn small" disabled={busy} onClick={() => setConfirm({ title: t("Luluskan semua gambar yang menunggu?"), text: t("Hanya gambar yang pemiliknya telah benarkan dikongsi, dan belum ditarik balik atau dibuang, akan diluluskan. Satu kali sahaja."), run: async () => { await act({ action: "avatar-approve-pending", confirm: "SAHKAN" }, t("Gambar yang menunggu diluluskan.")); loadAvatars(); } })} data-testid="av-approve-pending">{t("Luluskan semua yang menunggu")}</button>
              </div>
            )}
            {!avatars ? <p>{t("Memuatkan…")}</p> : !avatars.length ? <p className="center" data-testid="avatars-empty">{t("Tiada gambar profil dimuat naik.")}</p> : (
              <ul className="avlist">{avatars.map((a) => (
                <li key={a.pid} data-testid={"avrow-" + a.pid}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/api/admin/avatars?img=${a.pid}&v=${a.v}`} alt="" width={64} height={64} className="avimg" />
                  <div><b>{a.name}</b><br /><span className="small">{a.share ? t("Pemilik bersetuju dipaparkan") : t("Pemilik belum bersetuju (peribadi)")} · {a.approved ? t("Diluluskan") : a.blocked ? t("Dihalang") : t("Belum diluluskan")}{a.tv ? " · " + t("TV awam: dibenarkan") : ""}</span></div>
                  <div className="row">
                    <button className="btn small" disabled={busy || a.approved} onClick={async () => { await act({ action: "avatar-approve", pid: a.pid, on: true }, t("Gambar diluluskan.")); loadAvatars(); }} data-testid={"av-approve-" + a.pid}>{t("Luluskan")}</button>
                    <button className="btn small ghost" disabled={busy || !a.approved} onClick={async () => { await act({ action: "avatar-approve", pid: a.pid, on: false }, t("Kelulusan ditarik balik.")); loadAvatars(); }} data-testid={"av-unapprove-" + a.pid}>{t("Tarik balik")}</button>
                    <button className="btn small ghost" disabled={busy} onClick={() => setConfirm({ title: t("Buang gambar {name}?", { name: a.name }), text: t("Gambar dipadam dan pemilik perlu memuat naik semula. Tidak boleh dibatalkan."), run: async () => { await act({ action: "avatar-remove", pid: a.pid }, t("Gambar dibuang.")); loadAvatars(); } })} data-testid={"av-remove-" + a.pid}>{t("Buang")}</button>
                  </div>
                </li>))}</ul>
            )}
          </section>
        )}

        {tab === "markah" && (
          <>
            <div className="msg info">{t("Skor permainan disimpan berasingan daripada pertukaran hadiah. Anda boleh memadam nama yang tidak sesuai atau mengosongkan papan.")}</div>
            {!boards ? <p>{t("Memuatkan…")}</p> : Object.entries(GAMES).map(([g, meta]) => (
              <section className="card" key={g} data-testid={"admin-board-" + g}>
                <div className="lbhead">
                  <h2>{meta.label}</h2>
                  <button className="btn small ghost" disabled={!boards[g].length} onClick={() => setConfirm({ title: t("Kosongkan papan {game}?", { game: meta.label }), text: t("Semua skor permainan ini akan dipadam. Tidak boleh dibatalkan."), run: async () => { await act({ action: "lb-clear", game: g, confirm: "KOSONGKAN" }, t("Papan markah dikosongkan.")); loadBoards(); } })}>{t("Kosongkan")}</button>
                </div>
                {!boards[g].length && <p className="center">{t("Belum ada skor.")}</p>}
                <table className="lbadm"><tbody>
                  {boards[g].map((e, i) => (
                    <tr key={e.key} data-legacy={e.pid ? "0" : "1"}><td>{i + 1}</td><td>{e.nick}{!e.pid && <em> · {t("skor lama")}</em>}</td><td><b>{e.score}</b></td><td style={{ textAlign: "right" }}>
                      {!e.pid && (
                        <>
                          <select className="field" style={{ width: "auto", display: "inline-block", minHeight: 40 }} aria-label={t("Pilih peserta untuk skor lama")} value={assignSel[e.key] || ""} onChange={(ev) => setAssignSel((m) => ({ ...m, [e.key]: ev.target.value }))} data-testid="assign-select">
                            <option value="">{t("— Pilih nama anda —")}</option>
                            {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                          </select>{" "}
                          <button className="btn small green" disabled={!assignSel[e.key]} data-testid="assign-btn" onClick={() => setConfirm({ title: t("Tugaskan skor lama?"), text: t("Skor {score} ({nick}) akan diberikan kepada {name}. Skor lama itu dipadam selepas dipindahkan. Teruskan hanya jika anda pasti ia milik peserta ini.", { score: e.score, nick: e.nick, name: (people.find((p) => p.id === assignSel[e.key]) || {}).name || "" }), run: async () => { await act({ action: "lb-assign", game: g, key: e.key, pid: assignSel[e.key], confirm: "SAHKAN" }, t("Skor lama ditugaskan.")); loadBoards(); } })}>{t("Tugaskan")}</button>{" "}
                        </>
                      )}
                      <button className="btn small ghost" onClick={async () => { await act({ action: "lb-delete", game: g, key: e.key }, t("{name} dipadam.", { name: e.nick })); loadBoards(); }}>{t("Padam")}</button></td></tr>
                  ))}
                </tbody></table>
              </section>
            ))}
            {boards && [["dice", "Family Dice Race"], ["gifts", "Mystery Gift Battle"], ["number", "Guess the Secret Number"], ["quiz", "ABUMAR Family Quiz"], ["emoji", "Emoji Challenge"], ["birthday", "Guess Family Birthday"]].map(([mg, mname]) => {
              const list = matches.filter((m) => (m.game || "dice") === mg);
              return (
                <section className="card" key={mg} data-testid={"admin-board-" + mg}>
                  <div className="lbhead">
                    <h2>{mname}</h2>
                    <button className="btn small ghost" disabled={!list.length} onClick={() => setConfirm({ title: t("Kosongkan papan {game}?", { game: mname }), text: t("Semua keputusan permainan ini akan dipadam. Tidak boleh dibatalkan."), run: async () => { await act({ action: "dice-clear", game: mg, confirm: "KOSONGKAN" }, t("Papan markah dikosongkan.")); loadBoards(); } })}>{t("Kosongkan")}</button>
                  </div>
                  {!list.length && <p className="center">{t("Belum ada permainan selesai.")}</p>}
                  <table className="lbadm"><tbody>
                    {list.map((m) => (
                      <tr key={m.id} data-match={m.id}><td>{m.code}</td><td>{m.results.filter((r) => r.rank).map((r) => r.name + " #" + r.rank).join(", ") || "—"}</td><td>{t("{n} pemain", { n: m.n })}</td><td style={{ textAlign: "right" }}><button className="btn small ghost" onClick={async () => { await act({ action: "dice-delete", id: m.id }, t("Keputusan dipadam.")); loadBoards(); }}>{t("Padam")}</button></td></tr>
                    ))}
                  </tbody></table>
                </section>
              );
            })}
          </>
        )}
      </main>

      {confirm && (
        <Modal title={confirm.title} onClose={() => setConfirm(null)} testid="confirm">
          <p>{confirm.text}</p>
          <div className="row">
            <button type="button" className="btn ghost" data-autofocus data-testid="confirm-cancel" onClick={() => setConfirm(null)}>{t("Batal")}</button>
            <button type="button" className="btn" data-testid="confirm-ok" onClick={() => { const c = confirm; setConfirm(null); c.run(); }}>{t("Ya, Teruskan")}</button>
          </div>
        </Modal>
      )}

      {pinShow && (
        <Modal title={t("Kod baharu untuk {name}", { name: pinShow.name })} onClose={() => setPinShow(null)} testid="pin-result">
          <p>{t("Kod ini dipaparkan sekarang sahaja. Salin dan hantar secara peribadi. Kod lama sudah tidak sah.")}</p>
          <div className="pinshow" data-testid="pin-result-code" aria-label={t("Kod rahsia")}>{pinShow.pin}</div>
          <div className="row">
            <button type="button" className="btn green" data-testid="pin-copy" onClick={() => copy(pinShow.pin, t("Kod disalin."))}>{t("Salin Kod")}</button>
            <button type="button" className="btn" data-testid="pin-copy-wa" onClick={() => copy(waMessage(pinShow.name, pinShow.pin), t("Mesej untuk {name} disalin. Tampal dalam WhatsApp peribadi.", { name: pinShow.name }))}>{t("Salin Mesej WhatsApp")}</button>
          </div>
          <div className="row"><button type="button" className="btn ghost" data-autofocus data-testid="pin-close" onClick={() => setPinShow(null)}>{t("Tutup")}</button></div>
        </Modal>
      )}

      {manual && (
        <Modal title={t("Salin mesej ini")} onClose={() => setManual(null)}>
          <p>{t("Penyalinan automatik tidak berjaya. Tekan lama pada teks, pilih semua, kemudian salin.")}</p>
          <textarea readOnly value={manual} onFocus={(e) => e.target.select()} />
          <div className="row"><button className="btn green" onClick={() => setManual(null)}>{t("Tutup")}</button></div>
        </Modal>
      )}

      {rename && (
        <Modal title={t("Ubah nama paparan")} onClose={() => setRename(null)}>
          <label htmlFor="rn">{t("Nama baharu")}</label>
          <input id="rn" className="field" maxLength={30} value={rename.name} onChange={(e) => setRename({ ...rename, name: e.target.value })} />
          <div className="row">
            <button className="btn ghost" onClick={() => setRename(null)}>{t("Batal")}</button>
            <button className="btn" onClick={async () => { const r = rename; setRename(null); await act({ action: "rename", id: r.id, name: r.name }, t("Nama dikemas kini.")); }}>{t("Simpan")}</button>
          </div>
        </Modal>
      )}
    </>
  );
}
