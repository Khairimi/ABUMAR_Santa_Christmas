// ONE statistics adapter over the existing authoritative data (completed match records + single-player run log).
// Profile, leaderboards, TV, certificates and tournaments should all read through this; there is no second score store.
import { matchSeason } from "./results.js";

export const MULTI = ["dice", "gifts", "number", "quiz", "emoji"];
export const XP_MATCH = 20, XP_WIN = 10, XP_RUN = 10, RUNS_PER_DAY = 5; // documented; XP is progression, NOT competitive score
export const xpForLevel = (L) => 15 * (L - 1) * (L - 1); // monotonic: L1 0, L5 240, L10 1215, L20 5415, L30 12615
export const levelOf = (xp) => { let L = 1; while (xpForLevel(L + 1) <= xp && L < 99) L++; return L; };
export const titleOf = (L) => (L >= 30 ? "ABUMAR Legend" : L >= 20 ? "Elite Player" : L >= 10 ? "Game Master" : L >= 5 ? "Rising Star" : "Newcomer");
const MYT_DAY = (ms) => new Date(ms + 8 * 3600e3).toISOString().slice(0, 10);

// Achievements (criteria are fixed and shown to the player). Computed from verified records only, so recalculating is idempotent.
export const ACHIEVEMENTS = [
  { id: "first_victory", icon: "🥇", ms: "Kemenangan Pertama", en: "First Victory", need: { ms: "Menang 1 permainan berbilang pemain.", en: "Win 1 multiplayer match." }, test: (s) => s.wins >= 1 },
  { id: "dice_master", icon: "🎲", ms: "Raja Dadu", en: "Dice Master", need: { ms: "Menang 3 Family Dice Race.", en: "Win 3 Family Dice Race matches." }, test: (s) => (s.perGame.dice?.wins || 0) >= 3 },
  { id: "quiz_genius", icon: "🧠", ms: "Genius Kuiz", en: "Quiz Genius", need: { ms: "Menang 3 Family Quiz.", en: "Win 3 Family Quiz matches." }, test: (s) => (s.perGame.quiz?.wins || 0) >= 3 },
  { id: "win_streak", icon: "🔥", ms: "Rentetan Menang", en: "Win Streak", need: { ms: "Menang 3 padanan berturut-turut.", en: "Win 3 matches in a row." }, test: (s) => s.bestStreak >= 3 },
  { id: "all_rounder", icon: "🌟", ms: "Serba Boleh", en: "All-Rounder", need: { ms: "Selesaikan padanan dalam 5 permainan berbilang pemain.", en: "Complete a match in all 5 multiplayer games." }, test: (s) => MULTI.every((g) => (s.perGame[g]?.games || 0) >= 1) },
  { id: "family_legend", icon: "👑", ms: "Legenda Keluarga", en: "Family Legend", need: { ms: "Menang 10 padanan.", en: "Win 10 matches." }, test: (s) => s.wins >= 10 },
];

// matches: completed match records (ranked results). runs: single-player completions [{pid, game, season, at, score}].
export function playerStats(pid, matches, runs = [], season = "all") {
  const inS = (x) => season === "all" || (x.season || matchSeason(x)) === season;
  const mine = matches.filter(inS).map((m) => ({ m, r: (m.results || []).find((r) => r.pid === pid) })).filter((x) => x.r).sort((a, b) => a.m.at - b.m.at);
  const perGame = {}; let wins = 0, gold = 0, silver = 0, bronze = 0, cur = 0, best = 0;
  for (const { m, r } of mine) {
    const g = (perGame[m.game || "dice"] ||= { games: 0, wins: 0, gold: 0, silver: 0, bronze: 0 });
    g.games++;
    if (r.rank === 1) { g.wins++; g.gold++; wins++; gold++; cur++; best = Math.max(best, cur); } else cur = 0;
    if (r.rank === 2) { g.silver++; silver++; }
    if (r.rank === 3) { g.bronze++; bronze++; }
  }
  const myRuns = runs.filter((r) => r.pid === pid && inS(r));
  const perDay = {}; let runXp = 0;
  for (const r of myRuns) { const k = r.game + MYT_DAY(r.at); perDay[k] = (perDay[k] || 0) + 1; if (perDay[k] <= RUNS_PER_DAY) runXp += XP_RUN; }
  // Favorite game + personal best: same verified records (completed matches + completed single-player runs), no extra tracking.
  const counts = {}, bests = {};
  const note = (g, sc) => { counts[g] = (counts[g] || 0) + 1; if (typeof sc === "number" && Number.isFinite(sc)) bests[g] = bests[g] === undefined ? sc : Math.max(bests[g], sc); };
  for (const { m, r } of mine) note(m.game || "dice", r.score);
  for (const r of myRuns) note(r.game, r.score);
  const top = Math.max(0, ...Object.values(counts));
  const xp = mine.length * XP_MATCH + wins * XP_WIN + runXp;
  const L = levelOf(xp);
  const s = { pid, season, counts, bests, favorite: top ? Object.keys(counts).filter((g) => counts[g] === top).sort() : [], games: mine.length, wins, gold, silver, bronze, winRate: mine.length ? Math.round((wins / mine.length) * 100) : null, bestStreak: best, currentStreak: cur, perGame, singlePlayerRuns: myRuns.length,
    xp, level: L, title: titleOf(L), levelStart: xpForLevel(L), nextLevelAt: xpForLevel(L + 1) };
  s.achievements = ACHIEVEMENTS.map((a) => ({ id: a.id, icon: a.icon, ms: a.ms, en: a.en, need: a.need, earned: !!a.test(s) }));
  // recent safe history: a derived reference only (never the room code), the game, rank and date
  s.recent = mine.slice(-10).reverse().map(({ m, r }) => ({ game: m.game || "dice", at: m.at, rank: r.rank, season: matchSeason(m) }));
  return s;
}
