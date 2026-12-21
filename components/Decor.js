// Small, quiet Christmas decorations (inline SVG, no external files). All are decorative only.
export function Snowflake({ className, color = "#F9F5EB" }) {
  return (
    <svg className={className} viewBox="0 0 40 40" aria-hidden="true" fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round">
      <path d="M20 3v34M5.5 11.5l29 17M5.5 28.5l29-17" />
      <path d="M16 6l4 4 4-4M16 34l4-4 4 4M5 15l5.5 1.5L9 22M35 25l-5.5-1.5L31 18M5 25l5.5-1.5L9 18M35 15l-5.5 1.5L31 22" />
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

export function Ornament({ className }) {
  return (
    <svg className={className} viewBox="0 0 40 50" aria-hidden="true">
      <rect x="17" y="2" width="6" height="7" rx="1.5" fill="#C9A45C" />
      <circle cx="20" cy="30" r="17" fill="#A43131" />
      <path d="M8 26q12 8 24 0" stroke="#C9A45C" strokeWidth="2.5" fill="none" />
      <circle cx="14" cy="22" r="3" fill="#fff" opacity=".35" />
    </svg>
  );
}

export function Pine({ className }) {
  return (
    <svg className={className} viewBox="0 0 60 40" aria-hidden="true" fill="none" stroke="#9fd0b0" strokeWidth="2.4" strokeLinecap="round">
      <path d="M4 20h52" />
      <path d="M12 20l-6-9M12 20l-6 9M24 20l-6-10M24 20l-6 10M36 20l-6-10M36 20l-6 10M48 20l-6-10M48 20l-6 10M56 20l-4-7M56 20l-4 7" />
      <circle cx="30" cy="20" r="2.6" fill="#A43131" stroke="none" />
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
