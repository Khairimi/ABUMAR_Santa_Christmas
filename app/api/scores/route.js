// Game leaderboard API. Uses the ssgame: namespace plus the PUBLIC roster (ids and names of active participants).
// It never reads PINs, assignments, reveal history or admin data, so a game can never weaken Secret Santa security.
import { db, GK } from "../../../lib/store";
import { GAMES, validateSubmission } from "../../../lib/scores";
import { roster, whoIs, PID_RE } from "../../../lib/roster";
import { allMatches } from "../../../lib/rooms/matches";
import { standings, recent, forGame, champion, MULTI_GAMES } from "../../../lib/rooms/results";
import { json, fail, readBody, sameOriginJson, hit, clientIp } from "../../../lib/security";

export const dynamic = "force-dynamic";

const MAX_ENTRIES = 500; // per game
const SUBMITS_PER_10_MIN = 30; // per address
const boardKey = (pid) => "id:" + pid; // identified entries; old nickname entries keep their old keys untouched

// Identified entries (have a pid that is still an active participant) are ranked by CURRENT roster name.
// Old nickname entries (no pid) are kept in `legacy`, separate and never assigned to anyone without an admin.
function split(all, names) {
  const ids = [], legacy = [];
  for (const e of Object.values(all || {})) (e.pid ? ids : legacy).push(e);
  const rows = ids.filter((e) => names[e.pid]).sort((a, b) => b.score - a.score || a.at - b.at)
    .map((e, i) => ({ rank: i + 1, pid: e.pid, nick: names[e.pid], score: e.score, mode: e.mode || null, at: e.at }));
  legacy.sort((a, b) => b.score - a.score || a.at - b.at);
  return { rows, legacy: legacy.map((e) => ({ nick: e.nick, score: e.score, mode: e.mode || null, at: e.at })) };
}

export async function GET(req) {
  try {
    const u = new URL(req.url);
    const game = u.searchParams.get("game");
    const people = await roster();
    const names = Object.fromEntries(people.map((p) => [p.id, p.name]));
    if (game === "champion") { // overall table from comparable medal/win counts only (see results.js)
      const ms = await allMatches();
      return json({ game, shared: true, total: ms.length, top: champion(ms, names).slice(0, 50) });
    }
    if (MULTI_GAMES.includes(game)) { // multiplayer: ranked per game, never mixed
      const ms = forGame(await allMatches(), game);
      return json({ game, shared: true, total: ms.length, top: standings(ms, names).slice(0, 50), recent: recent(ms, 10).map((m) => ({ ...m, results: m.results.map((r) => ({ ...r, name: names[r.pid] || r.name })) })) });
    }
    if (!GAMES[game]) return json({ error: "Permainan tidak sah." }, 400);
    const { rows, legacy } = split(await db().hgetall(GK.board(game)), names);
    const pid = u.searchParams.get("pid") || "";
    const me = PID_RE.test(pid) ? rows.find((e) => e.pid === pid) || null : null;
    return json({ game, shared: true, total: rows.length, top: rows.slice(0, 50), me, legacy });
  } catch (e) {
    return fail(e);
  }
}

export async function POST(req) {
  try {
    if (!sameOriginJson(req)) return json({ error: "Permintaan tidak sah." }, 400);
    const sub = validateSubmission(await readBody(req));
    if (sub.error) return json({ error: sub.error }, 400);
    const who = await whoIs(sub.pid); // server-side check: only an active family participant can have a score
    if (!who) return json({ error: "Nama tidak sah. Pilih nama anda daripada senarai." }, 400);

    const d = db();
    if ((await hit(GK.rate(clientIp(req)), 600)) > SUBMITS_PER_10_MIN) {
      return json({ error: "Terlalu banyak penghantaran. Cuba lagi sebentar." }, 429);
    }

    const key = boardKey(sub.pid), board = GK.board(sub.game);
    const prev = await d.hget(board, key);
    let improved = false;
    if (!prev) {
      if ((await d.hlen(board)) >= MAX_ENTRIES) return json({ error: "Papan markah penuh buat masa ini." }, 507);
      improved = true;
    } else if (sub.score > prev.score) improved = true;
    if (improved) await d.hset(board, { [key]: { pid: sub.pid, nick: who.name, score: sub.score, mode: sub.mode || null, at: Date.now() } });

    const people = await roster();
    const { rows } = split(await d.hgetall(board), Object.fromEntries(people.map((p) => [p.id, p.name])));
    const me = rows.find((e) => e.pid === sub.pid);
    return json({ ok: true, improved, best: me ? me.score : sub.score, rank: me ? me.rank : null, total: rows.length });
  } catch (e) {
    return fail(e);
  }
}
