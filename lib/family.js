// ONE family-only account (f01 = "Emi", not attending the 26 Dec gathering). It is a profile/login membership, NOT a gift or event participant:
// its id (f01) never matches the gift roster pattern (^p\d{2}$), so every gift, draw, reveal, ranked-room and score route refuses it by construction.
// Credentials live in their own store (GK.family) with the same scrypt hashing and attempt limits; no existing participant PIN is read or changed.
import { db, K, GK } from "./store";
import { isPin, checkPin, makePinRecord, randomPin, pinFp, json, hit, remaining, clientIp } from "./security";
import { MAX_ATTEMPTS, LOCK_SECONDS } from "./participants";

export const FAM_RE = /^f\d{2}$/;
export const FAMILY = { f01: { id: "f01", name: "Emi" } }; // fixed on purpose: this is not a general "create user" feature
export const isFamilyId = (id) => typeof id === "string" && Object.prototype.hasOwnProperty.call(FAMILY, id);
const IP_LIMIT = 100;

export async function familyRecord(id) { return isFamilyId(id) ? (await db().hget(GK.family, id)) || null : null; }
// { id, name } for a PROVISIONED family account, else null. Never trusts a client-supplied name.
export async function whoFamily(id) { const r = await familyRecord(id); return r ? { id, name: FAMILY[id].name, family: true } : null; }
export async function familyList() { const h = (await db().hgetall(GK.family)) || {}; return Object.keys(FAMILY).filter((id) => h[id]).map((id) => ({ id, name: FAMILY[id].name })); }

// Same flow as authenticateParticipant (count BEFORE checking, lockout, per-IP limit, constant-work compare) against the family store.
export async function authenticateFamily(req, id, pin) {
  if (!isFamilyId(id)) return { res: json({ error: "Sila pilih nama anda." }, 400) };
  if (!isPin(pin)) return { res: json({ error: "Kod rahsia mesti 4 digit nombor sahaja." }, 400) };
  const d = db(), ip = clientIp(req);
  const lockLeft = await remaining(K.lock(id));
  if (lockLeft > 0) return { res: json({ error: "Akaun dikunci sementara.", locked: true, retryAfterSec: lockLeft }, 429) };
  const ipN = await hit(K.ipTries(ip), LOCK_SECONDS);
  if (ipN > IP_LIMIT) return { res: json({ error: "Terlalu banyak percubaan dari peranti ini.", locked: true, retryAfterSec: (await remaining(K.ipTries(ip))) || LOCK_SECONDS }, 429) };
  const n = await hit(K.tries(id), LOCK_SECONDS);
  if (n > MAX_ATTEMPTS) { await d.set(K.lock(id), 1, { ex: LOCK_SECONDS, nx: true }); return { res: json({ error: "Akaun dikunci sementara.", locked: true, retryAfterSec: (await remaining(K.lock(id))) || LOCK_SECONDS }, 429) }; }
  const rec = await familyRecord(id), cred = rec && rec.pin;
  const ok = checkPin(cred || { salt: "00", hash: "00".repeat(32) }, pin) && !!cred;
  if (!ok) {
    const left = Math.max(0, MAX_ATTEMPTS - n);
    if (left === 0) { await d.set(K.lock(id), 1, { ex: LOCK_SECONDS, nx: true }); await d.del(K.tries(id)); return { res: json({ error: "Nama atau kod rahsia tidak betul.", attemptsLeft: 0, locked: true, retryAfterSec: LOCK_SECONDS }, 401) }; }
    return { res: json({ error: "Nama atau kod rahsia tidak betul.", attemptsLeft: left }, 401) };
  }
  await d.del(K.tries(id));
  return { ok: true };
}

// Admin provisioning. Idempotent by canonical id: an existing account is NEVER overwritten (a new PIN needs the explicit `rotate`).
// The PIN must differ from every existing participant PIN fingerprint (read-only check; the participant PIN index is never written).
export async function provisionFamily(id, { rotate = false } = {}) {
  if (!isFamilyId(id)) return { error: "Akaun keluarga tidak sah.", code: 400 };
  const d = db(), cur = await familyRecord(id);
  if (cur && !rotate) return { ok: true, already: true, id, name: FAMILY[id].name };
  const used = new Set(Object.keys((await d.hgetall(K.pinfp)) || {}));
  let pin = "";
  for (let i = 0; i < 200; i++) { const p = randomPin(); if (!used.has(pinFp(p))) { pin = p; break; } }
  if (!pin) return { error: "Tidak dapat menjana kod unik.", code: 500 };
  await d.hset(GK.family, { [id]: { id, pin: makePinRecord(pin), at: cur ? cur.at : Date.now(), rotatedAt: cur ? Date.now() : undefined } });
  return { ok: true, created: !cur, rotated: !!cur, id, name: FAMILY[id].name, pin }; // shown ONCE to the signed-in admin; only the hash is stored
}
