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
import ModeBar from "../../components/ModeBar";
import JoinRoomCard from "../../components/JoinRoomCard";
import { useSchedule, fmtLeft } from "../../lib/useSchedule";

// ABUMAR Arcade. No Gift Exchange PIN is needed here and nothing on this page can reach Gift Exchange data.
// Single-player games open in place (their participant selection comes with the score box); multiplayer games open room create/join.
export default function Arcade() {
  useLang(); // re-render (without remounting) when the language changes
  const [view, setView] = useState("hub");
  const [filter, setFilter] = useState("all");
  const [sel, setSel] = useState(null); // game id shown in the bottom sheet
  const sch = useSchedule();
  const games = arcadeGames();
  const byId = (ids) => ids.map((i) => games.find((g) => g.id === i)).filter(Boolean);
  const FIRST = ["quiz", "emoji", "birthday"]; // newest games: grouped as "upcoming" while locked, first in the catalog after release
  const ok = (g) => filter === "all" || g.kind === filter;
  const upcoming = byId(FIRST).filter((g) => sch.locked(g.id) && ok(g));
  const shown = [...byId(FIRST).filter((g) => !sch.locked(g.id)), ...games.filter((g) => !FIRST.includes(g.id) && !g.external)].filter(ok);
  const bonus = games.filter((g) => g.external && ok(g)); // external games live apart from the 8 native ones
  const open = games.find((g) => g.id === sel);
  const FILTERS = [["all", t("Semua")], ["single", t("Single Player")], ["multi", t("Multiplayer")]];
  return (
    <>
      {view === "hub" && <PageHeader title={t("ABUMAR Arcade")} subtitle={t("Pilih permainan, ajak keluarga!")} />}
      <main className="wrap arcade">
        {view === "hub" && (
          <>
            <ModeBar compact />
            <JoinRoomCard />
            <div className="filters" role="group" aria-label={t("Tapis permainan")}>
              {FILTERS.map(([k, label]) => (
                <button key={k} type="button" className={"fchip" + (filter === k ? " on" : "")} aria-pressed={filter === k} data-testid={"afilter-" + k} onClick={() => setFilter(k)}>{label}</button>
              ))}
            </div>
            {upcoming.length > 0 && (
              <section data-testid="upcoming" aria-label={t("Akan Dilancarkan")}>
                <h2 className="uphead">{t("🔒 Akan Dilancarkan")}</h2>
                <p className="small" style={{ marginTop: 0 }} data-testid="upcoming-when">{t("Dibuka Sabtu 26 Dis 2026, 4:00 PM (waktu Malaysia)")} · <b data-testid="upcoming-count">{sch.ready ? fmtLeft(sch.msLeft) : "…"}</b></p>
                <ul className="agrid">{upcoming.map((g) => <Card key={g.id} g={g} locked isNew={false} onOpen={setSel} />)}</ul>
              </section>
            )}
            <ul className="agrid" data-testid="agrid">
              {shown.map((g) => <Card key={g.id} g={g} locked={false} isNew={sch.isNew(g.id)} onOpen={setSel} />)}
            </ul>
            {bonus.length > 0 && (
              <section data-testid="bonus" aria-label={t("Permainan Bonus")}>
                <h2 className="uphead">{t("🎁 Permainan Bonus")}</h2>
                <p className="small" style={{ marginTop: 0 }}>{t("Permainan luar daripada pembangun lain. Markah di sana tidak masuk papan markah, XP atau TV acara ABUMAR.")}</p>
                <ul className="agrid" data-testid="bonus-grid">{bonus.map((g) => <Card key={g.id} g={g} locked={false} isNew={sch.isNew(g.id)} onOpen={setSel} />)}</ul>
              </section>
            )}
            <p className="center"><Link href="/papan-markah" className="btnlink">{t("🏆 Lihat Papan Markah Keluarga")}</Link></p>
          </>
        )}
        {(view === "catcher" || view === "memory") && <ModeBar compact />}
        {view === "catcher" && <CatcherGame onExit={() => setView("hub")} />}
        {view === "memory" && <MemoryGame onExit={() => setView("hub")} />}
      </main>
      {open && view === "hub" && <GameSheet game={open} locked={sch.locked(open.id)} msLeft={sch.msLeft} ready={sch.ready} onClose={() => setSel(null)} onPlay={(g) => { setSel(null); setView(g.id); }} />}
    </>
  );
}

function Card({ g, locked, isNew, onOpen }) {
  return (
    <li>
      <button type="button" className={"acard" + (locked ? " locked" : "")} data-testid={"acard-" + g.id} data-kind={g.kind} data-locked={locked ? "1" : "0"} aria-haspopup="dialog" onClick={() => onOpen(g.id)}>
        <span className="athumb"><Art id={g.id} />{(isNew || g.external) && <span className="newbadge" data-testid={"new-" + g.id}>{t("BAHARU")}</span>}{locked && <span className="soonbadge" data-testid={"soon-" + g.id}>🔒 {t("Akan datang")}</span>}</span>
        <span className="atitle">{g.title}</span>
        <span className="gtags"><span className={"gtag " + (g.kind === "multi" ? "multi" : "single")}>{g.kind === "multi" ? t("Multiplayer") : t("Single Player")}</span>{g.external && <span className="gtag ext" data-testid={"ext-" + g.id}>{t("Game Luar")}</span>}</span>
      </button>
    </li>
  );
}
