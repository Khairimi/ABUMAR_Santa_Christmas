"use client";
import { useEffect, useRef } from "react";
import Link from "next/link";
import { createPortal } from "react-dom";
import Art from "./Art";
import { t } from "../../lib/i18n";
import { useLang } from "../LangProvider";

// Bottom sheet with a game's details. Accessible dialog: focus moves in, Escape / backdrop / Close dismiss it, Tab is kept inside.
export default function GameSheet({ game, onClose, onPlay }) {
  useLang();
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
            <span className={"gtag " + (multi ? "multi" : "single")}>{multi ? t("Multiplayer") : t("Single Player")}</span>
          </div>
        </div>
        <p className="sheetdesc">{game.desc}</p>
        <h3>{t("Cara bermain")}</h3>
        <ol className="sheethow">{game.how.map((x, i) => <li key={i}>{x}</li>)}</ol>
        <dl className="sheetfacts">
          <dt>{t("Bilangan pemain")}</dt><dd>{game.players}</dd>
          <dt>{t("Peraturan menang")}</dt><dd>{game.win}</dd>
        </dl>
        <div className="sheetact">
          {multi
            ? <Link href={game.href} className="btn block" data-testid="sheet-play">{t("▶ Cipta atau Sertai Bilik")}</Link>
            : <button type="button" className="btn block" data-testid="sheet-play" onClick={() => onPlay(game)}>{t("▶ Main Sekarang")}</button>}
          <button type="button" className="btn ghost block" ref={closeRef} onClick={onClose} data-testid="sheet-close">{t("Tutup")}</button>
        </div>
      </div>
    </div>,
    document.body
  );
}
