import { db, GK } from "../../../../lib/store";
import { eventSummary } from "../../../../lib/event-summary";
import { loadSubjects } from "../../../../lib/rooms/birthday";
import { getActiveIds } from "../../../../lib/data";
import { isPendingAvatar } from "../../../../lib/avatar";
import { familyList } from "../../../../lib/family";
import { json, fail, isAdmin } from "../../../../lib/security";

export const dynamic = "force-dynamic";

// Admin-only, READ-ONLY overview (no destructive controls here). Same safe aggregates as the TV plus a few admin counters.
export async function GET(req) {
  if (!isAdmin(req)) return json({ error: "Sesi tamat atau belum log masuk.", sessionExpired: true }, 401);
  try {
    const d = db(), [sum, subjects, gids, fam] = await Promise.all([eventSummary(), loadSubjects(), getActiveIds(), familyList()]);
    const ids = [...gids, ...fam.map((f) => f.id)]; // same account set as the Avatar tab (gift participants + family-only)
    let pendingAvatars = 0;
    for (const id of ids) { const p = await d.get(GK.profile(id)); if (isPendingAvatar(p)) pendingAvatars++; }
    const fb = (await d.hlen(GK.feedback).catch(() => 0)) || 0;
    return json({ ok: true, ...sum, admin: { birthdaySubjects: subjects.length, pendingAvatars, feedbackCount: fb } });
  } catch (e) { return fail(e); }
}
