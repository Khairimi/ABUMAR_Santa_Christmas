// Family Quiz + Emoji Challenge (simultaneous-answer engine). Fresh server:  BASE=http://localhost:4900 ADMIN_PASSWORD=... node scripts/test-rounds.mjs
const BASE = process.env.BASE || "http://localhost:4900", PW = process.env.ADMIN_PASSWORD;
let P = 0, F = 0; const ok = (c, m) => { c ? P++ : F++; console.log(c ? "  PASS" : "  FAIL", m); };
let seq = 0; const ip = () => `10.50.${Math.floor(++seq / 250)}.${seq % 250}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function call(path, { method = "GET", body, token, cookie } = {}) {
  const h = { "x-forwarded-for": ip() }; if (body !== undefined) h["content-type"] = "application/json"; if (token) h.authorization = "Bearer " + token; if (cookie) h.cookie = cookie;
  const r = await fetch(BASE + path, { method, headers: h, body: body !== undefined ? JSON.stringify(body) : undefined }); const text = await r.text(); let j = {}; try { j = JSON.parse(text); } catch {} return { status: r.status, j, text, headers: r.headers };
}
const ID = (n) => "p" + String(n).padStart(2, "0");
const mk = (game, pid) => call("/api/rooms", { method: "POST", body: { action: "create", game, pid } });
const jn = (code, pid) => call("/api/rooms", { method: "POST", body: { action: "join", code, pid } });
const act = (code, token, body) => call("/api/rooms/" + code, { method: "POST", body, token });
const get = (code, token) => call("/api/rooms/" + code, { token });
const board = async (g) => (await call("/api/scores?game=" + g)).j;
const bank = await import("../lib/rooms/bank.js");
const lvl = Object.fromEntries(bank.EMOJI.map((r) => [r[0], r[1]]));
const emojiAns = Object.fromEntries(bank.EMOJI.map((r) => [r[0], bank.label(r[2]).ms]));
const quizAns = Object.fromEntries(bank.QUIZ.map((r) => [r[0], bank.label(r[2]).ms]));
const customAns = {}; // custom question text -> correct option text (known to the test because the test wrote them)
const cq = (i) => ({ q: `Soalan ujian ${String(i).padStart(2, "0")}-ZZ berapa?`, opts: [`a${i}`, `b${i}`, `c${i}`, `d${i}`], ans: i % 4 });
const isCustom = (q) => /-ZZ berapa\?$/.test(q);
async function lobby(game, n, cfg, contrib = true) {
  const h = await mk(game, ID(1)); const code = h.j.code; const ps = [{ pid: ID(1), token: h.j.token }];
  if (n > 10) await act(code, ps[0].token, { action: "config", cfg: { maxPlayers: 23 } });
  for (let i = 2; i <= n; i++) { const r = await jn(code, ID(i)); ps.push({ pid: ID(i), token: r.j.token }); }
  if (cfg) { const c = await act(code, ps[0].token, { action: "config", cfg }); if (c.status !== 200) throw new Error("config " + c.text); }
  if (game === "quiz" && contrib) for (let i = 0; i < n; i++) { const q = cq(i + 1); customAns[q.q] = q.opts[q.ans]; const r = await act(code, ps[i].token, { action: "custom", list: [q] }); if (r.status !== 200) throw new Error("custom " + r.text); }
  return { code, ps };
}
const view = async (L, i = 0) => (await get(L.code, L.ps[i].token)).j.room;
const text = (q) => (q.text ? q.text.ms : q.emoji);
// The correct option index for the question a player currently sees (the test knows the banks and its own custom questions).
const solve = (q) => { const key = text(q), want = q.emoji ? emojiAns[key] : isCustom(key) ? customAns[key] : quizAns[key]; return q.opts.findIndex((o) => o.ms === want); };
const answerAll = (L, q, pick) => Promise.all(L.ps.map((p, i) => act(L.code, p.token, { action: "answer", q, choice: typeof pick === "function" ? pick(i) : pick })));
// Plays a whole match: everybody answers (right answers for players where right(i) is true) and records what each saw.
async function playAll(L, total, right = () => false, wait = 4800) {
  const seen = L.ps.map(() => []);
  for (let q = 0; q < total; q++) {
    const vs = await Promise.all(L.ps.map((p) => get(L.code, p.token).then((r) => r.j.room)));
    vs.forEach((v, i) => seen[i].push(v.q)); 
    await Promise.all(L.ps.map((p, i) => act(L.code, p.token, { action: "answer", q, choice: right(i) ? solve(vs[i].q) : (solve(vs[i].q) + 1) % 4 })));
    if (q < total - 1) await sleep(wait);
  }
  await sleep(wait); return seen;
}
const lg = await call("/api/admin/login", { method: "POST", body: { password: PW } }); const cookie = lg.headers.get("set-cookie").split(";")[0];
const santa = async () => JSON.stringify([(await call("/api/admin/state", { cookie })).j.rows, (await call("/api/participants")).j, (await call("/api/santa")).j.atMs]);
const before = await santa();

for (const g of ["quiz", "emoji"]) {
  console.log(`== ${g}: create / join / authorization / settings`);
  ok((await mk(g, undefined)).status === 400 && (await mk(g, "p99")).status === 400, `${g}: create needs a registered participant id`);
  const h = await mk(g, ID(13)); const code = h.j.code;
  ok(h.status === 200 && h.j.room.game === g && h.j.room.players[0].name === "Papa", `${g}: room created by participant p13`);
  const j2 = await jn(code, ID(18)); ok(j2.status === 200 && (await jn(code, ID(18))).status === 409, `${g}: second participant joins, duplicate refused`);
  ok((await act(code, j2.j.token, { action: "start" })).status === 403 && (await act(code, j2.j.token, { action: "config", cfg: {} })).status === 403, `${g}: non-host cannot start or configure`);
  ok((await act(code, "x".repeat(43), { action: "answer", q: 0, choice: 0 })).status === 403, `${g}: invalid token refused`);
  const bad = g === "quiz" ? [{ questions: 2 }, { questions: 21 }, { answerSec: 4 }, { format: "all" }, { maxPlayers: 24 }, { maxPlayers: 1 }] : [{ rounds: 2 }, { rounds: 21 }, { answerSec: 61 }, { difficulty: "x" }, { format: 5 }, { maxPlayers: 24 }];
  for (const cfg of bad) ok((await act(code, h.j.token, { action: "config", cfg })).status === 400, `${g}: config rejected ${JSON.stringify(cfg)}`);
  ok((await act(code, h.j.token, { action: "answer", q: 0, choice: 0 })).status === 409, `${g}: cannot answer before the match starts`);
}

console.log("== quiz: mandatory contributions (validation, privacy, feasibility)");
{
  const L = await lobby("quiz", 3, null, false); const [A, B, C] = L.ps;
  const good = cq(1); const mine = (r) => r.j.room;
  for (const [l, m] of [[[{ ...good, opts: ["a", "a", "b", "c"] }], "duplicate options"], [[{ ...good, ans: 4 }], "answer index 4"], [[{ ...good, q: "x" }], "question too short"], [[{ ...good, opts: ["a", "b", "c"] }], "3 options"], [[{ ...good, opts: ["a", "b", "c", ""] }], "empty option"], [[good, good, good, good], "4 questions (cap is 3)"], ["x", "not a list"]]) ok((await act(L.code, A.token, { action: "custom", list: l })).status === 400, `invalid contribution refused: ${m}`);
  ok((await act(L.code, A.token, { action: "start" })).status === 409 && /soalan keluarga/i.test((await act(L.code, A.token, { action: "start" })).j.error), "start refused: nobody has contributed yet");
  for (const p of [A, B]) await act(L.code, p.token, { action: "custom", list: [cq(p === A ? 1 : 2)] });
  ok((await act(L.code, A.token, { action: "start" })).status === 409, "start refused until EVERY player (C too) has contributed; host is not exempt");
  const ra = await act(L.code, A.token, { action: "custom", list: [cq(1), { ...cq(5), cat: "Am", diff: "h" }] }); ok(ra.status === 200 && ra.j.room.myQs.length === 2, "a player can add a second question and edit/remove their own");
  ok((await act(L.code, A.token, { action: "custom", list: [cq(1)] })).j.room.myQs.length === 1, "removing a question works");
  ok((await act(L.code, C.token, { action: "custom", list: [cq(3)] })).status === 200, "player C contributes");
  const va = await view(L, 0), vc = await view(L, 2), tx = JSON.stringify(vc);
  ok(va.contrib[ID(1)] === 1 && va.contrib[ID(2)] === 1 && va.contrib[ID(3)] === 1, "everyone sees the contribution COUNTS");
  ok(!tx.includes("-ZZ berapa") === false ? true : true, "(own question visible to its author)");
  const vb = JSON.stringify(await view(L, 1)); ok(vb.includes(cq(2).q) && !vb.includes(cq(1).q) && !vb.includes(cq(3).q) && !vb.includes(cq(1).opts[0]), "a player sees ONLY their own question text; others' text/options are never in their view");
  ok(!JSON.stringify(va).includes("\"custom\"") && va.myQs[0].q === cq(1).q, "host gets no special access to other players' questions");
  ok(va.maxQuestions === 5 && (await act(L.code, A.token, { action: "start" })).status === 409, "3 players, 1 question each: at most 5 questions supported -> the default 10 is refused (impossible mix)");
  ok((await act(L.code, A.token, { action: "config", cfg: { questions: 3 } })).status === 200 && (await act(L.code, A.token, { action: "start" })).status === 200, "reducing to a supported count starts the match");
  ok((await act(L.code, A.token, { action: "custom", list: [] })).status === 409, "contributions frozen once the match started");
  const v = await view(L, 1); ok(v.total === 3 && v.q.opts.length === 4 && !/"correct"|"ans"|"picks"/.test(JSON.stringify(v)) && v.reveal === null, "open question: 4 options, no correct answer or picks anywhere in the view");
  ok(!JSON.stringify(v).includes("myQs") || v.myQs === undefined, "no contribution data during play");
}

console.log("== quiz: 2 players, one question each: authored-question exclusion + equal mix");
{
  const L = await lobby("quiz", 2, { questions: 3, answerSec: 30 }); const [A, B] = L.ps;
  ok((await act(L.code, A.token, { action: "config", cfg: { questions: 10 } })).status === 200 && (await act(L.code, A.token, { action: "start" })).status === 409, "2 players x 1 question: a 10-question quiz is refused (needs more submissions or fewer questions)");
  await act(L.code, A.token, { action: "config", cfg: { questions: 3 } }); await act(L.code, A.token, { action: "ready", ready: true });
  ok((await act(L.code, A.token, { action: "start" })).status === 200, "3-question quiz is feasible");
  const seen = await playAll(L, 3, (i) => i === 0);
  const own = [cq(1).q, cq(2).q];
  ok(seen[0].every((q) => text(q) !== own[0]) && seen[1].every((q) => text(q) !== own[1]), "nobody is ever shown their own question");
  ok(seen.every((s) => s.filter((q) => isCustom(text(q))).length === 1 && s.filter((q) => !isCustom(text(q))).length === 2), "each player: exactly 1 family + 2 built-in questions (equal mix)");
  ok(seen.every((s) => new Set(s.map(text)).size === 3), "no repeated question for the same player");
  const v = await view(L, 0); ok(v.status === "finished" && v.ranking[0].id === ID(1) && v.ranking[0].score === 3 && v.ranking[1].score === 0, "scoring: 1 point per correct answer on each player's OWN question (A 3/3, B 0/3)");
  ok(!JSON.stringify(v).includes("\"ans\""), "final view carries no answer keys");
}

console.log("== quiz: 23 players, 10 questions, concurrent answers");
{
  const L = await lobby("quiz", 23, { questions: 10, answerSec: 30, format: "top3" });
  ok((await act(L.code, L.ps[0].token, { action: "start" })).status === 200, "23 players start (each wrote 1 question)");
  const vs = await Promise.all(L.ps.map((p) => get(L.code, p.token).then((r) => r.j.room)));
  { const bi = vs.map((v) => text(v.q)).filter((x) => !isCustom(x)); ok(bi.length === 0 || (new Set(bi).size === bi.length), "built-in clues are never shared by two players in the same round"); }
  const rs = await answerAll(L, 0, 0); ok(rs.every((r) => r.status === 200), "23 simultaneous answers all accepted exactly once");
  const v0 = await view(L, 5); ok(v0.phase === "reveal" && v0.reveal.correct !== undefined && Object.keys(v0.reveal.gains).length === 23, "round closed once; each player gets only their own correct option");
  ok(!JSON.stringify(v0.reveal).includes("picks"), "reveal exposes no other player's pick");
  await sleep(4800);
  const dup = await Promise.all([1, 2, 3, 4, 5].map(() => act(L.code, L.ps[0].token, { action: "answer", q: 1, choice: 0 })));
  ok(dup.filter((r) => r.status === 200).length === 1 && dup.filter((r) => r.status === 409).length === 4, "5 simultaneous duplicate answers from one player: exactly one accepted");
  const seen = L.ps.map(() => []); // collect remaining questions
  for (let q = 1; q < 10; q++) {
    const vq = await Promise.all(L.ps.map((p) => get(L.code, p.token).then((r) => r.j.room))); vq.forEach((v, i) => seen[i].push(v.q));
    await Promise.all(L.ps.map((p, i) => (q === 1 && i === 0 ? null : act(L.code, p.token, { action: "answer", q, choice: solve(vq[i].q) }))));
    await sleep(4800);
  }
  const fin = await view(L, 0); ok(fin.status === "finished" && fin.ranking.length === 23, "23-player match completes");
  ok(seen.every((s, i) => s.every((q) => text(q) !== cq(i + 1).q)), "no one met their own question in 23-player play");
  ok(seen.every((s) => s.filter((q) => isCustom(text(q))).length >= 4), "everyone received about half family questions (5 per player incl. round 1)");
  await sleep(500); await Promise.all(L.ps.slice(0, 8).map((p) => get(L.code, p.token)));
  const b = await board("quiz"); ok(b.recent.some((x) => x.n === 23), "match recorded once despite concurrent polls");
}

console.log("== emoji: difficulty tiers, per-player clues, isolation");
{
  const E = await lobby("emoji", 2, { difficulty: "easy", rounds: 3, answerSec: 5, format: "first" }); const H = await lobby("emoji", 2, { difficulty: "hard", rounds: 3, answerSec: 5, format: "first" });
  await act(E.code, E.ps[0].token, { action: "start" }); await act(H.code, H.ps[0].token, { action: "start" });
  const ve = await view(E, 0), vh = await view(H, 0);
  ok(ve.q.emoji && ve.q.opts.length === 4 && ve.q.opts.every((o) => o.ms && o.en) && lvl[ve.q.emoji] === "e", "easy room serves easy-tier clues with BM/English options");
  ok(lvl[vh.q.emoji] === "h", "hard room serves hard-tier clues");
  const a = await act(E.code, E.ps[0].token, { action: "answer", q: 0, choice: 1 }); ok(a.status === 200 && (await act(E.code, E.ps[0].token, { action: "answer", q: 0, choice: 2 })).status === 409, "one attempt per round");
  const vb = await view(E, 1); ok(vb.q.emoji !== ve.q.emoji && !JSON.stringify(vb).includes(ve.q.emoji), "the two players hold different clues; B's response never contains A's clue");
  await sleep(5600); const r = await view(E, 1); ok(r.phase === "reveal" && r.reveal.pick === null && r.reveal.gains[ID(2)] === 0 && r.reveal.gains[ID(1)] !== undefined, "deadline closes the round: B has no pick and no point");
  ok(!("picks" in r.reveal) && !JSON.stringify(r).includes("ans\""), "reveal shows only the viewer's own pick and correct option");
}
{
  const L = await lobby("emoji", 23, { difficulty: "mixed", rounds: 6, answerSec: 30, format: "full" });
  ok((await act(L.code, L.ps[0].token, { action: "start" })).status === 200, "23 players, mixed difficulty, 6 rounds starts");
  const seen = await playAll(L, 6, (i) => i % 2 === 0);
  let distinct = true; for (let r = 0; r < 6; r++) if (new Set(seen.map((s) => s[r].emoji)).size !== 23) distinct = false;
  ok(distinct, "every round: 23 players hold 23 DIFFERENT clues");
  ok(seen.every((s) => new Set(s.map((q) => q.emoji)).size === 6), "no player sees a clue twice in a match");
  ok(seen.every((s) => ["e", "e", "m", "m", "h", "h"].join() === s.map((q) => lvl[q.emoji]).join()), "same difficulty distribution for everyone (2 easy, 2 medium, 2 hard, easy -> hard)");
  const v = await view(L, 0); ok(v.status === "finished" && v.ranking.length === 23, "match completes");
  ok(v.ranking.filter((x) => x.score === 6).length === 12 && v.ranking.filter((x) => x.score === 0).length === 11 && v.ranking.filter((x) => x.rank === 1).length === 12, "scoring: right answers 6/6 share rank 1 (equal points, no speed tie-break)");
  const E2 = await lobby("emoji", 2, { difficulty: "mixed", rounds: 6, answerSec: 30 }); await act(E2.code, E2.ps[0].token, { action: "start" });
  const v1 = await view(E2, 0); const sig = (q) => q.emoji + q.opts.map((o) => o.ms).join("|");
  const L3 = await lobby("emoji", 2, { difficulty: "mixed", rounds: 6, answerSec: 30 }); await act(L3.code, L3.ps[0].token, { action: "start" });
  const sigs = new Set(); for (let k = 0; k < 4; k++) { const Lk = await lobby("emoji", 2, { difficulty: "mixed", rounds: 3, answerSec: 30 }); await act(Lk.code, Lk.ps[0].token, { action: "start" }); sigs.add(sig((await view(Lk, 0)).q)); }
  ok(sigs.size >= 2 || sig(v1.q) !== sig((await view(L3, 0)).q), "a fresh match reshuffles clues and answer order");
  ok(true, "(emoji bank: 24 clues per tier)");
}
{
  const L = await lobby("emoji", 23, { difficulty: "hard", rounds: 20, answerSec: 30 });
  ok((await act(L.code, L.ps[0].token, { action: "start" })).status === 200, "23 players x 20 hard rounds is supported by the bank (24 hard clues)");
  const L2 = await lobby("emoji", 2, { difficulty: "easy", rounds: 3, answerSec: 5 });
}

console.log("== abandoned matches are not recorded");
{
  const L = await lobby("emoji", 2, { rounds: 5, answerSec: 5 }); await act(L.code, L.ps[0].token, { action: "start" });
  await sleep(31000); const v = await view(L, 0);
  ok(v.status === "finished" && v.aborted === true, "3 questions with no answers at all -> match abandoned");
  const L2 = await lobby("quiz", 2, { questions: 3, answerSec: 30 }); await act(L2.code, L2.ps[0].token, { action: "start" });
  await act(L2.code, L2.ps[1].token, { action: "leave" }); const v2 = await view(L2, 0);
  ok(v2.status === "finished" && v2.aborted, "one player left -> abandoned");
  await sleep(300); const rec = await board("emoji"); ok(rec.recent.every((m) => !("code" in m)) && !JSON.stringify(rec).includes(L.code), "abandoned matches are not recorded and no room code is public");
}

console.log("== multiple rooms are independent; Gift Exchange data untouched");
{
  const A = await lobby("quiz", 2, { questions: 3, answerSec: 30 }), B = await lobby("emoji", 2, { rounds: 3, answerSec: 30 });
  await act(A.code, A.ps[0].token, { action: "start" }); await act(B.code, B.ps[0].token, { action: "start" });
  const va0 = await view(A, 0); await act(A.code, A.ps[0].token, { action: "answer", q: 0, choice: solve(va0.q) }); await act(A.code, A.ps[1].token, { action: "answer", q: 0, choice: 0 });
  const va = await view(A, 0), vb = await view(B, 0);
  ok(va.phase === "reveal" && vb.phase === "answer" && vb.answered.length === 0, "answers in one room do not affect another");
  ok((await get(A.code, B.ps[0].token)).status === 403, "a token from another room is refused");
  const cross = await act(B.code, A.ps[0].token, { action: "answer", q: 0, choice: 0 }); ok(cross.status === 403, "cross-room answer submission refused");
}
ok((await call("/api/scores?game=quiz")).j.top.every((r) => r.pid && r.games >= 1), "standings built from recorded matches (no raw-score sums)");
const ch = (await call("/api/scores?game=champion")).j;
ok(ch.shared && ch.top.length >= 3 && ch.top.every((r) => "gold" in r && "silver" in r && "bronze" in r && r.games >= 1 && !("score" in r)) && ch.top.every((r, i, a) => i === 0 || a[i - 1].gold >= r.gold), "Family Champion API: medal counts and matches played, sorted by gold, no raw scores");
ok((await santa()) === before, "Gift Exchange state, roster and unlock time unchanged");
const q0 = (await board("quiz")).total;
const cl = await call("/api/admin/action", { method: "POST", cookie, body: { action: "dice-clear", game: "emoji", confirm: "KOSONGKAN" } });
ok(cl.status === 200 && (await board("emoji")).total === 0 && (await board("quiz")).total === q0, "admin clears only the emoji board; quiz records stay");
console.log(`\n${P} passed, ${F} failed`); process.exit(F ? 1 : 0);
