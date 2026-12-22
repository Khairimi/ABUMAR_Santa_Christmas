// Owner-only avatar settings (preset, photo upload/delete, public opt-in). Needs the PIN-verified participant session; the id comes from
// the session, never from the request. Photos are re-encoded server-side (see lib/avatar.js) and stored once per participant.
import { db, GK } from "../../../../lib/store";
import { profAny } from "../../../../lib/psession";
import { reencode, PRESETS } from "../../../../lib/avatar";
import { json, fail, readBody, sameOriginJson, hit } from "../../../../lib/security";

export const dynamic = "force-dynamic";

export async function POST(req) {
  try {
    if (!sameOriginJson(req)) return json({ error: "Permintaan tidak sah." }, 400);
    const me = profAny(req);
    if (!me) return json({ error: "Sila log masuk dengan kod rahsia anda dahulu.", needLogin: true }, 401);
    if ((await hit(GK.rate("av:" + me), 600)) > 12) return json({ error: "Terlalu banyak perubahan. Cuba lagi sebentar." }, 429);
    const b = await readBody(req), d = db();
    const prof = (await d.get(GK.profile(me))) || {};
    const next = { ...prof, av: (prof.av || 0) + 1, at: Date.now() };
    if (b.action === "preset") { if (b.preset !== "" && !PRESETS.includes(b.preset)) return json({ error: "Ikon avatar tidak sah." }, 400); next.preset = b.preset; }
    else if (b.action === "share") { next.share = !!b.on; if (!b.on) next.tv = false; }
    else if (b.action === "tv") { // explicit, separate opt-in for the PUBLIC Event TV (needs a photo that is already shared with family)
      if (b.on && !(next.photo && next.share)) return json({ error: "Benarkan foto dipaparkan kepada keluarga dahulu." }, 400);
      next.tv = !!b.on;
    }
    else if (b.action === "delete") { await d.del(GK.avatar(me)); next.photo = 0; next.share = false; next.tv = false; next.approved = false; }
    else if (b.action === "upload") {
      const r = await reencode(b.image); if (r.error) return json({ error: r.error }, 400);
      await d.set(GK.avatar(me), r.b64); next.photo = 1; next.share = false; next.tv = false; // a new photo is private until the owner opts in again
      next.approved = !prof.blk; // V5.1: it passed the server's validation/re-encoding, so it is approved automatically, unless the admin blocked this account's photos
    } else return json({ error: "Tindakan tidak sah." }, 400);
    await d.set(GK.profile(me), next);
    return json({ ok: true, preset: next.preset || "", hasPhoto: !!next.photo, share: !!next.share, approved: !!next.approved, tv: !!next.tv, blocked: !!next.blk, v: next.av });
  } catch (e) { return fail(e); }
}
