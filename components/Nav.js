"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { t } from "../lib/i18n";
import { useEffect, useState } from "react";
import { useLang } from "./LangProvider";
import { useGameLock } from "../lib/lock";

const items = () => [
  { href: "/", label: t("Utama"), sub: "Gift Exchange", icon: "🎁" },
  { href: "/bermain", label: t("Arcade"), sub: "Mini Games", icon: "🎮" },
  { href: "/papan-markah", label: "Leaderboard", sub: "Family Scores", icon: "🏆" },
  { href: "/profil", label: t("Profil"), sub: "Player", icon: "👤" },
];
const adminItem = () => ({ href: "/admin", label: t("Pentadbir"), sub: "Admin", icon: "🔐" });

// True only while the SERVER confirms an admin session for this browser (checked on every navigation, on focus and after login/logout).
// Unknown/failed = not admin, so Admin never flashes before it is verified. This only changes what is shown; routes and actions stay server-protected.
function useIsAdmin(path) {
  const [admin, setAdmin] = useState(false);
  useEffect(() => {
    let dead = false;
    const check = () => fetch("/api/admin/session", { cache: "no-store" }).then((r) => r.json()).then((j) => !dead && setAdmin(j && j.admin === true)).catch(() => !dead && setAdmin(false));
    check();
    window.addEventListener("abumar-admin", check); window.addEventListener("focus", check);
    const iv = setInterval(check, 60000);
    return () => { dead = true; window.removeEventListener("abumar-admin", check); window.removeEventListener("focus", check); clearInterval(iv); };
  }, [path]);
  return admin;
}

export default function Nav() {
  useLang(); // re-render (without remounting) when the language changes
  const path = usePathname() || "/";
  const isAdmin = useIsAdmin(path);
  const lock = useGameLock(); // true while in a live multiplayer room: navigation is disabled to avoid accidental exits
  const active = (h) => (h === "/" ? path === "/" : path.startsWith(h));
  return (
    <>
    <a className="skip" href="#kandungan">{t("Langkau ke kandungan")}</a>
    <nav className="nav" aria-label={t("Menu utama")}>
      <ul>
        {[...items(), ...(isAdmin ? [adminItem()] : [])].map((it) => (
          <li key={it.href}>
            {lock ? (
              <span className={"navdis" + (active(it.href) ? " on" : "")} aria-disabled="true" role="link" data-testid={"navdis-" + it.href.replace(/\W/g, "") }>
                <span className="ico" aria-hidden="true">{it.icon}</span><span className="lbl">{it.label}</span><span className="sub">{it.sub}</span>
              </span>
            ) : (
            <Link href={it.href} className={active(it.href) ? "on" : ""} aria-current={active(it.href) ? "page" : undefined}>
              <span className="ico" aria-hidden="true">{it.icon}</span>
              <span className="lbl">{it.label}</span>
              <span className="sub">{it.sub}</span>
            </Link>
            )}
          </li>
        ))}
      </ul>
    </nav>
    </>
  );
}
