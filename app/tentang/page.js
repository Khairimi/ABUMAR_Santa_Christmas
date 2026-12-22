"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import PageHeader from "../../components/PageHeader";
import FeedbackCard from "../../components/FeedbackCard";
import { t } from "../../lib/i18n";
import { useLang } from "../../components/LangProvider";

// About: what this app really is and what it is built with (only the actual stack), plus install and feedback.
export default function Tentang() {
  useLang();
  const [ip, setIp] = useState(null);
  useEffect(() => { const f = (e) => { e.preventDefault(); setIp(e); }; window.addEventListener("beforeinstallprompt", f); return () => window.removeEventListener("beforeinstallprompt", f); }, []);
  return (
    <>
      <PageHeader title="Tentang" subtitle="One Family. One Gathering. Endless Memories." />
      <main className="wrap">
        <section className="card" data-testid="about">
          <h2>ABUMAR Gift Exchange</h2>
          <p>{t("Aplikasi web keluarga untuk pertukaran hadiah, permainan arcade dan acara perhimpunan keluarga 2026.")}</p>
          <h3>{t("Dibina dengan")}</h3>
          <ul><li>Next.js 16 (App Router) &amp; React 19</li><li>Upstash Redis ({t("storan data")})</li><li>sharp ({t("pemprosesan gambar profil di pelayan")})</li><li>qrcode-generator &amp; jsQR ({t("kod QR jemputan")})</li><li>Vercel ({t("pengehosan")})</li></ul>
          <p className="credit-name">Designed &amp; Developed by Emi — Computer Science · Mobile Computing</p>
          <p>Made with code, creativity &amp; love for ABUMAR.</p>
          <p><Link href="/sijil" className="btnlink">{t("Sijil Kemenangan")}</Link> <Link href="/event-tv" className="btnlink">{t("Siaran TV")}</Link></p>
          {ip ? <button className="btn" onClick={() => { ip.prompt(); setIp(null); }} data-testid="install">{t("Pasang aplikasi")}</button> : <p className="small">{t("Untuk memasang: buka menu pelayar anda dan pilih Tambah ke Skrin Utama.")}</p>}
        </section>
        <FeedbackCard />
      </main>
    </>
  );
}
