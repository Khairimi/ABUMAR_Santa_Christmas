// Pure Mystery Santa schedule logic (no imports, so it can be unit-tested directly).
// Saturday 26 December 2026, 6:00 PM Malaysia time (UTC+8, no daylight saving).
export const SANTA_DEFAULT_AT = "2026-12-26T18:00:00+08:00";
// The first default (3:00 PM). A saved schedule that is exactly this value is a leftover of the old default, not a
// deliberate choice, so it is ignored and the current default applies. Any OTHER saved time is the admin's own choice and is kept.
export const SANTA_SUPERSEDED_AT = ["2026-12-26T15:00:00+08:00"].map((x) => Date.parse(x));

// Decided ONLY from the server clock. Nothing the browser sends can influence this.
export const santaUnlocked = (atMs, nowMs = Date.now()) => nowMs >= atMs;

// Picks the effective schedule from whatever is stored (value or null).
export function resolveSantaAt(stored) {
  const saved = stored && typeof stored.at === "string" ? Date.parse(stored.at) : NaN;
  const ms = SANTA_SUPERSEDED_AT.includes(saved) ? NaN : saved;
  const isDefault = Number.isNaN(ms);
  const defaultAtMs = Date.parse(SANTA_DEFAULT_AT);
  const atMs = isDefault ? defaultAtMs : ms;
  return { atMs, at: new Date(atMs).toISOString(), isDefault, defaultAtMs };
}
