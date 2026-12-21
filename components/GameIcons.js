// Original, friendly Christmas illustrations for the Memory Match cards (inline SVG).
const P = { red: "#A43131", green: "#20543C", gold: "#C9A45C", cream: "#F9F5EB", white: "#FFFFFF", skin: "#F2C9A5", blue: "#2F5D8C" };

export const ICON_LABEL = {
  santa: "Santa", gift: "Hadiah", bell: "Loceng", snowman: "Orang salji",
  ornament: "Hiasan bola", tree: "Pokok Krismas", star: "Bintang", cane: "Gula-gula tongkat",
};

export function Icon({ type }) {
  const common = { viewBox: "0 0 64 64", "aria-hidden": "true", focusable: "false" };
  switch (type) {
    case "santa":
      return (
        <svg {...common}>
          <circle cx="32" cy="38" r="17" fill={P.skin} />
          <path d="M14 40c0 16 36 16 36 0-4 10-32 10-36 0z" fill={P.white} />
          <path d="M16 28c0-16 32-16 32 0z" fill={P.red} />
          <rect x="14" y="26" width="36" height="8" rx="4" fill={P.white} />
          <circle cx="50" cy="14" r="5" fill={P.white} />
          <circle cx="26" cy="36" r="2" fill="#222" /><circle cx="38" cy="36" r="2" fill="#222" />
          <circle cx="32" cy="41" r="3.2" fill="#D98A7A" />
        </svg>
      );
    case "gift":
      return (
        <svg {...common}>
          <rect x="10" y="28" width="44" height="28" rx="3" fill={P.red} />
          <rect x="7" y="20" width="50" height="11" rx="3" fill={P.gold} />
          <rect x="28" y="20" width="8" height="36" fill={P.cream} />
          <path d="M32 20c-4-12-18-10-14-3 3 5 14 3 14 3zM32 20c4-12 18-10 14-3-3 5-14 3-14 3z" fill="none" stroke={P.cream} strokeWidth="3.5" strokeLinecap="round" />
        </svg>
      );
    case "bell":
      return (
        <svg {...common}>
          <path d="M32 8a4 4 0 0 1 4 4v1c9 2 14 9 14 18v8l5 6H9l5-6v-8c0-9 5-16 14-18v-1a4 4 0 0 1 4-4z" fill={P.gold} />
          <path d="M20 28c1-6 5-10 10-11" stroke={P.cream} strokeWidth="3" strokeLinecap="round" fill="none" opacity=".8" />
          <circle cx="32" cy="54" r="5" fill={P.red} />
          <path d="M44 6l6 6M52 14l-6-2" stroke={P.green} strokeWidth="3" strokeLinecap="round" />
        </svg>
      );
    case "snowman":
      return (
        <svg {...common}>
          <circle cx="32" cy="45" r="16" fill={P.white} stroke="#C8D3CE" strokeWidth="2" />
          <circle cx="32" cy="22" r="11" fill={P.white} stroke="#C8D3CE" strokeWidth="2" />
          <rect x="21" y="6" width="22" height="9" rx="2" fill="#333" /><rect x="17" y="13" width="30" height="4" rx="2" fill="#333" />
          <circle cx="28" cy="20" r="1.8" fill="#222" /><circle cx="36" cy="20" r="1.8" fill="#222" />
          <path d="M32 24l9 2-9 2z" fill="#E07B2E" />
          <circle cx="32" cy="40" r="2" fill="#222" /><circle cx="32" cy="48" r="2" fill="#222" />
          <path d="M20 34h24" stroke={P.red} strokeWidth="4" strokeLinecap="round" />
        </svg>
      );
    case "ornament":
      return (
        <svg {...common}>
          <rect x="28" y="4" width="8" height="9" rx="2" fill={P.gold} />
          <circle cx="32" cy="38" r="22" fill={P.red} />
          <path d="M12 34q20 12 40 0" stroke={P.gold} strokeWidth="4" fill="none" />
          <path d="M14 44q18 10 36 0" stroke={P.gold} strokeWidth="3" fill="none" />
          <circle cx="23" cy="26" r="4.5" fill={P.white} opacity=".4" />
        </svg>
      );
    case "tree":
      return (
        <svg {...common}>
          <path d="M32 4l16 18H38l14 16H40l14 16H10l14-16H12l14-16H16z" fill={P.green} />
          <rect x="27" y="52" width="10" height="9" fill="#7A4A2A" />
          <path d="M32 2l2 5 5 .5-4 3.5 1.2 5L32 13.5 27.800 16l1.200-5-4-3.500 5-.5z" fill={P.gold} />
          <circle cx="25" cy="34" r="2.8" fill={P.red} /><circle cx="40" cy="44" r="2.8" fill={P.gold} /><circle cx="30" cy="22" r="2.4" fill={P.gold} />
        </svg>
      );
    case "star":
      return (
        <svg {...common}>
          <path d="M32 5l8.500 18 19.500 2.300-14.500 13.200 4 19.500L32 48l-17.500 10 4-19.500L4 25.300 23.500 23z" fill={P.gold} />
          <path d="M32 14l4 10" stroke={P.cream} strokeWidth="3" strokeLinecap="round" opacity=".7" />
        </svg>
      );
    case "cane":
      return (
        <svg {...common}>
          <path d="M22 58V24a12 12 0 0 1 24 0" fill="none" stroke={P.white} strokeWidth="11" strokeLinecap="round" />
          <path d="M22 58V24a12 12 0 0 1 24 0" fill="none" stroke={P.red} strokeWidth="11" strokeLinecap="round" strokeDasharray="7 8" />
        </svg>
      );
    default:
      return null;
  }
}
