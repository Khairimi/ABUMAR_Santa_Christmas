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

export async function getAssignment() {
  return (await db().get(K.assign)) || null; // { giverId: recipientId }
}

export function cleanName(v) {
  if (typeof v !== "string") return "";
  return v.replace(/[\u0000-\u001f\u007f<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 30);
}
