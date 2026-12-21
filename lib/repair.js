// Assignment repair when participants withdraw after the draw.
// Pure functions only (no storage), so they can be tested exhaustively.
//
// Goal: keep the existing draw as intact as possible. Only the people whose recipient has
// withdrawn MUST get a new recipient. Nobody else changes unless a self-assignment would
// otherwise be unavoidable, and then an un-revealed person is changed before a revealed one.
import { createHash } from "node:crypto";
import { validateAssignment } from "./draw.js";

const FORBIDDEN = 1e7; // a cell that may never be chosen (self-assignment)
const REVEALED_CHANGE = 1000; // cost of changing someone who has already seen their recipient
const UNREVEALED_CHANGE = 1; // cost of changing someone who has not

// Classic Hungarian algorithm (minimum cost perfect matching), O(n^3). Returns col index per row.
export function hungarian(cost) {
  const n = cost.length;
  const INF = 1e18;
  const u = Array(n + 1).fill(0), v = Array(n + 1).fill(0), p = Array(n + 1).fill(0), way = Array(n + 1).fill(0);
  for (let i = 1; i <= n; i++) {
    p[0] = i;
    let j0 = 0;
    const minv = Array(n + 1).fill(INF);
    const used = Array(n + 1).fill(false);
    do {
      used[j0] = true;
      const i0 = p[j0];
      let delta = INF, j1 = 0;
      for (let j = 1; j <= n; j++) {
        if (used[j]) continue;
        const cur = cost[i0 - 1][j - 1] - u[i0] - v[j];
        if (cur < minv[j]) { minv[j] = cur; way[j] = j0; }
        if (minv[j] < delta) { delta = minv[j]; j1 = j; }
      }
      for (let j = 0; j <= n; j++) {
        if (used[j]) { u[p[j]] += delta; v[j] -= delta; } else minv[j] -= delta;
      }
      j0 = j1;
    } while (p[j0] !== 0);
    do { const j1 = way[j0]; p[j0] = p[j1]; j0 = j1; } while (j0);
  }
  const ans = Array(n);
  for (let j = 1; j <= n; j++) ans[p[j] - 1] = j - 1;
  return ans;
}

// ids: every participant id of the draw; removeIds: who withdraws; assign: current { giver: recipient }
// viewed: Set of ids who already revealed; rng: () => [0,1) used ONLY to break ties between equally good repairs
export function planRemoval({ ids, removeIds, assign, viewed = new Set(), rng = Math.random }) {
  const removeSet = new Set(removeIds);
  if (!removeIds.length) return { error: "Pilih sekurang-kurangnya seorang peserta." };
  if (removeSet.size !== removeIds.length) return { error: "Senarai peserta berganda." };
  if (!removeIds.every((id) => ids.includes(id))) return { error: "Peserta tidak sah atau sudah keluar." };
  const active = ids.filter((id) => !removeSet.has(id));
  if (active.length < 3) return { error: "Sekurang-kurangnya 3 peserta mesti kekal." };

  // No draw yet: nothing to repair, the people are simply removed from the list.
  if (!assign) return { active, newAssign: null, changes: [], forced: 0, extra: 0, noDraw: true };

  const bad = validateAssignment(ids, assign);
  if (bad) return { error: "Undian sedia ada tidak sah (" + bad + "). Pembetulan dibatalkan." };

  const forcedSet = new Set(active.filter((g) => removeSet.has(assign[g])));
  const n = active.length;
  const cost = active.map((g) =>
    active.map((r) => {
      if (r === g) return FORBIDDEN;
      if (assign[g] === r) return 0; // keep the existing assignment
      const base = viewed.has(g) ? REVEALED_CHANGE : UNREVEALED_CHANGE;
      return base + rng() * 0.01; // tiny random tie-break; total jitter < 1 so the minimum count is never traded away
    })
  );
  const pick = hungarian(cost);
  const newAssign = {};
  active.forEach((g, i) => { newAssign[g] = active[pick[i]]; });

  const err = validateAssignment(active, newAssign);
  if (err) return { error: "Tidak dapat membina undian yang sah (" + err + ")." };

  const changes = active
    .filter((g) => newAssign[g] !== assign[g])
    .map((g) => ({ giver: g, from: assign[g], to: newAssign[g], forced: forcedSet.has(g), wasRevealed: viewed.has(g) }));
  return { active, newAssign, changes, forced: forcedSet.size, extra: changes.length - forcedSet.size, noDraw: false };
}

// Identifies the exact state a preview was made from. If any of it changes before the admin
// confirms, the confirmation is refused and a new preview is required.
export function stateFingerprint({ assign, removed, epoch, drawnAt }) {
  const a = assign ? Object.keys(assign).sort().map((k) => k + ">" + assign[k]).join(",") : "-";
  const r = [...removed].sort().join(",");
  return createHash("sha256").update(`${a}|${r}|${epoch || 0}|${drawnAt || 0}`).digest("hex");
}
