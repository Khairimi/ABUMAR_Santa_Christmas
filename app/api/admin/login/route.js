import { K, db } from "../../../../lib/store";
import { json, fail, readBody, sameOriginJson, adminPasswordOk, adminCookie, hit, remaining, clientIp } from "../../../../lib/security";

export const dynamic = "force-dynamic";

const WINDOW = 15 * 60;

export async function POST(req) {
  try {
    if (!sameOriginJson(req)) return json({ error: "Permintaan tidak sah." }, 400);
    const { password } = await readBody(req);
    const ip = clientIp(req);

    const a = await hit(K.adminIp(ip), WINDOW); // 5 tries per address
    const b = await hit(K.adminAll, WINDOW); // 30 tries in total (stops spread-out guessing)
    if (a > 5 || b > 30) {
      const wait = (await remaining(K.adminIp(ip))) || WINDOW;
      return json({ error: "Terlalu banyak percubaan. Cuba lagi kemudian.", retryAfterSec: wait }, 429);
    }
    if (typeof password !== "string" || !adminPasswordOk(password)) {
      return json({ error: "Kata laluan pentadbir tidak betul." }, 401);
    }
    await db().del(K.adminIp(ip));
    return json({ ok: true }, 200, { "Set-Cookie": adminCookie() });
  } catch (e) {
    return fail(e);
  }
}
