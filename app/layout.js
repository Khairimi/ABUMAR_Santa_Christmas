import "./globals.css";
import Snow from "../components/Snow";
import Nav from "../components/Nav";
import Credit from "../components/Credit";
import HeaderControls from "../components/HeaderControls";
import LangProvider from "../components/LangProvider";

export const metadata = {
  title: { default: "Home — Christmas Gift Exchange 2026", template: "%s" },
  description: "ABUMAR Gift Exchange · Christmas Edition 2026",
  applicationName: "ABUMAR Gift Exchange",
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#20543C",
};

export default function RootLayout({ children }) {
  return (
    <html lang="ms">
      <body>
        <LangProvider controls={<HeaderControls />}>
          <Snow />
          <Nav />
          <div id="kandungan" className="shell">
            {children}
            <Credit />
          </div>
        </LangProvider>
      </body>
    </html>
  );
}
