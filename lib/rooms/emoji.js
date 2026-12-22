// Emoji Challenge: simultaneous rounds, guess the meaning of emoji combinations from four choices.
import { makeRounds, FORMATS } from "./rounds";
import { EMOJI, label } from "./bank";
export const LEVELS = { easy: "Mudah", medium: "Sederhana", hard: "Sukar", mixed: "Campuran" };
export const LIMITS = { rounds: [3, 20], answerSec: [5, 60], maxPlayers: [2, 23] };
export const defaults = { difficulty: "easy", rounds: 8, answerSec: 15, maxPlayers: 10, format: "top3" };
const LV = { easy: "e", medium: "m", hard: "h" };

function build(room, rng) {
  const d = room.cfg.difficulty, all = rng.shuffle(EMOJI);
  const first = d === "mixed" ? all : all.filter((r) => r[1] === LV[d]);
  const rest = all.filter((r) => !first.includes(r)); // top up if a level has fewer questions than rounds
  return [...first, ...rest].slice(0, room.cfg.rounds).map((r) => {
    const opts = rng.shuffle([r[2], r[3], r[4], r[5]].map((s, i) => ({ s, ok: i === 0 })));
    return { e: r[0], opts: opts.map((o) => label(o.s)), ans: opts.findIndex((o) => o.ok) };
  });
}
export default makeRounds({
  id: "emoji", name: "Emoji Challenge", defaults, limits: LIMITS,
  names: { rounds: "Bilangan pusingan", answerSec: "Masa menjawab", maxPlayers: "Bilangan pemain", difficulty: "Tahap kesukaran", format: "Format pemenang" },
  selects: { difficulty: Object.keys(LEVELS), format: Object.keys(FORMATS) },
  build, settings: (room) => ({ rounds: room.g.qs.length, difficulty: room.cfg.difficulty, format: room.cfg.format }),
});
