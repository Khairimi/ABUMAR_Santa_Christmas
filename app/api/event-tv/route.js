import { GK } from "../../../lib/store";
import { eventSummary } from "../../../lib/event-summary";
import { json, fail, hit, clientIp } from "../../../lib/security";

export const dynamic = "force-dynamic";

// Public, read-only, aggregate. Rate-limited per IP; the TV page polls it slowly (15 s) and pauses while hidden.
export async function GET(req) {
  try {
    if ((await hit(GK.rate("tv:" + clientIp(req)), 60)) > 40) return json({ error: "Terlalu banyak permintaan." }, 429);
    return json({ ok: true, ...(await eventSummary()) }, 200, { "Cache-Control": "no-store" });
  } catch (e) { return fail(e); }
}
