// Neutral web-app manifest. Installing it only adds a home-screen shortcut; nothing about the game or account is stored offline.
export default function manifest() {
  return {
    name: "ABUMAR Gift Exchange · Family Gathering 2026",
    short_name: "ABUMAR",
    description: "One Family. One Gathering. Endless Memories.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#FFF3DC",
    theme_color: "#691A2C",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
