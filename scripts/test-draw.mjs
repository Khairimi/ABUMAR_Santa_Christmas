// Unit test of the derangement algorithm: node scripts/test-draw.mjs
import { randomDerangement, validateAssignment } from "../lib/draw.js";
import { IDS } from "../lib/participants.js";

let bad = 0;
const pairCount = {};
const N = 20000;
for (let i = 0; i < N; i++) {
  const m = randomDerangement(IDS);
  const e = validateAssignment(IDS, m);
  if (e) { bad++; console.log("INVALID", e); break; }
  pairCount[m[IDS[0]]] = (pairCount[m[IDS[0]]] || 0) + 1;
}
console.log(`${N} draws, invalid: ${bad}`);
const counts = Object.values(pairCount);
console.log("recipient of p01 spread (expected ~ equal over 22 others):", Math.min(...counts), "-", Math.max(...counts), "| p01 never gets self:", !(IDS[0] in pairCount));
// validator must catch faults
console.log("catches self-assign:", !!validateAssignment(IDS, { ...randomDerangement(IDS), p01: "p01" }));
const dup = randomDerangement(IDS); dup.p02 = dup.p03;
console.log("catches duplicate recipient:", !!validateAssignment(IDS, dup));
process.exit(bad ? 1 : 0);
