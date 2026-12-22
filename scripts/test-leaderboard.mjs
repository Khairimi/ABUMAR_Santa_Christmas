// Dropdown identity, legacy scores, dice-match recording, standings and admin authorization.
//   Fresh server started with NODE_OPTIONS="--import $PWD/scripts/seed-legacy.mjs" (adds 3 legacy nickname scores):
//   BASE=http://localhost:4000 ADMIN_PASSWORD=... node scripts/test-leaderboard.mjs
const BASE = process.env.BASE || "http://localhost:4000", PW = process.env.ADMIN_PASSWORD;
let P = 0, F = 0; const ok = (c, m) => { c ? P++ : F++; console.log(c ? "  PASS" : "  FAIL", m); };
let seq = 0; const ip = () => `10.30.${Math.floor(++seq / 250)}.${seq % 250}`;
async function call(path, { method = "GET", body, token, cookie } = {}) {
  const h = { "x-forwarded-for": ip() }; if (body !== undefined) h["content-type"] = "application/json"; if (token) h.authorization = "Bearer " + token; if (cookie) h.cookie = cookie;
  const r = await fetch(BASE + path, { method, headers: h, body: body !== undefined ? JSON.stringify(body) : undefined }); const text = await r.text(); let j = {}; try { j = JSON.parse(text); } catch {} return { status: r.status, j, text, headers: r.headers };
}
const ID = (n) => "p" + String(n).padStart(2, "0");
const lg = await call("/api/admin/login", { method: "POST", body: { password: PW } }); const cookie = lg.headers.get("set-cookie").split(";")[0];
const admin = (b, c = cookie) => call("/api/admin/action", { method: "POST", body: b, cookie: c });
const mk = (pid) => call("/api/rooms", { method: "POST", body: { action: "create", game: "dice", pid } });
const jn = (code, pid) => call("/api/rooms", { method: "POST", body: { action: "join", code, pid } });
const act = (code, token, body) => call("/api/rooms/" + code, { method: "POST", body, token });
const get = (code, token) => call("/api/rooms/" + code, { token });
const dice = async () => (await call("/api/scores?game=dice")).j;
const santaSnap = async () => JSON.stringify([(await call("/api/admin/state", { cookie })).j.rows, (await call("/api/participants")).j, (await call("/api/santa")).j.atMs]);
const before = await santaSnap();

console.log("== Roster: 23 active participants, ids are the only identity");
const roster = (await call("/api/participants")).j.participants;
ok(roster.length === 23 && roster.some((r) => r.name === "Papa") && roster.some((r) => r.name === "Ira"), "dropdown source lists all 23 (Papa and Ira included)");
ok(roster.every((r) => /^p\d{2}$/.test(r.id)) && new Set(roster.map((r) => r.id)).size === 23, "ids are stable p01..p23");
ok(!/pin|recipient|assign/i.test(JSON.stringify(roster)), "roster contains no PIN/assignment data");

console.log("\n== Legacy nickname scores stay separate");
let cb = (await call("/api/scores?game=catcher")).j;
ok(Array.isArray(cb.legacy) && cb.legacy.some((e) => e.nick === "UiBot" && e.score === 777), "legacy 'UiBot' is returned in the separate legacy list");
ok(!cb.top.some((e) => e.nick === "UiBot" || e.nick === "Adam"), "legacy scores are NOT ranked and NOT matched to a participant automatically (even 'Adam' = a roster name)");
ok(cb.total === cb.top.length, "total counts identified players only");
const st0 = await call("/api/scores", { method: "POST", body: { action: "start", game: "catcher" } });
const sub = await call("/api/scores", { method: "POST", body: { game: "catcher", pid: "p22", score: 200, ms: 30000, run: st0.j.run } });
cb = (await call("/api/scores?game=catcher")).j;
ok(sub.status === 200 && cb.top.length === 1 && cb.top[0].nick === "Adam" && cb.top[0].score === 200 && cb.legacy.some((e) => e.nick === "Adam" && e.score === 500), "Adam (p22) plays: new identified entry; the old 'Adam' 500 stays untouched in legacy");

console.log("\n== Admin authorization on the new endpoints");
const adm = await call("/api/admin/leaderboard", { cookie }); const legacyRow = adm.j.boards.catcher.find((e) => e.nick === "UiBot");
ok(adm.status === 200 && legacyRow && !legacyRow.pid && Array.isArray(adm.j.matches), "admin sees legacy rows (no pid) and the dice match list");
ok((await call("/api/admin/leaderboard")).status === 401, "leaderboard admin list without login -> 401");
for (const b of [{ action: "lb-assign", game: "catcher", key: legacyRow.key, pid: "p17", confirm: "SAHKAN" }, { action: "dice-delete", id: "x" }, { action: "dice-clear", confirm: "KOSONGKAN" }])
  ok((await admin(b, "")).status === 401, `${b.action} without admin login -> 401`);
ok((await admin({ action: "lb-assign", game: "catcher", key: legacyRow.key, pid: "p17" })).status === 400, "assign needs the SAHKAN confirmation");
ok((await admin({ action: "lb-assign", game: "catcher", key: legacyRow.key, pid: "p99", confirm: "SAHKAN" })).status === 400, "assign to an unknown participant -> 400");
ok((await admin({ action: "lb-assign", game: "catcher", key: "id:p22", pid: "p17", confirm: "SAHKAN" })).status === 404, "an already-identified entry cannot be re-assigned (404)");
ok((await call("/api/scores?game=catcher")).j.legacy.some((e) => e.nick === "UiBot"), "nothing was assigned by the refused attempts");
const as = await admin({ action: "lb-assign", game: "catcher", key: legacyRow.key, pid: "p17", confirm: "SAHKAN" });
cb = (await call("/api/scores?game=catcher")).j;
ok(as.status === 200 && cb.top.some((e) => e.nick === "Zharif" && e.score === 777 && e.rank === 1) && !cb.legacy.some((e) => e.nick === "UiBot"), "admin confirms: UiBot 777 becomes Zharif (p17), removed from legacy");
const adamLegacy = (await call("/api/admin/leaderboard", { cookie })).j.boards.catcher.find((e) => e.nick === "Adam" && !e.pid);
await admin({ action: "lb-assign", game: "catcher", key: adamLegacy.key, pid: "p22", confirm: "SAHKAN" });
cb = (await call("/api/scores?game=catcher")).j;
ok(cb.top.find((e) => e.nick === "Adam").score === 500, "assigning onto an existing player keeps the HIGHER score (500 > 200)");

console.log("\n== Dice: match recorded once, only when finished");
const h = await mk("p01"); const code = h.j.code; await jn(code, "p02"); const j3 = await jn(code, "p03");
const toks = { p01: h.j.token, p02: (await get(code, h.j.token)).j.room.you && null };
// collect tokens
const t2 = (await call("/api/rooms", { method: "POST", body: { action: "join", code, pid: "p02" } }));
ok(t2.status === 409, "p02 already in the room (duplicate refused)");
const room0 = (await get(code, h.j.token)).j.room; ok(room0.players.length === 3, "3 distinct participants in the room");
ok((await dice()).total === 0, "no matches recorded for an unfinished room");
async function playOut(code, ps) { let room = (await get(code, ps[0].token)).j.room; let n = 0; while (room.status === "playing" && n < 600) { const p = ps.find((x) => x.id === room.turn.playerId); const r = await act(code, p.token, { action: "roll", turnNo: room.turn.turnNo }); room = r.status === 200 ? r.j.room : (await get(code, ps[0].token)).j.room; n++; } return room; }
async function lobby(pids, cfg) { const hh = await mk(pids[0]); const c = hh.j.code; const ps = [{ pid: pids[0], token: hh.j.token, id: hh.j.room.you.id }]; for (const p of pids.slice(1)) { const r = await jn(c, p); ps.push({ pid: p, token: r.j.token, id: r.j.room.you.id }); } await act(c, ps[0].token, { action: "config", cfg: { turnSec: 60, ...cfg } }); return { code: c, ps }; }
await act(code, h.j.token, { action: "leave" }); await act(code, j3.j.token, { action: "leave" });

const A = await lobby(["p01", "p02", "p03", "p04"], { target: 20, format: "top3" }); await act(A.code, A.ps[0].token, { action: "start" });
ok((await dice()).total === 0, "started but not finished: still nothing recorded");
const fa = await playOut(A.code, A.ps);
ok(fa.status === "finished", "room A finished");
for (let i = 0; i < 6; i++) await get(A.code, A.ps[i % 4].token);
let d1 = await dice(); ok(d1.total === 1 && d1.recent.length === 1, "exactly one match recorded after finishing, even after repeated polls");
await Promise.all([...Array(10)].map(() => get(A.code, A.ps[0].token)));
ok((await dice()).total === 1, "10 simultaneous polls: still exactly one record (idempotent)");
const m = d1.recent[0]; const reached = m.results.filter((p) => p.rank);
ok(reached.length >= 1 && reached.length <= 3 && m.results.every((p) => p.rank === null || (p.rank >= 1 && p.rank <= 3)), "top3 format: only players who reached the target hold a position (max 3)");
ok(m.results.filter((p) => !p.rank).every((p) => p.score < 20), "players who did not reach the target have NO position (none invented)");
ok(m.target === 20 && m.format === "top3" && m.round === 1, "match keeps its own target, format and round");
ok(d1.top.every((s) => s.games === 1) && d1.top.filter((s) => s.wins).length === 1, "standings: one winner, every listed player has 1 game");
const winnerName = (await call("/api/participants")).j.participants.find((r) => r.id === m.results.find((p) => p.rank === 1).pid)?.name;
ok(d1.top[0].name === winnerName && d1.top[0].wins === 1, "rank 1 in standings is the match winner: " + winnerName);

console.log("\n== Play again records round 2 as a separate match");
await act(A.code, A.ps[0].token, { action: "again" }); await act(A.code, A.ps[0].token, { action: "start" }); await playOut(A.code, A.ps);
for (let i = 0; i < 4; i++) await get(A.code, A.ps[i].token);
let d2 = await dice(); ok(d2.total === 2, "round 2 = second match");
ok(new Set(d2.recent.map((x) => x.ref)).size === 2, "two different match references");
ok(d2.top.reduce((a, s) => a + s.games, 0) === 8, "8 player-games across the two 4-player matches");

console.log("\n== Winner format 'first' and 'full' are respected; different targets never summed");
const B = await lobby(["p05", "p06", "p07"], { target: 10, format: "first" }); await act(B.code, B.ps[0].token, { action: "start" }); await playOut(B.code, B.ps);
const C = await lobby(["p08", "p09", "p10"], { target: 40, format: "full" }); await act(C.code, C.ps[0].token, { action: "start" }); await playOut(C.code, C.ps);
for (const x of [B, C]) for (const p of x.ps) await get(x.code, p.token);
const d3 = await dice(); ok(d3.total === 4, "4 matches recorded in total");
const mB = d3.recent.find((x) => x.target === 10), mC = d3.recent.find((x) => x.target === 40);
ok(mB.format === "first" && mB.results.filter((p) => p.rank).length === 1, "format 'first': exactly one position awarded (no invented 2nd/3rd)");
ok(mC.format === "full" && mC.results.filter((p) => p.rank).length >= 2 && mC.results.filter((p) => p.rank).length <= 3, "format 'full': every player who reached the target is ranked, nobody else");
ok(d3.top.every((e) => !("score" in e) && !("points" in e)), "standings carry wins/top3/games only: no raw dice scores summed across rooms");
const ord = d3.top.map((s) => [s.wins, s.top3]); ok(ord.every((v, i) => i === 0 || v[0] < ord[i - 1][0] || (v[0] === ord[i - 1][0] && v[1] <= ord[i - 1][1])), "standings are ordered by wins, then Top 3 finishes");
ok(d3.top.every((s) => s.top3 >= s.wins), "Top 3 count includes wins");
ok(d3.recent[0].at >= d3.recent[d3.recent.length - 1].at, "recent matches are newest first");

console.log("\n== Leaving players");
const D = await lobby(["p11", "p12", "p13", "p14"], { target: 30, format: "full" }); await act(D.code, D.ps[0].token, { action: "start" }); await act(D.code, D.ps[3].token, { action: "leave" }); await playOut(D.code, D.ps);
for (const p of D.ps.slice(0, 3)) await get(D.code, p.token);
const d4 = await dice(); const mD = d4.recent.find((x) => x.target === 30);
ok(mD && !mD.results.some((p) => p.pid === "p14"), "a player who left without reaching the target is not listed in the match");
ok(d4.total === 5, "5 matches");

console.log("\n== Admin: dice delete / clear (confirmation) and scores GET has no secrets");
ok((await admin({ action: "dice-clear" })).status === 400, "dice-clear needs KOSONGKAN");
const adm2 = (await call("/api/admin/leaderboard", { cookie })).j; const refOf = d4.recent[d4.recent.length - 1].ref; // admin sees the real id; the public view only a safe reference
const delId = adm2.matches.find((m) => m.at === d4.recent[d4.recent.length - 1].at && m.game === "dice").id; ok(!!refOf && !!delId, "admin can map a public reference to the match");
ok((await admin({ action: "dice-delete", id: delId })).status === 200 && (await dice()).total === 4, "admin deletes one match");
const tot = d4.top.reduce((a, s) => a + s.games, 0);
ok((await admin({ action: "dice-clear", confirm: "KOSONGKAN" })).status === 200 && (await dice()).total === 0, "admin clears the dice results");
ok((await call("/api/scores?game=catcher")).j.top.length >= 2, "clearing dice results leaves the Catcher/Memory boards alone");
ok(!JSON.stringify([d4, cb]).match(/pin|recipient|assign|token|password/i), "game endpoints expose no PIN/assignment/token/credential fields");
ok((await call("/api/scores?game=memory")).j.legacy.some((e) => e.nick === "OldMem"), "memory legacy score remains separate");
ok(before === (await santaSnap()), "Gift Exchange participants, assignments/PIN state and Mystery Giver time unchanged after all of the above");
console.log(`\n${P} passed, ${F} failed`); process.exit(F ? 1 : 0);
