// Stores completed matches in the game namespace. One record per match id, written with HSETNX, so
// repeated requests, retries or two simultaneous polls can never count the same match twice.
import { db, GK } from "../store";
import { buildMatch } from "./results";

const MAX_MATCHES = 1500; // all multiplayer games together
export async function recordMatch(room) {
  const m = buildMatch(room);
  if (!m) return false; // abandoned or single-player match: nothing to record
  const d = db();
  const created = await d.hsetnx(GK.diceMatches, m.id, m);
  if (created && (await d.hlen(GK.diceMatches)) > MAX_MATCHES) { // keep the newest MAX_MATCHES
    const all = Object.values((await d.hgetall(GK.diceMatches)) || {}).sort((a, b) => a.at - b.at);
    const drop = all.slice(0, all.length - MAX_MATCHES).map((x) => x.id);
    if (drop.length) await d.hdel(GK.diceMatches, ...drop);
  }
  return !!created;
}
export const allMatches = async () => Object.values((await db().hgetall(GK.diceMatches)) || {});
