"use client";
import { t } from "../lib/i18n";
import { useLang } from "./LangProvider";
import { useAuth, openLogin, logoutParticipant, setModePref } from "../lib/auth-client";

// Ranked / Practice choice. Ranked needs a verified sign-in; practice never writes scores, matches, XP, medals or achievements.
export default function ModeBar({ compact = false }) {
  useLang();
  const a = useAuth();
  if (!a.ready) return null;
  if (a.family) return ( // family-only member (not attending the event): Practice only, no Ranked toggle
    <section className={"card modebar" + (compact ? " compact" : "")} data-testid="modebar" data-mode="practice" data-family="1">
      <p className="small" data-testid="mode-note">🎮 {t("Latihan sahaja untuk akaun ahli keluarga: tiada skor, pingat atau XP direkodkan.")}</p>
      <p className="small"><button type="button" className="tbtn" onClick={() => { logoutParticipant().then(() => openLogin("Tukar pemain: log masuk dengan kod rahsia pemain lain.")); }} data-testid="mode-switch">{t("Tukar pemain")}</button> · <b>{a.name}</b></p>
    </section>
  );
  const pickRanked = () => (a.authed ? setModePref("ranked") : openLogin("Log masuk untuk bermain bermarkah: skor, pingat dan XP direkodkan atas nama anda."));
  return (
    <section className={"card modebar" + (compact ? " compact" : "")} data-testid="modebar" data-mode={a.ranked ? "ranked" : "practice"}>
      <div className="seg" role="group" aria-label={t("Mod permainan")}>
        <button type="button" className={a.ranked ? "on" : ""} aria-pressed={a.ranked} onClick={pickRanked} data-testid="mode-ranked">🏆 {t("Bermarkah")}</button>
        <button type="button" className={!a.ranked ? "on" : ""} aria-pressed={!a.ranked} onClick={() => setModePref("practice")} data-testid="mode-practice">🎮 {t("Latihan")}</button>
      </div>
      <p className="small" data-testid="mode-note">
        {a.ranked ? t("Bermarkah: skor, pingat dan XP direkodkan untuk {name}.", { name: a.name }) : t("Latihan: tiada skor, pingat atau XP direkodkan. Tiada log masuk diperlukan.")}
      </p>
      {a.authed && <p className="small"><button type="button" className="tbtn" onClick={() => { logoutParticipant().then(() => openLogin("Tukar pemain: log masuk dengan kod rahsia pemain lain.")); }} data-testid="mode-switch">{t("Tukar pemain")}</button> · <button type="button" className="tbtn" onClick={logoutParticipant} data-testid="mode-logout">{t("Log keluar")}</button></p>}
    </section>
  );
}
