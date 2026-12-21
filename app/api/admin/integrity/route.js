import { db, K } from "../../../../lib/store";
import { getAssignment } from "../../../../lib/data";
import { IDS } from "../../../../lib/participants";
import { checkDraw } from "../../../../lib/integrity";
import { json, fail, isAdmin } from "../../../../lib/security";

export const dynamic = "force-dynamic";

// Runs the integrity checks against the REAL stored assignment on every request.
export async function GET(req) {
  if (!isAdmin(req)) return json({ error: "Sesi tamat atau belum log masuk.", sessionExpired: true }, 401);
  try {
    const [assign, drawnAt] = await Promise.all([getAssignment(), db().get(K.drawnAt)]);
    return json({ checkedAt: Date.now(), checks: checkDraw(IDS, assign, drawnAt) });
  } catch (e) {
    return fail(e);
  }
}
