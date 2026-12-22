"use client";
import { useCallback, useEffect, useState } from "react";
import { t, getLang } from "../lib/i18n";
import { MONTHS } from "../lib/bdcorner";
import { fireConfetti } from "../lib/confetti";

// Premium Birthday Corner. It only ever renders what /api/profile/birthday returned for THIS viewer: the server decides visibility
// (owner / admin / family with the owner's opt-in), so a guest or a non-shared profile gets the same neutral "not available" card.
// Nothing here can edit a date: only the sharing switches are the owner's; dates are corrected by an administrator.
export default function BirthdayCorner({ pid, name, owner, authed }) {
  const [d, setD] = useState(null), [busy, setBusy] = useState(false), [err, setErr] = useState("");
  const lang = getLang() === "en" ? "en" : "ms";
  const load = useCallback(async () => {
    try { const r = await fetch("/api/profile/birthday?pid=" + encodeURIComponent(pid), { cache: "no-store" }); setD(await r.json().catch(() => ({ visible: false }))); } catch { setD({ visible: false }); }
  }, [pid]);
  useEffect(() => { setD(null); setErr(""); load(); }, [load, authed]);
  // small celebration, once per profile per day per tab; never when the user prefers reduced motion (fireConfetti checks that itself)
  useEffect(() => {
    if (!d || d.greeting !== "today") return;
    try { const k = "bd-confetti-" + pid + new Date().toDateString(); if (sessionStorage.getItem(k)) return; sessionStorage.setItem(k, "1"); } catch {}
    fireConfetti({ count: 70, ms: 2000 });
  }, [d, pid]);
  async function share(patch) {
    setBusy(true); setErr("");
    try {
      const r = await fetch("/api/profile/birthday", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(patch), cache: "no-store" });
      const j = await r.json().catch(() => ({})); if (!r.ok) setErr(t(j.error || "Gagal menyimpan.")); else await load();
    } catch { setErr(t("Tiada sambungan internet. Cuba lagi.")); }
    setBusy(false);
  }
  const shown = d && d.visible && d.available;
  const dateText = shown && d.month ? `${d.day} ${MONTHS[d.month - 1][lang === "en" ? 1 : 0]}${d.year ? " " + d.year : ""}` : "";
  const daysTxt = (n) => (n === 0 ? t("Hari ini!") : t("{n} hari lagi", { n }));
  return (
    <section className="card bdcorner" data-testid="bd-corner" aria-labelledby="bdc-title">
      <h2 id="bdc-title">🎂 {t("Sudut Hari Lahir")}</h2>
      {!d && <p className="small" aria-busy="true">{t("Memuatkan…")}</p>}
      {d && !authed && !d.visible && <p className="small" data-testid="bd-login">{t("Log masuk sebagai ahli keluarga untuk melihat apa yang dikongsi.")}</p>}
      {d && (authed || d.visible) && !shown && <p className="bd-na" data-testid="bd-na">{t("Maklumat belum tersedia")}</p>}
      {shown && (
        <div data-testid="bd-data">
          {d.greeting === "today" && <p className="bd-greet" role="status" data-testid="bd-greet-today">🎉 {t("Selamat Hari Lahir, {name}!", { name })}</p>}
          {d.greeting === "belated" && <p className="bd-greet belated" role="status" data-testid="bd-greet-belated">🎁 {t("Selamat hari lahir yang lewat sedikit, {name}!", { name })}</p>}
          <dl className="bd-grid">
            {d.month && <div><dt>{t("Tarikh lahir")}</dt><dd data-testid="bd-date">{dateText}</dd></div>}
            {d.age != null && <div><dt>{t("Umur")}</dt><dd data-testid="bd-age">{t("{n} tahun", { n: d.age })}</dd></div>}
            {d.animal && <div><dt>{t("Haiwan kalendar Cina")}</dt><dd data-testid="bd-animal"><span aria-hidden="true">{d.animal.icon}</span> {d.animal[lang]}</dd></div>}
            {d.next && <div><dt>{t("Hari lahir seterusnya")}</dt><dd data-testid="bd-next">{daysTxt(d.next.days)}</dd></div>}
          </dl>
          {d.noYear && <p className="small" data-testid="bd-noyear">{t("Maklumat belum tersedia")}: {t("Umur")}</p>}
          {d.animal && <p className="small">{t("Haiwan mengikut kalendar lunar Cina (budaya sahaja; bukan ramalan).")}</p>}
          {d.admin && <p className="small" data-testid="bd-admin">{t("Paparan pentadbir.")}</p>}
        </div>
      )}
      {owner && d && (
        <div className="bd-share" data-testid="bd-share">
          <h3>{t("Kongsi dengan keluarga")}</h3>
          <p className="small">{t("Lalai: peribadi. Hanya ahli keluarga yang log masuk boleh melihat apa yang anda benarkan, dan anda boleh menarik balik pada bila-bila masa.")}</p>
          <label className="chk"><input type="checkbox" disabled={busy} checked={!!(d.share && d.share.day)} onChange={(e) => share({ day: e.target.checked })} data-testid="bd-share-day" /> {t("Kongsi hari dan bulan lahir (termasuk kiraan hari)")}</label>
          <label className="chk"><input type="checkbox" disabled={busy} checked={!!(d.share && d.share.age)} onChange={(e) => share({ age: e.target.checked })} data-testid="bd-share-age" /> {t("Kongsi umur, tahun lahir dan haiwan kalendar")}</label>
          {d.minor && !d.guardianOk && <p className="small" data-testid="bd-minor">{t("Di bawah 18 tahun: perkongsian hanya aktif selepas pentadbir merekodkan kebenaran penjaga.")}</p>}
          {d.ageUnverified && !d.guardianOk && <p className="small" data-testid="bd-unverified">{t("Umur belum disahkan: perkongsian hanya aktif selepas pentadbir mengesahkan umur atau merekodkan kebenaran penjaga.")}</p>}
          {!d.available && <p className="small" data-testid="bd-unlinked">{t("Tiada tarikh lahir dipautkan ke akaun ini lagi. Pentadbir mengesahkannya.")}</p>}
          <p className="small">{t("Tarikh lahir hanya boleh dibetulkan oleh pentadbir.")}</p>
          {err && <div className="msg err" role="alert">{err}</div>}
        </div>
      )}
    </section>
  );
}
