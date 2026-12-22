// Server-only storage. Production uses Upstash Redis (set up from the Vercel dashboard).
// An in-memory fallback exists ONLY for local development/testing and is refused in production,
// so a misconfigured deployment can never silently lose or fake data.
import { Redis } from "@upstash/redis";

const P = "ss26:"; // Gift Exchange namespace
const G = "ssgame:"; // game / leaderboard namespace (kept completely separate)

function makeMemory() {
  const m = new Map(); // key -> { v: json string, exp: ms | null }
  const h = new Map(); // key -> Map(field -> json string)
  const alive = (k) => {
    const e = m.get(k);
    if (!e) return null;
    if (e.exp && e.exp <= Date.now()) { m.delete(k); return null; }
    return e;
  };
  const hash = (k, create) => {
    if (!h.has(k) && create) h.set(k, new Map());
    return h.get(k) || null;
  };
  const self = {
    async get(k) { const e = alive(k); return e ? JSON.parse(e.v) : null; },
    async getdel(k) { const e = alive(k); m.delete(k); return e ? JSON.parse(e.v) : null; },
    async mget(...ks) { return ks.map((k) => { const e = alive(k); return e ? JSON.parse(e.v) : null; }); },
    async set(k, v, opts = {}) {
      if (opts.nx && alive(k)) return null;
      m.set(k, { v: JSON.stringify(v), exp: opts.ex ? Date.now() + opts.ex * 1000 : null });
      return "OK";
    },
    async del(k) { const had = m.delete(k) || h.delete(k); return had ? 1 : 0; },
    async incr(k) {
      const e = alive(k);
      const n = (e ? JSON.parse(e.v) : 0) + 1;
      m.set(k, { v: JSON.stringify(n), exp: e ? e.exp : null });
      return n;
    },
    async expire(k, s) { const e = alive(k); if (e) e.exp = Date.now() + s * 1000; return e ? 1 : 0; },
    async ttl(k) { const e = alive(k); if (!e) return -2; return e.exp ? Math.ceil((e.exp - Date.now()) / 1000) : -1; },
    async hget(k, f) { const x = hash(k); const v = x && x.get(f); return v === undefined || v === null ? null : JSON.parse(v); },
    async hset(k, obj) { const x = hash(k, true); for (const [f, v] of Object.entries(obj)) x.set(f, JSON.stringify(v)); return Object.keys(obj).length; },
    async hsetnx(k, f, v) { const x = hash(k, true); if (x.has(f)) return 0; x.set(f, JSON.stringify(v)); return 1; },
    async hgetall(k) { const x = hash(k); if (!x || !x.size) return null; const o = {}; for (const [f, v] of x) o[f] = JSON.parse(v); return o; },
    async hdel(k, ...fs) { const x = hash(k); let n = 0; if (x) for (const f of fs) if (x.delete(f)) n++; return n; },
    async hlen(k) { const x = hash(k); return x ? x.size : 0; },
    // Transaction: queued commands run back to back with nothing in between (like Redis MULTI/EXEC).
    multi() {
      const q = [];
      const t = {};
      for (const n of ["set", "del", "hdel", "hset", "hsetnx", "incr", "expire"]) t[n] = (...a) => { q.push([n, a]); return t; };
      t.exec = async () => { const out = []; for (const [n, a] of q) out.push(await self[n](...a)); return out; };
      return t;
    },
  };
  return self;
}

// Supported variable-name pairs, in priority order. A URL is only ever used with the token
// from the SAME pair, never mixed across pairs. The first pair with BOTH values set wins.
export const REDIS_ENV_PAIRS = [
  ["UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN"],
  ["KV_REST_API_URL", "KV_REST_API_TOKEN"],
  ["SANTA_KV_REST_API_URL", "SANTA_KV_REST_API_TOKEN"],
];

export function redisConfig(env = process.env) {
  for (const [u, t] of REDIS_ENV_PAIRS) {
    const url = (env[u] || "").trim();
    const token = (env[t] || "").trim();
    if (url && token) return { url, token, urlVar: u };
  }
  return null;
}

let client;
export function db() {
  if (client) return client;
  const cfg = redisConfig();
  if (cfg) {
    const { url, token } = cfg;
    client = new Redis({ url, token, retry: { retries: 1, backoff: () => 200 } });
  } else if (process.env.NODE_ENV !== "production") {
    globalThis.__ss26mem = globalThis.__ss26mem || makeMemory();
    client = globalThis.__ss26mem;
  } else {
    const e = new Error("DB_NOT_CONFIGURED");
    e.code = "DB_NOT_CONFIGURED";
    throw e;
  }
  return client;
}

export const isMemoryStore = () => !redisConfig();

// Gift Exchange keys (ss26:*). Existing production keys keep their names so nothing is reset.
export const K = {
  names: P + "names",
  assign: P + "assign",
  drawnAt: P + "drawnAt",
  event: P + "event", // gift exchange date/time (set by admin)
  pin: (id) => P + "pin:" + id,
  pinfp: P + "pinfp", // hash: keyed PIN fingerprint -> participant id (atomic uniqueness)
  pinlock: P + "pinlock", // short admin-operation lock
  viewed: (id) => P + "viewed:" + id,
  tries: (id) => P + "tries:" + id,
  lock: (id) => P + "lock:" + id, // lockout starts at the 5th wrong PIN and lasts LOCK_SECONDS
  tok: (hash) => P + "tok:" + hash, // short-lived reveal token (stored hashed)
  ipTries: (ip) => P + "iptries:" + ip,
  adminIp: (ip) => P + "adminip:" + ip,
  adminAll: P + "adminall",
  // participant removal / assignment repair
  removed: P + "removed", // hash: id -> { at }  (participants who withdrew; never deleted, only hidden)
  epoch: P + "epoch", // counter, bumped by a repair so every older reveal token stops working
  maint: P + "maint", // short "maintenance" lock: reveals pause for a few seconds while a repair is applied
  assignPrev: P + "assign:prev", // backup of the assignment map taken just before a repair
  repairLog: P + "repairlog", // list of past repairs (ids only, no recipients)
  repairPlan: (id) => P + "repairplan:" + id, // a previewed plan waiting for confirmation (expires)
  // Mystery Giver reveal ("Siapa Pemberi Hadiah Saya?"): its own schedule and its own reveal status
  santaAt: P + "santa:at", // admin override of the unlock time (absent = built-in default)
  santaSeen: (id) => P + "santaseen:" + id, // when this person opened their Mystery Giver (separate from K.viewed)
};

// Game keys (ssgame:*). The game APIs import ONLY this and never read K.* above.
export const GK = {
  board: (game) => G + "lb:" + game,
  run: (id) => G + "run:" + id, // single-player run stamped by the server at START (game + season), short-lived
  runDone: (id) => G + "rundone:" + id, // one completion per run (idempotent)
  spRuns: G + "spruns", // completed single-player runs (field = run id): the verified basis for single-player XP
  avatar: (pid) => G + "avatar:" + pid, // ONE re-encoded 256x256 WebP per participant (base64), only served under the privacy rules in lib/avatar.js
  profile: (pid) => G + "profile:" + pid, // optional nickname/banner chosen by the owner (no private data)
  boardEv: (game) => G + "lbev:" + game, // single-player scores of the event season (history board stays untouched)
  rate: (ip) => G + "rate:" + ip,
  // multiplayer rooms (game namespace only; nothing here is ever shared with Gift Exchange keys)
  room: (code) => G + "room:" + code,
  roomLock: (code) => G + "roomlock:" + code,
  openRooms: G + "openrooms", // index of PUBLIC lobby rooms (code -> last update); rooms are re-checked when listed
  feedback: G + "feedback", // one rating/comment per signed-in participant (field = pid)
  family: G + "family", // family-only accounts (id f01 = Emi): hashed credential + display name. NOT gift/draw/event participants
  bday: G + "bday", // admin-imported, consented birthday subjects for Guess Family Birthday (SERVER ONLY: no API returns the dates)
  diceMatches: G + "matches:dice", // completed Family Dice Race matches (one field per match id)
};
