// Family Dice Race: pure rules (no I/O), so they can be unit-tested and a future game can follow the same module shape.
// A game module exports: id, name, defaults, cleanConfig, start, act, tick, isOver (see lib/rooms/engine.js).
export const FORMATS = { first: "Pemenang Pertama", top3: "3 Terbaik", full: "Kedudukan Penuh" };
export const LIMITS = { target: [10, 200], maxPlayers: [2, 23], turnSec: [5, 60] };
export const MIN_PLAYERS = 2;
export const defaults = { target: 50, maxPlayers: 10, turnSec: 15, format: "top3" };

const int = (v) => (typeof v === "number" && Number.isInteger(v) ? v : typeof v === "string" && /^\d+$/.test(v) ? Number(v) : NaN);

// Validates host settings. Returns { cfg } or { error }.
export function cleanConfig(input, current, playerCount = 0) {
  const c = { ...current };
  const inp = input && typeof input === "object" ? input : {};
  for (const k of ["target", "maxPlayers", "turnSec"]) {
    if (inp[k] === undefined) continue;
    const n = int(inp[k]);
    const [lo, hi] = LIMITS[k];
    if (!(n >= lo && n <= hi)) return { error: `${{ target: "Mata sasaran", maxPlayers: "Bilangan pemain", turnSec: "Masa giliran" }[k]} mesti antara ${lo} dan ${hi}.` };
    c[k] = n;
  }
  if (inp.format !== undefined) {
    if (!FORMATS[inp.format]) return { error: "Format pemenang tidak sah." };
    c.format = inp.format;
  }
  if (c.maxPlayers < playerCount) return { error: `Sudah ada ${playerCount} pemain. Bilangan pemain tidak boleh kurang.` };
  return { cfg: c };
}

const byId = (room, id) => room.players.find((p) => p.id === id);
const contenders = (room) => room.players.filter((p) => !p.left && p.rank == null && room.g.order.includes(p.id));
const required = (room) => {
  const n = room.g.order.length;
  return room.cfg.format === "first" ? 1 : room.cfg.format === "top3" ? Math.min(3, n) : n;
};
export const winnersNeeded = required;

function nextIdx(room, from) {
  const { order } = room.g;
  for (let k = 1; k <= order.length; k++) {
    const j = (from + k) % order.length;
    const p = byId(room, order[j]);
    if (p && !p.left && p.rank == null) return j;
  }
  return -1;
}

export function isOver(room) {
  const g = room.g;
  if (g.finished.length >= required(room)) return true;
  return contenders(room).length === 0;
}

function finish(room, now) {
  const g = room.g;
  // The last player standing is ranked automatically when more places are still needed.
  const left = contenders(room);
  if (g.finished.length < required(room) && left.length === 1) {
    left[0].rank = g.finished.length + 1;
    g.finished.push(left[0].id);
  }
  room.status = "finished";
  g.endedAt = now;
  const done = g.finished.map((id) => byId(room, id));
  const rest = room.players.filter((p) => p.rank == null && g.order.includes(p.id)).sort((a, b) => b.score - a.score || a.joinedAt - b.joinedAt);
  g.ranking = [...done.map((p) => ({ id: p.id, name: p.name, score: p.score, rank: p.rank, reached: true })), ...rest.map((p, i) => ({ id: p.id, name: p.name, score: p.score, rank: done.length + i + 1, reached: false }))];
}

function advance(room, now, from) {
  const g = room.g;
  const nxt = nextIdx(room, from);
  if (nxt < 0) return finish(room, now);
  g.idx = nxt; g.turnNo += 1; g.startedAt = now; g.deadline = now + room.cfg.turnSec * 1000;
}

// Lobby -> playing: random turn order (CSPRNG supplied by the caller), everybody back to 0.
export function start(room, now, shuffle) {
  const ready = room.players.filter((p) => !p.left);
  room.players = room.players.filter((p) => !p.left);
  room.players.forEach((p) => { p.score = 0; p.rank = null; p.missed = 0; });
  room.g = { order: shuffle(ready.map((p) => p.id)), idx: 0, turnNo: 1, startedAt: now, deadline: now + room.cfg.turnSec * 1000, last: null, seq: 0, finished: [], endedAt: null, ranking: null };
  room.status = "playing";
}

// One roll. The caller has already checked the token and the lock; this checks the TURN and applies the points.
// `value` is produced by the server (1-6). Returns { error, code } or { ok, value }.
export function act(room, pid, action, args, now, rollFn) {
  if (action !== "roll") return { error: "Tindakan tidak sah.", code: 400 };
  if (room.status !== "playing") return { error: "Permainan belum bermula atau sudah tamat.", code: 409 };
  const g = room.g;
  if (g.order[g.idx] !== pid) return { error: "Bukan giliran anda.", code: 409, notYourTurn: true };
  if (args.turnNo !== g.turnNo) return { error: "Giliran ini sudah dimainkan.", code: 409, stale: true };
  const p = byId(room, pid);
  const value = rollFn();
  p.score += value; p.missed = 0;
  g.seq += 1;
  g.last = { seq: g.seq, pid, value, type: "roll", turnNo: g.turnNo, at: now };
  if (p.score >= room.cfg.target) { p.rank = g.finished.length + 1; g.finished.push(pid); g.last.reached = true; }
  if (isOver(room)) finish(room, now);
  else advance(room, now, g.idx);
  return { ok: true, value };
}

// Automatic skipping of turns whose time has run out. Returns true if anything changed.
export function tick(room, now) {
  if (room.status !== "playing") return false;
  const g = room.g;
  let changed = false, n = 0;
  while (room.status === "playing" && now >= g.deadline) {
    const p = byId(room, g.order[g.idx]);
    if (p) p.missed = (p.missed || 0) + 1;
    g.seq += 1; g.last = { seq: g.seq, pid: g.order[g.idx], value: 0, type: "skip", turnNo: g.turnNo, at: g.deadline };
    changed = true;
    n += 1;
    // Everyone gets skipped at most once per round of catching up; after that the clock restarts from now.
    const base = n > g.order.length ? now : g.deadline;
    if (isOver(room)) { finish(room, now); break; }
    advance(room, base, g.idx);
  }
  return changed;
}

// A player leaves in the middle of a game: skipped from now on.
export function onLeave(room, pid, now) {
  if (room.status !== "playing") return;
  const g = room.g;
  const wasTurn = g.order[g.idx] === pid;
  if (isOver(room)) return finish(room, now);
  if (wasTurn) advance(room, now, g.idx);
}

export function reset(room) {
  room.status = "lobby"; room.g = null; room.round = (room.round || 1) + 1;
  room.players = room.players.filter((p) => !p.left);
  room.players.forEach((p) => { p.score = 0; p.rank = null; p.missed = 0; });
}

// Game-specific part of the public view.
export function view(room) {
  const g = room.g;
  if (!g) return { required: null };
  return {
    required: required(room),
    turn: room.status === "playing" ? { playerId: g.order[g.idx], turnNo: g.turnNo, startedAt: g.startedAt, deadline: g.deadline } : null,
    order: g.order,
    last: g.last,
    finished: g.finished,
    ranking: room.status === "finished" ? g.ranking : null,
  };
}

export default { id: "dice", name: "Family Dice Race", minPlayers: MIN_PLAYERS, maxPlayersCap: LIMITS.maxPlayers[1], defaults, cleanConfig, start, act, tick, onLeave, isOver, reset, view };
