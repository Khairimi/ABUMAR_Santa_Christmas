import { createHash } from "node:crypto";
import { seasonOf } from "../schedule.js";
// Pure helpers for completed multiplayer matches (no imports so Node tests can load it directly).
// Only players who really reached the target get a finishing position; nobody else is given one.
export const matchId = (room) => `${room.code}-${room.createdAt}-${room.round || 1}`;

export function buildMatch(room, at = Date.now()) {
  if (room.game && room.game !== "dice") { // gifts / number: the game module stored its final result (null = abandoned, not recorded)
    const r = room.g && room.g.result;
    if (!r) return null;
    return { id: matchId(room), code: room.code, round: room.round || 1, at, season: seasonOf(room.seasonAt ?? at), game: room.game, settings: r.settings, n: r.results.length, results: r.results };
  }
  const target = room.cfg.target;
  const ranking = (room.g && room.g.ranking) || [];
  const results = [];
  for (const p of room.players) {
    const reached = p.score >= target;
    if (p.left && !reached) continue; // walked away before finishing: not a completed game for them
    const pos = ranking.find((r) => r.id === p.id);
    results.push({ pid: p.id, name: p.name, score: p.score, rank: reached && pos ? pos.rank : null });
  }
  results.sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99) || b.score - a.score);
  return { id: matchId(room), code: room.code, round: room.round || 1, at, season: seasonOf(room.seasonAt ?? at), game: room.game, target, format: room.cfg.format, n: results.length, results };
}

// Wins, then podium (positions 1-3, wins included), then fewer games, then name. Raw scores are never summed
// because rooms use different targets.
export function standings(matches, names = {}) {
  let tieRank = 1;
  const m = new Map();
  for (const mt of matches) for (const r of mt.results) {
    const e = m.get(r.pid) || { pid: r.pid, name: r.name, games: 0, wins: 0, top3: 0, silver: 0, bronze: 0 };
    e.games++;
    if (r.rank === 1) e.wins++;
    if (r.rank && r.rank <= 3) e.top3++;
    if (r.rank === 2) e.silver++;
    if (r.rank === 3) e.bronze++;
    m.set(r.pid, e);
  }
  return [...m.values()].map((e) => ({ ...e, name: names[e.pid] || e.name }))
    .sort((a, b) => b.wins - a.wins || b.top3 - a.top3 || a.games - b.games || a.name.localeCompare(b.name))
    .map((e, i, arr) => { const p = arr[i - 1]; if (!p || p.wins !== e.wins || p.top3 !== e.top3 || p.games !== e.games) tieRank = i + 1; return { rank: tieRank, ...e }; }); // players equal on every comparison key share a rank (name only orders the list)
}
export const recent = (matches, n = 10) => [...matches].sort((a, b) => b.at - a.at).slice(0, n);

export const matchSeason = (m) => m.season || seasonOf(m.at); // old records have no stamp: finish time decides (always before the event)
export const inSeason = (matches, season) => (season === "event" || season === "history" ? matches.filter((m) => matchSeason(m) === season) : matches);
export const forGame = (matches, game) => matches.filter((m) => (m.game || "dice") === game);

export const MULTI_GAMES = ["dice", "gifts", "number", "quiz", "emoji", "birthday"]; // games whose completed matches are recorded and ranked per game

// ABUMAR Family Champion: one overall table over the COMPARABLE counts of every multiplayer game (gold = wins, silver, bronze,
// matches played). Raw scores are never added up. Order: gold, then silver, then bronze, then FEWER matches played; players equal
// on all four share the same rank (then are listed by name).
export function champion(matches, names = {}) {
  const rows = standings(matches, names).map((e) => ({ pid: e.pid, name: e.name, gold: e.wins, silver: e.silver, bronze: e.bronze, games: e.games }));
  rows.sort((a, b) => b.gold - a.gold || b.silver - a.silver || b.bronze - a.bronze || a.games - b.games || a.name.localeCompare(b.name));
  let r = 0;
  return rows.map((e, i) => { const p = rows[i - 1]; if (!p || p.gold !== e.gold || p.silver !== e.silver || p.bronze !== e.bronze || p.games !== e.games) r = i + 1; return { rank: r, ...e }; });
}

// Public projection of a completed match: the private room code and the id built from it never leave the server; a short derived reference does.
export function publicMatch(m) {
  const { id, code, ...rest } = m;
  return { ...rest, ref: "M-" + createHash("sha256").update(String(id)).digest("hex").slice(0, 8).toUpperCase() };
}
