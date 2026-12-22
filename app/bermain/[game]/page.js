"use client";
import Link from "next/link";
import { useParams, notFound } from "next/navigation";
import PageHeader from "../../../components/PageHeader";
import RoomApp from "../../../components/rooms/RoomApp";
import { t } from "../../../lib/i18n";
import { useLang } from "../../../components/LangProvider";

// Multiplayer room pages for the newer games. (Family Dice Race keeps its original /bermain/dadu page.)
const PAGES = {
  hadiah: { game: "gifts", title: "Mystery Gift Battle", sub: "Pilih kotak hadiah misteri. Siapa paling bertuah?" },
  kuiz: { game: "quiz", title: "ABUMAR Family Quiz", sub: "Semua menjawab serentak di telefon masing-masing." },
  emoji: { game: "emoji", title: "Emoji Challenge", sub: "Teka maksud gabungan emoji. Cepat dan seronok!" },
  lahir: { game: "birthday", title: "Guess Family Birthday", sub: "Teka hari lahir ahli keluarga. Rasmi, peribadi dan perlu log masuk." },
  nombor: { game: "number", title: "Guess the Secret Number", sub: "Teka nombor rahsia dengan bantuan petunjuk lebih tinggi atau lebih rendah." },
};
export default function RoomPage() {
  useLang(); // re-render (without remounting) when the language changes
  const slug = String((useParams() || {}).game || "");
  const pg = Object.prototype.hasOwnProperty.call(PAGES, slug) ? PAGES[slug] : null;
  if (!pg) notFound();
  return (
    <>
      <PageHeader title={t(pg.title)} subtitle={t(pg.sub)} />
      <main className="wrap">
        <RoomApp game={pg.game} />
        <p className="center"><Link href="/bermain" className="btnlink">{t("← Kembali ke Arcade")}</Link></p>
      </main>
    </>
  );
}
