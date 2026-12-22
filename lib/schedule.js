// ONE source of truth for the event schedule. No imports, safe for server and client.
// Release + new event season: Saturday 26 Dec 2026, 4:00 PM Malaysia time (UTC+8). The Mystery Giver unlock (6 PM) lives in santa-time.js and is separate.
export const EVENT_START_MS = Date.parse("2026-12-26T16:00:00+08:00");
export const LOCKED_GAMES = ["quiz", "emoji", "birthday"]; // locked until EVENT_START_MS
// Catalog badge config: "now" = NEW today; "release" = NEW from the release moment (locked before it).
export const BADGES = { dice: "now", gifts: "now", number: "now", quiz: "release", emoji: "release", birthday: "release" };
export const SEASONS = ["event", "history"];

// Server clock for schedule decisions. A fixed test value is honoured ONLY outside production (never in a Vercel build).
export function scheduleNow(realNow = Date.now()) {
  if (typeof process !== "undefined" && process.env && process.env.NODE_ENV !== "production") {
    const o = Number(process.env.GAME_SCHEDULE_NOW_MS);
    if (Number.isFinite(o) && o > 0) return o;
  }
  return realNow;
}
// Fail-closed: anything that is not a finite time at/after the release moment counts as locked.
export const isLocked = (game, now = scheduleNow()) => LOCKED_GAMES.includes(game) && !(Number.isFinite(now) && Number.isFinite(EVENT_START_MS) && now >= EVENT_START_MS);
export const seasonOf = (ms) => (Number.isFinite(ms) && Number.isFinite(EVENT_START_MS) && ms >= EVENT_START_MS ? "event" : "history");
export const showNew = (game, now) => BADGES[game] === "now" || (BADGES[game] === "release" && !isLocked(game, now));
export const lockedMessage = "Permainan ini belum dibuka. Ia dibuka pada Sabtu 26 Dis 2026, 4:00 PM (waktu Malaysia).";
