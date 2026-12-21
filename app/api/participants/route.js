import { getNames } from "../../../lib/data";
import { IDS } from "../../../lib/participants";
import { json, fail } from "../../../lib/security";

export const dynamic = "force-dynamic";

// Public: names only. Never any PIN or assignment.
export async function GET() {
  try {
    const names = await getNames();
    return json({ participants: IDS.map((id) => ({ id, name: names[id] })) });
  } catch (e) {
    return fail(e);
  }
}
