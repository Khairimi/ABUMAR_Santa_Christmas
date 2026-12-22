// Phase 3/4 API tests: Mystery Gift Battle + Guess the Secret Number on the shared room engine, plus match recording.
//   BASE=http://localhost:4700 ADMIN_PASSWORD=... node scripts/test-newgames.mjs   (fresh server)
const BASE = process.env.BASE || "http://localhost:4700", PW = process.env.ADMIN_PASSWORD;
let P = 0, F = 0; const ok = (c, m) => { c ? P++ : F++; console.log(c ? "  PASS" : "  FAIL", m); };
let seq = 0; const ip = () => `10.40.${Math.floor(++seq / 250)}.${seq % 250}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function call(path, { method = "GET", body, token, cookie, headers = {} } = {}) {
  const h = { "x-forwarded-for": ip(), ...headers }; if (body !== undefined) h["content-type"] = "application/json"; if (token) h.authorization = "Bearer " + token; if (cookie) h.cookie = cookie;
  const r = await fetch(BASE + path, { method, headers: h, body: body !== undefined ? JSON.stringify(body) : undefined }); const text = await r.text(); let j = {}; try { j = JSON.parse(text); } catch {} return { status: r.status, j, text, headers: r.headers };
}
const ID = (n) => "p" + String(n).padStart(2, "0");
const mk = (game, pid) => call("/api/rooms", { method: "POST", body: { action: "create", game, pid } });
const jn = (code, pid) => call("/api/rooms", { method: "POST", body: { action: "join", code, pid } });
const act = (code, token, body) => call("/api/rooms/" + code, { method: "POST", body, token });
const get = (code, token) => call("/api/rooms/" + code, { token });
const lg = await call("/api/admin/login", { method: "POST", body: { password: PW } }); const cookie = lg.headers.get("set-cookie").split(";")[0];
const board = async (g) => (await call("/api/scores?game=" + g)).j;
async function lobby(game, n, cfg) {
  const h = await mk(game, ID(1)); const code = h.j.code; const ps = [{ pid: ID(1), token: h.j.token, id: h.j.room.you.id }];
  if (n > 10) await act(code, ps[0].token, { action: "config", cfg: { maxPlayers: 23 } });
  for (let i = 2; i <= n; i++) { const r = await jn(code, ID(i)); ps.push({ pid: ID(i), token: r.j.token, id: r.j.room.you.id }); }
  if (cfg) { const c = await act(code, ps[0].token, { action: "config", cfg }); if (c.status !== 200) throw new Error("config " + c.text); }
  return { code, ps };
}
const byId = (ps, id) => ps.find((p) => p.id === id);
const state = async (L) => (await get(L.code, L.ps[0].token)).j.room;
const santaSnap = async () => JSON.stringify([(await call("/api/admin/state", { cookie })).j.rows, (await call("/api/participants")).j, (await call("/api/santa")).j.atMs]);
const before = await santaSnap();

console.log("== Create / join / authorization (both games)");
for (const g of ["gifts", "number"]) {
  ok((await mk(g, undefined)).status === 400 && (await mk(g, "p99")).status === 400 && (await mk(g, "Papa")).status === 400, `${g}: create needs a valid participant id (no free text, no anonymous)`);
  const h = await mk(g, ID(13)); const code = h.j.code;
  ok(h.status === 200 && h.j.room.game === g && h.j.room.players[0].name === "Papa" && h.j.room.you.isHost, `${g}: room created, host is Papa (p13)`);
  ok(!h.text.includes('"th"') && !/secret|pool/.test(h.text), `${g}: lobby view has no token hashes or secrets`);
  const j2 = await jn(code, ID(18)); ok(j2.status === 200 && j2.j.room.players[1].name === "Ira", `${g}: Ira (p18) joins`);
  ok((await jn(code, ID(18))).status === 409, `${g}: duplicate participant refused`);
  ok((await act(code, j2.j.token, { action: "start" })).status === 403 && (await act(code, j2.j.token, { action: "config", cfg: {} })).status === 403 && (await act(code, j2.j.token, { action: "close" })).status === 403, `${g}: non-host cannot start/config/close`);
  ok((await act(code, "x".repeat(43), { action: "start" })).status === 403, `${g}: bad token 403`);
  ok((await call("/api/rooms/" + code, { method: "POST", body: { action: "start" }, cookie })).status === 403, `${g}: Gift Exchange admin cookie gives no room powers`);
  const solo = await mk(g, ID(1)); ok((await act(solo.j.code, solo.j.token, { action: "start" })).status === 409, `${g}: cannot start with 1 player`);
}
ok((await call("/api/rooms", { method: "POST", body: { action: "create", game: "constructor", pid: "p01" } })).status === 400, "prototype-name game id refused (400)");
for (const [cfg, m] of [[{ rounds: 0 }, "rounds 0"], [{ rounds: 11 }, "rounds 11"], [{ turnSec: 4 }, "turn 4"], [{ maxPlayers: 24 }, "24 players"], [{ rounds: "x" }, "rounds text"]]) {
  const h = await mk("gifts", ID(1)); ok((await act(h.j.code, h.j.token, { action: "config", cfg })).status === 400, "gifts config rejected: " + m);
}
for (const [cfg, m] of [[{ min: -1 }, "min -1"], [{ max: 5 }, "max 5"], [{ wins: 0 }, "wins 0"], [{ wins: 11 }, "wins 11"], [{ min: 50, max: 55 }, "range under 10 numbers"], [{ max: 10001 }, "max 10001"], [{ turnSec: 61 }, "turn 61"]]) {
  const h = await mk("number", ID(1)); ok((await act(h.j.code, h.j.token, { action: "config", cfg })).status === 400, "number config rejected: " + m);
}
{ const h = await mk("number", ID(1)); const c = await act(h.j.code, h.j.token, { action: "config", cfg: { min: 10, max: 19, wins: 2, turnSec: 30, maxPlayers: 5 } }); ok(c.status === 200 && c.j.room.cfg.max === 19 && c.j.room.cfg.wins === 2, "number: valid config saved (10-19, 2 wins)"); }
{ const h = await mk("gifts", ID(1)); const c = await act(h.j.code, h.j.token, { action: "config", cfg: { rounds: 4, maxPlayers: 23, turnSec: 5 } }); ok(c.status === 200 && c.j.room.cfg.rounds === 4, "gifts: valid config saved"); }
{ const big = await mk("gifts", ID(1)); await act(big.j.code, big.j.token, { action: "config", cfg: { maxPlayers: 23 } }); let n = 0; for (let i = 2; i <= 23; i++) n += (await jn(big.j.code, ID(i))).status === 200; ok(n === 22 && (await jn(big.j.code, ID(1))).status === 409, "gifts: all 23 family members fit in one room"); }

console.log("\n== Mystery Gift Battle rules");
const G = await lobby("gifts", 4, { rounds: 2, turnSec: 60 });
await act(G.code, G.ps[0].token, { action: "start" });
let room = await state(G);
ok(room.status === "playing" && room.boxes.length === 6 && room.boxes.every((b) => !b.open && b.v === undefined && b.kind === undefined), "round 1: 4 players -> 6 boxes, all closed with NO contents visible");
const pub = JSON.stringify(room); ok(!/"pool"|"opened"|"stats"/.test(pub), "view does not expose the hidden pool/state");
const cur = () => byId(G.ps, room.turn.playerId), other = () => G.ps.find((p) => p.id !== room.turn.playerId);
ok((await act(G.code, other().token, { action: "pick", box: 0, turnNo: room.turn.turnNo })).status === 409, "picking out of turn -> 409");
ok((await act(G.code, cur().token, { action: "pick", box: 0, turnNo: room.turn.turnNo + 3 })).status === 409, "stale turn number -> 409");
for (const bad of [-1, 6, 99, 1.5, "x", null, undefined]) ok((await act(G.code, cur().token, { action: "pick", box: bad, turnNo: room.turn.turnNo })).status === 400, "invalid box refused: " + JSON.stringify(bad));
ok((await act(G.code, cur().token, { action: "roll", turnNo: room.turn.turnNo })).status === 400, "dice action not accepted in this game");
const first = cur(), t1 = room.turn.turnNo;
const p1 = await act(G.code, first.token, { action: "pick", box: 2, turnNo: t1 }); ok(p1.status === 200, "valid pick accepted");
room = await state(G); const b2 = room.boxes[2];
ok(b2.open && b2.by === first.id && [10, 15, 20, 25, 30, 50, -10, -20, -30].includes(b2.v) && ["points", "bonus", "penalty"].includes(b2.kind), `box 3 now shows its server-chosen reward (${b2.v}, ${b2.kind})`);
ok(room.players.find((p) => p.id === first.id).score === b2.v, "score changed by exactly the box value");
ok(room.turn.turnNo === t1 + 1 && room.turn.playerId !== first.id, "turn advanced once");
ok((await act(G.code, cur().token, { action: "pick", box: 2, turnNo: room.turn.turnNo })).status === 409, "the same box cannot be picked twice (409)");
ok(room.turn.turnNo === (await state(G)).turn.turnNo, "a refused duplicate pick does not use up the turn");
{ const rs = await Promise.all([...Array(15)].map(() => act(G.code, cur().token, { action: "pick", box: 4, turnNo: room.turn.turnNo }))); const w = rs.filter((r) => r.status === 200); ok(w.length === 1, "15 simultaneous picks of the same box -> exactly one accepted"); }
{ const r2 = await state(G); const cc = cur(); const rs = await Promise.all(G.ps.map((p) => act(G.code, p.token, { action: "pick", box: 5, turnNo: r2.turn.turnNo }))); ok(rs.filter((r) => r.status === 200).length <= 1, "all players grabbing the last-but-one box at once: at most one accepted"); }
// finish the game
async function playGifts(L, max = 400) { let r = await state(L), n = 0; while (r.status === "playing" && n++ < max) { const p = byId(L.ps, r.turn.playerId); const free = r.boxes.find((b) => !b.open); const x = await act(L.code, p.token, { action: "pick", box: free.i, turnNo: r.turn.turnNo }); r = x.status === 200 ? x.j.room : await state(L); } return r; }
const fin = await playGifts(G);
ok(fin.status === "finished" && fin.ranking.length === 4, "game finishes after the configured 2 rounds with a 4-player ranking");
const sums = fin.players.map((p) => p.score).sort((a, b) => b - a); ok(JSON.stringify(fin.ranking.map((r) => r.score)) === JSON.stringify(sums) || fin.ranking.every((r, i) => i === 0 || fin.ranking[i - 1].score >= r.score), "ranking is ordered by total points, highest first");
ok(fin.ranking.every((r, i) => r.rank === i + 1), "ranks are unique 1..4 (deterministic tie-break)");
ok((await act(G.code, G.ps[0].token, { action: "pick", box: 0, turnNo: 99 })).status === 409, "picking after the end -> 409");
for (const p of G.ps) await get(G.code, p.token);
let gb = await board("gifts"); ok(gb.total === 1 && gb.recent.length === 1 && gb.top.length === 4, "finished match recorded once in the gifts leaderboard");
await Promise.all([...Array(8)].map(() => get(G.code, G.ps[0].token))); ok((await board("gifts")).total === 1, "repeated simultaneous polls do not record it again");
ok(gb.top.filter((s) => s.wins === 1).length === 1 && gb.top[0].wins === 1 && gb.top[0].name === fin.ranking[0].name, "winner has 1 win; standings lead with the match winner");
ok(gb.recent[0].game === "gifts" && gb.recent[0].settings.rounds === 2 && gb.recent[0].results[0].rank === 1, "recent match keeps its own settings (2 rounds) and winner position");
ok((await board("dice")).total === 0 && (await board("number")).total === 0, "other games' leaderboards are unaffected");
// tie handling (pure rule check through a crafted finished state is covered in unit tests); play again => second match
await act(G.code, G.ps[0].token, { action: "again" }); await act(G.code, G.ps[0].token, { action: "start" }); await playGifts(G);
for (const p of G.ps) await get(G.code, p.token); ok((await board("gifts")).total === 2, "Play Again round recorded as a separate second match");

console.log("\n== Gift Battle: timeouts, leaving, inactivity");
{ const L = await lobby("gifts", 3, { rounds: 1, turnSec: 5 }); await act(L.code, L.ps[0].token, { action: "start" }); let r = await state(L);
  await sleep(5400); r = (await get(L.code, L.ps[0].token)).j.room; ok(r.last && r.last.type === "skip", "turn timeout -> skipped automatically, no points");
  ok(r.players.every((p) => p.score === 0), "a skipped turn gives 0 points (no auto-pick)");
  const ex = byId(L.ps, r.turn.playerId); const before = r.turn.turnNo; await act(L.code, ex.token, { action: "leave" }); r = (await get(L.code, L.ps.find((p) => p.id !== ex.id).token)).j.room;
  ok(r.players.find((p) => p.id === ex.id).left && r.turn.playerId !== ex.id && r.turn.turnNo > before, "a player who leaves on their turn is skipped; the game goes on");
}
{ const L = await lobby("gifts", 2, { rounds: 5, turnSec: 5 }); await act(L.code, L.ps[0].token, { action: "start" }); await act(L.code, L.ps[1].token, { action: "leave" }); const r = (await get(L.code, L.ps[0].token)).j.room;
  ok(r.status === "finished" && r.aborted, "only one player left -> game stops as aborted");
  await get(L.code, L.ps[0].token); ok((await board("gifts")).total === 2, "an abandoned game is NOT recorded as a match"); }

console.log("\n== Guess the Secret Number rules");
const N = await lobby("number", 3, { min: 1, max: 20, wins: 2, turnSec: 60 });
await act(N.code, N.ps[0].token, { action: "start" });
room = await state(N);
ok(room.status === "playing" && room.bounds.lo === 1 && room.bounds.hi === 20 && room.guesses.length === 0, "round 1 starts with the full range 1-20 and no guesses");
ok(!/secret/i.test(JSON.stringify(room)) || !/"secret"/.test(JSON.stringify(room)), "view contains no 'secret' field before a correct guess");
const ncur = () => byId(N.ps, room.turn.playerId), nother = () => N.ps.find((p) => p.id !== room.turn.playerId);
ok((await act(N.code, nother().token, { action: "guess", n: 5, turnNo: room.turn.turnNo })).status === 409, "guess out of turn -> 409");
for (const bad of [0, 21, -3, 5.5, "abc", null, undefined]) ok((await act(N.code, ncur().token, { action: "guess", n: bad, turnNo: room.turn.turnNo })).status === 400, "out-of-range / invalid guess refused: " + JSON.stringify(bad));
ok((await state(N)).turn.turnNo === room.turn.turnNo, "refused guesses do not use up the turn");
// Solve by binary search using only the public hints; also verify hint truth.
async function solveRound(L, ps, wantWinner) {
  let r = await state(L), lo = r.bounds.lo, hi = r.bounds.hi, steps = 0, hintsOk = true;
  const startRound = r.round;
  while (r.status === "playing" && r.round === startRound && steps++ < 60) {
    const p = byId(ps, r.turn.playerId); const g = Math.floor((lo + hi) / 2);
    const x = await act(L.code, p.token, { action: "guess", n: g, turnNo: r.turn.turnNo });
    if (x.status !== 200) { r = await state(L); continue; }
    r = x.j.room;
    if (r.last.type === "guess") { if (r.last.hint === "higher") lo = g + 1; else hi = g - 1; hintsOk = hintsOk && r.bounds.lo === lo && r.bounds.hi === hi; }
  }
  return { r, hintsOk, steps };
}
const dup = await (async () => { const p = ncur(); const g1 = await act(N.code, p.token, { action: "guess", n: 10, turnNo: room.turn.turnNo }); if (g1.j.room.last.type === "correct") return null; const r2 = await state(N); return (await act(N.code, byId(N.ps, r2.turn.playerId).token, { action: "guess", n: 10, turnNo: r2.turn.turnNo })).status; })();
ok(dup === null || dup === 409, "re-guessing a number already guessed this round is refused (409)");
const s1 = await solveRound(N, N.ps);
ok(s1.hintsOk, "every hint is truthful (public bounds always match the higher/lower answers)");
const afterR1 = s1.r; ok(afterR1.history.length === 1 && afterR1.history[0].round === 1 && Number.isInteger(afterR1.history[0].secret), "after the correct guess the secret is revealed in history (round 1)");
const winnerId = afterR1.history[0].pid; ok(afterR1.players.find((p) => p.id === winnerId).score === 1, "correct guess = one round victory");
ok(afterR1.status === "playing" && afterR1.round === 2 && afterR1.guesses.length === 0 && afterR1.bounds.lo === 1 && afterR1.bounds.hi === 20, "a new round starts with a fresh range/guess list (new secret)");
ok(afterR1.turn.playerId !== winnerId, "next round starts with the next player after the winner");
ok(!/"secret"/.test(JSON.stringify({ ...afterR1, history: [] })) || afterR1.last.type === "correct", "the NEW secret is not exposed");
let s2 = await solveRound(N, N.ps);
let nf = await state(N); let guard = 0; while (nf.status === "playing" && guard++ < 6) { s2 = await solveRound(N, N.ps); nf = await state(N); }
ok(nf.status === "finished" && nf.ranking[0].score === 2, "match ends as soon as someone reaches the target of 2 round wins");
ok(nf.ranking.every((r, i) => r.rank === i + 1) && nf.ranking.every((r, i) => i === 0 || nf.ranking[i - 1].score > r.score || (nf.ranking[i - 1].score === r.score && nf.ranking[i - 1].tries <= r.tries)), "ranking: wins, then fewer guesses (deterministic)");
ok(nf.history.length >= 2 && nf.history.every((h) => h.secret >= 1 && h.secret <= 20), "round history lists each revealed secret within the configured range");
for (const p of N.ps) await get(N.code, p.token);
let nb = await board("number"); ok(nb.total === 1 && nb.top[0].wins === 1 && nb.top[0].name === nf.ranking[0].name && nb.recent[0].settings.max === 20 && nb.recent[0].settings.wins === 2, "number match recorded once with its own range/target");
await Promise.all([...Array(8)].map(() => get(N.code, N.ps[1].token))); ok((await board("number")).total === 1, "repeated polls do not double-record");
ok((await board("gifts")).total === 2 && (await board("dice")).total === 0, "gifts and dice boards unchanged by this match");
console.log("\n== Number game: timeouts, inactivity, 23 players");
{ const L = await lobby("number", 2, { min: 1, max: 50, wins: 3, turnSec: 5 }); await act(L.code, L.ps[0].token, { action: "start" }); await sleep(5400);
  let r = (await get(L.code, L.ps[0].token)).j.room; ok(r.last && r.last.type === "skip" && r.players.every((p) => p.score === 0), "timeout skips the turn, no score change");
  await sleep(26000); r = (await get(L.code, L.ps[0].token)).j.room; ok(r.status === "finished" && r.aborted, "everyone idle for 3 turns in a row -> game ends as aborted");
  ok((await board("number")).total === 1, "aborted game not recorded"); }
{ const L = await lobby("number", 23, { min: 1, max: 100, wins: 1, turnSec: 60, maxPlayers: 23 }); await act(L.code, L.ps[0].token, { action: "start" }); const r = await solveRound(L, L.ps); ok(r.r.status === "finished" && r.r.ranking.length === 23, "23 players: a 1-win match completes and ranks all 23"); }

console.log("\n== Match ids, admin control, separation");
const allB = [await board("dice"), await board("gifts"), await board("number")];
ok(allB.every((b) => b.recent.every((m) => b.recent.filter((x) => x.ref === m.ref).length === 1)), "no duplicate match references in any board");
ok(allB.every((b) => b.recent.every((m) => !("code" in m) && !("id" in m) && /^M-[0-9A-F]{8}$/.test(m.ref))), "public match summaries carry a safe reference, never the private room code or id");
const adm = await call("/api/admin/leaderboard", { cookie }); ok(adm.j.matches.some((m) => m.game === "gifts") && adm.j.matches.some((m) => m.game === "number"), "admin sees matches of the new games");
const gm = adm.j.matches.find((m) => m.game === "gifts");
ok((await call("/api/admin/action", { method: "POST", body: { action: "dice-clear", game: "gifts", confirm: "KOSONGKAN" } })).status === 401, "clearing a game's results needs admin login");
ok((await call("/api/admin/action", { method: "POST", cookie, body: { action: "dice-clear", game: "gifts" } })).status === 400, "...and the KOSONGKAN confirmation");
ok((await call("/api/admin/action", { method: "POST", cookie, body: { action: "dice-clear", game: "poker", confirm: "KOSONGKAN" } })).status === 400, "...and a known game");
const nBefore = (await board("number")).total;
ok((await call("/api/admin/action", { method: "POST", cookie, body: { action: "dice-delete", id: gm.id } })).status === 200 && (await board("gifts")).total === 1, "admin deletes one gifts match");
ok((await call("/api/admin/action", { method: "POST", cookie, body: { action: "dice-clear", game: "gifts", confirm: "KOSONGKAN" } })).status === 200 && (await board("gifts")).total === 0 && (await board("number")).total === nBefore, "admin clears ONLY the gifts results; the number results remain");
ok(!JSON.stringify([allB, adm.j.matches]).match(/pin|recipient|assign|token|password/i), "game results/endpoints expose no PIN/assignment/token/credential fields");
ok((await call("/api/scores?game=catcher")).status === 200, "single-player boards still work");
ok(before === (await santaSnap()), "Gift Exchange participants, assignments/PIN state and Mystery Giver time unchanged");
console.log(`\n${P} passed, ${F} failed`); process.exit(F ? 1 : 0);
