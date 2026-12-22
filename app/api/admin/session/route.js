// Minimal session-status check for the navigation: says only whether THIS browser holds a valid admin session.
// No token, expiry time or secret is returned. The server still authorises every protected route/action itself.
import { json, isAdmin } from "../../../../lib/security";

export const dynamic = "force-dynamic";

export async function GET(req) {
  return json({ admin: isAdmin(req) }, 200, { "Cache-Control": "no-store" });
}
