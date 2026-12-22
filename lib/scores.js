// Shared by the game UI and the scores API. Pure; knows nothing about Secret Santa data.
export const GAMES = {
  catcher: { label: "Santa Gift Catcher" },
  memory: { label: "Christmas Memory Match" },
};
export const MEMORY_MODES = { mudah: { pairs: 4, max: 400 }, biasa: { pairs: 8, max: 800 } };
export const CATCHER_MAX = 1200; // engine can never exceed ~1150 (see test-games)
export const CATCHER_MIN_MS = 25000; // a real round lasts 30 s

export function cleanNick(v) {
  if (typeof v !== "string") return "";
  return v
    .normalize("NFC")
    .replace(/[^\p{L}\p{N} _.\-']/gu, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 16);
}
export const nickKey = (n) => n.toLowerCase();

// Returns { error } or a clean submission. Casual sanity checks only: NOT cheat-proof.
export function validateSubmission(b) {
  if (!b || typeof b !== "object") return { error: "Data tidak sah." };
  const game = b.game;
  if (!GAMES[game]) return { error: "Permainan tidak sah." };
  const pid = typeof b.pid === "string" && /^p\d{2}$/.test(b.pid) ? b.pid : "";
  if (!pid) return { error: "Pilih nama anda daripada senarai." };
  const score = b.score;
  if (!Number.isInteger(score) || score < 0) return { error: "Skor tidak sah." };
  const ms = b.ms;
  if (!Number.isInteger(ms) || ms < 0 || ms > 3600000) return { error: "Masa tidak sah." };
  let mode;
  if (game === "catcher") {
    if (score > CATCHER_MAX) return { error: "Skor tidak munasabah." };
    if (ms < CATCHER_MIN_MS) return { error: "Permainan terlalu singkat untuk dihantar." };
  } else {
    mode = b.mode;
    const m = MEMORY_MODES[mode];
    if (!m) return { error: "Mod permainan tidak sah." };
    if (score > m.max) return { error: "Skor tidak munasabah." };
    if (ms < m.pairs * 1000) return { error: "Masa terlalu singkat untuk dihantar." };
  }
  return { game, pid, score, ms, mode };
}
