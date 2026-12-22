import { db, K } from "./store";

// Mystery Santa reveal: Saturday 26 December 2026, 3:00 PM Malaysia time (UTC+8, no daylight saving).
export const SANTA_DEFAULT_AT = "2026-12-26T15:00:00+08:00";

// Unlock instant in epoch ms: the admin's override if one is stored, otherwise the default.
export async function getSantaAt() {
  const v = await db().get(K.santaAt);
  const ms = v && typeof v.at === "string" ? Date.parse(v.at) : NaN;
  const isDefault = Number.isNaN(ms);
  const atMs = isDefault ? Date.parse(SANTA_DEFAULT_AT) : ms;
  return { atMs, at: new Date(atMs).toISOString(), isDefault };
}

// Decided ONLY from the server clock. Nothing the browser sends can influence this.
export const santaUnlocked = (atMs, nowMs = Date.now()) => nowMs >= atMs;

// Reverse lookup of the stored draw: who gives a gift TO this person?
// Returns the giver's id, or null when the data is not exactly one-to-one for this person.
export function reverseLookup(assign, id, activeIds) {
  if (!assign) return null;
  const givers = activeIds.filter((g) => assign[g] === id && g !== id);
  return givers.length === 1 ? givers[0] : null;
}
