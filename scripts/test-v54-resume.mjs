// V5.4 A2: safe cross-tab/device resume bound to the LOGIN identity. Test server WITHOUT GAME_AUTH_OPTIONAL. Synthetic.
const BASE = process.env.BASE || "http://localhost:4801"; let P = 0, F = 0; const ok = (c, m) => { c ? P++ : F++; console.log((c ? "  PASS " : "  FAIL ") + m); };
let n = 0;
async function call(path, { method = "GET", body, cookie, token } = {}) {
  const h = { "x-forwarded-for": `10.54.${Math.floor(++n / 250)}.${n % 250}` }; if (body !== undefined) { h["content-type"] = "application/json"; h.origin = BASE; }
  if (cookie) h.cookie = cookie; if (token) h.authorization = "Bearer " + token;
  const r = await fetch(BASE + path, { method, headers: h, body: body !== undefined ? JSON.stringify(body) : undefined });
  return { status: r.status, j: await r.json().catch(() => ({})), sc: r.headers.get("set-cookie") || "" };
}
const al = await call("/api/admin/login", { method: "POST", body: { password: "testadmin-pass-123" } }); const ac = al.sc.split(";")[0];
await call("/api/admin/action", { method: "POST", cookie: ac, body: { action: "draw", confirm: "UNDI" } });
const pins = (await call("/api/admin/action", { method: "POST", cookie: ac, body: { action: "pin", all: true } })).j.pins;
const pinOf = (id) => (Array.isArray(pins) ? (pins.find((x) => x.id === id) || {}).pin : pins[id]);
const ck = {}; for (const id of ["p01", "p02", "p03", "p04", "p05", "p06", "p07", "p08"]) ck[id] = (await call("/api/profile/session", { method: "POST", body: { action: "login", pid: id, pin: pinOf(id) } })).sc.split(";")[0];
const act = (c, t, body) => call("/api/rooms/" + c, { method: "POST", body, token: t });
const poll = (c, t) => call("/api/rooms/" + c, { token: t });

console.log("== full ranked lobby, host resumes from another tab");
const h = await call("/api/rooms", { method: "POST", cookie: ck.p01, body: { action: "create", game: "dice", pid: "p01" } }); const code = h.j.code; ok(!!code, "ranked room created");
const toks = { p01: h.j.token }; let full = false;
await act(code, h.j.token, { action: "config", cfg: { maxPlayers: 3 } });
for (const id of ["p02", "p03", "p04", "p05", "p06", "p07", "p08"]) { const j = await call("/api/rooms", { method: "POST", cookie: ck[id], body: { action: "join", code, pid: id } }); if (j.j.ok) toks[id] = j.j.token; else { full = j.j.full === true; break; } }
ok(full, "lobby filled up to capacity (" + Object.keys(toks).length + " players)");
const before = (await poll(code, toks.p01)).j.room.players.length;
ok(!(await call(`/api/rooms?resolve=1&code=${code}`)).j.valid, "resolve WITHOUT login: full room is not joinable");
ok((await call(`/api/rooms?resolve=1&code=${code}`, { cookie: ck.p01 })).j.valid === true, "resolve WITH the member's login: lets them back in");
const noCookie = await call("/api/rooms", { method: "POST", body: { action: "join", code, pid: "p01" } }); ok(noCookie.status !== 200 && !noCookie.j.token, "no login + member's name + code: refused (" + (noCookie.j.error || noCookie.status) + ")");
const wrong = await call("/api/rooms", { method: "POST", cookie: ck.p02, body: { action: "join", code, pid: "p01" } }); ok(wrong.status !== 200 && !wrong.j.token, "another member's login cannot take p01's seat");
const outsider = await call("/api/rooms", { method: "POST", cookie: ck.p08, body: { action: "join", code, pid: "p08" } }); if (toks.p08) ok(outsider.j.resumed !== false, "(p08 is a member here)"); 
const res = await call("/api/rooms", { method: "POST", cookie: ck.p01, body: { action: "join", code, pid: "p01" } });
ok(res.j.ok && res.j.token && res.j.token !== toks.p01, "host resumes with a fresh token");
const r2 = (await poll(code, res.j.token)).j.room; ok(r2.players.length === before, "no duplicate membership (" + before + " players)"); ok(r2.you.id === "p01" && r2.you.host === true || r2.hostId === "p01" || r2.you.isHost === true, "host role preserved");
ok((await poll(code, toks.p01)).status === 403, "the old token no longer works (only one live tab)");
console.log("== started room: member resumes, others cannot");
const small = await call("/api/rooms", { method: "POST", cookie: ck.p01, body: { action: "create", game: "dice", pid: "p01" } }); const c2 = small.j.code, t1 = small.j.token;
const jb = await call("/api/rooms", { method: "POST", cookie: ck.p02, body: { action: "join", code: c2, pid: "p02" } }); const t2 = jb.j.token;
await act(c2, t1, { action: "config", cfg: { turnSec: 60, target: 10, format: "first" } }); await act(c2, t2, { action: "ready" }); const st = await act(c2, t1, { action: "start" }); 
await new Promise((r) => setTimeout(r, 3800)); const live = (await poll(c2, t1)).j.room; ok(live.status === "playing" || live.status === "live" || live.status !== "lobby", "match started (status " + live.status + ")");
const mid = (await poll(c2, t2)).j.room; const myScore = mid.players.find((p) => p.id === "p02").score;
const rs = await call("/api/rooms", { method: "POST", cookie: ck.p02, body: { action: "join", code: c2, pid: "p02" } }); ok(rs.j.ok && rs.j.token, "member resumes a STARTED match with their login");
const after = (await poll(c2, rs.j.token)).j.room; ok(after.players.length === 2 && after.players.find((p) => p.id === "p02").score === myScore && after.status === mid.status, "score, status and membership unchanged");
const nm = await call("/api/rooms", { method: "POST", cookie: ck.p05, body: { action: "join", code: c2, pid: "p05" } }); ok(nm.status !== 200 && nm.j.started === true, "a non-member still cannot join a started match");
console.log("== leave is final");
const lv = await act(c2, rs.j.token, { action: "leave" }); ok(lv.j.ok, "confirmed leave uses the existing lifecycle");
const back = await call("/api/rooms", { method: "POST", cookie: ck.p02, body: { action: "join", code: c2, pid: "p02" } }); ok(back.status !== 200 && !back.j.token, "after leaving, the same login cannot sneak back in (" + (back.j.error || back.status) + ")");
console.log("== kicked / closed / unknown");
ok((await call("/api/rooms", { method: "POST", cookie: ck.p01, body: { action: "join", code: "ZZZZZ", pid: "p01" } })).status === 404, "unknown/expired room: 404, nothing recovered");
const k = await call("/api/rooms", { method: "POST", cookie: ck.p01, body: { action: "create", game: "dice", pid: "p01" } }); const kc = k.j.code;
const kj = await call("/api/rooms", { method: "POST", cookie: ck.p03, body: { action: "join", code: kc, pid: "p03" } });
const kk = await act(kc, k.j.token, { action: "kick", pid: "p03" }); const kr = await call("/api/rooms", { method: "POST", cookie: ck.p03, body: { action: "join", code: kc, pid: "p03" } }); ok(kr.status !== 200 && !kr.j.token, "kicked player cannot resume (" + (kr.j.error || kr.status) + ")");
await act(kc, k.j.token, { action: "close" }); ok((await call("/api/rooms", { method: "POST", cookie: ck.p01, body: { action: "join", code: kc, pid: "p01" } })).status === 404, "closed room: not recoverable");
console.log(`\n${P} passed, ${F} failed`); process.exit(F ? 1 : 0);
