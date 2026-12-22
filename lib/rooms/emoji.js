// Emoji Challenge: simultaneous rounds; every player gets their OWN emoji clue each round (see rounds.js).
import { makeRounds, FORMATS, latin } from "./rounds";
import { EMOJI, label } from "./bank";
export const LEVELS = { easy: "Mudah", medium: "Sederhana", hard: "Sukar", mixed: "Campuran" };
export const LIMITS = { rounds: [3, 20], answerSec: [5, 60], maxPlayers: [2, 23] };
export const defaults = { difficulty: "easy", rounds: 8, answerSec: 15, maxPlayers: 10, format: "top3" };
const LV = { easy: "e", medium: "m", hard: "h" };

// Same difficulty distribution for everyone: a single level, or (mixed) an even split ordered easy -> medium -> hard.
export function levelSeq(d, R) {
  if (d !== "mixed") return Array(R).fill(LV[d]);
  const base = Math.floor(R / 3), rem = R % 3, c = [base + (rem > 0 ? 1 : 0), base + (rem > 1 ? 1 : 0), base];
  return [...Array(c[0]).fill("e"), ...Array(c[1]).fill("m"), ...Array(c[2]).fill("h")];
}
export function build(room, rng, pids) {
  const R = room.cfg.rounds, N = pids.length, seq = levelSeq(room.cfg.difficulty, R);
  const lists = {}, pool = [], plan = Object.fromEntries(pids.map((p) => [p, []])), at = {};
  for (const L of new Set(seq)) {
    const need = Math.max(N, seq.filter((x) => x === L).length), rows = EMOJI.filter((r) => r[1] === L);
    if (rows.length < need) return { error: "Bank soalan emoji tidak cukup untuk bilangan pemain dan pusingan ini. Kurangkan pusingan atau pemain." };
    lists[L] = rng.shuffle(rows).map((r) => { // each match shuffles the answer order of every clue
      const opts = rng.shuffle([r[2], r[3], r[4], r[5]].map((s, i) => ({ s, ok: i === 0 })));
      pool.push({ e: r[0], opts: opts.map((o) => label(o.s)), ans: opts.findIndex((o) => o.ok) }); return pool.length - 1;
    });
    at[L] = 0;
  }
  const order = rng.shuffle(pids); // which player starts at which point of the cycle is random
  seq.forEach((L) => { order.forEach((pid, i) => plan[pid].push(latin(lists[L], i, at[L]))); at[L] += 1; });
  return { pool, plan, total: R };
}
export default makeRounds({
  id: "emoji", name: "Emoji Challenge", defaults, limits: LIMITS,
  names: { rounds: "Bilangan pusingan", answerSec: "Masa menjawab", maxPlayers: "Bilangan pemain", difficulty: "Tahap kesukaran", format: "Format pemenang" },
  selects: { difficulty: Object.keys(LEVELS), format: Object.keys(FORMATS) },
  build, settings: (room) => ({ rounds: room.g.total, difficulty: room.cfg.difficulty, format: room.cfg.format }),
});
