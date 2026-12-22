"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { t } from "../lib/i18n";
import { useLang } from "./LangProvider";

const items = () => [
  { href: "/", label: t("Utama"), sub: "Secret Santa", icon: "🎁" },
  { href: "/bermain", label: t("Arcade"), sub: "Mini Games", icon: "🎮" },
  { href: "/papan-markah", label: "Leaderboard", sub: "Family Scores", icon: "🏆" },
  { href: "/admin", label: t("Pentadbir"), sub: "Secure Admin Console", icon: "🔐" },
];

export default function Nav() {
  useLang(); // re-render (without remounting) when the language changes
  const path = usePathname() || "/";
  const active = (h) => (h === "/" ? path === "/" : path.startsWith(h));
  return (
    <>
    <a className="skip" href="#kandungan">{t("Langkau ke kandungan")}</a>
    <nav className="nav" aria-label={t("Menu utama")}>
      <ul>
        {items().map((it) => (
          <li key={it.href}>
            <Link href={it.href} className={active(it.href) ? "on" : ""} aria-current={active(it.href) ? "page" : undefined}>
              <span className="ico" aria-hidden="true">{it.icon}</span>
              <span className="lbl">{it.label}</span>
              <span className="sub">{it.sub}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
    </>
  );
}
