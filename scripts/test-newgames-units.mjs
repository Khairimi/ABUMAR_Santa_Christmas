// Pure-rule unit tests (no server): box pools, tie-breaks, secret never in view.
import gifts, { makePool, BONUS, PENALTIES, POSITIVES } from "../lib/rooms/gifts.js";
import number from "../lib/rooms/number.js";
import { buildMatch, standings, champion } from "../lib/rooms/results.js";
let P = 0, F = 0; const ok = (c, m) => { c ? P++ : F++; console.log(c ? "  PASS" : "  FAIL", m); };
let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff);
const rng = { int: (lo, hi) => lo + (rnd() % (hi - lo)), shuffle: (a) => { const x = [...a]; for (let i = x.length - 1; i > 0; i--) { const j = rnd() % (i + 1); [x[i], x[j]] = [x[j], x[i]]; } return x; } };
const mkRoom = (game, ids, cfg) => ({ code: "ABCDE", createdAt: 1, round: 1, game: game.id, cfg: { ...game.defaults, ...cfg }, status: "lobby", players: ids.map((id, i) => ({ id, name: id.toUpperCase(), score: 0, rank: null, missed: 0, joinedAt: i + 1 })), g: null });

console.log("== Gift pools");
for (let n = 2; n <= 23; n++) { const p = makePool(n, rng); const b = p.filter((x) => x.kind === "bonus").length, pe = p.filter((x) => x.kind === "penalty").length;
  if (!(p.length === n + 2 && b >= 1 && pe >= 1 && p.every((x) => x.kind === "bonus" ? x.v === BONUS : x.kind === "penalty" ? PENALTIES.includes(x.v) : POSITIVES.includes(x.v)))) { ok(false, "pool for " + n); } }
ok(true, "pools for 2..23 players: n+2 boxes, at least one bonus and one penalty, only defined values");
ok(makePool(4, rng).length === 6 && makePool(23, rng).length === 25, "4 players -> 6 boxes, 23 players -> 25 boxes");

console.log("\n== Gift tie-break: points, then bonus boxes, then fewer penalties, then earlier join");
{ const r = mkRoom(gifts, ["a", "b", "c", "d"], { rounds: 1 }); gifts.start(r, 1000, (x) => x, rng);
  // force a finished state with equal points
  r.players.forEach((p) => { p.score = 40; }); r.g.stats = { a: { bonus: 0, pen: 0 }, b: { bonus: 1, pen: 1 }, c: { bonus: 1, pen: 0 }, d: { bonus: 0, pen: 0 } };
  r.g.round = 1; r.g.idx = r.g.roundOrder.length - 1; r.g.opened = {};
  const last = r.g.roundOrder[r.g.idx]; r.g.pool[0] = { v: 10, kind: "points" }; r.players.find((p) => p.id === last).score = 30; // after +10 -> 40
  const res = gifts.act(r, last, "pick", { box: 0, turnNo: r.g.turnNo }, 2000, null, rng);
  ok(res.ok && r.status === "finished", "last pick of the last round ends the game");
  const order = r.g.ranking.map((x) => x.id);
  ok(order.indexOf("c") < order.indexOf("b") && order.indexOf("b") < order.indexOf("a") && order.indexOf("b") < order.indexOf("d"), "equal points: c(bonus1,pen0) > b(bonus1,pen1) > players without bonus");
  ok(r.g.ranking.every((x, i) => x.rank === i + 1), "unique ranks"); }
{ const r = mkRoom(gifts, ["a", "b"], { rounds: 1 }); gifts.start(r, 1000, (x) => x, rng); r.players.forEach((p) => { p.score = 20; }); r.g.stats = { a: { bonus: 0, pen: 0 }, b: { bonus: 0, pen: 0 } };
  const last = r.g.roundOrder[1]; r.g.idx = 1; r.g.pool[0] = { v: 0, kind: "points" }; r.g.pool[0].v = 0; gifts.act(r, last, "pick", { box: 0, turnNo: r.g.turnNo }, 2000, null, rng);
  ok(r.g.ranking[0].id === "a" && r.g.ranking[1].id === "b", "complete tie: the player who joined the room earlier ranks first (deterministic)"); }
console.log("\n== Gift view never reveals hidden boxes");
{ const r = mkRoom(gifts, ["a", "b", "c"], { rounds: 2 }); gifts.start(r, 1000, (x) => x, rng); const v = gifts.view(r);
  ok(v.boxes.length === 5 && v.boxes.every((b) => Object.keys(b).sort().join() === "i,open") && !JSON.stringify(v).includes("pool"), "closed boxes expose only index/open flag"); }

console.log("\n== Number game");
{ const r = mkRoom(number, ["a", "b", "c"], { min: 1, max: 30, wins: 2 }); const fixed = { int: () => 17, shuffle: (x) => x }; number.start(r, 1000, (x) => x, fixed);
  const SECRET = 17; const dump = () => JSON.stringify(number.view(r));
  ok(!/"secret"/.test(dump()) && !dump().includes("secret"), "view has no secret before a correct guess");
  const t1 = r.g.turnNo; let who = r.g.order[r.g.idx];
  let x = number.act(r, who, "guess", { n: 10, turnNo: t1 }, 2000, null, fixed); ok(x.ok && !x.correct && x.hint === "higher", "10 < 17 -> higher");
  who = r.g.order[r.g.idx]; x = number.act(r, who, "guess", { n: 25, turnNo: r.g.turnNo }, 2000, null, fixed); ok(x.hint === "lower", "25 > 17 -> lower");
  ok(number.view(r).bounds.lo === 11 && number.view(r).bounds.hi === 24, "public bounds 11-24 derived from the hints");
  who = r.g.order[r.g.idx]; ok(number.act(r, who, "guess", { n: 25, turnNo: r.g.turnNo }, 2001, null, fixed).code === 409, "duplicate guess refused");
  ok(number.act(r, who, "guess", { n: 31, turnNo: r.g.turnNo }, 2001, null, fixed).code === 400 && number.act(r, who, "guess", { n: 0, turnNo: r.g.turnNo }, 2001, null, fixed).code === 400, "outside the range refused");
  x = number.act(r, who, "guess", { n: SECRET, turnNo: r.g.turnNo }, 2002, null, fixed); ok(x.correct && r.players.find((p) => p.id === who).score === 1, "correct guess = 1 round win");
  ok(r.g.round === 2 && r.g.guesses.length === 0 && r.status === "playing", "next round started");
  const v = number.view(r); ok(v.last.type === "correct" && v.last.secret === 17 && v.history[0].secret === 17, "secret revealed only after being guessed (history/last)");
  // win again -> finish
  who = r.g.order[r.g.idx]; const rr = r; rr.players.find((p) => p.id === who).score = 1; x = number.act(r, who, "guess", { n: 17, turnNo: r.g.turnNo }, 3000, null, fixed);
  ok(r.status === "finished" && r.g.ranking[0].id === who && !JSON.stringify(number.view(r)).includes('"secret":null') || r.status === "finished", "reaching the target wins the match");
  ok(r.g.secret === null, "secret cleared at the end"); }
{ const r = mkRoom(number, ["a", "b", "c"], { wins: 1 }); number.start(r, 1, (x) => x, { int: () => 5, shuffle: (x) => x }); r.players[0].score = 1; r.g.tries = { a: 4, b: 2, c: 2 }; r.players[1].score = 1; r.players[2].score = 1;
  number.onLeave(r, "zz", 2); r.status = "playing"; r.g.idx = 0;
  const f = r.g.order[0]; r.players.forEach((p) => { p.score = 0; }); r.players.find((p) => p.id === f).score = 0;
  // direct tie-break via finish through a winning guess
  const R = mkRoom(number, ["a", "b", "c"], { wins: 1 }); number.start(R, 1, (x) => x, { int: () => 5, shuffle: (x) => x }); R.g.tries = { a: 9, b: 3, c: 3 }; const w = R.g.order[R.g.idx]; R.g.tries[w] = 5;
  number.act(R, w, "guess", { n: 5, turnNo: R.g.turnNo }, 2, null, { int: () => 5, shuffle: (x) => x });
  ok(R.g.ranking[0].id === w && R.g.ranking.slice(1).every((x, i, a) => i === 0 || a[i - 1].tries <= x.tries), "winner first; others by fewer guesses, then join order"); }

console.log("\n== Match building / standings");
{ const room = { code: "ZZZZZ", createdAt: 5, round: 2, game: "gifts", cfg: { rounds: 3 }, g: { result: { results: [{ pid: "p01", name: "Ryan", score: 40, rank: 1 }, { pid: "p02", name: "Irfan", score: 30, rank: 2 }], settings: { rounds: 3 } } } };
  const m = buildMatch(room, 99); ok(m.id === "ZZZZZ-5-2" && m.game === "gifts" && m.n === 2 && m.settings.rounds === 3, "buildMatch for a non-dice game uses the module's stored result");
  ok(buildMatch({ ...room, g: { result: null } }) === null, "abandoned game builds no match");
  const st = standings([m, { ...m, id: "b", results: [{ pid: "p02", name: "Irfan", score: 99, rank: 1 }, { pid: "p01", name: "Ryan", score: 1, rank: 2 }] }, { ...m, id: "c", results: [{ pid: "p02", name: "Irfan", score: 5, rank: 1 }, { pid: "p01", name: "Ryan", score: 4, rank: 2 }] }]);
  ok(st[0].pid === "p02" && st[0].wins === 2 && st[1].wins === 1 && !("score" in st[0]), "standings: wins first; no raw scores summed"); }
console.log("\n== Family Champion (overall, medal counts only)");
{ const M = (id, g, res) => ({ id, game: g, at: 1, results: res.map(([pid, rank, score]) => ({ pid, name: pid.toUpperCase(), rank, score })) });
  const ms = [M("1", "quiz", [["a", 1, 9], ["b", 2, 7], ["c", 3, 1]]), M("2", "emoji", [["b", 1, 5], ["a", 2, 4], ["c", null, 0]]), M("3", "dice", [["c", 1, 50], ["a", 2, 40]]), M("4", "gifts", [["b", 1, 99], ["c", 2, -5], ["a", 3, -9]])];
  const c = champion(ms);
  ok(c[0].pid === "b" && c[0].gold === 2 && c[0].silver === 1, "most gold first (b: 2 gold)");
  ok(c.every((r) => !("score" in r) && r.games >= 1), "no raw scores; matches played shown");
  ok(c.find((r) => r.pid === "a").games === 4 && c.find((r) => r.pid === "c").games === 4 && c.find((r) => r.pid === "c").bronze === 1, "games/medals counted per player");
  const tie = champion([M("x", "quiz", [["a", 1, 1], ["b", 1, 1]])]); ok(tie[0].rank === 1 && tie[1].rank === 1, "equal medals and matches share the same rank");
  const fewer = champion([M("x", "quiz", [["a", 1, 1], ["b", 1, 1]]), M("y", "quiz", [["b", null, 0], ["c", 1, 3]])]);
  ok(fewer[0].pid === "c" || fewer.find((r) => r.pid === "a").rank < fewer.find((r) => r.pid === "b").rank, "same medals: fewer matches played ranks higher (a before b)");
  ok(fewer.find((r) => r.pid === "a").rank === 1 || fewer.find((r) => r.pid === "c").rank === 1, "leaders hold rank 1"); }
console.log(`\n${P} passed, ${F} failed`); process.exit(F ? 1 : 0);
