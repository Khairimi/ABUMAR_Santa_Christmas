import AuthHost from "../components/AuthHost";
import PwaRegister from "../components/PwaRegister";
import "./globals.css";
import Snow from "../components/Snow";
import Nav from "../components/Nav";
import Credit from "../components/Credit";
import HeaderControls from "../components/HeaderControls";
import LangProvider from "../components/LangProvider";

export const metadata = {
  title: { default: "Home — Family Gathering 2026", template: "%s" },
  description: "ABUMAR Gift Exchange · Family Gathering 2026",
  applicationName: "ABUMAR Gift Exchange",
  icons: { icon: "/icons/icon-192.png", apple: "/icons/apple-touch-icon.png" },
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#691A2C",
};

export default function RootLayout({ children }) {
  return (
    <html lang="ms">
      <body>
        <LangProvider controls={<HeaderControls />}>
          <Snow />
          <Nav />
          <AuthHost /><PwaRegister />
          <div id="kandungan" className="shell">
            {children}
            <Credit />
          </div>
        </LangProvider>
      </body>
    </html>
  );
}
