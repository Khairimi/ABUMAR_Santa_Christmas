// Shared engine for SIMULTANEOUS-answer games (Family Quiz, Emoji Challenge). Pure rules, no I/O; same module shape as dice.js.
// Everybody answers the same multiple-choice question on their own phone. A question closes when every active player has
// answered or the server deadline passes; the correct answer and the picks are only published at that moment.
// Scoring: 1 point per correct answer. Speed never matters (no network-latency advantage). Ties share a rank (1,1,3 ...).
export const REVEAL_MS = 4500; // how long the correct answer and standings stay on screen before the next question
const IDLE_LIMIT = 3; // this many questions in a row with NO answer from anybody -> the match is abandoned (not recorded)
export const FORMATS = { first: "Pemenang Pertama", top3: "3 Terbaik", full: "Kedudukan Penuh" };
const int = (v) => (typeof v === "number" && Number.isInteger(v) ? v : typeof v === "string" && /^-?\d+$/.test(v) ? Number(v) : NaN);
const active = (room) => room.players.filter((p) => !p.left);
const byId = (room, id) => room.players.find((p) => p.id === id);

// spec: { id, name, defaults, limits:{key:[lo,hi]}, names:{key:label}, selects:{key:[allowed]}, build(room,rng)->[{q?,e?,opts[4],ans}], settings(room), canStart?(room), extraView?(room,me) }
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
    g.result = aborted || done.length < 2 ? null : { results: done.map((r) => ({ pid: r.id, name: r.name, score: r.score, rank: shown(r.rank) ? r.rank : null })), settings: spec.settings(room) };
  }
  function close(room, now) { // score the open question, publish the answer
    const g = room.g, q = g.qs[g.idx], picks = {}, gains = {};
    let any = false;
    for (const pid of g.pids) {
      const c = g.picks[pid], p = byId(room, pid);
      picks[pid] = c === undefined ? null : c;
      gains[pid] = c === q.ans ? 1 : 0;
      if (c !== undefined) { any = true; g.stats[pid].answered += 1; }
      if (c === q.ans && p) { p.score += 1; g.stats[pid].correct += 1; }
    }
    g.seq += 1; g.last = { q: g.idx, correct: q.ans, picks, gains, seq: g.seq };
    g.phase = "reveal"; g.startedAt = now; g.deadline = now + REVEAL_MS;
    g.idle = any ? 0 : g.idle + 1;
    if (g.idle >= IDLE_LIMIT) finish(room, now, true);
  }
  function nextQuestion(room, now) {
    const g = room.g;
    if (g.idx + 1 >= g.qs.length) return finish(room, now);
    g.idx += 1; g.phase = "answer"; g.picks = {}; g.startedAt = now; g.deadline = now + room.cfg.answerSec * 1000; g.seq += 1;
  }
  const allAnswered = (room) => active(room).filter((p) => room.g.pids.includes(p.id)).every((p) => room.g.picks[p.id] !== undefined);

  function start(room, now, shuffle, rng) {
    room.players = room.players.filter((p) => !p.left);
    room.players.forEach((p) => { p.score = 0; p.rank = null; p.missed = 0; });
    const qs = spec.build(room, rng);
    const pids = room.players.map((p) => p.id);
    room.g = { qs, idx: 0, phase: "answer", startedAt: now, deadline: now + room.cfg.answerSec * 1000, picks: {}, last: null, seq: 1, idle: 0, pids, stats: Object.fromEntries(pids.map((x) => [x, { correct: 0, answered: 0 }])), endedAt: null, ranking: null, result: null, aborted: false };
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
  const isOver = (room) => room.status === "finished";
  function reset(room) {
    room.status = "lobby"; room.g = null; room.round = (room.round || 1) + 1;
    room.players = room.players.filter((p) => !p.left);
    room.players.forEach((p) => { p.score = 0; p.rank = null; p.missed = 0; });
  }
  // Public view. The correct answer, the picks and the later questions are NEVER included while a question is open.
  function view(room, me) {
    const extra = spec.extraView ? spec.extraView(room, me) : {};
    const g = room.g;
    if (!g) return { ...extra };
    const q = g.qs[g.idx];
    return {
      ...extra, total: g.qs.length, qNo: g.idx + 1, phase: g.phase, turn: room.status === "playing" ? { startedAt: g.startedAt, deadline: g.deadline, turnNo: g.seq } : null,
      q: room.status === "playing" ? { text: q.q || null, emoji: q.e || null, opts: q.opts } : null,
      answered: room.status === "playing" && g.phase === "answer" ? Object.keys(g.picks) : [],
      mine: me && g.phase === "answer" && g.picks[me.id] !== undefined ? g.picks[me.id] : null,
      reveal: g.phase === "reveal" ? g.last : null,
      ranking: room.status === "finished" ? g.ranking : null,
      aborted: room.status === "finished" ? !!g.aborted : false,
    };
  }
  return { id, name, minPlayers: 2, maxPlayersCap: limits.maxPlayers[1], defaults, cleanConfig, start, act, tick, onLeave, isOver, reset, view, canStart: spec.canStart };
}
