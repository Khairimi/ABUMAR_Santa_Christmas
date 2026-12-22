// Safe, aggregate event summary shared by the public TV and the admin Event Control Centre. READ-ONLY.
// Never contains room codes, questions, answers, birthdays, gift assignments, PINs or any participant's private data.
import { db, K } from "./store";
import { roster } from "./roster";
import { allMatches } from "./rooms/matches";
import { champion, inSeason, publicMatch } from "./rooms/results";
import { EVENT_START_MS, LOCKED_GAMES, isLocked, scheduleNow } from "./schedule";
import { getSantaAt } from "./santa";
import { gameLabel } from "./gamemeta";
const GAME_LABEL = new Proxy({}, { get: (_, g) => gameLabel(String(g)) });

const _OLD = { dice: "Family Dice Race", gifts: "Mystery Gift Battle", number: "Guess the Secret Number", quiz: "ABUMAR Family Quiz", emoji: "Emoji Challenge", birthday: "Guess Family Birthday" };
export async function eventSummary() {
  const now = scheduleNow(), d = db();
  const [people, all, ev, santa] = await Promise.all([roster(), allMatches(), d.get(K.event), getSantaAt()]);
  const names = Object.fromEntries(people.map((p) => [p.id, p.name]));
  const ms = inSeason(all, "event");
  const top = champion(ms, names).slice(0, 10).map((r) => ({ rank: r.rank, pid: r.pid, name: r.name, gold: r.gold, silver: r.silver, bronze: r.bronze, games: r.games }));
  const recent = [...ms].sort((a, b) => b.at - a.at).slice(0, 6).map((m) => {
    const p = publicMatch(m);
    return { game: m.game || "dice", gameName: GAME_LABEL[m.game || "dice"], at: m.at, winners: (m.results || []).filter((r) => r.rank === 1).map((r) => ({ pid: r.pid, name: names[r.pid] || r.name })), players: (m.results || []).length, ref: p.ref };
  });
  return {
    now, eventStart: EVENT_START_MS, giftAt: ev && typeof ev.at === "string" ? ev.at : null, santaAt: santa.atMs,
    games: LOCKED_GAMES.map((g) => ({ id: g, name: GAME_LABEL[g], locked: isLocked(g, now) })),
    totals: { matches: ms.length, players: new Set(ms.flatMap((m) => (m.results || []).map((r) => r.pid))).size, participants: people.length },
    top, recent,
  };
}
