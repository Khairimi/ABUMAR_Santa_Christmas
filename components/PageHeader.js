import { Snowflake, Star } from "./Decor";

// Compact header for the inner sections (the home page keeps the big family-photo header).
export default function PageHeader({ title, subtitle }) {
  return (
    <header className="phead">
      <Snowflake className="deco a" />
      <Star className="deco b" />
      <div className="wrap">
        <p className="eyebrow">ABUMAR Secret Santa 2026</p>
        <h1>{title}</h1>
        {subtitle && <p className="psub">{subtitle}</p>}
      </div>
    </header>
  );
}
