import { randomInt } from "node:crypto";

// Unbiased Fisher-Yates using the OS CSPRNG.
function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = randomInt(0, i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Uniform random derangement by rejection sampling: draw uniform permutations
// until none maps a person to themselves (about 1 in e attempts succeed).
export function randomDerangement(ids) {
  for (let tries = 0; tries < 10000; tries++) {
    const recv = shuffle(ids);
    if (ids.every((id, i) => id !== recv[i])) {
      const map = {};
      ids.forEach((id, i) => (map[id] = recv[i]));
      return map;
    }
  }
  throw new Error("Gagal menjana undian");
}

// Returns an error string, or null if the assignment is valid.
export function validateAssignment(ids, map) {
  if (!map || typeof map !== "object") return "tiada data";
  const givers = Object.keys(map);
  if (givers.length !== ids.length) return "bilangan pemberi salah";
  const recvs = Object.values(map);
  if (new Set(givers).size !== ids.length) return "pemberi tidak unik";
  if (new Set(recvs).size !== ids.length) return "penerima tidak unik";
  for (const id of ids) {
    if (!(id in map)) return "pemberi tiada: " + id;
    if (!ids.includes(map[id])) return "penerima tidak sah";
    if (map[id] === id) return "ada peserta mendapat dirinya sendiri";
  }
  return null;
}
