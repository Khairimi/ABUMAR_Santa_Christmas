import { db, K } from "./store";
import { DEFAULT_NAMES, IDS } from "./participants";

// id -> display name (admin may rename; defaults otherwise)
export async function getNames() {
  const saved = (await db().get(K.names)) || {};
  const out = {};
  IDS.forEach((id, i) => {
    const v = saved[id];
    out[id] = typeof v === "string" && v.trim() ? v : DEFAULT_NAMES[i];
  });
  return out;
}

// Participants who withdrew are only hidden, never deleted (their id and name stay on record).
export async function getRemovedIds() {
  const r = (await db().hgetall(K.removed)) || {};
  return Object.keys(r).filter((id) => IDS.includes(id));
}

// The people currently taking part, in the original order. Everything that used to loop over all
// 23 ids (login list, draw, PIN generation, dashboard, integrity, export) now uses this.
export async function getActiveIds() {
  const gone = new Set(await getRemovedIds());
  return IDS.filter((id) => !gone.has(id));
}

// True for a few seconds while an administrator is applying a repair; reveals wait so nobody can
// see a recipient that is about to change.
export async function isMaintenance() {
  return (await db().ttl(K.maint)) > 0;
}
export const MAINTENANCE_RESPONSE = { error: "Sistem sedang dikemas kini sebentar. Sila cuba lagi dalam beberapa saat.", maintenance: true, retryAfterSec: 5 };

export async function getAssignment() {
  return (await db().get(K.assign)) || null; // { giverId: recipientId }
}

export function cleanName(v) {
  if (typeof v !== "string") return "";
  return v.replace(/[\u0000-\u001f\u007f<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 30);
}
