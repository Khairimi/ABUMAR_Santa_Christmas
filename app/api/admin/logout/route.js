import { json, sameOriginJson, clearAdminCookie } from "../../../../lib/security";

export const dynamic = "force-dynamic";

export async function POST(req) {
  if (!sameOriginJson(req)) return json({ error: "Permintaan tidak sah." }, 400);
  return json({ ok: true }, 200, { "Set-Cookie": clearAdminCookie() });
}
