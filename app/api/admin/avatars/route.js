import { db, GK } from "../../../../lib/store";
import { getNames, getActiveIds } from "../../../../lib/data";
import { familyList } from "../../../../lib/family";
import { isPendingAvatar } from "../../../../lib/avatar";
import { json, fail, isAdmin } from "../../../../lib/security";
import { ANY_RE } from "../../../../lib/roster";

export const dynamic = "force-dynamic";

// Admin-only. GET -> which participants uploaded a photo and its consent/approval state (no image bytes, no PINs).
// GET ?img=<pid> -> the stored re-encoded image so the admin can review it before approving. Never cached.
export async function GET(req) {
  if (!isAdmin(req)) return json({ error: "Sesi tamat atau belum log masuk.", sessionExpired: true }, 401);
  try {
    const d = db(), url = new URL(req.url), img = url.searchParams.get("img");
    if (img !== null) {
      if (!ANY_RE.test(img)) return new Response(null, { status: 404 });
      const prof = await d.get(GK.profile(img)); const b64 = prof && prof.photo ? await d.get(GK.avatar(img)) : null;
      if (!b64) return new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });
      return new Response(Buffer.from(b64, "base64"), { headers: { "Content-Type": "image/webp", "X-Content-Type-Options": "nosniff", "Cache-Control": "private, no-store" } });
    }
    const [ids, names] = await Promise.all([getActiveIds(), getNames()]);
    const rows = [];
    const fam = await familyList(); const all = [...ids.map((id) => [id, names[id]]), ...fam.map((f) => [f.id, f.name])];
    for (const [id, nm] of all) {
      const p = await d.get(GK.profile(id));
      if (p && p.photo) rows.push({ pid: id, name: nm, share: !!p.share, approved: !!p.approved, tv: !!p.tv, blocked: !!p.blk, pending: isPendingAvatar(p), v: p.av || 0 });
    }
    return json({ rows }, 200, { "Cache-Control": "no-store" });
  } catch (e) {
    return fail(e);
  }
}
