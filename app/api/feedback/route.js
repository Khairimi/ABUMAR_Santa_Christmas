import { db, GK } from "../../../lib/store";
import { profAny } from "../../../lib/psession";
import { json, fail, readBody, sameOriginJson, hit, clientIp } from "../../../lib/security";

export const dynamic = "force-dynamic";
const clean = (s) => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f<>]/g, "").trim();

// Signed-in participants only. One rating (1-5) and an optional message (<= 500 chars) per participant: re-sending replaces it (upsert), DELETE-style
// removal clears it. The server takes the id from the verified session, never from the body. No reward, XP or badge is attached.
export async function GET(req) {
  const pid = profAny(req); if (!pid) return json({ error: "Log masuk diperlukan.", needLogin: true }, 401);
  try { const f = await db().hget(GK.feedback, pid); return json({ ok: true, mine: f ? { rating: f.r, message: f.m, at: f.at } : null }); } catch (e) { return fail(e); }
}
export async function POST(req) {
  if (!sameOriginJson(req)) return json({ error: "Permintaan tidak sah." }, 400);
  const pid = profAny(req); if (!pid) return json({ error: "Log masuk diperlukan.", needLogin: true }, 401);
  try {
    if ((await hit(GK.rate("fb:" + clientIp(req)), 600)) > 30) return json({ error: "Terlalu banyak permintaan." }, 429);
    const b = await readBody(req), d = db();
    if (b.action === "remove") { await d.hdel(GK.feedback, pid); return json({ ok: true, mine: null }); }
    const r = b.rating;
    if (!(Number.isInteger(r) && r >= 1 && r <= 5)) return json({ error: "Pilih 1 hingga 5 bintang." }, 400);
    const m = b.message === undefined || b.message === null ? "" : typeof b.message === "string" ? clean(b.message) : null;
    if (m === null || m.length > 500) return json({ error: "Mesej maksimum 500 aksara." }, 400);
    const rec = { r, m, at: Date.now() };
    await d.hset(GK.feedback, { [pid]: rec });
    return json({ ok: true, mine: { rating: r, message: m, at: rec.at } });
  } catch (e) { return fail(e); }
}
