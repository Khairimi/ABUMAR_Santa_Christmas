// V3 Phase 2: stats adapter (pure), profile session scope, edits, XP/achievements. Fresh server; disposable PINs only.
import { playerStats, xpForLevel, levelOf, titleOf, ACHIEVEMENTS } from "../lib/rooms/stats.js";
const BASE = process.env.BASE || "http://localhost:4930", PW = process.env.ADMIN_PASSWORD || "testadmin-pass-123";
let P = 0, F = 0; const ok = (c, m) => { c ? P++ : F++; console.log(c ? "  PASS" : "  FAIL", m); };
let seq = 0; const ip = () => `10.80.${Math.floor(++seq / 250)}.${seq % 250}`;
async function call(path, { method = "GET", body, cookie } = {}) {
  const h = { "x-forwarded-for": ip() }; if (body !== undefined) h["content-type"] = "application/json"; if (cookie) h.cookie = cookie;
  const r = await fetch(BASE + path, { method, headers: h, body: body !== undefined ? JSON.stringify(body) : undefined }); const text = await r.text(); let j = {}; try { j = JSON.parse(text); } catch {} return { status: r.status, j, text, headers: r.headers };
}
const EV = Date.parse("2026-12-26T08:00:00Z");
const m = (id, game, at, ranks, season) => ({ id, game, at, season, results: Object.entries(ranks).map(([pid, rank]) => ({ pid, name: pid, score: 1, rank })) });
console.log("== stats adapter (pure)");
const ms = [m("a", "dice", 1, { p01: 1, p02: 2 }), m("b", "dice", 2, { p01: 1, p02: 2 }), m("c", "quiz", 3, { p01: 1, p02: 2, p03: 2 }), m("d", "quiz", 4, { p01: 2, p02: 1 }), m("e", "emoji", EV + 5, { p01: 1, p02: 3 }, "event")];
const s = playerStats("p01", ms, [], "all");
ok(s.games === 5 && s.wins === 4 && s.gold === 4 && s.silver === 1 && s.winRate === 80, "games, wins, medals, win rate");
ok(s.bestStreak === 3 && s.currentStreak === 1, "best streak 3, current streak 1 (a loss resets)");
ok(s.xp === 5 * 20 + 4 * 10 && s.level === levelOf(140), "XP = 20/match + 10/win (documented)");
ok(playerStats("p01", ms, [], "event").games === 1 && playerStats("p01", ms, [], "history").games === 4, "Event and History are separate (record stamp / time)");
ok(playerStats("p02", ms, [], "all").silver === 3 && playerStats("p03", ms, [], "all").silver === 1, "tied silver both counted as rank 2");
ok(JSON.stringify(playerStats("p01", ms, [], "all")) === JSON.stringify(playerStats("p01", [...ms].reverse(), [], "all")), "idempotent / order-independent");
ok(s.achievements.find((a) => a.id === "first_victory").earned && s.achievements.find((a) => a.id === "win_streak").earned && !s.achievements.find((a) => a.id === "dice_master").earned && !s.achievements.find((a) => a.id === "family_legend").earned, "achievements awarded only from verified records; unearned shown with criteria");
ok(s.achievements.every((a) => a.need.ms && a.need.en) && ACHIEVEMENTS.length === 6, "every achievement has clear BM/EN criteria");
ok(xpForLevel(1) === 0 && xpForLevel(5) < xpForLevel(6) && titleOf(1) === "Newcomer" && titleOf(5) === "Rising Star" && titleOf(10) === "Game Master" && titleOf(20) === "Elite Player" && titleOf(30) === "ABUMAR Legend", "levels monotonic; named tiers 1/5/10/20/30");
const runs = Array.from({ length: 8 }, (_, i) => ({ pid: "p01", game: "catcher", season: "event", at: EV + i * 1000 }));
ok(playerStats("p01", [], runs, "all").xp === 50 && playerStats("p01", [], runs, "all").singlePlayerRuns === 8, "single-player XP capped at 5 runs per game per day (anti-farming)");
ok(playerStats("p09", ms, [], "all").games === 0 && playerStats("p09", ms, [], "all").winRate === null, "no data -> null win rate, never invented");

console.log("== profile API / session");
const lg = await call("/api/admin/login", { method: "POST", body: { password: PW } }); const acookie = lg.headers.get("set-cookie").split(";")[0];
const gen = await call("/api/admin/action", { method: "POST", cookie: acookie, body: { action: "pin", all: true } }); const pins = gen.j.pins; ok(!!pins && pins.p01, "disposable test PINs generated");
const g = await call("/api/profile?pid=p01"); ok(g.status === 200 && g.j.name && g.j.owner === false && g.j.all && !/\"pin\"|recipient|assign|token/i.test(g.text), "profile stats are public-safe (no PIN/recipient/token)");
ok((await call("/api/profile?pid=zzz")).status === 400 && (await call("/api/profile?pid=p99")).status === 404, "bad / unknown id rejected");
ok((await call("/api/profile", { method: "POST", body: { nickname: "x" } })).status === 401, "edit without a session -> 401 (selecting a name is not authentication)");
ok((await call("/api/profile", { method: "POST", body: { nickname: "x" }, cookie: "ss_prof=e30.deadbeef" })).status === 401, "forged profile cookie -> 401");
const bad = await call("/api/profile/session", { method: "POST", body: { action: "login", pid: "p01", pin: pins.p02 } }); ok(bad.status === 401 && !bad.headers.get("set-cookie"), "wrong PIN -> 401 and no cookie");
const good = await call("/api/profile/session", { method: "POST", body: { action: "login", pid: "p01", pin: pins.p01 } }); const sc = good.headers.get("set-cookie") || "";
ok(good.status === 200 && /HttpOnly/.test(sc) && /SameSite=Strict/i.test(sc) && /Max-Age=\d+/.test(sc) && !good.text.includes(pins.p01), "correct PIN -> HttpOnly SameSite=Strict expiring cookie; PIN never echoed");
const pc = sc.split(";")[0];
ok((await call("/api/profile/session", { cookie: pc })).j.pid === "p01", "session status shows only the verified id");
const edit = await call("/api/profile", { method: "POST", cookie: pc, body: { nickname: "  <b>Santa Pro</b>\u0007 with a very long nickname", banner: "gold" } });
ok(edit.status === 200 && edit.j.nickname.length <= 20 && !/[<>]/.test(edit.j.nickname) && edit.j.banner === "gold", "nickname sanitised and bounded; banner from the fixed set");
ok((await call("/api/profile", { method: "POST", cookie: pc, body: { pid: "p02", nickname: "hack" } })).status === 403, "cannot edit another participant");
const own = await call("/api/profile?pid=p01", { cookie: pc }); const other = await call("/api/profile?pid=p02", { cookie: pc });
ok(own.j.owner === true && other.j.owner === false && own.j.nickname && !other.j.nickname, "owner flag only for the verified participant");
ok((await call("/api/admin/state", { cookie: pc })).status === 401 && (await call("/api/admin/session", { cookie: pc })).j.admin === false, "profile session never grants admin");
ok((await call("/api/rooms", { method: "POST", cookie: pc, body: { action: "create", game: "dice", pid: "p03", mode: "practice" } })).status === 200, "practice games keep working without any PIN (display name only)");
ok((await call("/api/profile/session", { method: "POST", body: { action: "logout" }, cookie: pc })).headers.get("set-cookie").includes("Max-Age=0"), "logout clears the cookie");
let locked = 0; for (let i = 0; i < 8; i++) { const r = await call("/api/profile/session", { method: "POST", body: { action: "login", pid: "p05", pin: "0000" === pins.p05 ? "1111" : "0000" } }); if (r.status === 429) locked++; }
ok(locked >= 1, "repeated wrong PINs hit the existing lockout");
console.log(`${P} passed, ${F} failed`); process.exit(F ? 1 : 0);
