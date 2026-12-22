import Link from "next/link";
export default function Credit() {
  return (
    <footer className="credit">
      <div className="credit-line" aria-hidden="true" />
      <p className="credit-name">Designed &amp; Developed by Emi</p>
      <p>Computer Science · Mobile Computing</p>
      <p>Made with code, creativity &amp; love for ABUMAR.</p>
      <p><Link href="/tentang" data-testid="about-link">About</Link> · <Link href="/sijil">Sijil</Link></p>
      <p className="credit-copy">© 2026 ABUMAR Gift Exchange</p>
    </footer>
  );
}
