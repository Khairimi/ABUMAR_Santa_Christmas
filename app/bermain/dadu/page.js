"use client";
import Link from "next/link";
import PageHeader from "../../../components/PageHeader";
import RoomApp from "../../../components/rooms/RoomApp";

// Santa Dice Race: multiplayer rooms. Game data lives in the ssgame: namespace only; no Secret Santa PIN is needed.
export default function DiceRace() {
  return (
    <>
      <PageHeader title="Santa Dice Race" subtitle="Balas dadu bersama keluarga. Siapa sampai sasaran dahulu?" />
      <main className="wrap">
        <RoomApp game="dice" />
        <p className="center"><Link href="/bermain" className="btnlink">← Kembali ke Playground</Link></p>
      </main>
    </>
  );
}
