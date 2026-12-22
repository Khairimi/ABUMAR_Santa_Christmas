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
async function lobby(game, n, cfg) {
  const h = await mk(game, ID(1)); const code = h.j.code; const ps = [{ pid: ID(1), token: h.j.token }];
  if (n > 10) await act(code, ps[0].token, { action: "config", cfg: { maxPlayers: 23 } });
  for (let i = 2; i <= n; i++) { const r = await jn(code, ID(i)); ps.push({ pid: ID(i), token: r.j.token }); }
  if (cfg) { const c = await act(code, ps[0].token, { action: "config", cfg }); if (c.status !== 200) throw new Error("config " + c.text); }
  return { code, ps };
}
const view = async (L, i = 0) => (await get(L.code, L.ps[i].token)).j.room;
const answerAll = (L, q, pick) => Promise.all(L.ps.map((p, i) => act(L.code, p.token, { action: "answer", q, choice: typeof pick === "function" ? pick(i) : pick })));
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
  const bad = g === "quiz" ? [{ questions: 2 }, { questions: 21 }, { answerSec: 4 }, { source: "x" }, { format: "all" }, { maxPlayers: 24 }, { maxPlayers: 1 }] : [{ rounds: 2 }, { rounds: 21 }, { answerSec: 61 }, { difficulty: "x" }, { format: 5 }, { maxPlayers: 24 }];
  for (const cfg of bad) ok((await act(code, h.j.token, { action: "config", cfg })).status === 400, `${g}: config rejected ${JSON.stringify(cfg)}`);
  ok((await act(code, h.j.token, { action: "answer", q: 0, choice: 0 })).status === 409, `${g}: cannot answer before the match starts`);
}

console.log("== quiz: host questions (validation, host-only, hidden from players)");
{
  const L = await lobby("quiz", 3); const H = L.ps[0].token, X = L.ps[1].token;
  const good = { q: "Apakah warna langit pada siang hari?", opts: ["Biru", "Merah", "Hijau", "Hitam"], ans: 0 };
  ok((await act(L.code, X, { action: "custom", list: [good] })).status === 403, "players cannot set family questions");
  for (const [l, m] of [[[{ ...good, opts: ["a", "a", "b", "c"] }], "duplicate options"], [[{ ...good, ans: 4 }], "answer index 4"], [[{ ...good, q: "x" }], "question too short"], [[{ ...good, opts: ["a", "b", "c"] }], "3 options"], [[{ ...good, opts: ["a", "b", "c", "x".repeat(61)] }], "option too long"], ["str", "not a list"], [Array(31).fill(good), "31 questions"]]) ok((await act(L.code, H, { action: "custom", list: l })).status === 400, "rejected: " + m);
  ok((await act(L.code, H, { action: "config", cfg: { source: "custom" } })).status === 200 && (await act(L.code, H, { action: "start" })).status === 409, "custom-only source cannot start without 3 host questions");
  const list = [good, { q: "Berapa 2 campur 2?", opts: ["3", "4", "5", "6"], ans: 1 }, { q: "Berapa hari seminggu?", opts: ["5", "6", "7", "8"], ans: "2" }];
  ok((await act(L.code, H, { action: "custom", list })).status === 200, "host saves 3 questions");
  const hv = await view(L, 0), pv = await view(L, 1);
  ok(hv.custom && hv.custom.length === 3 && hv.custom[0].ans === 0, "host sees own questions with answers in the lobby");
  ok(pv.customCount === 3 && pv.custom === undefined && !JSON.stringify(pv).includes("Biru"), "players only see the count, never the questions or answers");
  ok((await act(L.code, H, { action: "config", cfg: { questions: 3, answerSec: 30 } })).status === 200 && (await act(L.code, H, { action: "start" })).status === 200, "match starts with host questions");
  const v = await view(L, 1); ok(v.total === 3 && v.q.opts.length === 4, "3 questions, 4 options each");
  ok((await act(L.code, H, { action: "custom", list: [] })).status === 409, "questions cannot change once the match started");
  const vt = JSON.stringify(v); ok(!/"correct"|"ans"|"picks"/.test(vt) && v.reveal === null, "open question: no correct answer / picks in the public view");
}

console.log("== quiz: answers, confidentiality, scoring, shared ranks");
{
  const L = await lobby("quiz", 3, { questions: 3, answerSec: 30, format: "full" }); const [A, B, C] = L.ps;
  ok((await act(L.code, A.token, { action: "start" })).status === 200, "started");
  let v = await view(L, 0); ok(v.phase === "answer" && v.qNo === 1 && v.total === 3 && v.turn.deadline > v.now, "question 1 open with a server deadline");
  ok((await act(L.code, A.token, { action: "answer", q: 0, choice: 4 })).status === 400 && (await act(L.code, A.token, { action: "answer", q: 0, choice: -1 })).status === 400 && (await act(L.code, A.token, { action: "answer", q: 0, choice: "x" })).status === 400, "invalid choices refused (turn not used)");
  ok((await act(L.code, A.token, { action: "answer", q: 5, choice: 0 })).status === 409, "wrong question number refused");
  const a1 = await act(L.code, A.token, { action: "answer", q: 0, choice: 0 }); ok(a1.status === 200 && !("correct" in (a1.j.value || {})) && !/"correct"/.test(a1.text), "answer accepted; response does not reveal correctness");
  ok((await act(L.code, A.token, { action: "answer", q: 0, choice: 1 })).status === 409, "second answer by the same player refused");
  v = await view(L, 1); ok(v.answered.length === 1 && v.answered[0] === ID(1) && v.mine === null && v.phase === "answer", "others see only WHO has answered, not what");
  v = await view(L, 0); ok(v.mine === 0, "reconnect: my own locked answer comes back from the server");
  await act(L.code, B.token, { action: "answer", q: 0, choice: 1 });
  v = await view(L, 2); ok(v.phase === "answer" && !/"correct"/.test(JSON.stringify(v)), "still hidden while one player has not answered");
  await act(L.code, C.token, { action: "answer", q: 0, choice: 2 });
  v = await view(L, 0); ok(v.phase === "reveal" && v.reveal && v.reveal.q === 0, "all answered -> question closes at once and the answer is revealed");
  const r = v.reveal; const exp = (p) => (p === r.correct ? 1 : 0);
  ok(r.gains[ID(1)] === exp(0) && r.gains[ID(2)] === exp(1) && r.gains[ID(3)] === exp(2) && r.picks[ID(1)] === 0 && r.picks[ID(2)] === 1, "gains match the revealed correct option");
  ok(v.players.find((p) => p.id === ID(1)).score === exp(0) && v.players.find((p) => p.id === ID(3)).score === exp(2), "scores updated");
  ok((await act(L.code, A.token, { action: "answer", q: 0, choice: 0 })).status === 409, "late answer after the question closed refused");
  await sleep(4800); v = await view(L, 0); ok(v.qNo === 2 && v.phase === "answer" && v.reveal === null, "next question opens after the reveal");
  // finish: A always 0, B always 1, C never answers (times out is slow; answer 2 instead)
  for (let q = 1; q < 3; q++) { await answerAll(L, q, (i) => i); if (q < 2) await sleep(4800); }
  v = await view(L, 0); await sleep(4800); v = await view(L, 0);
  ok(v.status === "finished" && v.ranking.length === 3, "match finished with a full ranking");
  const tot = v.ranking.reduce((s, x) => s + x.score, 0); ok(tot >= 0 && v.ranking.every((x, i, a) => i === 0 || a[i - 1].score >= x.score), "ranking sorted by correct answers");
  for (let i = 1; i < v.ranking.length; i++) if (v.ranking[i].score === v.ranking[i - 1].score) ok(v.ranking[i].rank === v.ranking[i - 1].rank, "equal scores share a rank");
  ok(v.ranking[0].rank === 1 && !/"ans"|secret/.test(JSON.stringify(v)), "rank 1 first; no answer keys in the final view");
  await sleep(500); const b = await board("quiz"); ok(b.total === 1 && b.top.length === 3 && b.recent.length === 1 && b.recent[0].game === "quiz", "match recorded exactly once");
  for (let i = 0; i < 3; i++) await get(L.code, L.ps[i].token); await sleep(300); ok((await board("quiz")).total === 1, "extra polls do not record it again");
  const again = await act(L.code, A.token, { action: "again" }); ok(again.status === 200 && again.j.room.status === "lobby" && again.j.room.round === 2, "Play Again returns to the lobby with a new match number");
  ok((await act(L.code, B.token, { action: "again" })).status === 403 && (await act(L.code, A.token, { action: "again" })).status === 409, "Play Again is host-only and refused outside a finished match");
}

console.log("== emoji: difficulty, timeout, one attempt, language-neutral view");
{
  const L = await lobby("emoji", 2, { difficulty: "easy", rounds: 3, answerSec: 5, format: "first" }); const [A, B] = L.ps;
  await act(L.code, A.token, { action: "start" });
  let v = await view(L, 0); ok(v.q.emoji && v.q.opts.length === 4 && v.q.opts.every((o) => o.ms && o.en), "emoji question with 4 BM/English options");
  const a = await act(L.code, A.token, { action: "answer", q: 0, choice: 1 }); ok(a.status === 200 && (await act(L.code, A.token, { action: "answer", q: 0, choice: 2 })).status === 409, "one attempt per round");
  await sleep(5600); v = await view(L, 1); ok(v.phase === "reveal" && v.reveal.picks[ID(2)] === null && v.reveal.picks[ID(1)] === 1, "deadline closes the round; B (no answer) gets no pick and no point");
  ok(v.reveal.gains[ID(2)] === 0, "unanswered = 0 points");
  await sleep(4700); await answerAll(L, 1, 0); await sleep(4700); await answerAll(L, 2, 0); await sleep(4700); v = await view(L, 0);
  ok(v.status === "finished", "finished after the configured rounds");
  const first = v.ranking.filter((x) => x.rank === 1); ok(first.length >= 1, "winner(s) hold rank 1 (ties share it)");
  await sleep(400); const m = (await board("emoji")).recent[0]; ok(m && m.settings.rounds === 3 && m.results.filter((r) => r.rank).every((r) => r.rank === 1), "format 'first': only rank-1 players get a recorded placement");
}

console.log("== abandoned matches are not recorded");
{
  const L = await lobby("emoji", 2, { rounds: 5, answerSec: 5 }); await act(L.code, L.ps[0].token, { action: "start" });
  await sleep(31000); const v = await view(L, 0);
  ok(v.status === "finished" && v.aborted === true, "3 questions with no answers at all -> match abandoned");
  await sleep(300); ok((await board("emoji")).total === 1, "abandoned match not recorded (still only the earlier match)");
  const L2 = await lobby("quiz", 2, { questions: 3, answerSec: 30 }); await act(L2.code, L2.ps[0].token, { action: "start" });
  await act(L2.code, L2.ps[1].token, { action: "leave" }); const v2 = await view(L2, 0);
  ok(v2.status === "finished" && v2.aborted, "one player left -> abandoned"); ok((await board("quiz")).total === 1, "not recorded");
}

console.log("== 23 simultaneous players + concurrent duplicates");
{
  const L = await lobby("quiz", 23, { questions: 3, answerSec: 30, format: "top3" });
  ok((await act(L.code, L.ps[0].token, { action: "start" })).status === 200, "23 players start");
  let rs = await answerAll(L, 0, (i) => i % 4); ok(rs.every((r) => r.status === 200), "23 simultaneous answers all accepted exactly once");
  let v = await view(L, 5); ok(v.phase === "reveal" && Object.keys(v.reveal.picks).length === 23, "round closed once, all 23 picks recorded");
  const sc = v.players.reduce((s, p) => s + p.score, 0); ok(sc === Object.values(v.reveal.gains).reduce((a, b) => a + b, 0) && sc <= 23, "score total equals the points gained in the revealed round");
  await sleep(4800);
  const dup = await Promise.all([1, 2, 3, 4, 5].map(() => act(L.code, L.ps[0].token, { action: "answer", q: 1, choice: 0 })));
  ok(dup.filter((r) => r.status === 200).length === 1 && dup.filter((r) => r.status === 409).length === 4, "5 simultaneous duplicate answers from one player: exactly one accepted");
  await answerAll(L, 1, 1); await sleep(4800); await answerAll(L, 2, 2); await sleep(4800); v = await view(L, 0);
  ok(v.status === "finished" && v.ranking.length === 23, "23-player match completes");
  await sleep(500); const polls = await Promise.all(L.ps.slice(0, 8).map((p) => get(L.code, p.token))); void polls;
  const b = await board("quiz"); ok(b.total === 2, "recorded once despite concurrent polls (2 completed quiz matches so far)");
  const m = b.recent.find((x) => x.n === 23); ok(m && m.results.filter((r) => r.rank).every((r) => r.rank <= 3) && m.results.length === 23, "format 'top3': placements only up to 3rd, all 23 players counted as played");
}

console.log("== multiple rooms are independent; Secret Santa data untouched");
{
  const A = await lobby("quiz", 2, { questions: 3, answerSec: 30 }), B = await lobby("emoji", 2, { rounds: 3, answerSec: 30 });
  await act(A.code, A.ps[0].token, { action: "start" }); await act(B.code, B.ps[0].token, { action: "start" });
  await answerAll(A, 0, 0); const va = await view(A, 0), vb = await view(B, 0);
  ok(va.phase === "reveal" && vb.phase === "answer" && vb.answered.length === 0, "answers in one room do not affect another");
  ok((await get(A.code, B.ps[0].token)).status === 403, "a token from another room is refused");
}
ok((await call("/api/scores?game=quiz")).j.top.every((r) => r.pid && r.games >= 1), "standings built from recorded matches (no raw-score sums)");
const ch = (await call("/api/scores?game=champion")).j;
ok(ch.shared && ch.top.length >= 3 && ch.top.every((r) => "gold" in r && "silver" in r && "bronze" in r && r.games >= 1 && !("score" in r)) && ch.top.every((r, i, a) => i === 0 || a[i - 1].gold >= r.gold), "Family Champion API: medal counts and matches played, sorted by gold, no raw scores");
ok((await santa()) === before, "Secret Santa state, roster and unlock time unchanged");
const cl = await call("/api/admin/action", { method: "POST", cookie, body: { action: "dice-clear", game: "emoji", confirm: "KOSONGKAN" } });
ok(cl.status === 200 && (await board("emoji")).total === 0 && (await board("quiz")).total === 2, "admin clears only the emoji board; quiz records stay");
console.log(`\n${P} passed, ${F} failed`); process.exit(F ? 1 : 0);
