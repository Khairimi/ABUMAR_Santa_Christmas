// Create or join a game room. Game namespace only: this never reads or writes Secret Santa data.
import { GK } from "../../../lib/store";
import { createRoom, joinRoom, viewFor, CODE_RE } from "../../../lib/rooms/engine";
import { whoIs } from "../../../lib/roster";
import { json, fail, readBody, sameOriginJson, hit, clientIp } from "../../../lib/security";

export const dynamic = "force-dynamic";

export async function POST(req) {
  try {
    if (!sameOriginJson(req)) return json({ error: "Permintaan tidak sah." }, 400);
    const b = await readBody(req);
    const ip = clientIp(req);
    if (b.action === "create") {
      if ((await hit(GK.rate("mk:" + ip), 3600)) > 15) return json({ error: "Terlalu banyak bilik dicipta. Cuba lagi sebentar." }, 429);
      const who = await whoIs(b.pid); // must be an active family participant; free-text names are never accepted
      if (!who) return json({ error: "Pilih nama anda daripada senarai." }, 400);
      const r = await createRoom({ gameId: typeof b.game === "string" ? b.game : "dice", who });
      if (r.error) return json({ error: r.error }, r.code);
      return json({ ok: true, code: r.room.code, token: r.token, room: viewFor(r.room, r.me) });
    }
    if (b.action === "join") {
      if ((await hit(GK.rate("jn:" + ip), 600)) > 60) return json({ error: "Terlalu banyak percubaan. Cuba lagi sebentar." }, 429);
      const code = typeof b.code === "string" ? b.code.trim().toUpperCase() : "";
      if (!CODE_RE.test(code)) return json({ error: "Kod bilik tidak sah (5 aksara)." }, 400);
      const who = await whoIs(b.pid);
      if (!who) return json({ error: "Pilih nama anda daripada senarai." }, 400);
      const r = await joinRoom(code, who);
      if (r.error) return json({ error: r.error, started: r.started, full: r.full, nameTaken: r.nameTaken }, r.code);
      return json({ ok: true, code, token: r.token, room: viewFor(r.room, r.me) });
    }
    return json({ error: "Tindakan tidak sah." }, 400);
  } catch (e) {
    return fail(e);
  }
}
