"use client";
import { useEffect, useRef, useState } from "react";
import { t } from "../lib/i18n";
import { useLang } from "./LangProvider";
import ParticipantSelect from "./ParticipantSelect";
import { useAuth, loginParticipant, setModePref } from "../lib/auth-client";

// One sign-in sheet for the whole app (opened with openLogin()). Choosing a name is not enough: the 4-digit code is checked on the server.
export default function AuthHost() {
  useLang();
  const auth = useAuth();
  const [open, setOpen] = useState(false), [reason, setReason] = useState("");
  const [pid, setPid] = useState(""), [pin, setPin] = useState(""), [busy, setBusy] = useState(false), [msg, setMsg] = useState("");
  const pinRef = useRef(null);
  useEffect(() => {
    const on = (e) => { setReason((e.detail && e.detail.reason) || ""); setMsg(""); setPin(""); setOpen(true); };
    window.addEventListener("abumar-login-open", on); return () => window.removeEventListener("abumar-login-open", on);
  }, []);
  useEffect(() => { if (!open) return; const esc = (e) => e.key === "Escape" && setOpen(false); document.addEventListener("keydown", esc); return () => document.removeEventListener("keydown", esc); }, [open]);
  if (!open) return null;
  async function submit(e) {
    e.preventDefault();
    if (!pid) return setMsg(t("Pilih nama anda daripada senarai."));
    if (!/^\d{4}$/.test(pin)) return setMsg(t("Kod rahsia mesti 4 digit."));
    setBusy(true); setMsg("");
    const r = await loginParticipant(pid, pin);
    setBusy(false); setPin("");
    if (!r.ok) return setMsg(t(r.error));
    if (!r.family) setModePref("ranked"); // the family-only account has no ranked mode
    setOpen(false);
  }
  return (
    <div className="sheetbg" role="presentation" onClick={(e) => e.target === e.currentTarget && setOpen(false)}>
      <form className="sheet loginsheet" role="dialog" aria-modal="true" aria-labelledby="login-title" onSubmit={submit} data-testid="login-sheet" noValidate>
        <h2 id="login-title">{t("Log masuk peserta")}</h2>
        <p className="small" style={{ marginTop: 0 }}>{reason ? t(reason) : t("Log masuk diperlukan untuk skor bermarkah, pingat, XP dan penyuntingan profil. Bermain latihan tidak memerlukan log masuk.")}</p>
        {auth.authed && <p className="small" data-testid="login-current">{t("Anda sedang log masuk sebagai {name}. Log masuk lagi untuk menukar pemain.", { name: auth.name })}</p>}
        <ParticipantSelect id="login-pid" label="Nama anda" value={pid} onChange={setPid} family />
        <label htmlFor="login-pin">{t("Kod rahsia (4 digit)")}</label>
        <input id="login-pin" ref={pinRef} className="field" type="password" inputMode="numeric" autoComplete="off" maxLength={4} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 4))} />
        {msg && <div className="msg err" role="alert" data-testid="login-msg">{msg}</div>}
        <details className="small" data-testid="login-help"><summary>{t("Lupa kod rahsia?")}</summary>
          <p>{t("Sistem tidak boleh memulihkan kod lama. Hubungi Emi (pentadbir): kod baharu akan dijana dan dihantar secara peribadi melalui WhatsApp, dan kod lama tidak sah lagi. Selepas 5 percubaan salah akaun dikunci seketika; tunggu sehingga masa tamat atau minta Emi membuka kunci.")}</p>
          <p>{t("Peranti ini tidak menyimpan kod anda. Sesi log masuk tamat sendiri selepas 2 jam; tekan Log keluar pada menu akaun jika menggunakan telefon orang lain.")}</p>
        </details>
        <button type="submit" className="btn block" disabled={busy} data-testid="login-submit">{busy ? t("Sila tunggu…") : t("Log masuk")}</button>
        <button type="button" className="btn ghost block" onClick={() => setOpen(false)} data-testid="login-skip">{t("Teruskan tanpa log masuk")}</button>
      </form>
    </div>
  );
}
