"use client";
import { useState } from "react";
import Link from "next/link";
import { t, getLang } from "../../lib/i18n";
import { useLang } from "../LangProvider";

const MEDAL = ["🥇", "🥈", "🥉"];
const medal = (r) => (r >= 1 && r <= 3 ? MEDAL[r - 1] : r ? String(r) : "–");

// Shared end-of-match screen for every multiplayer game.
// rows: [{ id, name, rank|null, label }] already ordered best first. rank null = no placement was awarded (for example a racer who
// did not finish, or a position outside the host's winner format). `label` is the game's own score text ("8 betul", "42 mata" ...).
export default function ResultScreen({ room, rows, act, busy, settingsLine, ruleNote, testid, againId = "game-again" }) {
  useLang(); // re-render (without remounting) when the language changes
  const [copied, setCopied] = useState("");
  const you = room.you.id;
  const winners = rows.filter((r) => r.rank === 1);
  const podium = [1, 2, 3].map((k) => rows.filter((r) => r.rank === k)).filter((g) => g.length);
  const showPodium = podium.length > 0 && !(winners.length === rows.length);
  const names = (g) => g.map((r) => r.name).join(" & ");
  const headline = winners.length === 0 ? t("Tiada pemenang") : winners.length === 1 ? t("🏆 {name} menang!", { name: winners[0].name }) : t("🤝 Seri! {name}", { name: names(winners) });

  function shareText() {
    const lines = [`🎄 ABUMAR Arcade · ${t(room.gameName)}`, headline];
    rows.forEach((r) => lines.push(`${r.rank ? medal(r.rank) : "•"} ${r.rank && r.rank > 3 ? r.rank + "." : ""} ${r.name} — ${r.label}`.replace(/\s+/g, " ")));
    lines.push(`${t("Kod bilik")} ${room.code} · ABUMAR Secret Santa 2026`);
    return lines.join("\n");
  }
  async function share() {
    const text = shareText();
    try { await navigator.clipboard.writeText(text); setCopied(t("✔ Keputusan disalin. Tampal di WhatsApp.")); }
    catch { setCopied(t("Tidak dapat menyalin. Cuba lagi.")); }
    setTimeout(() => setCopied(""), 3500);
  }
  const wa = "https://wa.me/?text=" + encodeURIComponent(shareText());

  return (
    <section className="card center result" data-testid={testid} aria-live="polite" data-lang={getLang()}>
      <h2>{t("🏆 Keputusan Akhir")}</h2>
      {room.aborted ? <p className="msg info">{t("Permainan dihentikan kerana pemain tidak aktif atau tinggal seorang. Keputusan tidak direkodkan.")}</p> : <p className="winner" data-testid="winner-line">{headline}</p>}
      {settingsLine && <p className="small" style={{ marginTop: 0 }}>{settingsLine}</p>}
      {showPodium && !room.aborted && (
        <div className="podium" data-testid="podium" aria-label={t("Podium")}>
          {[podium[1], podium[0], podium[2]].map((g, i) => g ? (
            <div key={i} className={"pod p" + g[0].rank}><span className="pmed" aria-hidden="true">{MEDAL[g[0].rank - 1]}</span><b>{names(g)}</b><small>{g[0].label}</small><span className="pbar" /></div>
          ) : <div key={i} className="pod none" aria-hidden="true" />)}
        </div>
      )}
      <ol className="rank" data-testid="full-rank">
        {rows.map((r, i) => (
          <li key={r.id} className={r.id === you ? "me" : ""} data-rank={r.rank || ""}>
            <span className="medal" aria-hidden="true">{medal(r.rank)}</span>
            <b>{r.name}{r.id === you ? " " + t("(anda)") : ""}</b>
            <span>{r.label}</span>
          </li>
        ))}
      </ol>
      {ruleNote && <p className="small">{ruleNote}</p>}
      {!room.aborted && (
        <div className="toolbar" style={{ justifyContent: "center" }}>
          <button type="button" className="btn ghost" onClick={share} data-testid="share-results">{t("📤 Kongsi Keputusan")}</button>
          <a className="btn ghost" href={wa} target="_blank" rel="noopener noreferrer" data-testid="share-wa">{t("WhatsApp")}</a>
        </div>
      )}
      {copied && <p className="msg info" role="status" data-testid="share-msg">{copied}</p>}
      <div className="toolbar" style={{ justifyContent: "center" }}>
        {room.you.isHost ? <button className="btn" disabled={busy} onClick={() => act({ action: "again" })} data-testid={againId}>{t("🔁 Main Lagi")}</button> : <p className="small">{t("Hos boleh menekan Main Lagi.")}</p>}
        <Link href="/bermain" className="btn ghost" data-testid="back-arcade">{t("← Kembali ke Arcade")}</Link>
      </div>
    </section>
  );
}
