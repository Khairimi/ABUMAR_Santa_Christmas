"use client";
import { useState } from "react";
import Link from "next/link";
import PageHeader from "../../components/PageHeader";
import CatcherGame from "../../components/CatcherGame";
import MemoryGame from "../../components/MemoryGame";
import Art from "../../components/arcade/Art";
import GameSheet from "../../components/arcade/GameSheet";
import { arcadeGames } from "../../lib/arcade";
import { t } from "../../lib/i18n";
import { useLang } from "../../components/LangProvider";

// ABUMAR Arcade. No Secret Santa PIN is needed here and nothing on this page can reach Secret Santa data.
// Single-player games open in place (their participant selection comes with the score box); multiplayer games open room create/join.
export default function Arcade() {
  useLang(); // re-render (without remounting) when the language changes
  const [view, setView] = useState("hub");
  const [filter, setFilter] = useState("all");
  const [sel, setSel] = useState(null); // game id shown in the bottom sheet
  const games = arcadeGames();
  const NEW_IDS = ["quiz", "emoji"];
  const ordered = [...games.filter((g) => NEW_IDS.includes(g.id)), ...games.filter((g) => !NEW_IDS.includes(g.id))];
  const shown = ordered.filter((g) => filter === "all" || g.kind === filter);
  const open = games.find((g) => g.id === sel);
  const FILTERS = [["all", t("Semua")], ["single", t("Single Player")], ["multi", t("Multiplayer")]];
  return (
    <>
      {view === "hub" && <PageHeader title={t("ABUMAR Arcade")} subtitle={t("Pilih permainan, ajak keluarga!")} />}
      <main className="wrap arcade">
        {view === "hub" && (
          <>
            <div className="filters" role="group" aria-label={t("Tapis permainan")}>
              {FILTERS.map(([k, label]) => (
                <button key={k} type="button" className={"fchip" + (filter === k ? " on" : "")} aria-pressed={filter === k} data-testid={"afilter-" + k} onClick={() => setFilter(k)}>{label}</button>
              ))}
            </div>
            <ul className="agrid" data-testid="agrid">
              {shown.map((g) => (
                <li key={g.id}>
                  <button type="button" className="acard" data-testid={"acard-" + g.id} data-kind={g.kind} aria-haspopup="dialog" onClick={() => setSel(g.id)}>
                    <span className="athumb"><Art id={g.id} />{NEW_IDS.includes(g.id) && <span className="newbadge" data-testid={"new-" + g.id}>{t("BAHARU")}</span>}</span>
                    <span className="atitle">{g.title}</span>
                    <span className={"gtag " + (g.kind === "multi" ? "multi" : "single")}>{g.kind === "multi" ? t("Multiplayer") : t("Single Player")}</span>
                  </button>
                </li>
              ))}
            </ul>
            <p className="center"><Link href="/papan-markah" className="btnlink">{t("🏆 Lihat Papan Markah Keluarga")}</Link></p>
          </>
        )}
        {view === "catcher" && <CatcherGame onExit={() => setView("hub")} />}
        {view === "memory" && <MemoryGame onExit={() => setView("hub")} />}
      </main>
      {open && view === "hub" && <GameSheet game={open} onClose={() => setSel(null)} onPlay={(g) => { setSel(null); setView(g.id); }} />}
    </>
  );
}
