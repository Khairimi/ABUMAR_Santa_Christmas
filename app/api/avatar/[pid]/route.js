// Serves a participant's re-encoded photo ONLY to the owner, or to everyone when the owner opted in AND the admin approved.
// Otherwise 404 (guessing ids reveals nothing). Never cached by shared caches unless it is public.
import { db, GK } from "../../../../lib/store";
import { profPid } from "../../../../lib/psession";
import { photoVisibleToOthers } from "../../../../lib/avatar";
import { PID_RE } from "../../../../lib/roster";

export const dynamic = "force-dynamic";

export async function GET(req, { params }) {
  const pid = String((await params).pid || "");
  const none = new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });
  if (!PID_RE.test(pid)) return none;
  try {
    const d = db(), prof = await d.get(GK.profile(pid));
    const owner = profPid(req) === pid;
    if (!prof || !prof.photo || !(owner || photoVisibleToOthers(prof))) return none;
    const b64 = await d.get(GK.avatar(pid));
    if (!b64) return none;
    return new Response(Buffer.from(b64, "base64"), { status: 200, headers: { "Content-Type": "image/webp", "X-Content-Type-Options": "nosniff", "Cache-Control": owner && !photoVisibleToOthers(prof) ? "private, no-store" : "public, max-age=60" } });
  } catch { return none; }
}
