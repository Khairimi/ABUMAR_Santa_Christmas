import { db, K } from "../../../../lib/store";
import { getNames, getAssignment, getActiveIds } from "../../../../lib/data";
import { TOKEN_TTL_SECONDS } from "../../../../lib/participants";
import { authenticateParticipant } from "../../../../lib/auth";
import { getSantaAt, santaUnlocked, reverseLookup } from "../../../../lib/santa";
import { json, fail, readBody, sameOriginJson, newToken, tokenHash } from "../../../../lib/security";

export const dynamic = "force-dynamic";

// Step 1 of 2 for "Siapa Pemberi Hadiah Saya?". The unlock time is checked FIRST, on the server clock, before any PIN
// is looked at (so an early attempt neither reveals anything nor uses up a PIN attempt). After that it is the same
// PIN verification, rate limits and lockout as the recipient reveal. It returns only a short-lived single-use token.
export async function POST(req) {
  try {
    if (!sameOriginJson(req)) return json({ error: "Permintaan tidak sah." }, 400);
    const { id, pin } = await readBody(req);

    const { atMs, at } = await getSantaAt();
    const now = Date.now();
    if (!santaUnlocked(atMs, now)) return json({ error: "Hadiah misteri belum dibuka. Sila tunggu sehingga masa yang ditetapkan.", locked: true, at, now }, 403);

    const auth = await authenticateParticipant(req, id, pin);
    if (auth.res) return auth.res;

    const assign = await getAssignment();
    if (!assign || !assign[id]) return json({ error: "Undian belum dibuat.", notDrawn: true }, 409);
    if (!reverseLookup(assign, id, await getActiveIds())) return json({ error: "Data undian tidak konsisten. Sila hubungi pentadbir." }, 500);

    const d = db();
    const token = newToken();
    const epoch = (await d.get(K.epoch)) || 0;
    await d.set(K.tok(tokenHash(token)), { id, at: Date.now(), epoch, kind: "santa" }, { ex: TOKEN_TTL_SECONDS });
    const names = await getNames();
    return json({ name: names[id], token, expiresInSec: TOKEN_TTL_SECONDS });
  } catch (e) {
    return fail(e);
  }
}
