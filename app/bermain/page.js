"use client";
import { useState } from "react";
import Link from "next/link";
import PageHeader from "../../components/PageHeader";
import CatcherGame from "../../components/CatcherGame";
import MemoryGame from "../../components/MemoryGame";

// Santa Playground. No Secret Santa PIN is needed here and nothing on this page can reach Secret Santa data.
export default function Playground() {
  const [view, setView] = useState("hub");
  return (
    <>
      {view === "hub" && <PageHeader title="Santa Playground" subtitle="Permainan mini untuk semua. Tidak perlu kod rahsia!" />}
      <main className="wrap">
        {view === "hub" && (
          <>
            <section className="card gamecard">
              <div className="gcico" aria-hidden="true">🎅</div>
              <h2>Santa Gift Catcher</h2>
              <p>Tangkap hadiah yang jatuh dengan Santa. 30 saat, makin lama makin laju!</p>
              <button type="button" className="btn block" onClick={() => setView("catcher")}>▶ Main Sekarang</button>
            </section>
            <section className="card gamecard">
              <div className="gcico" aria-hidden="true">🃏</div>
              <h2>Christmas Memory Match</h2>
              <p>Cari pasangan gambar Krismas. Pilih mod Mudah (4 pasang) atau Biasa (8 pasang).</p>
              <button type="button" className="btn green block" onClick={() => setView("memory")}>▶ Main Sekarang</button>
            </section>
            <section className="card gamecard">
              <div className="gcico" aria-hidden="true">🎲</div>
              <h2>Santa Dice Race</h2>
              <p>Permainan berbilang pemain. Cipta bilik, kongsi kod dan berlumba balas dadu sehingga sampai sasaran!</p>
              <Link href="/bermain/dadu" className="btn block">▶ Cipta atau Sertai Bilik</Link>
            </section>
            <p className="center"><Link href="/papan-markah" className="btnlink">🏆 Lihat Papan Markah Keluarga</Link></p>
          </>
        )}
        {view === "catcher" && <CatcherGame onExit={() => setView("hub")} />}
        {view === "memory" && <MemoryGame onExit={() => setView("hub")} />}
      </main>
    </>
  );
}
