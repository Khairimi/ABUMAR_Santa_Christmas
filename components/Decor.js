// Small, quiet neutral decorations (sparkles, stars, ribbons, balloons) (inline SVG, no external files). All are decorative only.
export function Snowflake({ className, color = "#FFF3DC" }) { // a four-point sparkle
  return (
    <svg className={className} viewBox="0 0 40 40" aria-hidden="true" fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 3c1 9 4 14 17 17-13 3-16 8-17 17-1-9-4-14-17-17 13-3 16-8 17-17z" />
    </svg>
  );
}

export function Star({ className, color = "#C9A45C" }) {
  return (
    <svg className={className} viewBox="0 0 40 40" aria-hidden="true">
      <path fill={color} d="M20 2l5.2 11.6 12.6 1.3-9.4 8.5 2.7 12.4L20 29.2 8.9 35.8l2.7-12.4-9.4-8.5 12.6-1.3z" />
    </svg>
  );
}

export function Ornament({ className }) { // a balloon
  return (
    <svg className={className} viewBox="0 0 40 50" aria-hidden="true">
      <ellipse cx="20" cy="20" rx="14" ry="17" fill="#691A2C" />
      <path d="M17 36h6l-3 5z" fill="#691A2C" />
      <path d="M20 41c-3 3 3 5 0 8" stroke="#D9BA76" strokeWidth="2" fill="none" strokeLinecap="round" />
      <ellipse cx="14" cy="13" rx="3" ry="5" fill="#fff" opacity=".35" />
    </svg>
  );
}

export function Pine({ className }) { // a ribbon bow
  return (
    <svg className={className} viewBox="0 0 60 40" aria-hidden="true" fill="none" stroke="#D9BA76" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
      <path d="M30 20C22 6 8 8 10 17c2 8 20 3 20 3zM30 20c8-14 22-12 20-3-2 8-20 3-20 3z" />
      <circle cx="30" cy="20" r="3.2" fill="#691A2C" stroke="none" />
      <path d="M28 24l-6 13M32 24l6 13" />
    </svg>
  );
}

export function GiftIcon({ className }) {
  return (
    <svg className={className} viewBox="0 0 40 40" aria-hidden="true">
      <rect x="5" y="16" width="30" height="20" rx="2" fill="#A43131" />
      <rect x="3" y="11" width="34" height="8" rx="2" fill="#C9A45C" />
      <rect x="18" y="11" width="4" height="25" fill="#F9F5EB" />
      <path d="M20 11c-3-7-11-6-9-2 1.5 3 9 2 9 2zM20 11c3-7 11-6 9-2-1.5 3-9 2-9 2z" fill="none" stroke="#F9F5EB" strokeWidth="2.2" />
    </svg>
  );
}

// Larger gift box used in the reveal animation. The lid lifts when `open` is true.
export function GiftBox({ open }) {
  return (
    <div className={"giftbox" + (open ? " open" : "")} aria-hidden="true">
      <svg viewBox="0 0 150 150">
        <rect x="20" y="68" width="110" height="72" rx="6" fill="#A43131" />
        <rect x="68" y="68" width="14" height="72" fill="#C9A45C" />
        <g className="lid">
          <rect x="12" y="48" width="126" height="26" rx="6" fill="#8a2626" />
          <rect x="68" y="48" width="14" height="26" fill="#C9A45C" />
          <path d="M75 48c-10-22-34-20-28-8 5 9 28 8 28 8zM75 48c10-22 34-20 28-8-5 9-28 8-28 8z" fill="none" stroke="#C9A45C" strokeWidth="6" strokeLinecap="round" />
        </g>
        <path d="M30 20l3 7 7 1-5 5 1 7-6-4-6 4 1-7-5-5 7-1z" fill="#C9A45C" opacity=".9" />
        <path d="M118 14l2 5 5 1-4 3 1 5-4-3-4 3 1-5-4-3 5-1z" fill="#C9A45C" opacity=".7" />
      </svg>
    </div>
  );
}
