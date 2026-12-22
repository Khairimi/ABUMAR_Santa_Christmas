import { db, K } from "../../../../lib/store";
import { getNames, getAssignment, getActiveIds, getRemovedIds } from "../../../../lib/data";
import { getSantaAt, santaUnlocked } from "../../../../lib/santa";
import { plannedBudget } from "../../../../lib/participants";
import { json, fail, adminExp, remaining } from "../../../../lib/security";

export const dynamic = "force-dynamic";

export async function GET(req) {
  const exp = adminExp(req);
  if (!exp) return json({ error: "Sesi tamat atau belum log masuk.", sessionExpired: true }, 401);
  try {
    const d = db();
    const [IDS, removedIds, repairLog] = await Promise.all([getActiveIds(), getRemovedIds(), d.get(K.repairLog)]);
    const TOTAL = IDS.length;
    const [names, assign, pins, viewed, locks, drawnAt, event, santaSeen, santaAt] = await Promise.all([
      getNames(),
      getAssignment(),
      Promise.all(IDS.map((id) => d.get(K.pin(id)))),
      Promise.all(IDS.map((id) => d.get(K.viewed(id)))),
      Promise.all(IDS.map((id) => remaining(K.lock(id)))), // real lockout: starts at the 5th wrong PIN
      d.get(K.drawnAt),
      d.get(K.event),
      Promise.all(IDS.map((id) => d.get(K.santaSeen(id)))), // Mystery Giver reveal status: its own keys, not K.viewed
      getSantaAt(),
    ]);
    const rows = IDS.map((id, i) => ({
      id,
      name: names[id],
      hasPin: !!pins[i],
      recipient: assign && assign[id] ? names[assign[id]] : null,
      viewedAt: viewed[i] ? viewed[i].at : null,
      lockedSec: locks[i],
      santaSeenAt: santaSeen[i] ? santaSeen[i].at : null,
    }));
    const viewedCount = rows.filter((r) => r.viewedAt).length;
    const assignedCount = assign ? IDS.filter((id) => assign[id]).length : 0;
    return json({
      total: TOTAL,
      drawn: !!assign,
      drawnAt: drawnAt || null,
      assignedCount,
      viewedCount,
      notViewedCount: TOTAL - viewedCount,
      pinCount: rows.filter((r) => r.hasPin).length,
      lockedCount: rows.filter((r) => r.lockedSec > 0).length,
      completionPct: Math.round((viewedCount / TOTAL) * 100),
      plannedBudget: plannedBudget(TOTAL),
      withdrawn: removedIds.map((id) => ({ id, name: names[id] })),
      repair: (() => {
        const e = Array.isArray(repairLog) && repairLog.length ? repairLog[repairLog.length - 1] : null; // ids only, never recipients
        return e ? { at: e.at, activeCount: e.activeCount, removed: e.removed.map((id) => ({ id, name: names[id] })), changed: e.changed.map((c) => ({ id: c.id, name: names[c.id], wasRevealed: c.wasRevealed })) } : null;
      })(),
      santa: { at: santaAt.at, atMs: santaAt.atMs, isDefault: santaAt.isDefault, defaultAtMs: santaAt.defaultAtMs, unlocked: santaUnlocked(santaAt.atMs), seenCount: rows.filter((r) => r.santaSeenAt).length },
      event: event && typeof event.at === "string" ? event.at : null,
      sessionExpiresAt: exp,
      serverNow: Date.now(),
      rows,
    });
  } catch (e) {
    return fail(e);
  }
}
