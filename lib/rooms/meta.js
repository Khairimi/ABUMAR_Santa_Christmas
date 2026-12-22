// Client-side description of each multiplayer game: icon and the host's lobby settings (limits mirror the server modules).
import { LIMITS as D, FORMATS } from "./dice";
import { LIMITS as G } from "./gifts";
import { LIMITS as N } from "./number";
import { QUIZ_LIMITS as Q, EMOJI_LIMITS as E, BDAY_LIMITS as B, LEVELS } from "./consts";
import { t } from "../i18n";

const num = (k, id, label, ro, lim, unit) => ({ k, id, label, ro, lim, type: "number", unit });
export const META = {
  dice: { icon: "🎲", fields: [
    num("target", "s-target", "Mata sasaran", "Mata sasaran", D.target),
    num("maxPlayers", "s-max", "Bilangan pemain maksimum", "Pemain maksimum", D.maxPlayers),
    num("turnSec", "s-turn", "Masa setiap giliran (saat)", "Masa giliran", D.turnSec, true),
    { k: "format", id: "s-fmt", label: "Format pemenang", ro: "Format pemenang", type: "select", options: FORMATS },
  ] },
  gifts: { icon: "🎁", fields: [
    num("rounds", "s-rounds", "Bilangan pusingan", "Pusingan", G.rounds),
    num("maxPlayers", "s-max", "Bilangan pemain maksimum", "Pemain maksimum", G.maxPlayers),
    num("turnSec", "s-turn", "Masa setiap giliran (saat)", "Masa giliran", G.turnSec, true),
  ] },
  quiz: { icon: "🧠", fields: [
    num("questions", "s-q", "Bilangan soalan", "Soalan", Q.questions),
    num("answerSec", "s-ans", "Masa menjawab (saat)", "Masa menjawab", Q.answerSec, true),
    num("maxPlayers", "s-max", "Bilangan pemain maksimum", "Pemain maksimum", Q.maxPlayers),
    { k: "format", id: "s-fmt", label: "Format pemenang", ro: "Format pemenang", type: "select", options: FORMATS },
  ] },
  emoji: { icon: "😀", fields: [
    { k: "difficulty", id: "s-diff", label: "Tahap kesukaran", ro: "Tahap kesukaran", type: "select", options: LEVELS },
    num("rounds", "s-rounds", "Bilangan pusingan", "Pusingan", E.rounds),
    num("answerSec", "s-ans", "Masa menjawab (saat)", "Masa menjawab", E.answerSec, true),
    num("maxPlayers", "s-max", "Bilangan pemain maksimum", "Pemain maksimum", E.maxPlayers),
    { k: "format", id: "s-fmt", label: "Format pemenang", ro: "Format pemenang", type: "select", options: FORMATS },
  ] },
  birthday: { icon: "🎂", fields: [
    { k: "difficulty", id: "s-diff", label: "Tahap kesukaran", ro: "Tahap kesukaran", type: "select", options: LEVELS },
    num("rounds", "s-rounds", "Bilangan pusingan", "Pusingan", B.rounds),
    num("answerSec", "s-ans", "Masa menjawab (saat)", "Masa menjawab", B.answerSec, true),
    num("maxPlayers", "s-max", "Bilangan pemain maksimum", "Pemain maksimum", B.maxPlayers),
    { k: "format", id: "s-fmt", label: "Format pemenang", ro: "Format pemenang", type: "select", options: FORMATS },
  ] },
  number: { icon: "🔢", fields: [
    num("min", "s-nmin", "Nombor terkecil", "Nombor terkecil", N.min),
    num("max", "s-nmax", "Nombor terbesar", "Nombor terbesar", N.max),
    num("wins", "s-wins", "Kemenangan pusingan untuk menang", "Kemenangan diperlukan", N.wins),
    num("maxPlayers", "s-max", "Bilangan pemain maksimum", "Pemain maksimum", N.maxPlayers),
    num("turnSec", "s-turn", "Masa setiap giliran (saat)", "Masa giliran", N.turnSec, true),
  ] },
};
export const roValue = (f, v) => (f.type === "select" ? t(f.options[v]) : f.unit ? `${v} ${t("saat")}` : String(v));
