// Synthetic helper for the TV/rehearsal tests: plays ONE complete dice match through the real room API.
//   node scripts/tv-play.mjs <ranked|practice> <pidA> <pidB> [target] [stopBeforeEnd]
// ranked needs GAME_AUTH_OPTIONAL=1 on the (test) server. Prints {"code":...,"winner":...}. Never use against production.
const BASE = process.env.BASE || "http://localhost:4000";
const [mode = "practice", a = "p01", b = "p02", target = "10", pause = ""] = process.argv.slice(2);
let n = 0; const ip = () => `10.77.${Math.floor(++n / 250)}.${n % 250 + Math.floor(Math.random() * 3)}`;
async function call(path, { method = "GET", body, token } = {}) {
  const h = { "x-forwarded-for": ip() + "." + Math.floor(Math.random() * 200) }; if (body !== undefined) { h["content-type"] = "application/json"; h.origin = BASE; } if (token) h.authorization = "Bearer " + token;
  const r = await fetch(BASE + path, { method, headers: h, body: body !== undefined ? JSON.stringify(body) : undefined }); let j = {}; try { j = await r.json(); } catch {} return { status: r.status, j };
}
const act = (c, t, body) => call("/api/rooms/" + c, { method: "POST", body, token: t });
const h = await call("/api/rooms", { method: "POST", body: { action: "create", game: "dice", pid: a, mode } });
if (!h.j.code) { console.log(JSON.stringify({ error: h.j.error || h.status })); process.exit(2); }
const code = h.j.code, j = await call("/api/rooms", { method: "POST", body: { action: "join", code, pid: b, mode } });
const ps = [{ token: h.j.token, id: h.j.room.you.id, pid: a }, { token: j.j.token, id: j.j.room.you.id, pid: b }];
await act(code, ps[0].token, { action: "config", cfg: { turnSec: 60, target: Number(target), format: "first" } });
await act(code, ps[0].token, { action: "start" });
console.log(JSON.stringify({ code, started: true })); // the room code is printed early so a test can watch the lobby/play states
if (pause) { await new Promise((r) => setTimeout(r, Number(pause))); }
let room = (await call("/api/rooms/" + code, { token: ps[0].token })).j.room, k = 0;
while (room && room.status !== "finished" && k < 800) { const p = ps.find((x) => x.id === room.turn?.playerId) || ps[0]; const r = await act(code, p.token, { action: "roll", turnNo: room.turn?.turnNo }); room = r.status === 200 ? r.j.room : (await call("/api/rooms/" + code, { token: ps[0].token })).j.room; k++; }
console.log(JSON.stringify({ code, finished: room.status === "finished", rolls: k }));
