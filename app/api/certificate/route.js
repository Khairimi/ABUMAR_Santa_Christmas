import { roster } from "../../../lib/roster";
import { allMatches } from "../../../lib/rooms/matches";
import { publicMatch, matchSeason } from "../../../lib/rooms/results";
import { profPid, profAny } from "../../../lib/psession";
import { whoFamily } from "../../../lib/family";
import { gameLabel } from "../../../lib/gamemeta";
import { json, fail } from "../../../lib/security";

export const dynamic = "force-dynamic";

// The signed-in participant's own podium finishes, taken ONLY from finalized, recorded (ranked) matches. A tie is reported as shared
// ("tied": how many others share the position). Nothing here is invented: no match record, no certificate.
export async function GET(req) {
  const any = profAny(req);
  if (any && any[0] === "f") { const f = await whoFamily(any); if (f) return json({ ok: true, name: f.name, items: [], family: true }); } // family-only member: never attends the event, so no certificates
  const pid = profPid(req); if (!pid) return json({ error: "Log masuk diperlukan.", needLogin: true }, 401);
  try {
    const [people, all] = await Promise.all([roster(), allMatches()]);
    const me = people.find((p) => p.id === pid); if (!me) return json({ error: "Peserta tidak sah." }, 400);
    const items = [];
    for (const m of all) {
      const r = (m.results || []).find((x) => x.pid === pid);
      if (!r || !r.rank || r.rank > 3) continue;
      const g = m.game || "dice";
      items.push({ ref: publicMatch(m).ref, game: g, gameName: gameLabel(g), rank: r.rank, tied: (m.results || []).filter((x) => x.rank === r.rank).length - 1, players: (m.results || []).length, at: m.at, season: matchSeason(m) });
    }
    items.sort((a, b) => b.at - a.at);
    return json({ ok: true, name: me.name, items: items.slice(0, 60) });
  } catch (e) { return fail(e); }
}
