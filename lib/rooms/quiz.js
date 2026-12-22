// ABUMAR Family Quiz: simultaneous rounds, built-in general-knowledge questions and/or questions the host wrote.
// Custom questions (with their answers) live only in room.custom: players see how many there are, only the host sees them.
import { makeRounds, FORMATS } from "./rounds";
import { QUIZ, label } from "./bank";
export const SOURCES = { builtin: "Soalan sedia ada", custom: "Soalan hos sahaja", mixed: "Campuran" };
export const LIMITS = { questions: [3, 20], answerSec: [5, 60], maxPlayers: [2, 23] };
export const MAX_CUSTOM = 30, MIN_CUSTOM_ONLY = 3;
export const defaults = { questions: 10, answerSec: 20, maxPlayers: 10, source: "builtin", format: "full" };
const clean = (s) => String(s).replace(/[\u0000-\u001f\u007f<>]/g, "").replace(/\s+/g, " ").trim();

// Returns { list } of validated custom questions or { error }. Exported for tests.
export function cleanCustom(input) {
  if (!Array.isArray(input)) return { error: "Senarai soalan tidak sah." };
  if (input.length > MAX_CUSTOM) return { error: `Maksimum ${MAX_CUSTOM} soalan.` };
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
    list.push({ q, opts, ans });
  }
  return { list };
}
const custom = (room) => room.custom || [];
function build(room, rng) {
  const n = room.cfg.questions, src = room.cfg.source;
  const own = rng.shuffle(custom(room)).map((c) => ({ q: { ms: c.q, en: c.q }, opts: c.opts.map((o) => ({ ms: o, en: o })), ans: c.ans, own: true }));
  const built = rng.shuffle(QUIZ).map((r) => ({ q: { ms: r[0], en: r[1] }, opts: [r[2], r[3], r[4], r[5]].map((s, i) => ({ s, ok: i === 0 })), own: false }));
  const pool = src === "builtin" ? built : src === "custom" ? own : [...own, ...built];
  return pool.slice(0, n).map((x) => {
    if (!x.own) { const o = rng.shuffle(x.opts); return { q: x.q, opts: o.map((y) => label(y.s)), ans: o.findIndex((y) => y.ok) }; }
    const idx = rng.shuffle([0, 1, 2, 3]); // host questions are shuffled too, so the position of the right answer is not predictable
    return { q: x.q, opts: idx.map((i) => x.opts[i]), ans: idx.indexOf(x.ans) };
  });
}
export default makeRounds({
  id: "quiz", name: "ABUMAR Family Quiz", defaults, limits: LIMITS,
  names: { questions: "Bilangan soalan", answerSec: "Masa menjawab", maxPlayers: "Bilangan pemain", source: "Sumber soalan", format: "Format pemenang" },
  selects: { source: Object.keys(SOURCES), format: Object.keys(FORMATS) },
  build, settings: (room) => ({ rounds: room.g.qs.length, source: room.cfg.source, format: room.cfg.format }),
  canStart: (room) => {
    const n = custom(room).length;
    if (room.cfg.source === "custom" && n < MIN_CUSTOM_ONLY) return `Tambah sekurang-kurangnya ${MIN_CUSTOM_ONLY} soalan keluarga dahulu.`;
    if (room.cfg.source === "mixed" && n < 1) return "Tambah sekurang-kurangnya 1 soalan keluarga atau pilih soalan sedia ada.";
    return null;
  },
  act: (room, pid, action, args) => {
    if (action !== "custom") return null; // everything else is the normal answer action
    if (pid !== room.hostId) return { error: "Hanya hos boleh melakukan tindakan ini.", code: 403 };
    if (room.status !== "lobby") return { error: "Soalan hanya boleh diubah di lobi.", code: 409 };
    const c = cleanCustom(args.list); if (c.error) return { error: c.error, code: 400 };
    room.custom = c.list; return { ok: true };
  },
  extraView: (room, me) => ({ customCount: custom(room).length, custom: me && me.id === room.hostId && room.status === "lobby" ? custom(room) : undefined }),
});
