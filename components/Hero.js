import { Snowflake, Star, Ornament, Pine } from "./Decor";
import { t } from "../lib/i18n";

export default function Hero() {
  return (
    <header className="hero">
      <Snowflake className="deco a" />
      <Star className="deco b" />
      <Pine className="deco c" />
      <Ornament className="deco d" />
      <Snowflake className="deco e" />
      <div className="wrap">
        <h1>
          {t("ABUMAR Secret Santa")} <span className="year">2026</span>
        </h1>
        <div className="photo-frame">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/family.jpg" alt={t("Gambar keluarga ABUMAR")} width="528" height="345" />
        </div>
        <p className="tagline">{t("Hadiah kecil, kenangan besar bersama keluarga.")}</p>
      </div>
    </header>
  );
}
