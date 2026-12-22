// Public, minimal: display names of PROVISIONED family-only members (ids and names, like /api/participants). No credentials, no dates.
// These are NOT gift or event participants and never appear in /api/participants.
import { familyList } from "../../../lib/family";
import { json, fail } from "../../../lib/security";

export const dynamic = "force-dynamic";
export async function GET() {
  try { return json({ ok: true, members: await familyList() }, 200, { "Cache-Control": "no-store" }); } catch (e) { return fail(e); }
}
