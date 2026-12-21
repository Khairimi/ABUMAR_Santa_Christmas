import { db, K } from "../../../lib/store";
import { getNames, getAssignment, getActiveIds, isMaintenance, MAINTENANCE_RESPONSE } from "../../../lib/data";
import { IDS, MAX_ATTEMPTS, LOCK_SECONDS, TOKEN_TTL_SECONDS } from "../../../lib/participants";
import { json, fail, readBody, sameOriginJson, isPin, checkPin, hit, remaining, clientIp, newToken, tokenHash } from "../../../lib/security";

export const dynamic = "force-dynamic";

const IP_LIMIT = 100; // generous: a whole family may share one Wi-Fi address

// Step 1 of 2. Verifies name + PIN on the server and, on success, returns ONLY a short-lived
// single-use token (held in browser memory). The recipient is released by /api/reveal/open.
export async function POST(req) {
  try {
    if (!sameOriginJson(req)) return json({ error: "Permintaan tidak sah." }, 400);
    const { id, pin } = await readBody(req);

    if (typeof id !== "string" || !IDS.includes(id)) return json({ error: "Sila pilih nama anda." }, 400);
    if (!isPin(pin)) return json({ error: "Kod rahsia mesti 4 digit nombor sahaja." }, 400);

    const d = db();
    const ip = clientIp(req);

    // Someone who has withdrawn can no longer sign in (their PIN is deleted too).
    if (!(await getActiveIds()).includes(id)) return json({ error: "Peserta ini tidak lagi menyertai pertukaran hadiah.", withdrawn: true }, 403);
    // While an administrator is applying a repair, reveals pause for a few seconds.
    if (await isMaintenance()) return json(MAINTENANCE_RESPONSE, 503);

    // Account lockout: starts at the 5th wrong PIN and lasts LOCK_SECONDS. Even the correct PIN is refused.
    const lockLeft = await remaining(K.lock(id));
    if (lockLeft > 0) return json({ error: "Akaun dikunci sementara.", locked: true, retryAfterSec: lockLeft }, 429);

    const ipN = await hit(K.ipTries(ip), LOCK_SECONDS);
    if (ipN > IP_LIMIT) {
      return json({ error: "Terlalu banyak percubaan dari peranti ini.", locked: true, retryAfterSec: (await remaining(K.ipTries(ip))) || LOCK_SECONDS }, 429);
    }

    // Count BEFORE checking, so parallel guesses can never get more than MAX_ATTEMPTS real checks.
    const n = await hit(K.tries(id), LOCK_SECONDS);
    if (n > MAX_ATTEMPTS) {
      await d.set(K.lock(id), 1, { ex: LOCK_SECONDS, nx: true });
      return json({ error: "Akaun dikunci sementara.", locked: true, retryAfterSec: (await remaining(K.lock(id))) || LOCK_SECONDS }, 429);
    }

    const rec = await d.get(K.pin(id));
    const ok = checkPin(rec || { salt: "00", hash: "00".repeat(32) }, pin) && !!rec; // same work whether or not a PIN exists
    if (!ok) {
      const left = Math.max(0, MAX_ATTEMPTS - n);
      if (left === 0) {
        await d.set(K.lock(id), 1, { ex: LOCK_SECONDS, nx: true });
        await d.del(K.tries(id));
        return json({ error: "Nama atau kod rahsia tidak betul.", attemptsLeft: 0, locked: true, retryAfterSec: LOCK_SECONDS }, 401);
      }
      return json({ error: "Nama atau kod rahsia tidak betul.", attemptsLeft: left }, 401);
    }

    await d.del(K.tries(id));
    const assign = await getAssignment();
    if (!assign || !assign[id]) return json({ error: "Undian belum dibuat. Sila tunggu pengumuman pentadbir.", notDrawn: true }, 409);

    const token = newToken();
    const epoch = (await d.get(K.epoch)) || 0; // a repair bumps this, which cancels every older token
    await d.set(K.tok(tokenHash(token)), { id, at: Date.now(), epoch }, { ex: TOKEN_TTL_SECONDS });
    const names = await getNames();
    return json({ giver: names[id], token, expiresInSec: TOKEN_TTL_SECONDS });
  } catch (e) {
    return fail(e);
  }
}
