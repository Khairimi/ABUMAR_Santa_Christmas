// Mystery Gift Battle: pure rules (no I/O). Same module shape as dice.js (see lib/rooms/engine.js).
// Each round hides a fresh pool of boxes (players + 2). Every player opens ONE box per round, in turn.
// The server decides what is inside; the browser only ever learns a box's content after somebody opened it.
// Points are fictional game points. Scores may go below zero.
//
// Winning rule: highest total after all rounds. Deterministic tie-break, in this order:
//   1) more bonus boxes opened  2) fewer penalty boxes opened  3) joined the room earlier.
export const LIMITS = { rounds: [1, 10], maxPlayers: [2, 23], turnSec: [5, 60] };
export const MIN_PLAYERS = 2;
export const defaults = { rounds: 3, maxPlayers: 10, turnSec: 15 };
export const BONUS = 50, PENALTIES = [-10, -20, -30], POSITIVES = [10, 15, 20, 25, 30];
const IDLE_LIMIT = 3; // everybody missing 3 turns in a row ends (abandons) the game

const int = (v) => (typeof v === "number" && Number.isInteger(v) ? v : typeof v === "string" && /^-?\d+$/.test(v) ? Number(v) : NaN);
const NAMES = { rounds: "Bilangan pusingan", maxPlayers: "Bilangan pemain", turnSec: "Masa giliran" };

export function cleanConfig(input, current, playerCount = 0) {
  const c = { ...current };
  const inp = input && typeof input === "object" ? input : {};
  for (const k of ["rounds", "maxPlayers", "turnSec"]) {
    if (inp[k] === undefined) continue;
    const n = int(inp[k]); const [lo, hi] = LIMITS[k];
    if (!(n >= lo && n <= hi)) return { error: `${NAMES[k]} mesti antara ${lo} dan ${hi}.` };
    c[k] = n;
  }
  if (c.maxPlayers < playerCount) return { error: `Sudah ada ${playerCount} pemain. Bilangan pemain tidak boleh kurang.` };
  return { cfg: c };
}

const byId = (room, id) => room.players.find((p) => p.id === id);
const active = (room) => room.players.filter((p) => !p.left);

export function makePool(n, rng) {
  const size = n + 2, bonus = Math.ceil(size / 8), pen = Math.floor(size / 4), pool = [];
  for (let i = 0; i < bonus; i++) pool.push({ v: BONUS, kind: "bonus" });
  for (let i = 0; i < pen; i++) pool.push({ v: PENALTIES[rng.int(0, PENALTIES.length)], kind: "penalty" });
  while (pool.length < size) pool.push({ v: POSITIVES[rng.int(0, POSITIVES.length)], kind: "points" });
  return rng.shuffle(pool);
}

function startRound(room, now, rng) {
  const g = room.g, k = (g.round - 1) % g.order.length;
  g.roundOrder = [...g.order.slice(k), ...g.order.slice(0, k)].filter((id) => { const p = byId(room, id); return p && !p.left; });
  g.pool = makePool(g.roundOrder.length, rng); g.opened = {}; g.idx = 0;
  g.turnNo += 1; g.startedAt = now; g.deadline = now + room.cfg.turnSec * 1000;
}

function rank(room) {
  const g = room.g;
  return [...room.players.filter((p) => g.order.includes(p.id))].sort((a, b) =>
    b.score - a.score || g.stats[b.id].bonus - g.stats[a.id].bonus || g.stats[a.id].pen - g.stats[b.id].pen || a.joinedAt - b.joinedAt);
}

function finish(room, now, aborted = false) {
  const g = room.g, order = rank(room);
  room.status = "finished"; g.endedAt = now; g.aborted = aborted;
  g.ranking = order.map((p, i) => ({ id: p.id, name: p.name, score: p.score, rank: i + 1, bonus: g.stats[p.id].bonus, penalties: g.stats[p.id].pen, left: !!p.left }));
  order.forEach((p, i) => { p.rank = i + 1; });
  const done = g.ranking.filter((r) => !r.left);
  g.result = aborted || done.length < 2 ? null : { results: done.map((r, i) => ({ pid: r.id, name: r.name, score: r.score, rank: i + 1 })), settings: { rounds: room.cfg.rounds } };
}

// Moves on after a pick or a skipped turn: next player this round, or the next round, or the end.
function advance(room, now, rng, base = now) {
  const g = room.g;
  let j = g.idx + 1;
  while (j < g.roundOrder.length && (byId(room, g.roundOrder[j]) || {}).left) j++;
  if (j < g.roundOrder.length) { g.idx = j; g.turnNo += 1; g.startedAt = base; g.deadline = base + room.cfg.turnSec * 1000; return; }
  if (g.round >= room.cfg.rounds || active(room).length < 2) return finish(room, now);
  g.round += 1; startRound(room, base, rng);
}

export function start(room, now, shuffle, rng) {
  room.players = room.players.filter((p) => !p.left);
  room.players.forEach((p) => { p.score = 0; p.rank = null; p.missed = 0; });
  const order = shuffle(room.players.map((p) => p.id));
  room.g = { order, round: 1, roundOrder: [], pool: [], opened: {}, idx: 0, turnNo: 0, startedAt: now, deadline: now, last: null, seq: 0, stats: Object.fromEntries(order.map((id) => [id, { bonus: 0, pen: 0 }])), endedAt: null, ranking: null, result: null, aborted: false };
  room.status = "playing";
  startRound(room, now, rng);
}

export function act(room, pid, action, args, now, _roll, rng) {
  if (action !== "pick") return { error: "Tindakan tidak sah.", code: 400 };
  if (room.status !== "playing") return { error: "Permainan belum bermula atau sudah tamat.", code: 409 };
  const g = room.g;
  if (g.roundOrder[g.idx] !== pid) return { error: "Bukan giliran anda.", code: 409, notYourTurn: true };
  if (args.turnNo !== g.turnNo) return { error: "Giliran ini sudah dimainkan.", code: 409, stale: true };
  const box = int(args.box);
  if (!(box >= 0 && box < g.pool.length)) return { error: "Pilih kotak yang sah.", code: 400 };
  if (g.opened[box]) return { error: "Kotak ini sudah dibuka. Pilih kotak lain.", code: 409 }; // the turn is NOT used up
  const { v, kind } = g.pool[box], p = byId(room, pid);
  g.opened[box] = { by: pid, v, kind };
  p.score += v; p.missed = 0;
  if (kind === "bonus") g.stats[pid].bonus += 1;
  if (kind === "penalty") g.stats[pid].pen += 1;
  g.seq += 1; g.last = { seq: g.seq, type: "pick", pid, box, value: v, kind, round: g.round, turnNo: g.turnNo, at: now };
  advance(room, now, rng);
  return { ok: true, value: v };
}

const allIdle = (room) => active(room).every((p) => (p.missed || 0) >= IDLE_LIMIT);

export function tick(room, now, rng) {
  if (room.status !== "playing") return false;
  const g = room.g;
  let changed = false, n = 0;
  while (room.status === "playing" && now >= g.deadline) {
    const pid = g.roundOrder[g.idx], p = byId(room, pid);
    if (p) p.missed = (p.missed || 0) + 1;
    g.seq += 1; g.last = { seq: g.seq, type: "skip", pid, round: g.round, turnNo: g.turnNo, at: g.deadline };
    changed = true; n += 1;
    if (allIdle(room)) { finish(room, now, true); break; }
    advance(room, now, rng, n > g.order.length * 2 ? now : g.deadline);
  }
  return changed;
}

export function onLeave(room, pid, now, rng) {
  if (room.status !== "playing") return;
  const g = room.g;
  if (active(room).length < 2) return finish(room, now, true);
  if (g.roundOrder[g.idx] === pid) advance(room, now, rng);
}
export const isOver = (room) => room.status === "finished";

export function reset(room) {
  room.status = "lobby"; room.g = null; room.round = (room.round || 1) + 1;
  room.players = room.players.filter((p) => !p.left);
  room.players.forEach((p) => { p.score = 0; p.rank = null; p.missed = 0; });
}

// Public view. Hidden box contents (g.pool) are NEVER included: only boxes somebody already opened show their content.
export function view(room) {
  const g = room.g;
  if (!g) return { required: null };
  return {
    required: null, rounds: room.cfg.rounds, round: g.round,
    turn: room.status === "playing" ? { playerId: g.roundOrder[g.idx], turnNo: g.turnNo, startedAt: g.startedAt, deadline: g.deadline } : null,
    order: g.roundOrder,
    boxes: room.status === "playing" ? g.pool.map((_, i) => (g.opened[i] ? { i, open: true, by: g.opened[i].by, v: g.opened[i].v, kind: g.opened[i].kind } : { i, open: false })) : [],
    last: g.last,
    ranking: room.status === "finished" ? g.ranking : null,
    aborted: room.status === "finished" ? !!g.aborted : false,
  };
}

export default { id: "gifts", name: "Mystery Gift Battle", minPlayers: MIN_PLAYERS, maxPlayersCap: LIMITS.maxPlayers[1], defaults, cleanConfig, start, act, tick, onLeave, isOver, reset, view };
