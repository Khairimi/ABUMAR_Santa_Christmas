import { db, K } from "../../../lib/store";
import { getNames, getAssignment } from "../../../lib/data";
import { TOKEN_TTL_SECONDS } from "../../../lib/participants";
import { authenticateParticipant } from "../../../lib/auth";
import { json, fail, readBody, sameOriginJson, newToken, tokenHash } from "../../../lib/security";

export const dynamic = "force-dynamic";

// Step 1 of 2. Verifies name + PIN on the server and, on success, returns ONLY a short-lived
// single-use token (held in browser memory). The recipient is released by /api/reveal/open.
export async function POST(req) {
  try {
    if (!sameOriginJson(req)) return json({ error: "Permintaan tidak sah." }, 400);
    const { id, pin } = await readBody(req);

    const d = db();
    const auth = await authenticateParticipant(req, id, pin);
    if (auth.res) return auth.res;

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
