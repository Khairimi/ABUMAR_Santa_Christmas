// Player statistics (public-safe: derived only from the same completed-match/leaderboard data the public boards show) and the
// owner's optional nickname/banner (writes need the PIN-verified profile session for THAT participant).
import { db, GK } from "../../../lib/store";
import { allMatches } from "../../../lib/rooms/matches";
import { playerStats } from "../../../lib/rooms/stats";
import { profAny } from "../../../lib/psession";
import { whoFamily } from "../../../lib/family";
import { photoVisibleToOthers, photoOnTv } from "../../../lib/avatar";
import { adultKnown } from "../../../lib/tvavatar";
import { whoIs, ANY_RE } from "../../../lib/roster";
import { json, fail, readBody, sameOriginJson, hit, clientIp } from "../../../lib/security";

export const dynamic = "force-dynamic";
const BANNERS = ["pine", "gold", "snow", "berry"];

export async function GET(req) {
  try {
    const u = new URL(req.url), pid = u.searchParams.get("pid") || "";
    if (!ANY_RE.test(pid)) return json({ error: "Sila pilih nama anda." }, 400);
    const who = pid[0] === "f" ? await whoFamily(pid) : await whoIs(pid); // f01 = family-only member: a profile, never a participant
    if (!who) return json({ error: "Peserta tidak dijumpai." }, 404);
    const d = db();
    const [ms, runsH, prof] = await Promise.all([allMatches(), d.hgetall(GK.spRuns), d.get(GK.profile(pid))]);
    const runs = Object.values(runsH || {});
    const owner = profAny(req) === pid, family = pid[0] === "f";
    const pr = prof || {}, pub = photoVisibleToOthers(pr);
    const avatar = { preset: pr.preset || "", photo: owner ? !!pr.photo : pub, v: pr.av || 0, ...(owner ? { share: !!pr.share, approved: !!pr.approved, tv: !!pr.tv, blocked: !!pr.blk, tvOk: photoOnTv(pr, await adultKnown(pid)) } : {}) };
    return json({ ok: true, family, name: who.name, nickname: (prof && prof.nick) || null, bio: (prof && prof.bio) || "", banner: (prof && prof.banner) || "pine", owner, avatar,
      event: playerStats(pid, ms, runs, "event"), history: playerStats(pid, ms, runs, "history"), all: playerStats(pid, ms, runs, "all"),
      note: { legacy: "Skor lama tanpa nama peserta dan rekod sebelum penjejakan larian tidak dikira dalam XP." } });
  } catch (e) { return fail(e); }
}

export async function POST(req) {
  try {
    if (!sameOriginJson(req)) return json({ error: "Permintaan tidak sah." }, 400);
    const me = profAny(req);
    if (!me) return json({ error: "Sila sahkan identiti anda dengan kod rahsia dahulu.", needAuth: true }, 401);
    if ((await hit(GK.rate("pf:" + me), 600)) > 30) return json({ error: "Terlalu banyak perubahan. Cuba lagi sebentar." }, 429);
    const b = await readBody(req);
    if (b.pid && b.pid !== me) return json({ error: "Anda hanya boleh mengubah profil anda sendiri." }, 403);
    const nick = typeof b.nickname === "string" ? b.nickname.replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, 20) : "";
    const banner = BANNERS.includes(b.banner) ? b.banner : "pine";
    const prev = (await db().get(GK.profile(me))) || {};
    const bio = typeof b.bio === "string" ? b.bio.replace(/[\u0000-\u001f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, 120) : (prev.bio || ""); // short, plain text; the UI also escapes it
    await db().set(GK.profile(me), { ...prev, nick, banner, bio, at: Date.now() }); // keep avatar and sharing fields
    return json({ ok: true, nickname: nick || null, banner, bio });
  } catch (e) { return fail(e); }
}
