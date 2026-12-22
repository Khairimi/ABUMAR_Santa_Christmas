import { getSantaAt, santaUnlocked } from "../../../lib/santa";
import { json, fail } from "../../../lib/security";

export const dynamic = "force-dynamic";

// Public. The unlock time and the SERVER clock (so every phone counts down to the same moment and a wrong phone
// clock changes nothing). It never contains anyone's name or assignment.
export async function GET() {
  try {
    const { atMs, at } = await getSantaAt();
    const now = Date.now();
    return json({ at, atMs, now, unlocked: santaUnlocked(atMs, now) });
  } catch (e) {
    return fail(e);
  }
}
