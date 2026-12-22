// Room lobby features: public/private rooms and Open Rooms, Ready, host removal, server countdown, reconnect.
//   BASE=http://localhost:4930 ADMIN_PASSWORD=... node scripts/test-lobby.mjs   (fresh server; EXPIRY=1 with GAME_ROOM_TTL_SEC=4 for the expiry part)
const BASE = process.env.BASE || "http://localhost:4930";
let P = 0, F = 0; const ok = (c, m) => { c ? P++ : F++; console.log(c ? "  PASS" : "  FAIL", m); };
let seq = 0; const ip = () => `10.60.${Math.floor(++seq / 250)}.${seq % 250}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function call(path, { method = "GET", body, token } = {}) {
  const h = { "x-forwarded-for": ip() }; if (body !== undefined) h["content-type"] = "application/json"; if (token) h.authorization = "Bearer " + token;
  const r = await fetch(BASE + path, { method, headers: h, body: body !== undefined ? JSON.stringify(body) : undefined }); const text = await r.text(); let j = {}; try { j = JSON.parse(text); } catch {} return { status: r.status, j, text };
}
const ID = (n) => "p" + String(n).padStart(2, "0");
const mk = (game, pid, extra = {}) => call("/api/rooms", { method: "POST", body: { action: "create", game, pid, ...extra } });
const jn = (code, pid) => call("/api/rooms", { method: "POST", body: { action: "join", code, pid } });
const act = (code, token, body) => call("/api/rooms/" + code, { method: "POST", body, token });
const get = (code, token) => call("/api/rooms/" + code, { token });
const open = async (g) => (await call("/api/rooms" + (g ? "?game=" + g : ""))).j.rooms || [];


const inv = (code, i) => call(`/api/rooms?invite=1&code=${code}&inv=${encodeURIComponent(i)}`);
console.log("== Invite lifecycle");
const h = await mk("emoji", ID(1)); const code = h.j.code, I = h.j.room.invite;
ok(typeof I === "string" && I.length >= 10, "host receives an invite generation in their own view");
const g1 = await jn(code, ID(2)); ok(g1.status === 200 && g1.j.room.invite === null, "guests never receive the invite value");
ok(!JSON.stringify(g1.j).includes(h.j.token) && !JSON.stringify(g1.j).includes(I), "join response leaks neither the host token nor the invite");
let v = await inv(code, I); ok(v.j.valid === true && v.j.game === "emoji", "valid invite validates for the right game");
ok(Object.keys(v.j).sort().join() === "game,gameName,ok,reason,valid", "validation response is minimal (no roster, no tokens)");
ok((await inv(code, "wrongwrong1")).j.valid === false && (await inv("ZZZZZ", I)).j.reason === "gone" && (await inv("ab", I)).j.reason === "malformed", "wrong invite / unknown room / malformed are all refused");
const bad = await call("/api/rooms", { method: "POST", body: { action: "join", code, pid: ID(3), inv: "wrongwrong1" } }); ok(bad.status === 410 && bad.j.expired === true, "joining with a wrong invite generation -> 410");
const good = await call("/api/rooms", { method: "POST", body: { action: "join", code, pid: ID(3), inv: I } }); ok(good.status === 200, "joining with the valid invite works");
const man = await jn(code, ID(4)); ok(man.status === 200, "manual code join still works in the pre-start lobby");
ok(!(await open("emoji")).some((r) => r.code === code), "private room stays out of discovery even with an invite");
for (const pid of [ID(2), ID(3), ID(4)]) { const tk = pid === ID(2) ? g1.j.token : pid === ID(3) ? good.j.token : man.j.token; await act(code, tk, { action: "ready", ready: true }); }
const [s1, s2] = await Promise.all([act(code, h.j.token, { action: "start", countdown: true }), act(code, h.j.token, { action: "start", countdown: true })]);
ok([s1.status, s2.status].sort().join() === "200,409", "duplicate Start requests: exactly one wins");
const startAt = (s1.status === 200 ? s1 : s2).j.room.startAt; ok(startAt - Date.now() > 1500 && startAt - Date.now() <= 3100, "one authoritative start timestamp about 3 s ahead");
ok((await inv(code, I)).j.valid === false, "invite invalid the moment the countdown begins");
ok((await call("/api/rooms", { method: "POST", body: { action: "join", code, pid: ID(5), inv: I } })).status === 410 && (await jn(code, ID(5))).status === 409, "late join refused (invite and manual code) during the countdown");
const views = await Promise.all([get(code, h.j.token), get(code, g1.j.token), get(code, good.j.token)]); ok(new Set(views.map((x) => x.j.room.startAt)).size === 1, "every player sees the same startAt");
await sleep(Math.max(0, startAt - Date.now()) + 400);
const pv = await Promise.all([get(code, h.j.token), get(code, g1.j.token)]); ok(pv.every((x) => x.j.room.status === "playing"), "match is live for host and guest after the shared deadline");
ok(pv[0].j.room.turn && pv[0].j.room.turn.startedAt === startAt && pv[0].j.room.turn.deadline - startAt === 15000, "round clock is anchored to the authoritative start time");
ok((await inv(code, I)).j.valid === false && (await jn(code, ID(5))).status === 409, "invite and manual join stay refused after the match started");
const rm = await mk("gifts", ID(6)); const I2 = rm.j.room.invite; const gg = await jn(rm.j.code, ID(7)); await act(rm.j.code, gg.j.token, { action: "ready", ready: true });
await act(rm.j.code, rm.j.token, { action: "start", countdown: true }); await act(rm.j.code, rm.j.token, { action: "cancelstart" });
const nv = (await get(rm.j.code, rm.j.token)).j.room.invite; ok(nv && nv !== I2 && (await inv(rm.j.code, I2)).j.valid === false && (await inv(rm.j.code, nv)).j.valid === true, "cancelled countdown: old invite stays dead, host gets a fresh one");
await act(rm.j.code, rm.j.token, { action: "close" }); ok((await inv(rm.j.code, nv)).j.reason === "gone", "closed room invite -> gone");
console.log(`\n${P} passed, ${F} failed`); process.exit(F ? 1 : 0);
