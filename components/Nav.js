"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const ITEMS = [
  { href: "/", label: "Utama", sub: "Secret Santa", icon: "🎁" },
  { href: "/bermain", label: "Playground", sub: "Mini Games", icon: "🎮" },
  { href: "/papan-markah", label: "Leaderboard", sub: "Family Scores", icon: "🏆" },
  { href: "/admin", label: "Pentadbir", sub: "Secure Admin Console", icon: "🔐" },
];

export default function Nav() {
  const path = usePathname() || "/";
  const active = (h) => (h === "/" ? path === "/" : path.startsWith(h));
  return (
    <nav className="nav" aria-label="Menu utama">
      <ul>
        {ITEMS.map((it) => (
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
  );
}
