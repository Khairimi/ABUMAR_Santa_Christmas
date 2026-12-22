import { db, K } from "./store";
import { resolveSantaAt } from "./santa-time";

export { SANTA_DEFAULT_AT, santaUnlocked } from "./santa-time";

// Unlock instant in epoch ms: the admin's saved override if there is one (a leftover of the superseded 3:00 PM
// default is ignored), otherwise the default.
export async function getSantaAt() {
  return resolveSantaAt(await db().get(K.santaAt));
}

// Reverse lookup of the stored draw: who gives a gift TO this person?
// Returns the giver's id, or null when the data is not exactly one-to-one for this person.
export function reverseLookup(assign, id, activeIds) {
  if (!assign) return null;
  const givers = activeIds.filter((g) => assign[g] === id && g !== id);
  return givers.length === 1 ? givers[0] : null;
}
