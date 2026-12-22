// ABUMAR Family Quiz: simultaneous rounds with MIXED questions (built-in + questions written by the players in the lobby).
// Every player must contribute at least one question. Each player's own set is drawn server-side, never contains their own
// questions, and has the same number of built-in and family questions as everybody else. See rounds.js for the engine.
import { randomBytes } from "node:crypto";
import { makeRounds, FORMATS, latin } from "./rounds";
import { QUIZ, label } from "./bank";
export const SOURCES = { builtin: "Soalan sedia ada", custom: "Soalan hos sahaja", mixed: "Campuran" }; // labels for the leaderboard (older matches may use others)
export const LIMITS = { questions: [3, 20], answerSec: [5, 60], maxPlayers: [2, 23] };
export const MIN_CONTRIB = 1, MAX_CONTRIB = 3; // per player
export const defaults = { questions: 10, answerSec: 20, maxPlayers: 10, format: "full" };
const clean = (s) => String(s).replace(/[\u0000-\u001f\u007f<>]/g, "").replace(/\s+/g, " ").trim();
const live = (room) => room.players.filter((p) => !p.left);
const own = (room, pid) => (room.contrib && room.contrib[pid]) || [];
// Documented default mix: about half family questions, at least one of each kind.
export const customPerPlayer = (R) => Math.max(1, Math.floor(R / 2));

// Returns { list } of validated questions or { error }. Exported for tests.
export function cleanCustom(input) {
  if (!Array.isArray(input)) return { error: "Senarai soalan tidak sah." };
  if (input.length > MAX_CONTRIB) return { error: "Maksimum 3 soalan seorang." };
  const list = [];
  for (let i = 0; i < input.length; i++) {
    const x = input[i], n = i + 1;
    if (!x || typeof x !== "object" || typeof x.q !== "string" || !Array.isArray(x.opts) || x.opts.length !== 4) return { error: `Soalan ${n}: perlu soalan dan empat pilihan.` };
    const q = clean(x.q), opts = x.opts.map((o) => (typeof o === "string" ? clean(o) : ""));
    if (q.length < 3 || q.length > 140) return { error: `Soalan ${n}: soalan mesti 3 hingga 140 aksara.` };
    if (opts.some((o) => o.length < 1 || o.length > 60)) return { error: `Soalan ${n}: setiap pilihan mesti 1 hingga 60 aksara.` };
    if (new Set(opts.map((o) => o.toLowerCase())).size !== 4) return { error: `Soalan ${n}: empat pilihan mesti berbeza.` };
    const ans = typeof x.ans === "number" ? x.ans : typeof x.ans === "string" && /^\d$/.test(x.ans) ? Number(x.ans) : -1;
    if (!(Number.isInteger(ans) && ans >= 0 && ans <= 3)) return { error: `Soalan ${n}: pilih satu jawapan betul.` };
    const cat = typeof x.cat === "string" ? clean(x.cat).slice(0, 20) : "", diff = ["e", "m", "h"].includes(x.diff) ? x.diff : "";
    list.push({ q, opts, ans, cat, diff });
  }
  return { list };
}

// The per-player plan. Custom slots are the same rounds for everyone (chosen at random); a player's family questions come from OTHER
// players, balanced so every question is used about equally and different authors are preferred. Returns { pool, plan, total } | { error }.
export function build(room, rng, pids) {
  const R = room.cfg.questions, N = pids.length, kc = customPerPlayer(R), kb = R - kc;
  const all = pids.flatMap((pid) => own(room, pid).map((c, k) => ({ ...c, by: pid, key: pid + ":" + k })));
  for (const pid of pids) if (!own(room, pid).length) return { error: "Setiap pemain mesti menghantar sekurang-kurangnya satu soalan keluarga." };
  for (const pid of pids) if (all.filter((c) => c.by !== pid).length < kc) return { error: "Soalan keluarga tidak mencukupi untuk campuran adil. Tambah soalan atau kurangkan bilangan soalan." };
  if (QUIZ.length < Math.max(N, kb)) return { error: "Bank soalan tidak cukup untuk bilangan pemain ini." };
  const pool = [], plan = Object.fromEntries(pids.map((p) => [p, Array(R)]));
  const item = (q, opts, ans) => { pool.push({ q, opts, ans }); return pool.length - 1; };
  const slots = rng.shuffle([...Array(R).keys()]), customSlots = slots.slice(0, kc).sort((a, b) => a - b), builtSlots = slots.slice(kc).sort((a, b) => a - b);
  // built-in part: latin square, so nobody repeats and nobody shares a built-in clue in the same round
  const built = rng.shuffle(QUIZ).map((r) => {
    const o = rng.shuffle([r[2], r[3], r[4], r[5]].map((s, i) => ({ s, ok: i === 0 })));
    return item({ ms: r[0], en: r[1] }, o.map((y) => label(y.s)), o.findIndex((y) => y.ok));
  });
  const order = rng.shuffle(pids);
  builtSlots.forEach((slot, j) => order.forEach((pid, i) => { plan[pid][slot] = latin(built, i, j); }));
  // family part: least-used first, different authors preferred, never the player's own questions
  const poolOf = new Map(), use = Object.fromEntries(all.map((c) => [c.key, 0]));
  const idxOf = (c) => { if (!poolOf.has(c.key)) { const sh = rng.shuffle([0, 1, 2, 3]); poolOf.set(c.key, item({ ms: c.q, en: c.q }, sh.map((i) => ({ ms: c.opts[i], en: c.opts[i] })), sh.indexOf(c.ans))); } return poolOf.get(c.key); };
  for (const pid of rng.shuffle(pids)) {
    const cand = rng.shuffle(all.filter((c) => c.by !== pid)).sort((a, b) => use[a.key] - use[b.key]), pick = [], authors = new Set();
    for (const c of cand) if (pick.length < kc && !authors.has(c.by)) { pick.push(c); authors.add(c.by); }
    for (const c of cand) if (pick.length < kc && !pick.includes(c)) pick.push(c);
    rng.shuffle(pick).forEach((c, k) => { use[c.key] += 1; plan[pid][customSlots[k]] = idxOf(c); });
  }
  return { pool, plan, total: R };
}
// Largest supported question count for the current contributions (shown to players so the host can adjust).
export function maxSupported(room) {
  const pids = live(room).map((p) => p.id), all = pids.flatMap((pid) => own(room, pid).map((c) => ({ by: pid })));
  let best = 0; for (let R = LIMITS.questions[0]; R <= LIMITS.questions[1]; R++) { const kc = customPerPlayer(R); if (pids.every((pid) => all.filter((c) => c.by !== pid).length >= kc) && QUIZ.length >= Math.max(pids.length, R - kc)) best = R; }
  return best;
}
export default makeRounds({
  id: "quiz", name: "ABUMAR Family Quiz", defaults, limits: LIMITS,
  names: { questions: "Bilangan soalan", answerSec: "Masa menjawab", maxPlayers: "Bilangan pemain", format: "Format pemenang" },
  selects: { format: Object.keys(FORMATS) },
  build, settings: (room) => ({ rounds: room.g.total, source: "mixed", format: room.cfg.format }),
  canStart: (room) => (live(room).every((p) => own(room, p.id).length >= MIN_CONTRIB) ? null : "Semua pemain mesti menghantar sekurang-kurangnya satu soalan keluarga dahulu."),
  act: (room, pid, action, args) => {
    if (action !== "custom") return null; // everything else is the normal answer action
    if (room.status !== "lobby" || room.startAt) return { error: "Soalan hanya boleh diubah di lobi.", code: 409 };
    const c = cleanCustom(args.list); if (c.error) return { error: c.error, code: 400 };
    room.contrib = room.contrib || {}; room.contrib[pid] = c.list.map((x) => ({ ...x, id: randomBytes(4).toString("hex") }));
    return { ok: true };
  },
  // Others only learn HOW MANY questions each player has sent. A player sees their own questions; nobody else's text or answers.
  extraView: (room, me) => ({
    contrib: Object.fromEntries(live(room).map((p) => [p.id, own(room, p.id).length])),
    myQs: me && room.status === "lobby" ? own(room, me.id).map(({ q, opts, ans, cat, diff }) => ({ q, opts, ans, cat, diff })) : undefined,
    maxQuestions: room.status === "lobby" ? maxSupported(room) : undefined,
  }),
});
