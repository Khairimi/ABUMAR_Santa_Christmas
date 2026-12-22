// Guess the Secret Number: pure rules (no I/O). Same module shape as dice.js (see lib/rooms/engine.js).
// The server draws a secret integer in the host's range. Players guess in turn and get a higher/lower hint.
// The secret is only revealed after a correct guess (g.secret is never part of view()). A correct guess wins the round
// and starts a new round with a NEW secret; first to the host's target number of round wins takes the match.
//
// Ranking / tie-break (deterministic): 1) more round wins  2) fewer guesses made in the whole match  3) joined earlier.
export const LIMITS = { min: [0, 9000], max: [10, 10000], wins: [1, 10], maxPlayers: [2, 23], turnSec: [5, 60] };
export const MIN_PLAYERS = 2;
export const defaults = { min: 1, max: 100, wins: 3, maxPlayers: 10, turnSec: 20 };
const IDLE_LIMIT = 3;
const int = (v) => (typeof v === "number" && Number.isInteger(v) ? v : typeof v === "string" && /^-?\d+$/.test(v) ? Number(v) : NaN);
const NAMES = { min: "Nombor terkecil", max: "Nombor terbesar", wins: "Kemenangan pusingan", maxPlayers: "Bilangan pemain", turnSec: "Masa giliran" };

export function cleanConfig(input, current, playerCount = 0) {
  const c = { ...current };
  const inp = input && typeof input === "object" ? input : {};
  for (const k of ["min", "max", "wins", "maxPlayers", "turnSec"]) {
    if (inp[k] === undefined) continue;
    const n = int(inp[k]); const [lo, hi] = LIMITS[k];
    if (!(n >= lo && n <= hi)) return { error: `${NAMES[k]} mesti antara ${lo} dan ${hi}.` };
    c[k] = n;
  }
  if (c.max - c.min < 9) return { error: "Julat nombor mesti mengandungi sekurang-kurangnya 10 nombor." };
  if (c.maxPlayers < playerCount) return { error: `Sudah ada ${playerCount} pemain. Bilangan pemain tidak boleh kurang.` };
  return { cfg: c };
}

const byId = (room, id) => room.players.find((p) => p.id === id);
const active = (room) => room.players.filter((p) => !p.left);

function newRound(room, rng) { const g = room.g; g.secret = rng.int(room.cfg.min, room.cfg.max + 1); g.guesses = []; }

function rank(room) {
  const g = room.g;
  return [...room.players.filter((p) => g.order.includes(p.id))].sort((a, b) => b.score - a.score || g.tries[a.id] - g.tries[b.id] || a.joinedAt - b.joinedAt);
}
function finish(room, now, aborted = false) {
  const g = room.g, order = rank(room);
  room.status = "finished"; g.endedAt = now; g.aborted = aborted; g.secret = null;
  g.ranking = order.map((p, i) => ({ id: p.id, name: p.name, score: p.score, rank: i + 1, tries: g.tries[p.id], left: !!p.left }));
  order.forEach((p, i) => { p.rank = i + 1; });
  const done = g.ranking.filter((r) => !r.left);
  g.result = aborted || done.length < 2 ? null : { results: done.map((r, i) => ({ pid: r.id, name: r.name, score: r.score, rank: i + 1 })), settings: { min: room.cfg.min, max: room.cfg.max, wins: room.cfg.wins } };
}
// Next player after position `from` who is still in the room.
function advance(room, base, from) {
  const g = room.g;
  for (let k = 1; k <= g.order.length; k++) {
    const j = (from + k) % g.order.length, p = byId(room, g.order[j]);
    if (p && !p.left) { g.idx = j; g.turnNo += 1; g.startedAt = base; g.deadline = base + room.cfg.turnSec * 1000; return; }
  }
}

export function start(room, now, shuffle, rng) {
  room.players = room.players.filter((p) => !p.left);
  room.players.forEach((p) => { p.score = 0; p.rank = null; p.missed = 0; });
  const order = shuffle(room.players.map((p) => p.id));
  room.g = { order, idx: 0, turnNo: 1, startedAt: now, deadline: now + room.cfg.turnSec * 1000, last: null, seq: 0, round: 1, secret: 0, guesses: [], history: [], tries: Object.fromEntries(order.map((id) => [id, 0])), endedAt: null, ranking: null, result: null, aborted: false };
  room.status = "playing";
  newRound(room, rng);
}

export function act(room, pid, action, args, now, _roll, rng) {
  if (action !== "guess") return { error: "Tindakan tidak sah.", code: 400 };
  if (room.status !== "playing") return { error: "Permainan belum bermula atau sudah tamat.", code: 409 };
  const g = room.g;
  if (g.order[g.idx] !== pid) return { error: "Bukan giliran anda.", code: 409, notYourTurn: true };
  if (args.turnNo !== g.turnNo) return { error: "Giliran ini sudah dimainkan.", code: 409, stale: true };
  const n = int(args.n), { min, max } = room.cfg;
  if (!(n >= min && n <= max)) return { error: `Tekaan mesti antara ${min} dan ${max}.`, code: 400 }; // turn not used up
  if (g.guesses.some((x) => x.n === n)) return { error: "Nombor ini sudah ditekan dalam pusingan ini. Cuba nombor lain.", code: 409 };
  const p = byId(room, pid);
  g.tries[pid] += 1; p.missed = 0; g.seq += 1;
  if (n === g.secret) {
    p.score += 1;
    const secret = g.secret;
    g.history.push({ round: g.round, pid, secret, guesses: g.guesses.length + 1 });
    g.last = { seq: g.seq, type: "correct", pid, n, secret, round: g.round, turnNo: g.turnNo, at: now };
    if (p.score >= room.cfg.wins) { finish(room, now); return { ok: true, correct: true }; }
    g.round += 1; newRound(room, rng); advance(room, now, g.idx);
    return { ok: true, correct: true };
  }
  const hint = n < g.secret ? "higher" : "lower";
  g.guesses.push({ pid, n, hint });
  g.last = { seq: g.seq, type: "guess", pid, n, hint, round: g.round, turnNo: g.turnNo, at: now };
  advance(room, now, g.idx);
  return { ok: true, correct: false, hint };
}

const allIdle = (room) => active(room).every((p) => (p.missed || 0) >= IDLE_LIMIT);
export function tick(room, now) {
  if (room.status !== "playing") return false;
  const g = room.g;
  let changed = false, n = 0;
  while (room.status === "playing" && now >= g.deadline) {
    const pid = g.order[g.idx], p = byId(room, pid);
    if (p) p.missed = (p.missed || 0) + 1;
    g.seq += 1; g.last = { seq: g.seq, type: "skip", pid, round: g.round, turnNo: g.turnNo, at: g.deadline };
    changed = true; n += 1;
    if (allIdle(room)) { finish(room, now, true); break; }
    advance(room, n > g.order.length * 2 ? now : g.deadline, g.idx);
  }
  return changed;
}
export function onLeave(room, pid, now) {
  if (room.status !== "playing") return;
  if (active(room).length < 2) return finish(room, now, true);
  if (room.g.order[room.g.idx] === pid) advance(room, now, room.g.idx);
}
export const isOver = (room) => room.status === "finished";
export function reset(room) {
  room.status = "lobby"; room.g = null; room.round = (room.round || 1) + 1;
  room.players = room.players.filter((p) => !p.left);
  room.players.forEach((p) => { p.score = 0; p.rank = null; p.missed = 0; });
}

// Public view. NEVER includes g.secret. Known bounds are derived from the public hints only.
export function view(room) {
  const g = room.g;
  if (!g) return { required: null };
  let lo = room.cfg.min, hi = room.cfg.max;
  for (const x of g.guesses) { if (x.hint === "higher") lo = Math.max(lo, x.n + 1); else hi = Math.min(hi, x.n - 1); }
  const last = g.last ? { ...g.last } : null;
  if (last && last.type !== "correct") delete last.secret;
  return {
    required: room.cfg.wins, round: g.round,
    turn: room.status === "playing" ? { playerId: g.order[g.idx], turnNo: g.turnNo, startedAt: g.startedAt, deadline: g.deadline } : null,
    order: g.order, last,
    guesses: room.status === "playing" ? g.guesses : [],
    bounds: room.status === "playing" ? { lo, hi } : null,
    history: g.history,
    ranking: room.status === "finished" ? g.ranking : null,
    aborted: room.status === "finished" ? !!g.aborted : false,
  };
}
export default { id: "number", name: "Guess the Secret Number", minPlayers: MIN_PLAYERS, maxPlayersCap: LIMITS.maxPlayers[1], defaults, cleanConfig, start, act, tick, onLeave, isOver, reset, view };
