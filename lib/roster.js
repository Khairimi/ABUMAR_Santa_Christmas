// The family roster for games: ids and display names of the ACTIVE participants only. Names are public
// (same data as /api/participants); no PINs, assignments or admin data are read here.
import { getNames, getActiveIds } from "./data";

export async function roster() {
  const [names, active] = await Promise.all([getNames(), getActiveIds()]);
  return active.map((id) => ({ id, name: names[id] }));
}
export const PID_RE = /^p\d{2}$/; // gift/event participants ONLY
export const ANY_RE = /^[pf]\d{2}$/; // + the family-only account: profile/avatar/birthday-corner routes only
// Returns { id, name } for an active participant id, else null. Never trusts a client-supplied name.
export async function whoIs(pid) {
  if (typeof pid !== "string" || !PID_RE.test(pid)) return null;
  return (await roster()).find((p) => p.id === pid) || null;
}
