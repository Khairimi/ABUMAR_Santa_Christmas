"use client";
import { useEffect, useState } from "react";
import PageHeader from "../../components/PageHeader";
import ParticipantSelect, { useRoster } from "../../components/ParticipantSelect";
import { fetchBoard } from "../../lib/clientScores";
import { t } from "../../lib/i18n";
import { useLang } from "../../components/LangProvider";

const ORDER = ["catcher", "memory", "dice", "gifts", "number", "quiz", "emoji"];
const TITLE = { catcher: "Santa Gift Catcher", memory: "Christmas Memory Match", dice: "Santa Dice Race", gifts: "Mystery Gift Battle", number: "Guess the Secret Number", quiz: "ABUMAR Family Quiz", emoji: "Emoji Challenge" };
const initials = (n) => (n || "?").split(/\s+/).map((x) => x[0]).slice(0, 2).join("").toUpperCase();

// Player profile (basic). Choosing a name here is NOT sign-in: it only filters the public boards. Nothing private is shown.
export default function Profil() {
  useLang();
  const [pid, setPid] = useState("");
  const [rows, setRows] = useState(null);
  const { list } = useRoster();
  const me = (list || []).find((p) => p.id === pid);
  useEffect(() => {
    if (!pid) { setRows(null); return; }
    let dead = false;
    (async () => {
      const out = [];
      for (const g of ORDER) {
        const [ev, hi] = await Promise.all([fetchBoard(g, pid, "event"), fetchBoard(g, pid, "history")]);
        const pick = (d) => (d.top || []).find((x) => x.pid === pid) || null;
        out.push({ g, ev: pick(ev), hi: pick(hi) });
      }
      if (!dead) setRows(out);
    })();
    return () => { dead = true; };
  }, [pid]);
  return (
    <>
      <PageHeader title="Profile" subtitle="Rekod permainan anda di papan markah keluarga." />
      <main className="wrap">
        <section className="card">
          <ParticipantSelect id="prof-pid" label={t("Saya ialah")} value={pid} onChange={setPid} />
          {me && <div className="profhero" data-testid="prof-hero"><span className="avatar" aria-hidden="true">{initials(me.name)}</span><h2>{me.name}</h2></div>}
          {!me && <p className="small">{t("Pilih nama anda untuk melihat rekod permainan. Ini bukan log masuk.")}</p>}
        </section>
        {me && rows && (
          <section className="card" data-testid="prof-records">
            <h2>{t("Rekod papan markah")}</h2>
            <table className="proftable">
              <thead><tr><th>{t("Permainan")}</th><th>{t("Acara")}</th><th>{t("Sejarah")}</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.g}><td>{TITLE[r.g]}</td><td>{r.ev ? `#${r.ev.rank}` : "—"}</td><td>{r.hi ? `#${r.hi.rank}` : "—"}</td></tr>
                ))}
              </tbody>
            </table>
            <p className="small">{t("“—” bermakna belum ada rekod. Statistik lanjutan akan ditambah apabila data disahkan.")}</p>
          </section>
        )}
      </main>
    </>
  );
}
