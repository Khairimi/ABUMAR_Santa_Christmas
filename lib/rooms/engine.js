// Generic multiplayer room engine (game namespace ssgame:* ONLY). Game rules live in a module such as ./dice.js.
// Concurrency: every change is read-modify-write under a short per-room Redis lock (SET NX EX), and moves also carry a
// turn number, so two taps or two devices can never apply the same move twice.
import { randomBytes, randomInt } from "node:crypto";
import { db, GK } from "../store";
import { newToken, tokenHash } from "../security";
import dice from "./dice";
import gifts from "./gifts";
import number from "./number";
import quiz from "./quiz";
import emoji from "./emoji";
import birthday from "./birthday";
import { recordMatch } from "./matches";
import { isLocked, scheduleNow, lockedMessage } from "../schedule";
const LOCKED = () => ({ error: lockedMessage, code: 403, locked: true });

export const GAMES = { dice, gifts, number, quiz, emoji, birthday };
export const isGame = (id) => typeof id === "string" && Object.prototype.hasOwnProperty.call(GAMES, id);
export const TTL_SEC = Number(process.env.GAME_ROOM_TTL_SEC) > 0 ? Number(process.env.GAME_ROOM_TTL_SEC) : 2 * 60 * 60; // room expires after this much inactivity
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O/1/I
export const CODE_RE = /^[A-HJ-NP-Z2-9]{5}$/;
const LOCK_SEC = 5;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export const newCode = () => Array.from({ length: 5 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
export const rollDie = () => randomInt(1, 7);
// Server-side randomness handed to the game modules (hidden boxes, secret numbers, turn order). Never leaves the server.
export const rng = { int: (lo, hi) => randomInt(lo, hi), shuffle: (a) => shuffle(a) };
export function shuffle(a) {
  const x = [...a];
  for (let i = x.length - 1; i > 0; i--) { const j = randomInt(i + 1); [x[i], x[j]] = [x[j], x[i]]; }
  return x;
}
export function cleanPlayerName(v) {
  if (typeof v !== "string") return "";
  return v.replace(/[\u0000-\u001f\u007f<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 20);
}

export const loadRoom = (code) => db().get(GK.room(code));
// A finished match is recorded once on the leaderboard (idempotent: see matches.js). If recording fails the
// room is saved without the flag and the next poll of the finished room tries again.
const saveRoom = async (room) => {
  if (room.status === "finished" && !room.rec) { if (room.ranked === false) room.rec = 1; /* practice: never an official match */ else { try { await recordMatch(room); room.rec = 1; } catch {} } }
  await persist(room);
};
export const newInvite = () => randomBytes(9).toString("base64url");
const persist = async (room) => {
  // The invite is tied to this exact room instance and only exists while joining is possible (pre-start lobby, no countdown).
  if (room.status !== "lobby" || room.startAt) room.inv = null; else if (!room.inv) room.inv = newInvite();
  room.v = (room.v || 0) + 1; room.touched = Date.now();
  await db().set(GK.room(room.code), room, { ex: TTL_SEC });
  try { // keep the Open Rooms index in step: only public rooms that are still in the lobby, not counting down, are listed
    if (isOpen(room)) await db().hset(GK.openRooms, { [room.code]: room.touched }); else await db().hdel(GK.openRooms, room.code);
  } catch {}
};
const isOpen = (room) => room.visibility === "public" && room.status === "lobby" && !room.startAt;
const dropRoom = async (code) => { await db().del(GK.room(code)); try { await db().hdel(GK.openRooms, code); } catch {} };
export const COUNTDOWN_MS = 3000; // server-coordinated start countdown (every phone shows the same number)

// Runs fn(room) with the room locked. Returns { busy:true } if the lock cannot be had within ~2 s.
export async function withRoom(code, fn) {
  const d = db(), key = GK.roomLock(code), me = randomBytes(8).toString("hex");
  let got = false;
  for (let i = 0; i < 40 && !got; i++) {
    got = !!(await d.set(key, me, { nx: true, ex: LOCK_SEC }));
    if (!got) await sleep(25 + Math.floor(Math.random() * 25));
  }
  if (!got) return { busy: true };
  try {
    const room = await loadRoom(code);
    if (!room) return { gone: true };
    return await fn(room);
  } finally {
    try { if ((await d.get(key)) === me) await d.del(key); } catch {}
  }
}
// Same, but gives up immediately when somebody else holds the lock (used by polling, which can simply try again).
export async function tryWithRoom(code, fn) {
  const d = db(), key = GK.roomLock(code), me = randomBytes(8).toString("hex");
  if (!(await d.set(key, me, { nx: true, ex: LOCK_SEC }))) return null;
  try { const room = await loadRoom(code); return room ? await fn(room) : null; }
  finally { try { if ((await d.get(key)) === me) await d.del(key); } catch {} }
}

export const playerByToken = (room, token) => {
  if (typeof token !== "string" || token.length < 20 || token.length > 100) return null;
  const h = tokenHash(token);
  return room.players.find((p) => p.th === h) || null;
};

// What a player is allowed to see. Never contains token hashes.
// No new member can join (capacity reached): the invite/QR is withheld from the host view too.
const isFull = (room) => room.players.filter((p) => !p.left).length >= Math.min(room.cfg.maxPlayers, GAMES[room.game].maxPlayersCap);
export function viewFor(room, me, now = Date.now()) {
  const game = GAMES[room.game];
  return {
    code: room.code, game: room.game, gameName: game.name, ranked: room.ranked !== false, v: room.v, status: room.status, round: room.round || 1, now,
    cfg: room.cfg, invite: me.id === room.hostId && room.status === "lobby" && !room.startAt && !isFull(room) ? room.inv || null : null, full: room.status === "lobby" && isFull(room), visibility: room.visibility || "private", requireReady: !!room.requireReady, startAt: room.startAt || null, hostId: room.hostId, you: { id: me.id, isHost: me.id === room.hostId },
    players: room.players.map((p) => ({ id: p.id, name: p.name, score: p.score, rank: p.rank, left: !!p.left, isHost: p.id === room.hostId, ready: p.id === room.hostId || !!p.ready })),
    ...game.view(room, me),
  };
}

// `who` = { id, name } of a validated roster participant (the route checks it; names are never free text).
export async function createRoom({ gameId, who, visibility = "private", requireReady = false, ranked = true }) {
  const game = isGame(gameId) ? GAMES[gameId] : null;
  if (!game) return { error: "Permainan tidak dikenali.", code: 400 };
  if (!who) return { error: "Pilih nama anda daripada senarai.", code: 400 };
  if (isLocked(gameId)) return LOCKED();
  if (game.officialOnly) { if (ranked === false) return { error: "Permainan ini hanya untuk bilik bermarkah selepas log masuk. Mod latihan tidak tersedia.", code: 403, needLogin: true }; visibility = "private"; requireReady = requireReady === true; }
  const token = newToken(), now = Date.now();
  const host = { id: who.id, name: who.name, th: tokenHash(token), score: 0, rank: null, missed: 0, joinedAt: now };
  for (let i = 0; i < 6; i++) {
    const room = { code: newCode(), game: gameId, v: 1, status: "lobby", round: 1, cfg: { ...game.defaults }, hostId: host.id, ranked: ranked !== false, players: [host], g: null, createdAt: now, touched: now, inv: newInvite(), visibility: visibility === "public" ? "public" : "private", requireReady: requireReady === true, startAt: null, kicked: [] };
    if (game.prepare) await game.prepare(room);
    if (await db().set(GK.room(room.code), room, { nx: true, ex: TTL_SEC })) { if (isOpen(room)) { try { await db().hset(GK.openRooms, { [room.code]: now }); } catch {} } return { room, token, me: host }; }
  }
  return { error: "Gagal mencipta bilik. Cuba lagi.", code: 503 };
}

// Public, secret-free check used by invite links and the QR scanner: is this exact room still open to new players?
export async function checkInvite(code, inv) {
  if (!CODE_RE.test(code || "") || typeof inv !== "string" || inv.length < 8 || inv.length > 40) return { valid: false, reason: "malformed" };
  const room = await loadRoom(code), game = room && GAMES[room.game];
  if (!room) return { valid: false, reason: "gone" };
  if (isLocked(room.game)) return { valid: false, reason: "locked", game: room.game };
  const live = liveOf(room);
  if (room.status !== "lobby" || room.startAt || !room.inv || room.inv !== inv || live.length >= Math.min(room.cfg.maxPlayers, game.maxPlayersCap)) return { valid: false, reason: "expired", game: room.game };
  return { valid: true, game: room.game, gameName: game.name, ranked: room.ranked !== false };
}

// Universal Join: what may a visitor learn from a bare room code? Only whether it can be joined and which game/mode it is
// (no player names, no invite token, no game data). Callers rate-limit this lookup.
export async function resolveRoom(code, viewerId = "") {
  if (!CODE_RE.test(code || "")) return { valid: false, reason: "malformed" };
  const room = await loadRoom(code), game = room && GAMES[room.game];
  if (!room || !game) return { valid: false, reason: "gone" };
  const base = { game: room.game, gameName: game.name, ranked: room.ranked !== false, official: !!game.officialOnly };
  if (isLocked(room.game)) return { valid: false, reason: "locked", ...base };
  // A signed-in member of this live room (identity proven by the login cookie, never by a typed name) may always find their way back, even when it is full or started.
  if (viewerId && room.status !== "finished" && liveOf(room).some((p) => p.id === viewerId)) return { valid: true, resume: true, ...base };
  if (room.status !== "lobby" || room.startAt) return { valid: false, reason: "started", ...base };
  if (liveOf(room).length >= Math.min(room.cfg.maxPlayers, game.maxPlayersCap)) return { valid: false, reason: "full", ...base };
  return { valid: true, ...base };
}

export async function joinRoom(code, who, inv, verified = false, bound = false) {
  if (!who) return { error: "Pilih nama anda daripada senarai.", code: 400 };
  const token = newToken();
  const r = await withRoom(code, async (room) => {
    if (isLocked(room.game)) return LOCKED();
    if (room.ranked === true && !verified) return { error: "Bilik ini bermarkah. Log masuk dahulu dengan kod rahsia anda.", code: 401, needLogin: true };
    const game = GAMES[room.game];
    // SAFE RESUME: the caller's login cookie proves they ARE this member (bound), so they get a fresh token for the SAME seat (host role, readiness, score,
    // turn are untouched, no duplicate membership). The old token stops working. Never for finished rooms, kicked or departed players, or a typed name alone.
    if (bound && room.status !== "finished") {
      const mine = room.players.find((p) => p.id === who.id && !p.left);
      if (mine && !(room.kicked || []).includes(who.id)) { mine.th = tokenHash(token); await saveRoom(room); return { room, token, me: mine, resumed: true }; }
    }
    if (typeof inv === "string" && inv && (room.inv !== inv)) return { error: "Jemputan ini sudah tamat. Minta hos menghantar jemputan baharu.", code: 410, expired: true };
    if (room.status !== "lobby") return { error: "Permainan sudah bermula. Anda tidak boleh menyertai sekarang.", code: 409, started: true };
    if (room.startAt) return { error: "Permainan hampir bermula. Anda tidak boleh menyertai sekarang.", code: 409, started: true };
    if ((room.kicked || []).includes(who.id)) return { error: "Hos telah mengeluarkan anda daripada bilik ini.", code: 403 };
    const live = room.players.filter((p) => !p.left);
    if (live.length >= Math.min(room.cfg.maxPlayers, game.maxPlayersCap)) return { error: "Bilik sudah penuh.", code: 409, full: true };
    if (live.some((p) => p.id === who.id)) return { error: "Nama ini sudah berada dalam bilik ini.", code: 409, nameTaken: true };
    const me = { id: who.id, name: who.name, th: tokenHash(token), score: 0, rank: null, missed: 0, ready: false, joinedAt: Date.now() };
    room.players.push(me);
    await saveRoom(room);
    return { room, token, me };
  });
  if (r.busy) return { error: "Sistem sibuk. Cuba lagi.", code: 503 };
  if (r.gone) return { error: "Bilik tidak ditemui atau sudah tamat.", code: 404 };
  return r;
}

// When the start countdown has run out, the match begins (checked on every action and poll, under the room lock).
function beginIfDue(room, now) {
  if (room.status !== "lobby" || !room.startAt || now < room.startAt) return false;
  const at = room.startAt; room.startAt = null;
  const game = GAMES[room.game];
  if (room.players.filter((p) => !p.left).length < game.minPlayers || (game.canStart && game.canStart(room))) return true; // start cancelled: back to a normal lobby
  room.seasonAt = scheduleNow(at); // the match belongs to the event season of its authoritative START time
  game.start(room, at, shuffle, rng); // every clock of the match is anchored to the ONE authoritative start timestamp
  return true;
}
const liveOf = (room) => room.players.filter((p) => !p.left);
const notReady = (room) => liveOf(room).filter((p) => p.id !== room.hostId && !p.ready);

// All in-room actions after joining. Returns { error, code } or { room, me, result? }.
export async function roomAction(code, token, action, args = {}) {
  const r = await withRoom(code, async (room) => {
    const me = playerByToken(room, token);
    if (!me || me.left) return { error: "Sesi bilik tidak sah. Sila sertai semula.", code: 403 };
    if (isLocked(room.game)) return LOCKED();
    const game = GAMES[room.game], now = Date.now();
    const host = me.id === room.hostId;
    const needHost = () => (host ? null : { error: "Hanya hos boleh melakukan tindakan ini.", code: 403 });
    const began = beginIfDue(room, now);
    const ticked = game.tick(room, now, rng) || began; // time-outs first, so a late move is judged against the real current turn
    let result = null;
    if (game.prepare && room.status === "lobby" && (action === "start" || action === "config")) await game.prepare(room); // fresh dataset, server-side only

    if (action === "config") {
      const e = needHost(); if (e) return e;
      if (room.status !== "lobby" || room.startAt) return { error: "Tetapan hanya boleh diubah di lobi.", code: 409 };
      const c = game.cleanConfig(args.cfg, room.cfg, room.players.filter((p) => !p.left).length);
      if (c.error) return { error: c.error, code: 400 };
      room.cfg = c.cfg;
    } else if (action === "start") {
      const e = needHost(); if (e) return e;
      if (room.status !== "lobby") return { error: "Permainan sudah bermula.", code: 409 };
      if (room.startAt) return { error: "Permainan hampir bermula.", code: 409 };
      if (room.players.filter((p) => !p.left).length < game.minPlayers) return { error: `Perlu sekurang-kurangnya ${game.minPlayers} pemain.`, code: 409 };
      const why = game.canStart && game.canStart(room); if (why) return { error: why, code: 409 };
      if (room.requireReady && notReady(room).length) return { error: "Semua pemain mesti menekan Bersedia dahulu.", code: 409, notReady: notReady(room).map((p) => p.name) };
      if (args.countdown === true) room.startAt = now + COUNTDOWN_MS; // phones show the same server-timed countdown, then the match begins
      else { room.seasonAt = scheduleNow(now); game.start(room, now, shuffle, rng); }
    } else if (action === "cancelstart") {
      const e = needHost(); if (e) return e;
      if (!room.startAt) return { error: "Tiada kiraan detik untuk dibatalkan.", code: 409 };
      room.startAt = null;
    } else if (action === "ready") {
      if (room.status !== "lobby") return { error: "Permainan sudah bermula.", code: 409 };
      if (room.startAt) return { error: "Permainan hampir bermula.", code: 409 };
      me.ready = args.ready === true;
    } else if (action === "roomopts") { // host: public/private room, and whether everyone must press Ready
      const e = needHost(); if (e) return e;
      if (room.status !== "lobby" || room.startAt) return { error: "Tetapan hanya boleh diubah di lobi.", code: 409 };
      if (args.visibility !== undefined) { if (args.visibility !== "public" && args.visibility !== "private") return { error: "Pilihan bilik tidak sah.", code: 400 }; room.visibility = args.visibility; }
      if (args.requireReady !== undefined) { if (typeof args.requireReady !== "boolean") return { error: "Pilihan bilik tidak sah.", code: 400 }; room.requireReady = args.requireReady; }
    } else if (action === "kick") { // host removes a player before the match starts; that player cannot rejoin this room
      const e = needHost(); if (e) return e;
      if (room.status !== "lobby" || room.startAt) return { error: "Pemain hanya boleh dikeluarkan di lobi.", code: 409 };
      const target = typeof args.pid === "string" ? room.players.find((p) => p.id === args.pid && !p.left) : null;
      if (!target) return { error: "Pemain tidak ditemui.", code: 404 };
      if (target.id === me.id) return { error: "Hos tidak boleh mengeluarkan diri sendiri.", code: 400 };
      room.players = room.players.filter((p) => p.id !== target.id); (room.kicked = room.kicked || []).push(target.id);
    } else if (action === "again") {
      const e = needHost(); if (e) return e;
      if (room.status !== "finished") return { error: "Permainan belum tamat.", code: 409 };
      game.reset(room);
      if (game.prepare) await game.prepare(room);
      room.rec = 0; room.startAt = null;
      room.players.forEach((p) => { p.ready = false; });
    } else if (action === "close") {
      const e = needHost(); if (e) return e;
      await dropRoom(code);
      return { closed: true };
    } else if (action === "leave") {
      if (room.status === "lobby") {
        room.players = room.players.filter((p) => p.id !== me.id);
        if (!room.players.length) { await dropRoom(code); return { closed: true }; }
        if (host) room.hostId = room.players[0].id; // the longest-waiting player becomes host
        if (room.startAt && room.players.length < game.minPlayers) room.startAt = null;
      } else {
        me.left = true;
        const live = room.players.filter((p) => !p.left);
        if (!live.length) { await dropRoom(code); return { closed: true }; }
        if (host) room.hostId = live[0].id;
        game.onLeave(room, me.id, now, rng);
      }
    } else {
      const res = game.act(room, me.id, action, args, now, rollDie, rng);
      if (res.error) { if (ticked) await saveRoom(room); return res; } // keep any time-out skips that were just applied
      result = res;
    }
    await saveRoom(room);
    return { room, me, result };
  });
  if (r.busy) return { error: "Sistem sibuk. Cuba lagi.", code: 503 };
  if (r.gone) return { error: "Bilik tidak ditemui atau sudah tamat.", code: 404 };
  return r;
}

// Polling read. If a turn has timed out, applies the skip (once; losers of the lock just read).
export async function readRoom(code, token) {
  let room = await loadRoom(code);
  if (!room) return { error: "Bilik tidak ditemui atau sudah tamat.", code: 404 };
  let me = playerByToken(room, token);
  if (!me || me.left) return { error: "Sesi bilik tidak sah.", code: 403 };
  const now = Date.now();
  if (room.status === "finished" && !room.rec) { // retry a leaderboard write that failed earlier
    const r = await tryWithRoom(code, async (fresh) => { if (fresh.status === "finished" && !fresh.rec) await saveRoom(fresh); return fresh; });
    if (r) room = r;
  }
  if (room.status === "lobby" && room.startAt && now >= room.startAt) {
    const r = await tryWithRoom(code, async (fresh) => { if (beginIfDue(fresh, Date.now())) await saveRoom(fresh); return fresh; });
    if (r) { room = r; me = playerByToken(room, token) || me; }
  }
  if (room.status === "playing" && now >= room.g.deadline) {
    const r = await tryWithRoom(code, async (fresh) => { if (GAMES[fresh.game].tick(fresh, Date.now(), rng)) await saveRoom(fresh); return fresh; });
    if (r) { room = r; me = playerByToken(room, token) || me; }
  }
  return { room, me, now };
}

// Public "Open Rooms": minimal info only (game, host name, slots, code). Private rooms are never indexed. Every indexed room is
// re-checked here, so expired, started, counting-down or full rooms never appear (stale index entries are removed on the way).
export async function listOpenRooms(gameId, limit = 20) {
  const d = db(), idx = (await d.hgetall(GK.openRooms)) || {}, out = [], now = Date.now();
  for (const code of Object.keys(idx).slice(0, 100)) {
    const room = CODE_RE.test(code) ? await loadRoom(code) : null;
    const game = room && GAMES[room.game];
    const live = room ? liveOf(room) : [];
    const fresh = room && now - (room.touched || 0) < TTL_SEC * 1000;
    if (!room || !fresh || !isOpen(room) || live.length >= Math.min(room.cfg.maxPlayers, game.maxPlayersCap)) { try { await d.hdel(GK.openRooms, code); } catch {} continue; }
    if (gameId && room.game !== gameId) continue;
    const host = room.players.find((p) => p.id === room.hostId);
    out.push({ code, game: room.game, gameName: game.name, host: host ? host.name : "", players: live.length, max: Math.min(room.cfg.maxPlayers, game.maxPlayersCap), t: room.touched });
  }
  return out.sort((a, b) => b.t - a.t).slice(0, limit).map(({ t, ...r }) => r);
}
