"use client";
import { useEffect, useRef } from "react";
import Link from "next/link";
import { createPortal } from "react-dom";
import Art from "./Art";
import { t } from "../../lib/i18n";
import { useLang } from "../LangProvider";
import { useAuth, openLogin } from "../../lib/auth-client";
import { fmtLeft } from "../../lib/useSchedule";

// Bottom sheet with a game's details. Accessible dialog: focus moves in, Escape / backdrop / Close dismiss it, Tab is kept inside.
export default function GameSheet({ game, onClose, onPlay, locked = false, msLeft = 0, ready = true }) {
  useLang();
  const auth = useAuth();
  const ref = useRef(null), closeRef = useRef(null);
  useEffect(() => {
    const prev = document.activeElement, prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden"; closeRef.current && closeRef.current.focus({ preventScroll: true });
    const key = (e) => {
      if (e.key === "Escape") return onClose();
      if (e.key !== "Tab" || !ref.current) return;
      const f = [...ref.current.querySelectorAll("button, a[href]")].filter((x) => !x.disabled);
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("keydown", key); document.body.style.overflow = prevOverflow; prev && prev.focus && prev.focus(); };
  }, [onClose]);
  const multi = game.kind === "multi";
  // Portal to <body>: an ancestor with an animation/transform would otherwise break position:fixed.
  return createPortal(
    <div className="sheetbg" onClick={onClose} data-testid="sheet-backdrop">
      <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title" ref={ref} onClick={(e) => e.stopPropagation()} data-testid="game-sheet" data-game={game.id}>
        <div className="sheetgrab" aria-hidden="true" />
        <div className="sheethead">
          <div className="sheetart"><Art id={game.id} /></div>
          <div>
            <h2 id="sheet-title">{game.title}</h2>
            <span className="gtags"><span className={"gtag " + (multi ? "multi" : "single")}>{multi ? t("Multiplayer") : t("Single Player")}</span>{game.external && <span className="gtag ext">{t("Game Luar")}</span>}</span>
          </div>
        </div>
        <p className="sheetdesc">{game.desc}</p>
        <h3>{t("Cara bermain")}</h3>
        <ol className="sheethow">{game.how.map((x, i) => <li key={i}>{x}</li>)}</ol>
        <dl className="sheetfacts">
          <dt>{t("Bilangan pemain")}</dt><dd>{game.players}</dd>
          <dt>{t("Peraturan menang")}</dt><dd>{game.win}</dd>
        </dl>
        {game.external && <p className="msg info" data-testid="sheet-external">{t("Permainan ini dicipta dan dimiliki oleh pembangun asalnya di")} <b>{game.host}</b>. {t("ABUMAR hanya menyediakan pautan. Tiada PIN, akaun atau data peserta ABUMAR dikongsi, dan keputusan tidak dikira dalam Papan Markah, XP atau Event TV.")}</p>}
        {!game.external && <p className="small" data-testid="sheet-mode">{game.id === "birthday"
          ? (auth.ranked ? t("Permainan ini Bermarkah sahaja dan bilik peribadi: anda log masuk sebagai {name}.", { name: auth.name })
            : auth.authed ? t("Permainan ini Bermarkah sahaja: tukar ke Mod Bermarkah dalam menu akaun untuk menyertai.")
            : t("Permainan ini memerlukan log masuk peserta (Bermarkah sahaja, bilik peribadi)."))
          : auth.ranked
          ? t("Mod Bermarkah: anda log masuk sebagai {name}. Keputusan direkodkan atas identiti anda yang disahkan.", { name: auth.name })
          : auth.authed ? t("Mod Latihan dipilih: tiada rekod, pingat atau XP.")
          : t("Anda belum log masuk: bermain Latihan (tiada rekod). Log masuk untuk Mod Bermarkah.")}</p>}
        {game.id === "birthday" && !auth.authed && <button type="button" className="btn ghost block" onClick={() => openLogin("birthday")} data-testid="sheet-login">{t("Log masuk")}</button>}
        {locked && <p className="msg info" data-testid="sheet-locked-info">{t("Permainan ini dibuka Sabtu 26 Dis 2026, 4:00 PM (waktu Malaysia).")} <b data-testid="sheet-count">{ready ? fmtLeft(msLeft) : "…"}</b></p>}
        <div className="sheetact">
          {locked
            ? <button type="button" className="btn block" disabled data-testid="sheet-locked">{t("🔒 Belum dibuka")}</button>
            : game.external
            ? (game.embed
              ? <Link href={"/bermain/luar/" + game.id} className="btn block" data-testid="sheet-play">{t("▶ Main di dalam ABUMAR")}</Link>
              : <a href={game.url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer" className="btn block" data-testid="sheet-play">{t("↗ Buka laman rasmi (tab baharu)")}</a>)
            : multi
            ? <Link href={game.href} className="btn block" data-testid="sheet-play">{t("▶ Cipta atau Sertai Bilik")}</Link>
            : <button type="button" className="btn block" data-testid="sheet-play" onClick={() => onPlay(game)}>{t("▶ Main Sekarang")}</button>}
          <button type="button" className="btn ghost block" ref={closeRef} onClick={onClose} data-testid="sheet-close">{t("Tutup")}</button>
        </div>
      </div>
    </div>,
    document.body
  );
}
