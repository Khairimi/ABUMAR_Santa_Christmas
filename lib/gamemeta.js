// ONE registry for game display names and icons (the 8 games). Technical ids never change.
export const GAME_META = {
  catcher: { icon: "🧺", name: "Gift Catcher" }, memory: { icon: "🃏", name: "Gift Memory Match" }, dice: { icon: "🎲", name: "Family Dice Race" },
  gifts: { icon: "🎁", name: "Mystery Gift Battle" }, number: { icon: "🔢", name: "Guess the Secret Number" }, quiz: { icon: "🧠", name: "ABUMAR Family Quiz" },
  emoji: { icon: "😀", name: "Emoji Challenge" }, birthday: { icon: "🎂", name: "Guess Family Birthday" },
};
export const gameName = (g) => (GAME_META[g] ? GAME_META[g].name : String(g));
export const gameIcon = (g) => (GAME_META[g] ? GAME_META[g].icon : "");
export const gameLabel = (g) => (GAME_META[g] ? `${GAME_META[g].icon} ${GAME_META[g].name}` : String(g));
