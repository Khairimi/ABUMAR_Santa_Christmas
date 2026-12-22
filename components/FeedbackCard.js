"use client";
import { useEffect, useState } from "react";
import { useAuth, openLogin } from "../lib/auth-client";
import { t } from "../lib/i18n";
import { useLang } from "./LangProvider";

// Rating + optional comment. Signed-in only (server uses the verified session). No reward of any kind is attached.
export default function FeedbackCard() {
  useLang();
  const auth = useAuth();
  const [r, setR] = useState(0), [m, setM] = useState(""), [msg, setMsg] = useState(null), [busy, setBusy] = useState(false), [has, setHas] = useState(false);
  useEffect(() => { if (!auth.authed) return; let dead = false; fetch("/api/feedback", { cache: "no-store" }).then((x) => x.json()).then((j) => { if (!dead && j.ok && j.mine) { setR(j.mine.rating); setM(j.mine.message || ""); setHas(true); } }).catch(() => {}); return () => { dead = true; }; }, [auth.authed, auth.pid]);
  const send = async (body) => {
    setBusy(true);
    try { const x = await fetch("/api/feedback", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }); const j = await x.json();
      if (x.ok) { setMsg({ k: "ok", x: body.action === "remove" ? t("Penilaian dibuang.") : t("Terima kasih! Penilaian anda disimpan.") }); setHas(body.action !== "remove"); if (body.action === "remove") { setR(0); setM(""); } }
      else { setMsg({ k: "err", x: t(j.error || "Gagal.") }); if (j.needLogin) openLogin("Log masuk untuk memberi penilaian."); } } catch { setMsg({ k: "err", x: t("Tiada sambungan internet. Semak rangkaian anda dan cuba lagi.") }); }
    setBusy(false);
  };
  return (
    <section className="card" id="feedback" data-testid="feedback">
      <h2>{t("Seronok menggunakan ABUMAR Gift Exchange?")}</h2>
      <p className="small">{t("Beritahu kami pendapat anda. Tiada ganjaran; hanya untuk memperbaik pengalaman keluarga.")}</p>
      {!auth.authed ? <button className="btn" onClick={() => openLogin("Log masuk untuk memberi penilaian.")} data-testid="fb-login">{t("Log masuk untuk menilai")}</button> : (
        <>
          <div role="radiogroup" aria-label={t("Penilaian bintang")} className="stars">{[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" role="radio" aria-checked={r === n} aria-label={t("{n} bintang", { n })} className={"star" + (n <= r ? " on" : "")} onClick={() => setR(n)} data-testid={"fb-star-" + n}>★</button>)}</div>
          <label htmlFor="fb-msg">{t("Komen (pilihan, maksimum 500 aksara)")}</label>
          <textarea id="fb-msg" className="field" rows={3} maxLength={500} value={m} onChange={(e) => setM(e.target.value)} data-testid="fb-msg" />
          <div className="row"><button className="btn" disabled={busy || !r} onClick={() => send({ rating: r, message: m })} data-testid="fb-send">{has ? t("Kemas kini penilaian") : t("Hantar penilaian")}</button>
            {has && <button className="btn ghost" disabled={busy} onClick={() => send({ action: "remove" })} data-testid="fb-remove">{t("Buang penilaian")}</button>}</div>
        </>
      )}
      {msg && <div className={"msg " + (msg.k === "ok" ? "ok" : "err")} role="status" data-testid="fb-msg-out">{msg.x}</div>}
    </section>
  );
}
