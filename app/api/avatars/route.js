// Public, privacy-safe avatar projection used by lobbies, boards and the TV: preset name plus a photo version ONLY for approved,
// opted-in photos. No image bytes, no private photos. Small and cacheable for a short time.
import { db, GK } from "../../../lib/store";
import { familyList } from "../../../lib/family";
import { roster } from "../../../lib/roster";
import { photoVisibleToOthers } from "../../../lib/avatar";
import { json, fail } from "../../../lib/security";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const people = [...(await roster()), ...(await familyList())], d = db();
    const profs = await Promise.all(people.map((p) => d.get(GK.profile(p.id))));
    const map = {};
    people.forEach((p, i) => { const pr = profs[i] || {}; map[p.id] = { p: pr.preset || "", v: photoVisibleToOthers(pr) ? pr.av || 1 : 0 }; });
    return json({ ok: true, avatars: map }, 200, { "Cache-Control": "public, max-age=30" });
  } catch (e) { return fail(e); }
}
