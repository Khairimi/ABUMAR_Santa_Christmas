// Game leaderboard API. Uses ONLY the ssgame: namespace. It never imports or reads Secret Santa
// data (PINs, assignments, names, admin) so a game can never weaken Secret Santa security.
import { db, GK } from "../../../lib/store";
import { GAMES, validateSubmission, cleanNick, nickKey } from "../../../lib/scores";
import { json, fail, readBody, sameOriginJson, hit, clientIp } from "../../../lib/security";

export const dynamic = "force-dynamic";

const MAX_ENTRIES = 500; // per game: stops anyone filling the database with names
const SUBMITS_PER_10_MIN = 30; // per address

function ranked(all) {
  return Object.values(all || {})
    .sort((a, b) => b.score - a.score || a.at - b.at)
    .map((e, i) => ({ rank: i + 1, nick: e.nick, score: e.score, mode: e.mode || null, at: e.at }));
}

export async function GET(req) {
  try {
    const u = new URL(req.url);
    const game = u.searchParams.get("game");
    if (!GAMES[game]) return json({ error: "Permainan tidak sah." }, 400);
    const list = ranked(await db().hgetall(GK.board(game)));
    const nick = cleanNick(u.searchParams.get("nick") || "");
    const me = nick ? list.find((e) => nickKey(e.nick) === nickKey(nick)) || null : null;
    return json({ game, shared: true, total: list.length, top: list.slice(0, 50), me });
  } catch (e) {
    return fail(e);
  }
}

export async function POST(req) {
  try {
    if (!sameOriginJson(req)) return json({ error: "Permintaan tidak sah." }, 400);
    const sub = validateSubmission(await readBody(req));
    if (sub.error) return json({ error: sub.error }, 400);

    const d = db();
    if ((await hit(GK.rate(clientIp(req)), 600)) > SUBMITS_PER_10_MIN) {
      return json({ error: "Terlalu banyak penghantaran. Cuba lagi sebentar." }, 429);
    }

    const key = nickKey(sub.nick);
    const board = GK.board(sub.game);
    const prev = await d.hget(board, key);
    let improved = false;
    if (!prev) {
      if ((await d.hlen(board)) >= MAX_ENTRIES) return json({ error: "Papan markah penuh buat masa ini." }, 507);
      improved = true;
    } else if (sub.score > prev.score) improved = true;
    if (improved) await d.hset(board, { [key]: { nick: sub.nick, score: sub.score, mode: sub.mode || null, at: Date.now() } });

    const list = ranked(await d.hgetall(board));
    const me = list.find((e) => nickKey(e.nick) === key);
    return json({ ok: true, improved, best: me ? me.score : sub.score, rank: me ? me.rank : null, total: list.length });
  } catch (e) {
    return fail(e);
  }
}
