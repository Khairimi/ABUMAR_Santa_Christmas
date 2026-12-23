"use client";
import { useState, use } from "react";
import { useRouter } from "next/navigation";
import { createPortal } from "react-dom";
import { arcadeGames } from "../../../../lib/arcade";
import { t } from "../../../../lib/i18n";
import { useLang } from "../../../../components/LangProvider";

// Dedicated fullscreen wrapper for an EXTERNAL game, used only when the catalog marks it embed:true (its owner's site allows framing).
// We never bypass a framing refusal. The frame gets no ABUMAR cookies/PINs/data: cross-origin, sandboxed, no referrer, no postMessage listener (nothing it does can reach ABUMAR).
export default function ExternalGame({ params }) {
  useLang();
  const { id } = use(params);
  const router = useRouter();
  const g = arcadeGames().find((x) => x.id === id && x.external && x.embed);
  const [ask, setAsk] = useState(false);
  if (!g) {
    return (
      <main className="wrap center" data-testid="ext-unavailable">
        <h1>{t("Permainan luar tidak tersedia di dalam ABUMAR")}</h1>
        <p><a className="btn" href="/bermain">{t("Kembali ke Arcade")}</a></p>
      </main>
    );
  }
  return createPortal(
    <div className="extwrap" data-testid="ext-wrap" data-game={g.id}>
      <header className="extbar">
        <button type="button" className="btn ghost" data-testid="ext-back" onClick={() => setAsk(true)}>← {t("Kembali ke Arcade")}</button>
        <span className="extcredit" data-testid="ext-credit">{g.title} · {t("oleh pembangun asal")} · {g.host}</span>
        <a className="btn ghost" href={g.url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer" data-testid="ext-newtab">↗ {t("Tab baharu")}</a>
      </header>
      <iframe className="extframe" data-testid="ext-frame" title={g.title} src={g.url} sandbox="allow-scripts allow-same-origin allow-forms allow-popups" referrerPolicy="no-referrer" allow="fullscreen" />
      {ask && (
        <div className="sheetbg" data-testid="ext-confirm" role="alertdialog" aria-modal="true" aria-labelledby="ext-q">
          <div className="sheet">
            <h2 id="ext-q">{t("Keluar dari permainan?")}</h2>
            <p>{t("Kemajuan dalam permainan luar mungkin hilang.")}</p>
            <div className="sheetact">
              <button type="button" className="btn block" data-testid="ext-confirm-yes" onClick={() => router.push("/bermain")}>{t("Ya, kembali ke Arcade")}</button>
              <button type="button" className="btn ghost block" data-testid="ext-confirm-no" onClick={() => setAsk(false)} autoFocus>{t("Terus bermain")}</button>
            </div>
          </div>
        </div>
      )}
    </div>,
    document.body
  );
}
