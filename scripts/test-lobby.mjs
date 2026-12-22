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

if (process.env.EXPIRY) {
  const h = await mk("gifts", ID(1)); await act(h.j.code, h.j.token, { action: "roomopts", visibility: "public" });
  ok((await open("gifts")).some((r) => r.code === h.j.code), "public room listed"); await sleep(5200);
  ok(!(await open("gifts")).some((r) => r.code === h.j.code), "expired public room disappears from Open Rooms"); ok((await get(h.j.code, h.j.token)).status === 404, "expired room is gone");
  console.log(`\n${P} passed, ${F} failed`); process.exit(F ? 1 : 0);
}

console.log("== Public / private rooms and Open Rooms");
const priv = await mk("dice", ID(1)); ok(priv.j.room.visibility === "private" && priv.j.room.requireReady === false, "rooms are private by default (API)");
const pub = await mk("gifts", ID(2), { visibility: "public" }); ok(pub.j.room.visibility === "public", "public room created");
let l = await open(); ok(l.some((r) => r.code === pub.j.code) && !l.some((r) => r.code === priv.j.code), "Open Rooms lists the public room, never the private one");
const entry = l.find((r) => r.code === pub.j.code); ok(JSON.stringify(Object.keys(entry).sort()) === JSON.stringify(["code", "game", "gameName", "host", "max", "players"]), "listing carries minimal info only (game, host, slots, code)");
ok(!JSON.stringify(l).match(/token|th"|answer|"ans"|players":\[/), "no tokens, hashes, answers or player lists in the listing");
ok((await open("dice")).length === 0 && (await open("gifts")).length === 1, "filter by game");
ok((await call("/api/rooms?game=constructor")).status === 400, "unknown game filter refused");
ok(typeof entry.host === "string" && entry.host.length > 0 && entry.players === 1 && entry.max >= 2, "host name and slots shown");
const hostTok = pub.j.token; const x = await act(pub.j.code, hostTok, { action: "roomopts", visibility: "private" }); ok(x.status === 200 && !(await open("gifts")).some((r) => r.code === pub.j.code), "host switches to private -> removed from the listing");
const j2 = await jn(pub.j.code, ID(3)); ok(j2.status === 200, "a private room can still be joined with its code");
ok((await act(pub.j.code, j2.j.token, { action: "roomopts", visibility: "public" })).status === 403, "only the host can change room type");
ok((await act(pub.j.code, hostTok, { action: "roomopts", visibility: "everyone" })).status === 400 && (await act(pub.j.code, hostTok, { action: "roomopts", requireReady: "yes" })).status === 400, "invalid room options refused");
await act(pub.j.code, hostTok, { action: "roomopts", visibility: "public", requireReady: false });
await act(pub.j.code, hostTok, { action: "config", cfg: { maxPlayers: 2 } }); ok(!(await open("gifts")).some((r) => r.code === pub.j.code), "a full public room is not listed (not joinable)");
await act(pub.j.code, hostTok, { action: "config", cfg: { maxPlayers: 5 } }); await act(pub.j.code, hostTok, { action: "start" }); ok(!(await open("gifts")).some((r) => r.code === pub.j.code), "a started room is not listed");

console.log("== Ready / Not Ready");
const R = await mk("emoji", ID(1), { visibility: "public", requireReady: true }); const A = await jn(R.j.code, ID(2)), B = await jn(R.j.code, ID(3));
let v = (await get(R.j.code, R.j.token)).j.room; ok(v.requireReady && v.players.find((p) => p.id === ID(1)).ready === true && v.players.find((p) => p.id === ID(2)).ready === false, "host is always ready; joiners start Not Ready");
const s1 = await act(R.j.code, R.j.token, { action: "start" }); ok(s1.status === 409 && s1.j.notReady.length === 2, "start refused while players are not ready (names reported)");
await act(R.j.code, A.j.token, { action: "ready", ready: true }); ok((await act(R.j.code, R.j.token, { action: "start" })).status === 409, "still refused with one player not ready");
await act(R.j.code, B.j.token, { action: "ready", ready: true }); await act(R.j.code, B.j.token, { action: "ready", ready: false }); ok((await act(R.j.code, R.j.token, { action: "start" })).status === 409, "a player can toggle back to Not Ready");
await act(R.j.code, B.j.token, { action: "ready", ready: true });

console.log("== Host removal");
const K = await jn(R.j.code, ID(4)); ok((await act(R.j.code, A.j.token, { action: "kick", pid: ID(4) })).status === 403, "players cannot remove others");
ok((await act(R.j.code, R.j.token, { action: "kick", pid: ID(1) })).status === 400 && (await act(R.j.code, R.j.token, { action: "kick", pid: "p99" })).status === 404, "host cannot remove themselves; unknown player 404");
ok((await act(R.j.code, R.j.token, { action: "kick", pid: ID(4) })).status === 200, "host removes a player");
ok((await get(R.j.code, K.j.token)).status === 403, "the removed player's token stops working");
ok((await jn(R.j.code, ID(4))).status === 403, "the removed player cannot rejoin this room");
v = (await get(R.j.code, R.j.token)).j.room; ok(v.players.filter((p) => !p.left).length === 3, "3 players remain");

console.log("== Server countdown");
const t0 = Date.now(); const st = await act(R.j.code, R.j.token, { action: "start", countdown: true });
ok(st.status === 200 && st.j.room.status === "lobby" && st.j.room.startAt > st.j.room.now, "start with countdown: still in the lobby, a server start time is set");
ok(st.j.room.startAt - st.j.room.now >= 2500 && st.j.room.startAt - st.j.room.now <= 3500, "countdown is about 3 seconds");
ok(!(await open("emoji")).some((r) => r.code === R.j.code), "a counting-down room is not listed");
ok((await jn(R.j.code, ID(5))).status === 409, "cannot join during the countdown");
ok((await act(R.j.code, A.j.token, { action: "ready", ready: false })).status === 409 && (await act(R.j.code, R.j.token, { action: "config", cfg: { rounds: 4 } })).status === 409 && (await act(R.j.code, R.j.token, { action: "kick", pid: ID(2) })).status === 409, "settings, ready and removal are frozen during the countdown");
const c1 = await act(R.j.code, R.j.token, { action: "cancelstart" }); ok(c1.status === 200 && c1.j.room.startAt === null && (await act(R.j.code, A.j.token, { action: "cancelstart" })).status === 403, "host can cancel; players cannot");
await act(R.j.code, R.j.token, { action: "start", countdown: true }); await sleep(3300);
v = (await get(R.j.code, A.j.token)).j.room; ok(v.status === "playing" && v.startAt === null && v.qNo === 1, "match begins by itself when the countdown ends (triggered by a poll)");
ok(Date.now() - t0 < 12000, "countdown took about 3 s");
const T = await mk("number", ID(6)); const T2 = await jn(T.j.code, ID(7)); await act(T.j.code, T.j.token, { action: "start", countdown: true }); await act(T.j.code, T2.j.token, { action: "leave" });
await sleep(3300); v = (await get(T.j.code, T.j.token)).j.room; ok(v.status === "lobby" && v.startAt === null, "if a player leaves during the countdown (too few players) it falls back to the lobby");

console.log("== Reconnect, host departure, Play Again resets Ready");
v = (await get(R.j.code, A.j.token)).j.room; ok(v.you.id === ID(2) && v.status === "playing", "a refreshed browser reconnects with its room token");
const H2 = await mk("gifts", ID(8)); const J2 = await jn(H2.j.code, ID(9)); await act(H2.j.code, J2.j.token, { action: "ready", ready: true });
await act(H2.j.code, H2.j.token, { action: "leave" }); v = (await get(H2.j.code, J2.j.token)).j.room; ok(v.hostId === ID(9) && v.you.isHost, "host leaves the lobby -> next player becomes host");
console.log(`\n${P} passed, ${F} failed`); process.exit(F ? 1 : 0);
