import { getNames, getActiveIds } from "../../../lib/data";
import { json, fail } from "../../../lib/security";

export const dynamic = "force-dynamic";

// Public: names only. Never any PIN or assignment.
export async function GET() {
  try {
    const names = await getNames();
    const active = await getActiveIds();
    return json({ participants: active.map((id) => ({ id, name: names[id] })) });
  } catch (e) {
    return fail(e);
  }
}
