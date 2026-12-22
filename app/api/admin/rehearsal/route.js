// Admin-only TV REHEARSAL source (V5.1). Reads ONE practice room that the admin names by code, read-only, and shows its live/final result in
// the same shape as an official match. It never writes anything: no score, XP, medal, certificate, season record, leaderboard row or snapshot.
// Ranked and official-only rooms are refused (their results are real). Nothing here is reachable without a verified admin session.
import { GK } from "../../../../lib/store";
import { loadRoom, CODE_RE, GAMES } from "../../../../lib/rooms/engine";
import { buildMatch, champion, publicMatch } from "../../../../lib/rooms/results";
import { json, fail, isAdmin, hit, clientIp } from "../../../../lib/security";

export const dynamic = "force-dynamic";
const NS = { "Cache-Control": "no-store, private" };

export async function GET(req) {
  if (!isAdmin(req)) return json({ error: "Sesi tamat atau belum log masuk.", sessionExpired: true }, 401, NS);
  try {
    if ((await hit(GK.rate("rh:" + clientIp(req)), 60)) > 120) return json({ error: "Terlalu banyak permintaan." }, 429, NS);
    const code = String(new URL(req.url).searchParams.get("code") || "").trim().toUpperCase();
    if (!CODE_RE.test(code)) return json({ ok: true, found: false, reason: "malformed" }, 200, NS);
    const room = await loadRoom(code), game = room && GAMES[room.game];
    if (!room || !game) return json({ ok: true, found: false, reason: "gone" }, 200, NS);
    if (room.ranked !== false) return json({ ok: true, found: false, reason: "ranked" }, 200, NS); // official rooms are never rehearsal material
    const live = room.players.filter((p) => !p.left);
    const base = { ok: true, found: true, game: room.game, gameName: game.name, status: room.status, players: live.length, round: room.round || 1 };
    if (room.status !== "finished") return json(base, 200, NS);
    const m = buildMatch(room);
    if (!m) return json({ ...base, finishedNoResult: true }, 200, NS);
    const names = Object.fromEntries(m.results.map((r) => [r.pid, r.name]));
    const top = champion([m], names).slice(0, 10).map((r) => ({ rank: r.rank, pid: r.pid, name: r.name, gold: r.gold, silver: r.silver, bronze: r.bronze, games: r.games, av: 0 }));
    const p = publicMatch(m);
    const recent = [{ game: m.game || "dice", gameName: game.name, at: m.at, winners: m.results.filter((r) => r.rank === 1).map((r) => ({ pid: r.pid, name: r.name, score: typeof r.score === "number" ? r.score : null, av: 0 })), players: m.results.length, ref: p.ref }];
    return json({ ...base, top, recent, totals: { matches: 1, players: m.results.length } }, 200, NS);
  } catch (e) { return fail(e); }
}
