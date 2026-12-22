"use client";
import Link from "next/link";
import PageHeader from "../../../components/PageHeader";
import RoomApp from "../../../components/rooms/RoomApp";
import { t } from "../../../lib/i18n";
import { useLang } from "../../../components/LangProvider";

// Family Dice Race: multiplayer rooms. Game data lives in the ssgame: namespace only; no Gift Exchange PIN is needed.
export default function DiceRace() {
  useLang(); // re-render (without remounting) when the language changes
  return (
    <>
      <PageHeader title={t("Family Dice Race")} subtitle={t("Balas dadu bersama keluarga. Siapa sampai sasaran dahulu?")} />
      <main className="wrap">
        <RoomApp game="dice" />
        <p className="center"><Link href="/bermain" className="btnlink">{t("← Kembali ke Arcade")}</Link></p>
      </main>
    </>
  );
}
