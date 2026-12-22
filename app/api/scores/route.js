// Game leaderboard API. Uses the ssgame: namespace plus the PUBLIC roster (ids and names of active participants).
// It never reads PINs, assignments, reveal history or admin data, so a game can never weaken Gift Exchange security.
import { randomBytes } from "node:crypto";
import { db, GK } from "../../../lib/store";
import { GAMES, validateSubmission } from "../../../lib/scores";
import { roster, whoIs, PID_RE } from "../../../lib/roster";
import { allMatches } from "../../../lib/rooms/matches";
import { standings, recent, forGame, champion, inSeason, publicMatch, MULTI_GAMES } from "../../../lib/rooms/results";
import { seasonOf, scheduleNow } from "../../../lib/schedule";
import { profPid, authOptional } from "../../../lib/psession";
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
    const season = ["event", "history"].includes(u.searchParams.get("season")) ? u.searchParams.get("season") : "all";
    const people = await roster();
    const names = Object.fromEntries(people.map((p) => [p.id, p.name]));
    if (game === "champion") { // overall table from comparable medal/win counts only (see results.js)
      const ms = inSeason(await allMatches(), season);
      return json({ game, season, shared: true, total: ms.length, top: champion(ms, names).slice(0, 50) });
    }
    if (MULTI_GAMES.includes(game)) { // multiplayer: ranked per game, never mixed
      const ms = inSeason(forGame(await allMatches(), game), season);
      return json({ game, season, shared: true, total: ms.length, top: standings(ms, names).slice(0, 50), recent: recent(ms, 10).map((m) => ({ ...publicMatch(m), results: m.results.map((r) => ({ ...r, name: names[r.pid] || r.name })) })) });
    }
    if (!GAMES[game]) return json({ error: "Permainan tidak sah." }, 400);
    const hist = (await db().hgetall(GK.board(game))) || {}, ev = (await db().hgetall(GK.boardEv(game))) || {};
    let src = hist; // season: history = everything before the event; event = scores since 4 PM; all = best of both
    if (season === "event") src = ev;
    else if (season === "all") { src = { ...hist }; for (const [k, v] of Object.entries(ev)) if (!src[k] || v.score > src[k].score) src[k] = v; }
    const { rows, legacy } = split(src, names);
    const pid = u.searchParams.get("pid") || "";
    const me = PID_RE.test(pid) ? rows.find((e) => e.pid === pid) || null : null;
    return json({ game, season, shared: true, total: rows.length, top: rows.slice(0, 50), me, legacy: season === "event" ? [] : legacy });
  } catch (e) {
    return fail(e);
  }
}

export async function POST(req) {
  try {
    if (!sameOriginJson(req)) return json({ error: "Permintaan tidak sah." }, 400);
    const body = await readBody(req);
    if (body && body.action === "start") { // the server stamps the run (game + season) when play STARTS
      if (!GAMES[body.game]) return json({ error: "Permainan tidak sah." }, 400);
      if ((await hit(GK.rate("rs:" + clientIp(req)), 600)) > 120) return json({ error: "Terlalu banyak penghantaran. Cuba lagi sebentar." }, 429);
      const run = randomBytes(16).toString("hex");
      const sess = profPid(req), ranked = !body.practice && (!!sess || authOptional());
      await db().set(GK.run(run), { game: body.game, season: seasonOf(scheduleNow()), at: Date.now(), pid: sess || null, ranked }, { ex: 2 * 60 * 60 });
      return json({ ok: true, run, ranked });
    }
    const sess = profPid(req);
    if (!sess && !authOptional()) return json({ ok: true, practice: true, recorded: false }); // practice / guest: nothing official is written
    const sub = validateSubmission(body);
    if (sub.error) return json({ error: sub.error }, 400);
    if (!authOptional() && sub.pid !== sess) return json({ error: "Sesi log masuk tidak sepadan dengan nama ini.", needLogin: true }, 403); // never trust the dropdown id
    const who = await whoIs(sub.pid); // server-side check: only an active family participant can have a score
    if (!who) return json({ error: "Nama tidak sah. Pilih nama anda daripada senarai." }, 400);

    const d = db();
    // Run binding: the score must belong to a run that THIS server started for THIS game; its season is the one stamped at start.
    // (Not cheat-proof: a determined player can still fake a score for a real run. This only fixes season attribution and blocks forged/duplicate run IDs.)
    const runId = body && typeof body.run === "string" && /^[a-f0-9]{32}$/.test(body.run) ? body.run : "";
    const run = runId ? await d.get(GK.run(runId)) : null;
    if (!run || run.game !== sub.game) return json({ error: "Sesi permainan tidak sah atau tamat tempoh. Mainkan semula untuk menghantar skor." }, 400);
    if (!authOptional() && (!run.ranked || run.pid !== sess)) return json({ ok: true, practice: true, recorded: false }); // the run was started as practice or by someone else
    const needMs = process.env.NODE_ENV !== "production" && process.env.GAME_RUN_NO_MINTIME === "1" ? 0 : sub.ms - 3000;
    if (Date.now() - run.at < needMs) return json({ error: "Masa permainan tidak sepadan." }, 400);
    const claimed = await d.set(GK.runDone(runId), { pid: sub.pid, score: sub.score, at: Date.now() }, { nx: true, ex: 2 * 60 * 60 });
    let again = false;
    if (!claimed) { // same run already completed: identical resubmission is harmless, anything else is refused
      const prev = await d.get(GK.runDone(runId));
      if (!prev || prev.pid !== sub.pid || prev.score !== sub.score) return json({ error: "Skor untuk sesi ini sudah dihantar." }, 409);
      again = true;
    } else { try { await d.hsetnx(GK.spRuns, runId, { pid: sub.pid, game: sub.game, season: run.season, at: Date.now(), score: sub.score }); } catch {} }
    if ((await hit(GK.rate(clientIp(req)), 600)) > SUBMITS_PER_10_MIN) {
      return json({ error: "Terlalu banyak penghantaran. Cuba lagi sebentar." }, 429);
    }

    // Season = the season stamped when the run STARTED (so a run that crosses 4 PM keeps its start season).
    const key = boardKey(sub.pid), board = run.season === "event" ? GK.boardEv(sub.game) : GK.board(sub.game);
    const prev = await d.hget(board, key);
    let improved = false;
    if (again) { /* already counted */ } else if (!prev) {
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
