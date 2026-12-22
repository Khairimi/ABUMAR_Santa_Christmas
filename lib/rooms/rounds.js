// Shared engine for SIMULTANEOUS-answer games (Family Quiz, Emoji Challenge). Pure rules, no I/O; same module shape as dice.js.
// Everybody answers the same multiple-choice question on their own phone. A question closes when every active player has
// answered or the server deadline passes; the correct answer and the picks are only published at that moment.
// PER-PLAYER QUESTIONS: build() pre-plans, for every player, which question they get in every round (g.plan). Nobody receives the whole
// pool, another player's current question, a future question or any correct answer; replies are player-specific.
// Scoring: 1 point per correct answer. Speed never matters (no network-latency advantage). Ties share a rank (1,1,3 ...).
import { randomInt } from "node:crypto";
export const REVEAL_MS = 4500; // how long the correct answer and standings stay on screen before the next question
const IDLE_LIMIT = 3; // this many questions in a row with NO answer from anybody -> the match is abandoned (not recorded)
export const FORMATS = { first: "Pemenang Pertama", top3: "3 Terbaik", full: "Kedudukan Penuh" };
const int = (v) => (typeof v === "number" && Number.isInteger(v) ? v : typeof v === "string" && /^-?\d+$/.test(v) ? Number(v) : NaN);
const active = (room) => room.players.filter((p) => !p.left);
const byId = (room, id) => room.players.find((p) => p.id === id);
const localRng = { int: (lo, hi) => randomInt(lo, hi), shuffle: (a) => { const x = [...a]; for (let i = x.length - 1; i > 0; i--) { const j = randomInt(i + 1); [x[i], x[j]] = [x[j], x[i]]; } return x; } };
// Latin-square helper: player i gets list[(i + j) % M] in their j-th question of a kind. For M >= players and M >= questions this means
// nobody repeats a question and no two players hold the same question in the same round.
export const latin = (list, i, j) => list[(i + j) % list.length];

// spec: { id, name, defaults, limits:{key:[lo,hi]}, names:{key:label}, selects:{key:[allowed]}, build(room,rng,pids)->{pool:[{q?,e?,opts[4],ans}],plan:{pid:[poolIndex per round]},total}|{error}, settings(room), canStart?(room), extraView?(room,me) }
export function makeRounds(spec) {
  const { id, name, defaults, limits, names, selects } = spec;
  function cleanConfig(input, current, playerCount = 0) {
    const c = { ...current }, inp = input && typeof input === "object" ? input : {};
    for (const k of Object.keys(limits)) {
      if (inp[k] === undefined) continue;
      const n = int(inp[k]), [lo, hi] = limits[k];
      if (!(n >= lo && n <= hi)) return { error: `${names[k]} mesti antara ${lo} dan ${hi}.` };
      c[k] = n;
    }
    for (const k of Object.keys(selects)) {
      if (inp[k] === undefined) continue;
      if (typeof inp[k] !== "string" || !selects[k].includes(inp[k])) return { error: `${names[k]} tidak sah.` };
      c[k] = inp[k];
    }
    if (c.maxPlayers < playerCount) return { error: `Sudah ada ${playerCount} pemain. Bilangan pemain tidak boleh kurang.` };
    return { cfg: c };
  }

  const rankPlayers = (room) => {
    const sorted = [...room.players.filter((p) => room.g.pids.includes(p.id))].sort((a, b) => b.score - a.score || a.joinedAt - b.joinedAt);
    let r = 0; // competition ranking: equal scores share a rank
    return sorted.map((p, i) => { if (i === 0 || p.score !== sorted[i - 1].score) r = i + 1; return { p, rank: r }; });
  };
  function finish(room, now, aborted = false) {
    const g = room.g, ranked = rankPlayers(room), fmt = room.cfg.format;
    room.status = "finished"; g.endedAt = now; g.aborted = aborted; g.phase = "done";
    g.ranking = ranked.map(({ p, rank }) => ({ id: p.id, name: p.name, score: p.score, rank, answered: g.stats[p.id].answered, left: !!p.left }));
    ranked.forEach(({ p, rank }) => { p.rank = rank; });
    const done = g.ranking.filter((r) => !r.left);
    const shown = (r) => (fmt === "first" ? r <= 1 : fmt === "top3" ? r <= 3 : true);
    if (spec.scrub) { g.pool = g.pool.map(() => null); g.last = null; delete room.bd; } // never keep the answers (or the dataset) after the match
    g.result = aborted || done.length < 2 ? null : { results: done.map((r) => ({ pid: r.id, name: r.name, score: r.score, rank: shown(r.rank) ? r.rank : null })), settings: spec.settings(room) };
  }
  function close(room, now) { // score the open question for each player's OWN question, publish only their own answer
    const g = room.g, picks = {}, gains = {}, ans = {};
    let any = false;
    for (const pid of g.pids) {
      const it = g.pool[g.plan[pid][g.idx]], a = it.ans, c = g.picks[pid], p = byId(room, pid), pts = it.pts || 1;
      ans[pid] = a; picks[pid] = c === undefined ? null : c; gains[pid] = c === a ? pts : 0;
      if (c !== undefined) { any = true; g.stats[pid].answered += 1; }
      if (c === a && p) { p.score += pts; g.stats[pid].correct += 1; }
    }
    g.seq += 1; g.last = { q: g.idx, ans, picks, gains, seq: g.seq }; // ans/picks stay on the server; the view only returns the viewer's own
    g.phase = "reveal"; g.startedAt = now; g.deadline = now + REVEAL_MS;
    g.idle = any ? 0 : g.idle + 1;
    if (g.idle >= IDLE_LIMIT) finish(room, now, true);
  }
  function nextQuestion(room, now) {
    const g = room.g;
    if (g.idx + 1 >= g.total) return finish(room, now);
    g.idx += 1; g.phase = "answer"; g.picks = {}; g.startedAt = now; g.deadline = now + room.cfg.answerSec * 1000; g.seq += 1;
  }
  const allAnswered = (room) => active(room).filter((p) => room.g.pids.includes(p.id)).every((p) => room.g.picks[p.id] !== undefined);

  function start(room, now, shuffle, rng) {
    const live = room.players.filter((p) => !p.left), pids = live.map((p) => p.id);
    const b = spec.build(room, rng, pids);
    if (b.error) return; // start refused (the lobby stays as it is); canStart reports the same reason to the host
    room.players = live;
    room.players.forEach((p) => { p.score = 0; p.rank = null; p.missed = 0; });
    room.g = { pool: b.pool, plan: b.plan, total: b.total, idx: 0, phase: "answer", startedAt: now, deadline: now + room.cfg.answerSec * 1000, picks: {}, last: null, seq: 1, idle: 0, pids, stats: Object.fromEntries(pids.map((x) => [x, { correct: 0, answered: 0 }])), endedAt: null, ranking: null, result: null, aborted: false };
    room.status = "playing";
  }
  function act(room, pid, action, args, now) {
    if (spec.act) { const r = spec.act(room, pid, action, args, now); if (r) return r; }
    if (action !== "answer") return { error: "Tindakan tidak sah.", code: 400 };
    if (room.status !== "playing") return { error: "Permainan belum bermula atau sudah tamat.", code: 409 };
    const g = room.g;
    if (g.phase !== "answer") return { error: "Soalan ini sudah ditutup.", code: 409, stale: true };
    if (!g.pids.includes(pid)) return { error: "Anda tidak menyertai perlawanan ini.", code: 403 };
    if (int(args.q) !== g.idx) return { error: "Soalan ini sudah ditutup.", code: 409, stale: true };
    const c = int(args.choice);
    if (!(c >= 0 && c <= 3)) return { error: "Pilihan jawapan tidak sah.", code: 400 };
    if (g.picks[pid] !== undefined) return { error: "Anda sudah menjawab soalan ini.", code: 409, answered: true }; // one attempt only
    g.picks[pid] = c; byId(room, pid).missed = 0; g.seq += 1;
    if (allAnswered(room)) close(room, now);
    return { ok: true }; // never says whether the answer was right: that is published when the question closes
  }
  function tick(room, now) {
    if (room.status !== "playing") return false;
    const g = room.g; let changed = false;
    while (room.status === "playing" && now >= g.deadline) {
      changed = true;
      if (g.phase === "answer") close(room, g.deadline); else nextQuestion(room, g.deadline);
    }
    return changed;
  }
  function onLeave(room, pid, now) {
    if (room.status !== "playing") return;
    if (active(room).length < 2) return finish(room, now, true);
    if (room.g.phase === "answer" && allAnswered(room)) close(room, now);
  }
  const canStart = (room) => { if (spec.canStart) { const e = spec.canStart(room); if (e) return e; } const live = room.players.filter((p) => !p.left); const b = spec.build(room, localRng, live.map((p) => p.id)); return b.error || null; };
  const isOver = (room) => room.status === "finished";
  function reset(room) {
    room.status = "lobby"; room.g = null; room.round = (room.round || 1) + 1;
    room.players = room.players.filter((p) => !p.left);
    room.players.forEach((p) => { p.score = 0; p.rank = null; p.missed = 0; });
  }
  // Player-specific view. While a question is open only THIS player's own clue and shuffled options are returned.
  function view(room, me) {
    const extra = spec.extraView ? spec.extraView(room, me) : {};
    const g = room.g;
    if (!g) return { ...extra };
    const mineIdx = me && g.plan[me.id] ? g.plan[me.id][g.idx] : undefined, q = mineIdx === undefined ? null : g.pool[mineIdx];
    const l = g.last && g.phase === "reveal" ? g.last : null;
    return {
      ...extra, total: g.total, qNo: g.idx + 1, phase: g.phase, turn: room.status === "playing" ? { startedAt: g.startedAt, deadline: g.deadline, turnNo: g.seq } : null,
      q: room.status === "playing" && q ? { text: q.q || null, emoji: q.e || null, opts: q.opts } : null,
      answered: room.status === "playing" && g.phase === "answer" ? Object.keys(g.picks) : [],
      mine: me && g.phase === "answer" && g.picks[me.id] !== undefined ? g.picks[me.id] : null,
      reveal: l && me ? { q: l.q, seq: l.seq, correct: l.ans[me.id] ?? null, pick: l.picks[me.id] ?? null, gains: l.gains } : null,
      ranking: room.status === "finished" ? g.ranking : null,
      aborted: room.status === "finished" ? !!g.aborted : false,
    };
  }
  return { id, name, minPlayers: 2, maxPlayersCap: limits.maxPlayers[1], defaults, cleanConfig, start, act, tick, onLeave, isOver, reset, view, canStart, prepare: spec.prepare, officialOnly: !!spec.officialOnly };
}
