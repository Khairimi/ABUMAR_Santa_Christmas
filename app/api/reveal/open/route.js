import { db, K } from "../../../../lib/store";
import { getNames, getAssignment } from "../../../../lib/data";
import { LOCK_SECONDS } from "../../../../lib/participants";
import { json, fail, readBody, sameOriginJson, hit, clientIp, tokenHash } from "../../../../lib/security";

export const dynamic = "force-dynamic";

// Step 2 of 2. Called when the participant actually taps the gift. The token is single-use:
// it is deleted atomically (GETDEL), and the "viewed" status is only recorded here.
export async function POST(req) {
  try {
    if (!sameOriginJson(req)) return json({ error: "Permintaan tidak sah." }, 400);
    const { token } = await readBody(req);
    if (typeof token !== "string" || token.length < 20 || token.length > 100) return json({ error: "Sesi tamat.", expired: true }, 401);

    const ip = clientIp(req);
    if ((await hit(K.ipTries("open:" + ip), LOCK_SECONDS)) > 200) return json({ error: "Terlalu banyak percubaan." }, 429);

    const d = db();
    const rec = await d.getdel(K.tok(tokenHash(token)));
    if (!rec || !rec.id) return json({ error: "Sesi tamat. Sila masukkan kod rahsia semula.", expired: true }, 401);

    const assign = await getAssignment();
    if (!assign || !assign[rec.id]) return json({ error: "Undian belum dibuat.", notDrawn: true }, 409);

    await d.set(K.viewed(rec.id), { at: Date.now() }, { nx: true }); // keeps the FIRST time revealed
    const names = await getNames();
    return json({ giver: names[rec.id], recipient: names[assign[rec.id]] });
  } catch (e) {
    return fail(e);
  }
}
