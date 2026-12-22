import { db, GK } from "../../../../lib/store";
import { getActiveIds } from "../../../../lib/data";
import { cleanRows, loadSubjects } from "../../../../lib/rooms/birthday";
import { json, fail, isAdmin, readBody, sameOriginJson } from "../../../../lib/security";

export const dynamic = "force-dynamic";

// Admin-only dataset for Guess Family Birthday. IMPORTANT: this API never returns a stored date. GET lists names and whether a year exists
// (so the admin can see what is loaded); the dates themselves only ever exist on the server and inside one player's current question.
export async function GET(req) {
  if (!isAdmin(req)) return json({ error: "Sesi tamat atau belum log masuk.", sessionExpired: true }, 401);
  try {
    const list = await loadSubjects();
    return json({ count: list.length, withYear: list.filter((s) => s.y).length, items: list.map((s) => ({ id: s.id, name: s.n, hasYear: !!s.y, player: !!s.pid })) });
  } catch (e) { return fail(e); }
}

export async function POST(req) {
  if (!isAdmin(req)) return json({ error: "Sesi tamat atau belum log masuk.", sessionExpired: true }, 401);
  if (!sameOriginJson(req)) return json({ error: "Permintaan tidak sah." }, 400);
  try {
    const b = await readBody(req), d = db();
    if (b.action === "clear") {
      if (b.confirm !== "PADAM") return json({ error: "Pengesahan tidak betul. Taip PADAM untuk mengesahkan." }, 400);
      await d.del(GK.bday);
      return json({ ok: true });
    }
    if (b.action === "import") {
      if (b.consent !== true) return json({ error: "Anda mesti mengesahkan bahawa setiap orang telah memberi persetujuan." }, 400);
      const c = cleanRows(b.rows, await getActiveIds());
      if (c.error) return json({ error: c.error }, 400);
      await d.del(GK.bday); // replace the whole set so removed people really disappear
      await d.hset(GK.bday, Object.fromEntries(c.list.map((s) => [s.id, s])));
      return json({ ok: true, count: c.list.length });
    }
    return json({ error: "Tindakan tidak dikenali." }, 400);
  } catch (e) { return fail(e); }
}
