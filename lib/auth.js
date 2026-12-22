import { db, K } from "./store";
import { getActiveIds, isMaintenance, MAINTENANCE_RESPONSE } from "./data";
import { IDS, MAX_ATTEMPTS, LOCK_SECONDS } from "./participants";
import { json, isPin, checkPin, hit, remaining, clientIp } from "./security";

const IP_LIMIT = 100; // generous: a whole family may share one Wi-Fi address

// The ONE place where a participant's name + 4-digit PIN is verified (used by the recipient reveal and by the
// Mystery Santa reveal): input checks, withdrawn check, repair pause, account lockout, per-IP limit,
// attempt counting BEFORE checking, and constant-work PIN comparison.
// Returns { res } (a ready JSON Response to send back) or { ok: true }.
export async function authenticateParticipant(req, id, pin) {
  if (typeof id !== "string" || !IDS.includes(id)) return { res: json({ error: "Sila pilih nama anda." }, 400) };
  if (!isPin(pin)) return { res: json({ error: "Kod rahsia mesti 4 digit nombor sahaja." }, 400) };

  const d = db();
  const ip = clientIp(req);

  // Someone who has withdrawn can no longer sign in (their PIN is deleted too).
  if (!(await getActiveIds()).includes(id)) return { res: json({ error: "Peserta ini tidak lagi menyertai pertukaran hadiah.", withdrawn: true }, 403) };
  // While an administrator is applying a repair, reveals pause for a few seconds.
  if (await isMaintenance()) return { res: json(MAINTENANCE_RESPONSE, 503) };

  // Account lockout: starts at the 5th wrong PIN and lasts LOCK_SECONDS. Even the correct PIN is refused.
  const lockLeft = await remaining(K.lock(id));
  if (lockLeft > 0) return { res: json({ error: "Akaun dikunci sementara.", locked: true, retryAfterSec: lockLeft }, 429) };

  const ipN = await hit(K.ipTries(ip), LOCK_SECONDS);
  if (ipN > IP_LIMIT) {
    return { res: json({ error: "Terlalu banyak percubaan dari peranti ini.", locked: true, retryAfterSec: (await remaining(K.ipTries(ip))) || LOCK_SECONDS }, 429) };
  }

  // Count BEFORE checking, so parallel guesses can never get more than MAX_ATTEMPTS real checks.
  const n = await hit(K.tries(id), LOCK_SECONDS);
  if (n > MAX_ATTEMPTS) {
    await d.set(K.lock(id), 1, { ex: LOCK_SECONDS, nx: true });
    return { res: json({ error: "Akaun dikunci sementara.", locked: true, retryAfterSec: (await remaining(K.lock(id))) || LOCK_SECONDS }, 429) };
  }

  const rec = await d.get(K.pin(id));
  const ok = checkPin(rec || { salt: "00", hash: "00".repeat(32) }, pin) && !!rec; // same work whether or not a PIN exists
  if (!ok) {
    const left = Math.max(0, MAX_ATTEMPTS - n);
    if (left === 0) {
      await d.set(K.lock(id), 1, { ex: LOCK_SECONDS, nx: true });
      await d.del(K.tries(id));
      return { res: json({ error: "Nama atau kod rahsia tidak betul.", attemptsLeft: 0, locked: true, retryAfterSec: LOCK_SECONDS }, 401) };
    }
    return { res: json({ error: "Nama atau kod rahsia tidak betul.", attemptsLeft: left }, 401) };
  }

  await d.del(K.tries(id));
  return { ok: true };
}
