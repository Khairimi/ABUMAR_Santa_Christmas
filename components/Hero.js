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
          ABUMAR Gift Exchange <span className="year">Christmas Edition 2026</span>
        </h1>
        <h3 className="brandsub" data-testid="brand-sub">Christmas Event Management &amp; Gaming Centre</h3>
        <div className="photo-frame">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/family.jpg" alt={t("Gambar keluarga ABUMAR")} width="528" height="345" />
        </div>
        <p className="tagline">Exchange Gifts. Play Together. Create Memories.</p>
      </div>
    </header>
  );
}
