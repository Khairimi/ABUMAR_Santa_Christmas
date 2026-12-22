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
import { recordMatch } from "./matches";

export const GAMES = { dice, gifts, number, quiz, emoji };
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
  if (room.status === "finished" && !room.rec) { try { await recordMatch(room); room.rec = 1; } catch {} }
  await persist(room);
};
const persist = async (room) => { room.v = (room.v || 0) + 1; room.touched = Date.now(); await db().set(GK.room(room.code), room, { ex: TTL_SEC }); };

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
export function viewFor(room, me, now = Date.now()) {
  const game = GAMES[room.game];
  return {
    code: room.code, game: room.game, gameName: game.name, v: room.v, status: room.status, round: room.round || 1, now,
    cfg: room.cfg, hostId: room.hostId, you: { id: me.id, isHost: me.id === room.hostId },
    players: room.players.map((p) => ({ id: p.id, name: p.name, score: p.score, rank: p.rank, left: !!p.left, isHost: p.id === room.hostId })),
    ...game.view(room, me),
  };
}

// `who` = { id, name } of a validated roster participant (the route checks it; names are never free text).
export async function createRoom({ gameId, who }) {
  const game = isGame(gameId) ? GAMES[gameId] : null;
  if (!game) return { error: "Permainan tidak dikenali.", code: 400 };
  if (!who) return { error: "Pilih nama anda daripada senarai.", code: 400 };
  const token = newToken(), now = Date.now();
  const host = { id: who.id, name: who.name, th: tokenHash(token), score: 0, rank: null, missed: 0, joinedAt: now };
  for (let i = 0; i < 6; i++) {
    const room = { code: newCode(), game: gameId, v: 1, status: "lobby", round: 1, cfg: { ...game.defaults }, hostId: host.id, players: [host], g: null, createdAt: now, touched: now };
    if (await db().set(GK.room(room.code), room, { nx: true, ex: TTL_SEC })) return { room, token, me: host };
  }
  return { error: "Gagal mencipta bilik. Cuba lagi.", code: 503 };
}

export async function joinRoom(code, who) {
  if (!who) return { error: "Pilih nama anda daripada senarai.", code: 400 };
  const token = newToken();
  const r = await withRoom(code, async (room) => {
    const game = GAMES[room.game];
    if (room.status !== "lobby") return { error: "Permainan sudah bermula. Anda tidak boleh menyertai sekarang.", code: 409, started: true };
    const live = room.players.filter((p) => !p.left);
    if (live.length >= Math.min(room.cfg.maxPlayers, game.maxPlayersCap)) return { error: "Bilik sudah penuh.", code: 409, full: true };
    if (live.some((p) => p.id === who.id)) return { error: "Nama ini sudah berada dalam bilik ini.", code: 409, nameTaken: true };
    const me = { id: who.id, name: who.name, th: tokenHash(token), score: 0, rank: null, missed: 0, joinedAt: Date.now() };
    room.players.push(me);
    await saveRoom(room);
    return { room, token, me };
  });
  if (r.busy) return { error: "Sistem sibuk. Cuba lagi.", code: 503 };
  if (r.gone) return { error: "Bilik tidak ditemui atau sudah tamat.", code: 404 };
  return r;
}

// All in-room actions after joining. Returns { error, code } or { room, me, result? }.
export async function roomAction(code, token, action, args = {}) {
  const r = await withRoom(code, async (room) => {
    const me = playerByToken(room, token);
    if (!me || me.left) return { error: "Sesi bilik tidak sah. Sila sertai semula.", code: 403 };
    const game = GAMES[room.game], now = Date.now();
    const host = me.id === room.hostId;
    const needHost = () => (host ? null : { error: "Hanya hos boleh melakukan tindakan ini.", code: 403 });
    const ticked = game.tick(room, now, rng); // time-outs first, so a late move is judged against the real current turn
    let result = null;

    if (action === "config") {
      const e = needHost(); if (e) return e;
      if (room.status !== "lobby") return { error: "Tetapan hanya boleh diubah di lobi.", code: 409 };
      const c = game.cleanConfig(args.cfg, room.cfg, room.players.filter((p) => !p.left).length);
      if (c.error) return { error: c.error, code: 400 };
      room.cfg = c.cfg;
    } else if (action === "start") {
      const e = needHost(); if (e) return e;
      if (room.status !== "lobby") return { error: "Permainan sudah bermula.", code: 409 };
      if (room.players.filter((p) => !p.left).length < game.minPlayers) return { error: `Perlu sekurang-kurangnya ${game.minPlayers} pemain.`, code: 409 };
      const why = game.canStart && game.canStart(room); if (why) return { error: why, code: 409 };
      game.start(room, now, shuffle, rng);
    } else if (action === "again") {
      const e = needHost(); if (e) return e;
      if (room.status !== "finished") return { error: "Permainan belum tamat.", code: 409 };
      game.reset(room);
      room.rec = 0;
    } else if (action === "close") {
      const e = needHost(); if (e) return e;
      await db().del(GK.room(code));
      return { closed: true };
    } else if (action === "leave") {
      if (room.status === "lobby") {
        room.players = room.players.filter((p) => p.id !== me.id);
        if (!room.players.length) { await db().del(GK.room(code)); return { closed: true }; }
        if (host) room.hostId = room.players[0].id; // the longest-waiting player becomes host
      } else {
        me.left = true;
        const live = room.players.filter((p) => !p.left);
        if (!live.length) { await db().del(GK.room(code)); return { closed: true }; }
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
  if (room.status === "playing" && now >= room.g.deadline) {
    const r = await tryWithRoom(code, async (fresh) => { if (GAMES[fresh.game].tick(fresh, Date.now(), rng)) await saveRoom(fresh); return fresh; });
    if (r) { room = r; me = playerByToken(room, token) || me; }
  }
  return { room, me, now };
}
