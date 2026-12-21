import { db, K } from "../../../lib/store";
import { json, fail } from "../../../lib/security";

export const dynamic = "force-dynamic";

// Public. Only the gift-exchange date (if the admin set one) and the server clock,
// so every phone counts down to the same moment even if its own clock is wrong.
export async function GET() {
  try {
    const ev = await db().get(K.event);
    return json({ at: ev && typeof ev.at === "string" ? ev.at : null, now: Date.now() });
  } catch (e) {
    return fail(e);
  }
}
