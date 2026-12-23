"use client";
import { useEffect, useState } from "react";
import PageHeader from "../../components/PageHeader";
import { useAuth, openLogin } from "../../lib/auth-client";
import { t, getLang } from "../../lib/i18n";
import { useLang } from "../../components/LangProvider";

// Winner certificates: only from the signed-in player's own finalized, recorded podium results. Ties are shown as shared. Print = one certificate.
const ORD = { 1: "Tempat Pertama", 2: "Tempat Kedua", 3: "Tempat Ketiga" };
export default function Sijil() {
  useLang();
  const auth = useAuth();
  const [d, setD] = useState(null), [sel, setSel] = useState(null);
  useEffect(() => { if (!auth.ready) return; if (!auth.authed) { setD(null); return; } let dead = false; fetch("/api/certificate", { cache: "no-store" }).then((r) => r.json()).then((j) => { if (!dead) setD(j.ok ? j : { items: [], name: auth.name }); }).catch(() => {}); return () => { dead = true; }; }, [auth.ready, auth.authed, auth.name]);
  const c = d && d.items && d.items.find((x) => x.ref === sel);
  return (
    <>
      <PageHeader title="Sijil Kemenangan" subtitle="Sijil daripada keputusan bermarkah yang telah disahkan." />
      <main className="wrap">
        {!auth.authed ? (
          <section className="card center" data-testid="cert-login"><p>{t("Log masuk untuk melihat sijil anda.")}</p><button className="btn" onClick={() => openLogin("Log masuk untuk melihat sijil anda.")}>{t("Log masuk")}</button></section>
        ) : !d ? <p className="center">{t("Memuatkan…")}</p> : !d.items.length ? (
          <section className="card center" data-testid="cert-none"><p>{t("Belum ada kedudukan 3 teratas dalam perlawanan bermarkah. Sijil hanya dikeluarkan daripada keputusan sebenar.")}</p></section>
        ) : (
          <>
            <section className="card no-print"><h2>{t("Pilih sijil")}</h2>
              <ul className="certlist">{d.items.map((x) => <li key={x.ref}><button type="button" className={"btn small" + (sel === x.ref ? "" : " ghost")} onClick={() => setSel(x.ref)} data-testid={"cert-pick"}>{x.gameName} · {t(ORD[x.rank])}{x.tied > 0 ? " (" + t("seri") + ")" : ""} · {new Date(x.at).toLocaleDateString("en-GB", { timeZone: "Asia/Kuala_Lumpur" })}</button></li>)}</ul></section>
            {c && (
              <section className="certificate" data-testid="certificate">
                <p className="certbrand">ABUMAR Gift Exchange · Family Gathering 2026</p>
                <h2>{t("Sijil Penghargaan")}</h2>
                <p>{t("dengan bangganya dianugerahkan kepada")}</p>
                <p className="certname">{d.name}</p>
                <p>{c.rank === 1 ? t("kerana memenangi") : t("kerana mencapai {o} dalam", { o: t(ORD[c.rank]).toLowerCase() })} <b>{c.gameName}</b>{c.tied > 0 ? " " + t("(kedudukan dikongsi dengan {n} pemain lain)", { n: c.tied }) : ""}</p>
                <p className="small" data-testid="cert-date">{new Date(c.at).toLocaleDateString(getLang() === "en" ? "en-GB" : "ms-MY", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kuala_Lumpur" })}</p>
                <p className="small">{t("{n} pemain · rujukan {r}", { n: c.players, r: c.ref })}</p>
                <p className="certfoot">Designed &amp; Developed by Emi — Computer Science · Mobile Computing</p>
              </section>
            )}
            {c && <p className="center no-print"><button className="btn" onClick={() => window.print()} data-testid="cert-print">{t("Cetak / simpan PDF")}</button></p>}
          </>
        )}
      </main>
    </>
  );
}
