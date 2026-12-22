import { db, K } from "../../../../lib/store";
import { getNames, getAssignment, getActiveIds, isMaintenance, MAINTENANCE_RESPONSE } from "../../../../lib/data";
import { LOCK_SECONDS } from "../../../../lib/participants";
import { getSantaAt, santaUnlocked, reverseLookup } from "../../../../lib/santa";
import { json, fail, readBody, sameOriginJson, hit, clientIp, tokenHash } from "../../../../lib/security";

export const dynamic = "force-dynamic";

// Step 2 of 2. Called only when the gift is tapped. Single-use token (GETDEL). Does the reverse lookup of the stored
// draw for THIS authenticated person only, records "seen" under its own key (the recipient "viewed" history is never
// touched), and returns just two names: who they give to, and who gives to them.
export async function POST(req) {
  try {
    if (!sameOriginJson(req)) return json({ error: "Permintaan tidak sah." }, 400);
    const { token } = await readBody(req);
    if (typeof token !== "string" || token.length < 20 || token.length > 100) return json({ error: "Sesi tamat.", expired: true }, 401);

    const ip = clientIp(req);
    if ((await hit(K.ipTries("sopen:" + ip), LOCK_SECONDS)) > 200) return json({ error: "Terlalu banyak percubaan." }, 429);

    const d = db();
    const { atMs, at } = await getSantaAt();
    // Checked before the token is used up, so an early tap costs nothing.
    if (!santaUnlocked(atMs)) return json({ error: "Hadiah misteri belum dibuka.", locked: true, at, now: Date.now() }, 403);
    if (await isMaintenance()) return json(MAINTENANCE_RESPONSE, 503);

    const rec = await d.getdel(K.tok(tokenHash(token)));
    if (!rec || !rec.id || rec.kind !== "santa") return json({ error: "Sesi tamat. Sila masukkan kod rahsia semula.", expired: true }, 401);
    const epoch = (await d.get(K.epoch)) || 0;
    if ((rec.epoch || 0) !== epoch) return json({ error: "Maklumat telah dikemas kini. Sila masukkan kod rahsia semula.", expired: true }, 401);

    const [active, assign] = await Promise.all([getActiveIds(), getAssignment()]);
    if (!active.includes(rec.id)) return json({ error: "Peserta ini tidak lagi menyertai pertukaran hadiah.", withdrawn: true }, 403);
    if (!assign || !assign[rec.id]) return json({ error: "Undian belum dibuat.", notDrawn: true }, 409);
    const giverId = reverseLookup(assign, rec.id, active);
    if (!giverId) return json({ error: "Data undian tidak konsisten. Sila hubungi pentadbir." }, 500);

    if (await isMaintenance()) return json(MAINTENANCE_RESPONSE, 503);
    await d.set(K.santaSeen(rec.id), { at: Date.now() }, { nx: true }); // keeps the FIRST time opened
    const names = await getNames();
    return json({ name: names[rec.id], gives: names[assign[rec.id]], from: names[giverId] });
  } catch (e) {
    return fail(e);
  }
}
