// Room state (polling) and room actions. Authorised ONLY by the room-scoped token issued when the person created or joined
// that room: the Gift Exchange admin cookie / PINs play no part here, and a token works for its own room only.
import { GK } from "../../../../lib/store";
import { readRoom, roomAction, viewFor, CODE_RE } from "../../../../lib/rooms/engine";
import { json, fail, readBody, sameOriginJson, hit, clientIp } from "../../../../lib/security";

export const dynamic = "force-dynamic";

const tokenOf = (req) => (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
const okCode = (c) => typeof c === "string" && CODE_RE.test(c);

export async function GET(req, { params }) {
  try {
    const code = String((await params).code || "").toUpperCase();
    if (!okCode(code)) return json({ error: "Kod bilik tidak sah." }, 400);
    if ((await hit(GK.rate("poll:" + clientIp(req)), 60)) > 400) return json({ error: "Terlalu banyak permintaan." }, 429);
    const r = await readRoom(code, tokenOf(req));
    if (r.error) return json({ error: r.error }, r.code);
    const since = Number(new URL(req.url).searchParams.get("since"));
    // `now` is always sent so every phone shows the same turn timer, whatever its own clock says.
    if (since && since === r.room.v && !(r.room.status === "playing" && r.now >= r.room.g.deadline) && !(r.room.startAt && r.now >= r.room.startAt)) return json({ unchanged: true, v: r.room.v, now: r.now });
    return json({ ok: true, room: viewFor(r.room, r.me, r.now) });
  } catch (e) {
    return fail(e);
  }
}

export async function POST(req, { params }) {
  try {
    if (!sameOriginJson(req)) return json({ error: "Permintaan tidak sah." }, 400);
    const code = String((await params).code || "").toUpperCase();
    if (!okCode(code)) return json({ error: "Kod bilik tidak sah." }, 400);
    const b = await readBody(req);
    if ((await hit(GK.rate("act:" + clientIp(req)), 60)) > 300) return json({ error: "Terlalu banyak permintaan." }, 429);
    if (typeof b.action !== "string") return json({ error: "Tindakan tidak sah." }, 400);
    const r = await roomAction(code, tokenOf(req) || b.token, b.action, b);
    if (r.error) return json({ error: r.error, stale: r.stale, notYourTurn: r.notYourTurn, answered: r.answered, notReady: r.notReady }, r.code);
    if (r.closed) return json({ ok: true, closed: true });
    return json({ ok: true, value: r.result ? r.result.value : undefined, room: viewFor(r.room, r.me) });
  } catch (e) {
    return fail(e);
  }
}
