import { db, GK } from "../../../../lib/store";
import { GAMES } from "../../../../lib/scores";
import { json, fail, isAdmin } from "../../../../lib/security";

export const dynamic = "force-dynamic";

// Admin view of the game leaderboards (includes the storage key needed to delete an entry).
export async function GET(req) {
  if (!isAdmin(req)) return json({ error: "Sesi tamat atau belum log masuk.", sessionExpired: true }, 401);
  try {
    const out = {};
    for (const game of Object.keys(GAMES)) {
      const all = (await db().hgetall(GK.board(game))) || {};
      out[game] = Object.entries(all)
        .map(([key, e]) => ({ key, pid: e.pid || null, nick: e.nick, score: e.score, mode: e.mode || null, at: e.at }))
        .sort((a, b) => b.score - a.score || a.at - b.at);
    }
    const matches = Object.values((await db().hgetall(GK.diceMatches)) || {}).sort((a, b) => b.at - a.at).slice(0, 150);
    return json({ boards: out, matches });
  } catch (e) {
    return fail(e);
  }
}
