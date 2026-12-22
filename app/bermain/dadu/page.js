"use client";
import Link from "next/link";
import PageHeader from "../../../components/PageHeader";
import RoomApp from "../../../components/rooms/RoomApp";
import { t } from "../../../lib/i18n";

// Santa Dice Race: multiplayer rooms. Game data lives in the ssgame: namespace only; no Secret Santa PIN is needed.
export default function DiceRace() {
  return (
    <>
      <PageHeader title={t("Santa Dice Race")} subtitle={t("Balas dadu bersama keluarga. Siapa sampai sasaran dahulu?")} />
      <main className="wrap">
        <RoomApp game="dice" />
        <p className="center"><Link href="/bermain" className="btnlink">{t("← Kembali ke Playground")}</Link></p>
      </main>
    </>
  );
}
