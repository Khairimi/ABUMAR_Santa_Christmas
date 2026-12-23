// Create or join a game room. Game namespace only: this never reads or writes Gift Exchange data.
import { GK } from "../../../lib/store";
import { createRoom, joinRoom, listOpenRooms, checkInvite, resolveRoom, isGame, viewFor, CODE_RE } from "../../../lib/rooms/engine";
import { EVENT_START_MS, LOCKED_GAMES, isLocked, scheduleNow } from "../../../lib/schedule";
import { whoIs } from "../../../lib/roster";
import { profPid, profAny, authOptional } from "../../../lib/psession";
import { isFamilyId, whoFamily } from "../../../lib/family";
const FAM_ONLY = "Akaun ahli keluarga hanya untuk Mod Latihan (bukan bilik bermarkah atau acara).";
// Family-only account (f01): must be signed in as itself, and may only be in PRACTICE rooms (never ranked/official). Everyone else goes through whoIs as before.
async function famGate(req, pid) { if (!isFamilyId(pid)) return null; const who = await whoFamily(pid); if (!who) return { res: json({ error: "Pilih nama anda daripada senarai." }, 400) }; if (profAny(req) !== who.id) return { res: json({ error: "Log masuk dahulu dengan kod rahsia anda.", needLogin: true }, 401) }; return { who }; }
import { json, fail, readBody, sameOriginJson, hit, clientIp } from "../../../lib/security";

export const dynamic = "force-dynamic";

// Public Open Rooms (minimal info; private rooms are never listed).
export async function GET(req) {
  try {
    if ((await hit(GK.rate("ol:" + clientIp(req)), 60)) > 120) return json({ error: "Terlalu banyak permintaan." }, 429);
    const sp = new URL(req.url).searchParams;
    if (sp.get("schedule") === "1") { // public release schedule (server clock, no secrets)
      const now = scheduleNow();
      return json({ ok: true, now, eventStart: EVENT_START_MS, locked: Object.fromEntries(LOCKED_GAMES.map((g) => [g, isLocked(g, now)])) });
    }
    if (sp.get("resolve") === "1") { // Universal Join: resolve a bare room code (rate-limited; minimal, non-secret answer)
      if ((await hit(GK.rate("rs:" + clientIp(req)), 600)) > 40) return json({ error: "Terlalu banyak percubaan. Cuba lagi sebentar.", limited: true }, 429);
      const v = await resolveRoom(String(sp.get("code") || "").trim().toUpperCase(), profAny(req) || "");
      return json({ ok: true, valid: !!v.valid, reason: v.reason || null, game: v.game || null, gameName: v.gameName || null, ranked: v.ranked === undefined ? null : v.ranked });
    }
    if (sp.get("invite") === "1") { // is this invite still good? (no secrets returned)
      const v = await checkInvite(String(sp.get("code") || "").toUpperCase(), sp.get("inv") || "");
      return json({ ok: true, valid: !!v.valid, reason: v.reason || null, game: v.game || null, gameName: v.gameName || null });
    }
    const g = sp.get("game") || "";
    if (g && !isGame(g)) return json({ error: "Permainan tidak dikenali." }, 400);
    return json({ ok: true, rooms: await listOpenRooms(g || null) });
  } catch (e) {
    return fail(e);
  }
}

export async function POST(req) {
  try {
    if (!sameOriginJson(req)) return json({ error: "Permintaan tidak sah." }, 400);
    const b = await readBody(req);
    const ip = clientIp(req);
    if (b.action === "create") {
      if ((await hit(GK.rate("mk:" + ip), 3600)) > 15) return json({ error: "Terlalu banyak bilik dicipta. Cuba lagi sebentar." }, 429);
      const fam = await famGate(req, b.pid); if (fam && fam.res) return fam.res;
      const who = fam ? fam.who : await whoIs(b.pid); // must be an active family participant (or the signed-in family-only member); free-text names are never accepted
      if (!who) return json({ error: "Pilih nama anda daripada senarai." }, 400);
      if (fam && b.mode !== "practice") return json({ error: FAM_ONLY, familyOnly: true }, 403);
      const ranked = fam ? false : b.mode !== "practice"; // ranked unless the host explicitly chose practice
      if (ranked && !authOptional() && profPid(req) !== who.id) return json({ error: "Log masuk dahulu dengan kod rahsia anda untuk bermain bermarkah.", needLogin: true }, 401);
      const r = await createRoom({ gameId: typeof b.game === "string" ? b.game : "dice", who, visibility: b.visibility, requireReady: b.requireReady, ranked });
      if (r.error) return json({ error: fam && r.needLogin ? FAM_ONLY : r.error, locked: r.locked, needLogin: fam ? undefined : r.needLogin, familyOnly: fam ? true : undefined }, fam && r.needLogin ? 403 : r.code);
      return json({ ok: true, code: r.room.code, token: r.token, room: viewFor(r.room, r.me) });
    }
    if (b.action === "join") {
      if ((await hit(GK.rate("jn:" + ip), 600)) > 60) return json({ error: "Terlalu banyak percubaan. Cuba lagi sebentar." }, 429);
      const code = typeof b.code === "string" ? b.code.trim().toUpperCase() : "";
      if (!CODE_RE.test(code)) return json({ error: "Kod bilik tidak sah (5 aksara)." }, 400);
      const fam = await famGate(req, b.pid); if (fam && fam.res) return fam.res;
      const who = fam ? fam.who : await whoIs(b.pid);
      if (!who) return json({ error: "Pilih nama anda daripada senarai." }, 400);
      const r = await joinRoom(code, who, typeof b.inv === "string" ? b.inv.slice(0, 40) : undefined, fam ? false : authOptional() || profPid(req) === who.id, profAny(req) === who.id); // family-only: never "verified" for a ranked room
      if (r.error && fam && r.needLogin) return json({ error: FAM_ONLY, familyOnly: true }, 403);
      if (r.error) return json({ error: r.error, needLogin: r.needLogin, started: r.started, full: r.full, nameTaken: r.nameTaken, expired: r.expired, locked: r.locked }, r.code);
      return json({ ok: true, code, token: r.token, room: viewFor(r.room, r.me) });
    }
    return json({ error: "Tindakan tidak sah." }, 400);
  } catch (e) {
    return fail(e);
  }
}
