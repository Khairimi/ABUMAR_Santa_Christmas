"use client";
import { useEffect, useRef, useState } from "react";
import { initAudio, useAudio } from "../lib/sound";
import { LANGS, t } from "../lib/i18n";
import { useLang } from "./LangProvider";
import { useAuth, openLogin, logoutParticipant } from "../lib/auth-client";
import Link from "next/link";

const Speaker = ({ on }) => (
  <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4z" fill="currentColor" />
    {on ? <><path d="M15.5 9a4.2 4.2 0 0 1 0 6" /><path d="M18 6.5a8 8 0 0 1 0 11" /></> : <><path d="M16 9.5l5 5" /><path d="M21 9.5l-5 5" /></>}
  </svg>
);
const Globe = () => (
  <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
    <circle cx="12" cy="12" r="9" /><path d="M3 12h18" /><path d="M12 3c2.6 2.7 3.9 5.7 3.9 9s-1.3 6.3-3.9 9c-2.6-2.7-3.9-5.7-3.9-9S9.4 5.7 12 3z" />
  </svg>
);

// Fixed top bar with two compact round buttons: sound on/off and language. The page content starts below the bar,
// so nothing can slide under the buttons while scrolling. Lives in the root layout so the music carries on across pages.
export default function HeaderControls() {
  const { on, playing, toggle } = useAudio();
  const { lang, setLang } = useLang();
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  const auth = useAuth();
  const [um, setUm] = useState(false);
  useEffect(() => initAudio(), []);
  useEffect(() => {
    if (!open) return;
    const away = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", away); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("keydown", esc); };
  }, [open]);
  return (
    <div className="topbar">
      <span className="topbar-brand" aria-hidden="true">✨ ABUMAR 2026</span>
      <div className="topbar-btns">
        <div className="langbox">
          {auth.authed ? (
            <>
              <button type="button" className="rbtn authchip on" onClick={() => setUm((o) => !o)} aria-haspopup="menu" aria-expanded={um} aria-label={t("Akaun peserta: {name}", { name: auth.name })} data-testid="auth-chip"><span aria-hidden="true">👤</span><span className="rcode2" aria-hidden="true">{auth.name.split(" ")[0].slice(0, 6)}</span></button>
              {um && (
                <div className="langmenu" role="menu">
                  <Link href="/profil" role="menuitem" onClick={() => setUm(false)} data-testid="auth-profile">{t("Profil")}</Link>
                  <button type="button" role="menuitem" onClick={() => { setUm(false); logoutParticipant().then(() => openLogin("Tukar pemain: log masuk dengan kod rahsia pemain lain.")); }} data-testid="auth-switch">{t("Tukar pemain")}</button>
                  <button type="button" role="menuitem" onClick={() => { setUm(false); logoutParticipant(); }} data-testid="auth-logout">{t("Log keluar")}</button>
                </div>
              )}
            </>
          ) : (
            <button type="button" className="rbtn authchip" onClick={() => openLogin()} aria-label={t("Log masuk peserta")} data-testid="auth-login"><span aria-hidden="true">👤</span><span className="rcode2" aria-hidden="true">{t("Masuk")}</span></button>
          )}
        </div>
        <div className="langbox" ref={box}>
          <button type="button" className="rbtn" onClick={() => setOpen((o) => !o)} aria-haspopup="menu" aria-expanded={open} aria-label={t("Tukar bahasa")} data-testid="lang-toggle">
            <Globe /><span className="rcode2" aria-hidden="true">{lang === "ms" ? "BM" : lang.toUpperCase()}</span>
          </button>
          {open && (
            <div className="langmenu" role="menu" aria-label={t("Pilih bahasa")}>
              {Object.entries(LANGS).map(([k, v]) => (
                <button key={k} type="button" role="menuitemradio" aria-checked={lang === k} className={lang === k ? "on" : ""} lang={k} onClick={() => { setLang(k); setOpen(false); }} data-testid={"lang-" + k}>
                  <span aria-hidden="true">{lang === k ? "✔" : ""}</span>{v}
                </button>
              ))}
            </div>
          )}
        </div>
        <button type="button" className={"rbtn" + (on ? "" : " off")} onClick={toggle} aria-pressed={on} aria-label={on ? t("Matikan semua bunyi dan muzik") : t("Hidupkan muzik dan bunyi")} data-testid="audio-toggle" data-playing={playing ? "1" : "0"}>
          <Speaker on={on} />
        </button>
      </div>
    </div>
  );
}
