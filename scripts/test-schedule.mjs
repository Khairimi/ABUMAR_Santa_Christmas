// Phase D: 4 PM release gate + event season. Run twice with a fresh server each time:
//   MODE=pre  GAME_SCHEDULE_NOW_MS=<4PM minus 1 ms>   MODE=post GAME_SCHEDULE_NOW_MS=<4PM exact>
import { EVENT_START_MS, isLocked, seasonOf, showNew, scheduleNow } from "../lib/schedule.js";
import { SANTA_DEFAULT_AT } from "../lib/santa-time.js";
import { buildMatch, inSeason, matchSeason } from "../lib/rooms/results.js";
const BASE = process.env.BASE || "http://localhost:4930", MODE = process.env.MODE || "post";
let P = 0, F = 0; const ok = (c, m) => { c ? P++ : F++; console.log(c ? "  PASS" : "  FAIL", m); };
let seq = 0; const ip = () => `10.70.${Math.floor(++seq / 250)}.${seq % 250}`;
async function call(path, { method = "GET", body, token } = {}) {
  const h = { "x-forwarded-for": ip() }; if (body !== undefined) h["content-type"] = "application/json"; if (token) h.authorization = "Bearer " + token;
  const r = await fetch(BASE + path, { method, headers: h, body: body !== undefined ? JSON.stringify(body) : undefined }); const text = await r.text(); let j = {}; try { j = JSON.parse(text); } catch {} return { status: r.status, j, text };
}
const mk = (game, pid) => call("/api/rooms", { method: "POST", body: { action: "create", game, pid } });

console.log("== pure schedule helpers (exact boundary)");
ok(EVENT_START_MS === Date.parse("2026-12-26T08:00:00Z"), "release moment is 26 Dec 2026 4:00 PM MYT = 08:00 UTC");
ok(isLocked("quiz", EVENT_START_MS - 1) && isLocked("emoji", EVENT_START_MS - 1), "quiz and emoji locked 1 ms before 4 PM");
ok(!isLocked("quiz", EVENT_START_MS) && !isLocked("emoji", EVENT_START_MS), "quiz and emoji open at exactly 4:00:00 PM");
ok(!isLocked("dice", 0) && !isLocked("gifts", 0) && !isLocked("number", 0), "other multiplayer games are never locked");
ok(isLocked("quiz", NaN) && isLocked("emoji", null) && isLocked("quiz", "x"), "fail-closed: an invalid clock keeps the games locked");
ok(seasonOf(EVENT_START_MS - 1) === "history" && seasonOf(EVENT_START_MS) === "event" && seasonOf(NaN) === "history", "season boundary at exactly 4 PM");
ok(showNew("dice", 0) && showNew("gifts", 0) && showNew("number", 0) && !showNew("quiz", EVENT_START_MS - 1) && showNew("quiz", EVENT_START_MS) && showNew("emoji", EVENT_START_MS), "NEW badges: three games now, quiz/emoji from 4 PM");
ok(Date.parse(SANTA_DEFAULT_AT) === Date.parse("2026-12-26T10:00:00Z") && Date.parse(SANTA_DEFAULT_AT) !== EVENT_START_MS, "Mystery Giver gate is still 6:00 PM, separate from the 4 PM release");
const room = (seasonAt, at) => ({ code: "ABCDE", createdAt: 1, round: 1, game: "quiz", seasonAt, g: { result: { settings: {}, results: [{ pid: "p01", name: "A", score: 1, rank: 1 }] } } });
ok(buildMatch(room(EVENT_START_MS - 1), EVENT_START_MS + 5000).season === "history", "match started 1 ms before 4 PM but finished after: stays in History (start time decides)");
ok(buildMatch(room(EVENT_START_MS), EVENT_START_MS + 5000).season === "event", "match started at 4 PM: Event");
ok(matchSeason({ at: EVENT_START_MS - 5 }) === "history" && matchSeason({ at: 1 }) === "history", "old records without a stamp are History");
ok(inSeason([{ season: "event" }, { at: 5 }], "event").length === 1 && inSeason([{ season: "event" }, { at: 5 }], "history").length === 1 && inSeason([{ season: "event" }, { at: 5 }], "all").length === 2, "season filter");

console.log("== server (" + MODE + ")");
const sc = await call("/api/rooms?schedule=1");
ok(sc.status === 200 && sc.j.eventStart === EVENT_START_MS && typeof sc.j.now === "number" && !JSON.stringify(sc.j).includes("question"), "schedule endpoint: public, no content");
if (MODE === "pre") {
  ok(sc.j.locked.quiz === true && sc.j.locked.emoji === true, "server says both games are locked");
  for (const g of ["quiz", "emoji"]) { const r = await mk(g, "p01"); ok(r.status === 403 && r.j.locked === true && !r.j.code, g + ": create refused (403, locked)"); }
  const d = await mk("dice", "p01"); ok(d.status === 200, "dice room can still be created");
  const gs = await mk("gifts", "p02"); ok(gs.status === 200, "gifts room can still be created");
  const inv = await call("/api/rooms?invite=1&code=ABCDE&inv=abcdefgh12"); ok(inv.j.valid === false, "invite check for an unknown room stays invalid");
  const lk = await call("/bermain/kuiz"); ok(lk.status === 200 && !/Planet Merah|Red Planet/.test(lk.text), "locked quiz page leaks no question text");
  const ar = await call("/bermain"); ok(ar.status === 200 && !/Planet Merah|Red Planet/.test(ar.text), "arcade page leaks no question text");
} else {
  ok(sc.j.locked.quiz === false && sc.j.locked.emoji === false, "server says both games are open at 4 PM");
  for (const g of ["quiz", "emoji"]) { const r = await mk(g, "p01"); ok(r.status === 200 && r.j.code, g + ": create works"); }
}
console.log("== single-player runs");
{
  const sp = (b) => call("/api/scores", { method: "POST", body: b });
  const r1 = (await sp({ action: "start", game: "catcher" })).j.run;
  ok(/^[a-f0-9]{32}$/.test(r1), "run id issued by the server");
  ok((await sp({ game: "catcher", pid: "p05", score: 40, ms: 30000 })).status === 400, "score without a run is refused");
  ok((await sp({ game: "catcher", pid: "p05", score: 40, ms: 30000, run: "f".repeat(32) })).status === 400, "forged run id refused");
  ok((await sp({ game: "memory", pid: "p05", score: 40, ms: 30000, mode: "mudah", run: r1 })).status === 400, "run of another game refused");
  const a = await sp({ game: "catcher", pid: "p05", score: 40, ms: 30000, run: r1 });
  ok(a.status === 200 && a.j.ok, "first completion accepted");
  const b = await sp({ game: "catcher", pid: "p05", score: 40, ms: 30000, run: r1 });
  ok(b.status === 200 && b.j.improved === false, "identical resubmission is idempotent (no change)");
  ok((await sp({ game: "catcher", pid: "p06", score: 40, ms: 30000, run: r1 })).status === 409 && (await sp({ game: "catcher", pid: "p05", score: 90, ms: 30000, run: r1 })).status === 409, "same run cannot be reused for another player or score");
}
console.log("== single-player season boards");
const post = async (pid, score) => { const r = await call("/api/scores", { method: "POST", body: { action: "start", game: "catcher" } }); return call("/api/scores", { method: "POST", body: { game: "catcher", pid, score, ms: 30000, run: r.j.run } }); };
const sub = await post("p03", 12); ok(sub.status === 200, "score submitted");
const ev = (await call("/api/scores?game=catcher&season=event")).j, hi = (await call("/api/scores?game=catcher&season=history")).j, all = (await call("/api/scores?game=catcher")).j;
if (MODE === "pre") ok(hi.top.length === 2 && ev.top.length === 0 && all.top.length === 2, "before 4 PM: score goes to History, Event board stays empty");
else ok(ev.top.length === 2 && hi.top.length === 0 && all.top.length === 2, "from 4 PM: score goes to the Event board, History untouched");
for (const g of ["dice", "quiz", "champion"]) { const e = (await call(`/api/scores?game=${g}&season=event`)).j; ok(Array.isArray(e.top) && e.top.length === 0 && e.season === "event", g + ": event board starts empty"); }
console.log(`${P} passed, ${F} failed`); process.exit(F ? 1 : 0);
