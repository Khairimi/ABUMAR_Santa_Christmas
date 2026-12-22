// End-to-end API tests against a running server (local dev store).
//   SESSION_SECRET=... ADMIN_PASSWORD=... npx next dev -p 3100
//   BASE=http://localhost:3100 SESSION_SECRET=... ADMIN_PASSWORD=... node scripts/test.mjs
import { createHmac, createHash } from "node:crypto";
import { readFileSync } from "node:fs";

const BASE = process.env.BASE || "http://localhost:3100";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;
const SESSION_SECRET = process.env.SESSION_SECRET;
let pass = 0, failN = 0;
const ok = (c, m) => { if (c) { pass++; console.log("  PASS", m); } else { failN++; console.log("  FAIL", m); } };
let ipSeq = 0;
const newIp = () => `10.1.${Math.floor(++ipSeq / 250)}.${ipSeq % 250}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function call(path, { method = "GET", body, cookie, ip, origin, ctype, raw } = {}) {
  const headers = { "x-forwarded-for": ip || newIp() };
  if (body !== undefined) headers["content-type"] = ctype || "application/json";
  if (cookie) headers.cookie = cookie;
  if (origin) headers.origin = origin;
  const r = await fetch(BASE + path, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined, redirect: "manual" });
  if (raw) return { status: r.status, text: await r.text(), headers: r.headers };
  let j = {}; try { j = await r.json(); } catch {}
  return { status: r.status, j, setCookie: r.headers.get("set-cookie") };
}
const post = (path, body, o = {}) => call(path, { method: "POST", body, ...o });

console.log("\n== Public data ==");
const pub = await call("/api/participants");
const names = pub.j.participants.map((p) => p.name);
ok(pub.status === 200 && names.length === 23, "23 participants listed");
ok(new Set(names).size === 23, "23 unique names");
ok(!JSON.stringify(pub.j).match(/pin|recipient|assign/i), "public list leaks no PIN/assignment fields");
const ids = pub.j.participants.map((p) => p.id);
const health = await call("/api/health");
ok(health.status === 200 && health.j.ok && health.j.storage === "memory-dev-only", "health endpoint reports storage mode (dev memory store here)");
ok(!JSON.stringify(health.j).includes(ADMIN_PASSWORD) && !JSON.stringify(health.j).includes(SESSION_SECRET), "health endpoint never contains secrets");

console.log("\n== Admin access control ==");
for (const p of ["/api/admin/state", "/api/admin/integrity", "/api/admin/leaderboard", "/api/admin/export"]) {
  ok((await call(p)).status === 401, `${p} without login -> 401`);
}
ok((await post("/api/admin/action", { action: "draw", confirm: "UNDI" })).status === 401, "draw without login -> 401");
ok((await post("/api/admin/action", { action: "lb-clear", game: "catcher", confirm: "KOSONGKAN" })).status === 401, "leaderboard clear without login -> 401");
ok((await post("/api/admin/action", { action: "set-event", date: "2030-01-01", time: "10:00" })).status === 401, "set event date without login -> 401");
ok((await call("/api/admin/state", { cookie: "ss26_admin=abc.def" })).status === 401, "garbage cookie -> 401");
const forged = Buffer.from(JSON.stringify({ exp: Date.now() + 1e9 })).toString("base64url");
ok((await call("/api/admin/state", { cookie: `ss26_admin=${forged}.${"0".repeat(64)}` })).status === 401, "forged admin cookie -> 401");
{ // correctly SIGNED but already expired cookie: session expiry must be enforced by the server
  const key = createHmac("sha256", SESSION_SECRET).update("admin:" + createHash("sha256").update(ADMIN_PASSWORD).digest("hex")).digest("hex");
  const body = Buffer.from(JSON.stringify({ exp: Date.now() - 1000 })).toString("base64url");
  const sig = createHmac("sha256", key).update(body).digest("hex");
  const r = await call("/api/admin/state", { cookie: `ss26_admin=${body}.${sig}` });
  ok(r.status === 401 && r.j.sessionExpired === true, "validly-signed but EXPIRED admin cookie -> 401 sessionExpired");
}
const evilIp = "9.9.9.9";
const wrong = [];
for (let i = 0; i < 6; i++) wrong.push((await post("/api/admin/login", { password: "nope" + i }, { ip: evilIp })).status);
ok(wrong.slice(0, 5).every((s) => s === 401) && wrong[5] === 429, "admin password: 5 wrong -> 401, 6th -> 429 lockout " + wrong.join(","));
const login = await post("/api/admin/login", { password: ADMIN_PASSWORD }, { ip: "8.8.8.8" });
ok(login.status === 200 && /HttpOnly/.test(login.setCookie) && /SameSite=Strict/.test(login.setCookie), "correct admin password -> HttpOnly SameSite=Strict cookie");
const cookie = login.setCookie.split(";")[0];
const admin = (body) => post("/api/admin/action", body, { cookie });
const state = async () => (await call("/api/admin/state", { cookie })).j;

console.log("\n== CSRF / input validation ==");
ok((await post("/api/reveal", { id: ids[0], pin: "1234" }, { origin: "https://evil.example" })).status === 400, "cross-site origin rejected");
ok((await post("/api/reveal", { id: ids[0], pin: "1234" }, { ctype: "text/plain" })).status === 400, "non-JSON content type rejected");
ok((await post("/api/reveal", { id: "zzz", pin: "1234" })).status === 400, "unknown participant -> 400");
ok((await post("/api/reveal", { id: ids[0], pin: "12a4" })).status === 400, "non-digit PIN -> 400");
ok((await post("/api/reveal", { id: ids[0], pin: "123" })).status === 400, "3-digit PIN -> 400");
ok((await post("/api/scores", { game: "catcher", pid: "p22", score: 100, ms: 30000 }, { origin: "https://evil.example" })).status === 400, "scores: cross-site origin rejected");

console.log("\n== Christmas countdown date ==");
let ev = (await call("/api/event")).j;
ok(ev.at === null && Math.abs(ev.now - Date.now()) < 5000, "no date configured -> at:null (no invented countdown), server clock returned");
ok((await admin({ action: "set-event", date: "2026-02-31", time: "10:00" })).status === 400, "impossible date 2026-02-31 rejected");
ok((await admin({ action: "set-event", date: "2030-12-25", time: "25:00" })).status === 400, "invalid time rejected");
ok((await admin({ action: "set-event", date: "2030-12-25", time: "10:00" })).status === 200, "valid date saved");
ev = (await call("/api/event")).j;
ok(ev.at === "2030-12-25T10:00:00+08:00" && Date.parse(ev.at) === Date.UTC(2030, 11, 25, 2, 0, 0), "stored as Malaysia time (+08:00) = 02:00 UTC");
ok((await state()).event === ev.at, "admin state reports the same event date");
ok((await admin({ action: "clear-event" })).status === 200 && (await call("/api/event")).j.at === null, "event date can be cleared");

console.log("\n== Integrity panel before the draw ==");
let integ = (await call("/api/admin/integrity", { cookie })).j;
ok(integ.checks.length === 5 && integ.checks.every((c) => c.status === "NOT RUN"), "before the draw every check is NOT RUN (not a hardcoded PASS)");

console.log("\n== PIN generation and uniqueness ==");
const gen = await admin({ action: "pin", all: true });
let pins = gen.j.pins;
ok(ids.map((i) => pins[i]).every((p) => /^\d{4}$/.test(p)), "all 23 PINs are exactly 4 digits (leading zeroes kept)");
ok(new Set(ids.map((i) => pins[i])).size === 23, "all 23 PINs unique");
let st = await state();
ok(st.pinCount === 23 && st.rows.every((r) => r.hasPin), "server reports 23 PINs stored (hashed)");
ok(!JSON.stringify(st).includes('"pin"') && !ids.some((i) => JSON.stringify(st).includes(`"${pins[i]}"`)), "admin state never contains plaintext PINs");
{ // concurrency: parallel generate-all -> exactly one runs, the rest are told to wait
  const rs = await Promise.all([1, 2, 3, 4].map(() => admin({ action: "pin", all: true })));
  const okN = rs.filter((r) => r.status === 200), busyN = rs.filter((r) => r.status === 409);
  ok(okN.length >= 1 && okN.length + busyN.length === 4, `4 simultaneous "generate all": ${okN.length} ran, ${busyN.length} refused as busy`);
  const last = okN[okN.length - 1].j.pins;
  pins = last; // not necessarily the last to finish, so re-sync below by regenerating deterministically
  pins = (await admin({ action: "pin", all: true })).j.pins;
}
{ // concurrency: parallel single regenerations for different people must never produce a duplicate PIN
  const targets = ids.slice(0, 10);
  const rs = await Promise.all(targets.map((id) => admin({ action: "pin", id })));
  rs.forEach((r, k) => { if (r.status === 200) pins[targets[k]] = r.j.pins[targets[k]]; });
  ok(rs.every((r) => r.status === 200 || r.status === 409) && rs.some((r) => r.status === 200), `10 simultaneous regenerations: ${rs.filter((r) => r.status === 200).length} done, ${rs.filter((r) => r.status === 409).length} told to retry`);
  ok(new Set(ids.map((i) => pins[i])).size === 23, "after the race all 23 current PINs are still unique");
  let allWork = true;
  for (const id of ids) { const v = await post("/api/reveal", { id, pin: pins[id] }); if (v.status !== 409 && v.status !== 200) allWork = false; } // 409 = not drawn yet, but PIN was accepted
  ok(allWork, "every participant's current PIN is accepted by the server (records match what admin was shown)");
}
for (let i = 0; i < 10; i++) { // sequential regenerations stay unique too
  const id = ids[i];
  const r = await admin({ action: "pin", id });
  pins[id] = r.j.pins[id];
}
ok(new Set(ids.map((i) => pins[i])).size === 23, "after 10 more regenerations all 23 PINs are still unique");

console.log("\n== Reveal before draw ==");
const early = await post("/api/reveal", { id: ids[0], pin: pins[ids[0]] });
ok(early.status === 409 && early.j.notDrawn && !early.j.token, "correct PIN before draw -> 'undian belum dibuat' (409), no token");

console.log("\n== Draw ==");
ok((await admin({ action: "draw" })).status === 400, "draw without confirmation -> 400");
ok((await admin({ action: "draw", confirm: "UNDI" })).status === 200, "first draw saved");
st = await state();
const rec = st.rows.map((r) => r.recipient);
ok(st.assignedCount === 23 && st.drawn, "23 assignments saved");
ok(new Set(rec).size === 23 && rec.every(Boolean), "23 unique recipients");
ok(st.rows.every((r) => r.name !== r.recipient), "zero self-assignments");
const d2 = await admin({ action: "draw", confirm: "UNDI" });
ok(d2.status === 409 && d2.j.alreadyDrawn, "second draw refused (409)");
ok(JSON.stringify((await state()).rows.map((r) => r.recipient)) === JSON.stringify(rec), "assignments unchanged after refused redraw");
integ = (await call("/api/admin/integrity", { cookie })).j;
ok(integ.checks.length === 5 && integ.checks.every((c) => c.status === "PASS"), "after the draw all 5 integrity checks PASS: " + integ.checks.map((c) => c.status).join(","));
const regenAll = await admin({ action: "pin", all: true });
pins = regenAll.j.pins;
ok(JSON.stringify((await state()).rows.map((r) => r.recipient)) === JSON.stringify(rec), "regenerating ALL PINs does not change assignments");

console.log("\n== Two-step reveal: token, then gift tap ==");
const earlyTok = await post("/api/reveal", { id: ids[22], pin: pins[ids[22]] }); // kept to test expiry at the very end
const t0 = Date.now();
const v1 = await post("/api/reveal", { id: ids[0], pin: pins[ids[0]] });
ok(v1.status === 200 && typeof v1.j.token === "string" && v1.j.token.length >= 40 && v1.j.giver === names[0], "PIN check returns a token and the giver's name");
ok(!JSON.stringify(v1.j).includes(rec[0]) && !("recipient" in v1.j), "PIN check response does NOT contain the recipient");
ok(!(await state()).rows[0].viewedAt, "viewed status is NOT set by the PIN check alone");
ok((await post("/api/reveal/open", { token: "x".repeat(43) })).status === 401, "made-up token -> 401");
ok((await post("/api/reveal/open", {})).status === 401, "missing token -> 401");
const o1 = await post("/api/reveal/open", { token: v1.j.token });
ok(o1.status === 200 && o1.j.recipient === rec[0] && Object.keys(o1.j).sort().join() === "giver,recipient", "opening the gift returns exactly giver + recipient");
ok(!!(await state()).rows[0].viewedAt, "viewed status is set when the gift is actually opened");
ok((await post("/api/reveal/open", { token: v1.j.token })).status === 401, "token is single-use: a second open -> 401");
ok((await post("/api/reveal/open", { token: v1.j.token }, { origin: "https://evil.example" })).status === 400, "open from another site rejected");
let allMatch = true; const seen = [o1.j.recipient];
for (const [k, id] of ids.entries()) {
  if (k === 0) continue;
  const v = await post("/api/reveal", { id, pin: pins[id] });
  const o = await post("/api/reveal/open", { token: v.j.token });
  if (v.status !== 200 || o.status !== 200 || o.j.recipient !== rec[k] || o.j.giver !== names[k]) allMatch = false;
  seen.push(o.j.recipient);
}
ok(allMatch && new Set(seen).size === 23, "each of 23 participants gets exactly their own recipient (23 unique)");
const tokA = (await post("/api/reveal", { id: ids[1], pin: pins[ids[1]] })).j.token;
ok((await post("/api/reveal/open", { token: tokA })).j.recipient === rec[1], "logging in again shows the SAME recipient (no re-randomising)");
st = await state();
ok(st.viewedCount === 23 && st.notViewedCount === 0 && st.completionPct === 100, "viewing status: 23 revealed, 0 not, completion 100%");

console.log("\n== Administrator statistics ==");
ok(st.total === 23 && st.assignedCount === 23 && st.pinCount === 23 && st.lockedCount === 0 && st.plannedBudget === 230, "stats: 23 participants, 23 assignments, 23 PINs, 0 locked, planned budget RM230");
ok(st.rows.filter((r) => r.viewedAt).length === st.viewedCount, "revealed count equals the number of participants with a viewed time");

console.log("\n== PIN lockout accuracy ==");
const victim = ids[6];
const wrongPin = pins[victim] === "0000" ? "1111" : "0000";
const tries = [];
for (let i = 0; i < 4; i++) tries.push(await post("/api/reveal", { id: victim, pin: wrongPin }));
ok(tries.every((t) => t.status === 401 && !t.j.locked) && tries.map((t) => t.j.attemptsLeft).join() === "4,3,2,1", "4 wrong PINs -> 401, attempts left 4,3,2,1, NOT locked");
st = await state();
ok(st.rows[6].lockedSec === 0 && st.lockedCount === 0, "admin does not show the account as locked after only 4 failures");
const fifth = await post("/api/reveal", { id: victim, pin: wrongPin });
ok(fifth.status === 401 && fifth.j.attemptsLeft === 0 && fifth.j.locked === true && fifth.j.retryAfterSec === 900, "5th wrong PIN -> locked immediately, retryAfterSec = 900");
st = await state();
ok(st.rows[6].lockedSec > 880 && st.rows[6].lockedSec <= 900 && st.lockedCount === 1, `admin shows the account locked right after the 5th failure with ~15 min left (${st.rows[6].lockedSec}s)`);
const locked = await post("/api/reveal", { id: victim, pin: pins[victim] });
ok(locked.status === 429 && locked.j.locked && locked.j.retryAfterSec > 880 && locked.j.retryAfterSec <= 900 && !locked.j.token, "even the CORRECT PIN is refused while locked, with the real remaining time");
await sleep(2200);
const left2 = (await state()).rows[6].lockedSec;
ok(left2 < st.rows[6].lockedSec && left2 > 880, `remaining time counts down (${st.rows[6].lockedSec}s -> ${left2}s)`);
ok((await admin({ action: "unlock", id: victim })).status === 200 && (await state()).lockedCount === 0, "admin unlock clears the lock");
const unl = await post("/api/reveal", { id: victim, pin: pins[victim] });
ok(unl.status === 200 && !!unl.j.token, "after unlock the correct PIN works again");
{ // parallel guessing cannot get more than 5 real attempts
  const v2 = ids[12], bad = pins[v2] === "0000" ? "1111" : "0000";
  const rs = await Promise.all(Array.from({ length: 12 }, () => post("/api/reveal", { id: v2, pin: bad })));
  ok(rs.filter((r) => r.status === 401).length <= 5 && rs.filter((r) => r.status === 429).length >= 7, `12 parallel wrong guesses: ${rs.filter((r) => r.status === 401).length} checked, ${rs.filter((r) => r.status === 429).length} blocked`);
  ok((await state()).rows[12].lockedSec > 0, "parallel guessing still ends in a recorded lock");
  await admin({ action: "unlock", id: v2 });
}
ok((await post("/api/reveal", { id: ids[8], pin: pins[ids[9]] })).status === 401, "another person's PIN cannot be used for my name (impersonation blocked)");
{ // regenerating a PIN also clears a lock
  const v3 = ids[13], bad = pins[v3] === "0000" ? "1111" : "0000";
  for (let i = 0; i < 5; i++) await post("/api/reveal", { id: v3, pin: bad });
  const np = (await admin({ action: "pin", id: v3 })).j.pins[v3]; pins[v3] = np;
  ok((await post("/api/reveal", { id: v3, pin: np })).status === 200, "regenerating a PIN unlocks the account and the new PIN works");
}

console.log("\n== PIN change keeps assignment ==");
const t = ids[4], oldPin = pins[t];
const newPin = (await admin({ action: "pin", id: t })).j.pins[t]; pins[t] = newPin;
ok(/^\d{4}$/.test(newPin) && !ids.filter((i) => i !== t).some((i) => pins[i] === newPin), "regenerated PIN is 4 digits and unique among the 23");
if (newPin !== oldPin) ok((await post("/api/reveal", { id: t, pin: oldPin })).status === 401, "old PIN no longer works");
const vv = await post("/api/reveal", { id: t, pin: newPin });
ok((await post("/api/reveal/open", { token: vv.j.token })).j.recipient === rec[4], "new PIN shows the SAME recipient as before");

console.log("\n== Game scores: validation, ranking, persistence ==");
const roster = (await call("/api/participants")).j.participants, P = Object.fromEntries(roster.map((p) => [p.name, p.id]));
const sc = async (b, ip) => { const o = { ip: ip || newIp() }; if (b && typeof b.game === "string" && !b.run) { const r = await post("/api/scores", { action: "start", game: b.game }, o); if (r.j && r.j.run) b = { ...b, run: r.j.run }; } return post("/api/scores", b, o); };
const okSub = await sc({ game: "catcher", pid: P.Adam, score: 150, ms: 30000 }, "5.5.5.1");
ok(okSub.status === 200 && okSub.j.rank === 1 && okSub.j.improved, "valid catcher score accepted (rank 1)");
ok((await sc({ game: "catcher", pid: P.Adam, score: 100, ms: 30000 })).j.improved === false, "lower score for the same participant does not replace the best");
ok((await sc({ game: "catcher", pid: P.Adam, score: 220, ms: 30000 })).j.best === 220, "higher score replaces the personal best");
await sc({ game: "catcher", pid: P.Qila, score: 300, ms: 30000 });
await sc({ game: "catcher", pid: P.Ira, score: 90, ms: 30000 });
await sc({ game: "catcher", pid: P.Zaf, score: 180, ms: 30000 });
await sc({ game: "memory", pid: P.Adam, score: 350, ms: 20000, mode: "mudah" });
await sc({ game: "memory", pid: P.Wanie, score: 700, ms: 60000, mode: "biasa" });
for (const [label, body, code] of [
  ["score above the maximum", { game: "catcher", pid: P.Anas, score: 99999, ms: 30000 }, 400],
  ["score just above the cap", { game: "catcher", pid: P.Anas, score: 1201, ms: 30000 }, 400],
  ["negative score", { game: "catcher", pid: P.Anas, score: -5, ms: 30000 }, 400],
  ["fractional score", { game: "catcher", pid: P.Anas, score: 10.5, ms: 30000 }, 400],
  ["score as text", { game: "catcher", pid: P.Anas, score: "500", ms: 30000 }, 400],
  ["round shorter than 25 s", { game: "catcher", pid: P.Anas, score: 100, ms: 3000 }, 400],
  ["unknown game", { game: "poker", pid: P.Anas, score: 10, ms: 30000 }, 400],
  ["memory easy above 400", { game: "memory", pid: P.Anas, score: 500, ms: 20000, mode: "mudah" }, 400],
  ["memory missing mode", { game: "memory", pid: P.Anas, score: 100, ms: 20000 }, 400],
  ["memory too fast", { game: "memory", pid: P.Anas, score: 100, ms: 500, mode: "mudah" }, 400],
  ["free-text nickname instead of a participant", { game: "catcher", nick: "Cheat", score: 10, ms: 30000 }, 400],
  ["no identity at all (anonymous)", { game: "catcher", score: 10, ms: 30000 }, 400],
  ["empty id", { game: "catcher", pid: "", score: 10, ms: 30000 }, 400],
  ["unknown participant id", { game: "catcher", pid: "p99", score: 10, ms: 30000 }, 400],
  ["markup in place of an id", { game: "catcher", pid: "<b>Hi</b>", score: 10, ms: 30000 }, 400],
  ["a participant NAME instead of the id", { game: "catcher", pid: "Adam", score: 10, ms: 30000 }, 400],
]) ok((await sc(body)).status === code, `rejected: ${label}`);
let lb = (await call("/api/scores?game=catcher", { ip: "6.6.6.6" })).j;
ok(lb.shared && lb.top[0].nick === "Qila" && lb.top[0].score === 300 && lb.top.map((e) => e.rank).join() === lb.top.map((_, i) => i + 1).join(), "leaderboard is ranked by score, highest first");
ok(lb.top.map((e) => e.score).join() === "300,220,180,90", "game board order: 300, 220, 180, 90 (seen from a different address/device)");
ok(lb.top.every((e) => e.pid && roster.some((r) => r.id === e.pid && r.name === e.nick)), "every board row is a real roster participant (id + roster name)");
const mb = (await call("/api/scores?game=memory")).j;
ok(mb.top.length === 2 && mb.top[0].nick === "Wanie" && !lb.top.some((e) => e.nick === "Wanie"), "game-specific rankings: memory board is separate from the catcher board");
const me = (await call("/api/scores?game=catcher&pid=" + P.Ira)).j.me;
ok(me && me.score === 90 && me.rank === 4, "personal best/rank lookup by participant id works");
ok((await call("/api/scores?game=nope")).status === 400, "unknown game on GET -> 400");
{ const rs = []; for (let i = 0; i < 32; i++) rs.push((await sc({ game: "catcher", pid: P.Anas, score: 10, ms: 30000 }, "4.4.4.4")).status);
  ok(rs.slice(0, 30).every((s) => s === 200) && rs.slice(30).every((s) => s === 429), "submission rate limit: 30 per address then 429"); }

console.log("\n== Game data is separate from Gift Exchange data ==");
const src = readFileSync(new URL("../app/api/scores/route.js", import.meta.url), "utf8");
ok(!/lib\/data|lib\/participants|(?<![A-Za-z])K[.\[]|admin|assign|ss26/i.test(src.replace(/\/\/.*$/gm, "")), "scores API source reads no Gift Exchange data (no K., participants, admin, assign): only the public roster");
ok(!JSON.stringify([lb, mb, okSub.j]).match(/pin|recipient|assign|token|password/i), "game API responses contain no PIN/assignment/token/credential fields");
ok(JSON.stringify((await state()).rows.map((r) => r.recipient)) === JSON.stringify(rec), "playing games and posting scores left the Gift Exchange assignments untouched");
const mgr = await call("/api/admin/leaderboard", { cookie });
ok(mgr.status === 200 && mgr.j.boards.catcher.length >= 5, "admin can list the game leaderboards");
const key = mgr.j.boards.catcher.find((e) => e.nick === "Ira").key;
ok((await admin({ action: "lb-delete", game: "catcher", key })).status === 200 && !(await call("/api/scores?game=catcher")).j.top.some((e) => e.nick === "Ira"), "admin can delete one leaderboard entry");
ok((await admin({ action: "lb-clear", game: "memory" })).status === 400, "clearing a board needs the confirmation word");
ok((await admin({ action: "lb-clear", game: "memory", confirm: "KOSONGKAN" })).status === 200 && (await call("/api/scores?game=memory")).j.total === 0, "admin can clear a board (and the other board is untouched)");
ok((await call("/api/scores?game=catcher")).j.total >= 4, "other game's board survives the clear");

console.log("\n== CSV export ==");
const csv = await call("/api/admin/export", { cookie, raw: true });
const lines = csv.text.replace(/^\uFEFF/, "").trim().split(/\r\n/);
ok(csv.status === 200 && /text\/csv/.test(csv.headers.get("content-type")) && lines.length === 24 && lines.every((l) => l.split(",").length === 5), "CSV: 23 rows + header, 5 columns");
ok(!ids.some((i) => lines.some((l) => l.split(",").includes(pins[i]))) && !rec.some((r, k) => lines[k + 1].includes("," + r)), "CSV contains no PINs and no recipient names");
ok(lines[0].includes("Nama") && !/pin|kod rahsia|penerima/i.test(lines[0].replace("Kod dijana", "")), "CSV header: status columns only");

console.log("\n== Other checks ==");
const rn = await admin({ action: "rename", id: ids[0], name: "  Ryan   <b>X</b> " });
ok(rn.status === 200 && !(rn.j.names[ids[0]] || "").includes("<"), "rename strips markup characters");
await admin({ action: "rename", id: ids[0], name: "Ryan" });
await post("/api/admin/logout", {});
const html = await (await fetch(BASE + "/")).text();
ok(!rec.some((n, k) => html.includes(names[k] + "->" + n)), "page HTML contains no assignments");
const robots = await (await fetch(BASE + "/robots.txt")).text();
ok(/Disallow: \//.test(robots), "robots.txt blocks search indexing");
ok(/noindex/i.test(html), "pages carry a noindex robots tag");

console.log("\n== Per-address limit ==");
{ const ip = "7.7.7.7"; let blocked = 0;
  for (let i = 0; i < 105; i++) { const r = await post("/api/reveal", { id: ids[14 + (i % 9)], pin: "9999" }, { ip }); if (r.status === 429) blocked++; }
  ok(blocked > 0, `one address making 105 guesses gets blocked (${blocked} blocked)`); }

console.log("\n== Token expiry (waits ~2 minutes) ==");
const wait = 123000 - (Date.now() - t0);
if (wait > 0) await sleep(wait);
const exp = await post("/api/reveal/open", { token: earlyTok.j.token });
ok(exp.status === 401 && exp.j.expired === true, "an unused token is expired after the 2-minute lifetime");

console.log(`\n${pass} passed, ${failN} failed`);
process.exit(failN ? 1 : 0);
