// Original, neutral gift-and-celebration illustrations for the Memory Match cards (inline SVG).
const P = { red: "#A43131", green: "#20543C", gold: "#C9A45C", cream: "#F9F5EB", white: "#FFFFFF", skin: "#F2C9A5", blue: "#2F5D8C" };

export const ICON_LABEL = {
  heart: "Hati", gift: "Hadiah", ribbon: "Reben", balloon: "Belon",
  gem: "Permata", trophy: "Piala", star: "Bintang", cake: "Kek",
};

export function Icon({ type }) {
  const common = { viewBox: "0 0 64 64", "aria-hidden": "true", focusable: "false" };
  switch (type) {
    case "heart":
      return (<svg {...common}><path d="M32 56C10 40 6 28 6 20a13 13 0 0 1 26-3 13 13 0 0 1 26 3c0 8-4 20-26 36z" fill={P.red} /><path d="M14 20a8 8 0 0 1 8-8" stroke={P.cream} strokeWidth="3" strokeLinecap="round" fill="none" opacity=".6" /></svg>);
    case "gift":
      return (
        <svg {...common}>
          <rect x="10" y="28" width="44" height="28" rx="3" fill={P.red} />
          <rect x="7" y="20" width="50" height="11" rx="3" fill={P.gold} />
          <rect x="28" y="20" width="8" height="36" fill={P.cream} />
          <path d="M32 20c-4-12-18-10-14-3 3 5 14 3 14 3zM32 20c4-12 18-10 14-3-3 5-14 3-14 3z" fill="none" stroke={P.cream} strokeWidth="3.5" strokeLinecap="round" />
        </svg>
      );
    case "ribbon":
      return (<svg {...common}><path d="M32 30c-8-16-24-14-20-4 3 7 20 4 20 4zM32 30c8-16 24-14 20-4-3 7-20 4-20 4z" fill={P.gold} /><circle cx="32" cy="30" r="6" fill={P.red} /><path d="M28 34l-8 22 10-6 2 6 4-18zM36 34l8 22-10-6-2 6-4-18z" fill={P.green} /></svg>);
    case "balloon":
      return (<svg {...common}><ellipse cx="32" cy="26" rx="18" ry="21" fill={P.blue} /><path d="M28 47h8l-4 6z" fill={P.blue} /><path d="M32 53c-4 4 4 6 0 10" stroke={P.gold} strokeWidth="2.5" fill="none" strokeLinecap="round" /><ellipse cx="24" cy="18" rx="4" ry="7" fill={P.white} opacity=".35" transform="rotate(20 24 18)" /></svg>);
    case "gem":
      return (<svg {...common}><path d="M16 10h32l12 16-28 32L4 26z" fill={P.green} /><path d="M4 26h56M22 26l10 32 10-32M16 10l6 16M48 10l-6 16M22 26l10-16 10 16" stroke={P.cream} strokeWidth="2" fill="none" strokeLinejoin="round" opacity=".8" /></svg>);
    case "trophy":
      return (<svg {...common}><path d="M18 8h28v18a14 14 0 0 1-28 0z" fill={P.gold} /><path d="M18 14H8c0 10 4 15 11 16M46 14h10c0 10-4 15-11 16" stroke={P.gold} strokeWidth="3.5" fill="none" /><rect x="28" y="38" width="8" height="10" fill={P.gold} /><rect x="18" y="48" width="28" height="9" rx="2" fill={P.red} /></svg>);
    case "star":
      return (
        <svg {...common}>
          <path d="M32 5l8.500 18 19.500 2.300-14.500 13.200 4 19.500L32 48l-17.500 10 4-19.500L4 25.300 23.500 23z" fill={P.gold} />
          <path d="M32 14l4 10" stroke={P.cream} strokeWidth="3" strokeLinecap="round" opacity=".7" />
        </svg>
      );
    case "cake":
      return (<svg {...common}><rect x="10" y="30" width="44" height="26" rx="4" fill={P.red} /><path d="M10 38q8 8 11 0t11 0 11 0 11 0v-8H10z" fill={P.cream} /><rect x="30" y="16" width="4" height="14" fill={P.gold} /><path d="M32 6c4 4 3 8 0 9-3-1-4-5 0-9z" fill="#E07B2E" /></svg>);
    default:
      return null;
  }
}
