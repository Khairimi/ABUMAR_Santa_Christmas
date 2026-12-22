"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Hero from "../components/Hero";
import Countdown from "../components/Countdown";
import SantaReveal from "../components/SantaReveal";
import { GiftBox, GiftIcon } from "../components/Decor";
import { fireConfetti } from "../lib/confetti";
import { fmtDur } from "../lib/format";
import { t } from "../lib/i18n";
import { useLang } from "../components/LangProvider";

const AUTO_HIDE_MS = 2 * 60 * 1000;

export default function Home() {
  useLang(); // re-render (without remounting) when the language changes
  const [people, setPeople] = useState([]);
  const [loadErr, setLoadErr] = useState("");
  const [id, setId] = useState("");
  const [pin, setPin] = useState("");
  const [showPin, setShowPin] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [notice, setNotice] = useState("");
  // Secret data lives ONLY in these variables (browser memory). Never localStorage, cookies or the URL.
  const [stage, setStage] = useState("form"); // form | gift | opened
  const [session, setSession] = useState(null); // { giver, token }
  const [result, setResult] = useState(null); // { giver, recipient }
  const [lid, setLid] = useState(false);
  const timer = useRef(null);
  const stageRef = useRef("form");
  stageRef.current = stage;

  async function loadPeople() {
    setLoadErr("");
    try {
      const r = await fetch("/api/participants", { cache: "no-store" });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "gagal");
      setPeople(j.participants);
    } catch {
      setLoadErr(t("Senarai nama tidak dapat dimuatkan. Semak internet anda dan cuba lagi."));
    }
  }
  useEffect(() => { loadPeople(); }, []);

  // Clears the token and the result and returns to the form.
  const hide = useCallback((message = "") => {
    clearTimeout(timer.current);
    setResult(null);
    setSession(null);
    setLid(false);
    setPin("");
    setId("");
    setShowPin(false);
    setErr("");
    setNotice(message);
    setStage("form");
  }, []);

  // Two-minute auto-hide, for the gift screen and again for the revealed result.
  useEffect(() => {
    if (stage === "form") return;
    timer.current = setTimeout(() => hide(t("Keputusan disembunyikan automatik selepas 2 minit. Masukkan kod rahsia untuk melihat semula.")), AUTO_HIDE_MS);
    return () => clearTimeout(timer.current);
  }, [stage, hide]);

  // Shared-device privacy: leaving the tab/app, locking the phone or coming back from the back/forward cache clears everything.
  useEffect(() => {
    const onVis = () => { if (document.hidden && stageRef.current !== "form") hide(t("Keputusan disembunyikan kerana anda meninggalkan halaman ini.")); };
    const onShow = (e) => { if (e.persisted && stageRef.current !== "form") hide(t("Keputusan disembunyikan.")); };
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
    if (!id) return setErr(t("Sila pilih nama anda daripada senarai."));
    if (!pin) return setErr(t("Sila masukkan kod rahsia 4 digit."));
    if (!/^\d{4}$/.test(pin)) return setErr(t("Kod rahsia mesti 4 digit nombor sahaja."));
    setBusy(true);
    try {
      const r = await fetch("/api/reveal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, pin }),
        cache: "no-store",
      });
      const j = await r.json().catch(() => ({}));
      if (r.ok) {
        setPin("");
        setSession({ giver: j.giver, token: j.token });
        setStage("gift");
      } else if (r.status === 429 || j.locked) {
        setErr(t("Terlalu banyak percubaan salah. Akaun dikunci sementara. Cuba lagi dalam {d}, atau minta bantuan pentadbir.", { d: fmtDur(j.retryAfterSec || 900) }));
      } else if (r.status === 401) {
        setErr(t("Nama atau kod rahsia tidak betul. Baki percubaan: {n}.", { n: j.attemptsLeft ?? 0 }));
      } else {
        setErr(t(j.error) || t("Sesuatu tidak kena. Sila cuba lagi."));
      }
    } catch {
      setErr(t("Tiada sambungan internet. Sila cuba lagi."));
    } finally {
      setBusy(false);
    }
  }

  // The recipient is only fetched (and the "viewed" status only recorded) when the gift is tapped.
  async function openGift() {
    if (!session || busy) return;
    setErr("");
    setBusy(true);
    try {
      const r = await fetch("/api/reveal/open", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: session.token }),
        cache: "no-store",
      });
      const j = await r.json().catch(() => ({}));
      if (r.ok) {
        setSession(null); // the token is single-use and now spent
        setResult({ giver: j.giver, recipient: j.recipient });
        setStage("opened");
        setTimeout(() => setLid(true), 60);
        fireConfetti();
      } else if (j.expired || r.status === 401) {
        hide(t("Sesi tamat. Sila masukkan kod rahsia semula."));
      } else {
        setErr(t(j.error) || t("Gagal membuka hadiah. Sila cuba lagi."));
      }
    } catch {
      setErr(t("Tiada sambungan internet. Tekan hadiah sekali lagi."));
    } finally {
      setBusy(false);
    }
  }

  if (stage === "gift" && session) {
    return (
      <>
        <Hero />
        <main className="wrap">
          <section className="card reveal" aria-live="polite">
            <p className="hello">{t("Selamat datang,")} <strong>{session.giver}</strong>! 🎄</p>
            <button type="button" className="giftbtn" onClick={openGift} disabled={busy} aria-label={t("Tekan hadiah untuk membuka")}>
              <GiftBox open={false} />
            </button>
            <p className="tap">{t("Tekan hadiah untuk membuka!")}</p>
            {err && <div className="msg err" role="alert">{err}</div>}
            <button type="button" className="btn ghost block" onClick={() => hide()}>{t("Batal")}</button>
          </section>
        </main>
      </>
    );
  }

  if (stage === "opened" && result) {
    return (
      <>
        <Hero />
        <main className="wrap">
          <section className="card reveal" aria-live="polite" data-testid="result">
            <GiftBox open={lid} />
            <div className={"reveal-card" + (lid ? " show" : "")}>
              <div className="ho">{t("🎅 Ho! Ho! Ho!")}</div>
              <p>
                <strong>{result.giver}</strong>{t(", anda perlu membelikan hadiah untuk…")}
              </p>
              <div className="recipient">🎁 {result.recipient}</div>
              <p><strong>{t("Bajet Hadiah: RM10")}</strong></p>
              <p className="greet">{t("Selamat Hari Krismas, {name}! Semoga hari-hari anda penuh kegembiraan, kasih sayang dan kenangan manis bersama keluarga ABUMAR. 🎄✨", { name: result.giver })}</p>
              <p className="secret">{t("🤫 Jangan beritahu sesiapa. Simpan rahsia ini sehingga hari pertukaran hadiah!")}</p>
              <button type="button" className="btn green block" onClick={() => hide()}>
                {t("Sembunyikan Keputusan")}
              </button>
              <p className="small">{t("Keputusan akan disembunyikan automatik selepas 2 minit atau jika anda meninggalkan halaman ini.")}</p>
            </div>
          </section>
        </main>
      </>
    );
  }

  return (
    <>
      <Hero />
      <main className="wrap">
        <div className="facts">
          <div className="fact"><small>{t("Jumlah Peserta")}</small><strong>{people.length ? t("{n} Orang", { n: people.length }) : "…"}</strong></div>
          <div className="fact"><small>{t("Bajet Hadiah")}</small><strong>{t("RM10")}</strong></div>
        </div>

        <Countdown />

        <SantaReveal people={people} />

        <section className="card">
          <h2>{t("Cara Penggunaan")}</h2>
          <ol className="steps">
            <li>{t("Pilih nama anda daripada senarai.")}</li>
            <li>{t("Masukkan kod rahsia 4 digit yang diberikan melalui WhatsApp.")}</li>
            <li>{t("Tekan butang Lihat Penerima Hadiah.")}</li>
            <li>{t("Simpan nama penerima hadiah anda sebagai rahsia.")}</li>
          </ol>
        </section>

        <form className="card" onSubmit={submit} noValidate>
          <label htmlFor="nama">{t("Nama anda")}</label>
          <select id="nama" className="field" value={id} onChange={(e) => setId(e.target.value)} autoComplete="off">
            <option value="">{t("— Pilih nama anda —")}</option>
            {people.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>

          <label htmlFor="kod">{t("Kod rahsia (4 digit)")}</label>
          <div className="pin-row">
            <input
              id="kod"
              className={"field" + (showPin ? " shown" : "")}
              type={showPin ? "text" : "password"}
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={4}
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
              placeholder="••••"
              aria-describedby="kod-info"
            />
            <button type="button" className="btn ghost toggle-pin" onClick={() => setShowPin((s) => !s)} aria-pressed={showPin}>
              {showPin ? t("Sorok") : t("Tunjuk")}
            </button>
          </div>
          <div id="kod-info" className="small">{t("Kod diberikan oleh pentadbir melalui WhatsApp.")}</div>

          <button type="submit" className="btn block" disabled={busy || !people.length}>
            <GiftIcon className="btn-icon" /> {busy ? t("Sila tunggu…") : t("Lihat Penerima Hadiah")}
          </button>

          {notice && <div className="msg info" role="status">{notice}</div>}
          {err && <div className="msg err" role="alert">{err}</div>}
          {loadErr && (
            <div className="msg err" role="alert">
              {loadErr}{" "}
              <button type="button" className="btn small ghost" onClick={loadPeople}>{t("Cuba lagi")}</button>
            </div>
          )}
        </form>
      </main>
    </>
  );
}
