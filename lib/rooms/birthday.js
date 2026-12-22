// Guess Family Birthday (the 8th game). Server-side only: the birthday dataset is imported by the admin (with consent) and never reaches a client
// except as the single multiple-choice question a player is currently answering. Built on the shared simultaneous-rounds engine (rounds.js).
// Tiers (same for every player in a round, so everybody has the same chance): Easy = birth month (100), Medium = day + month (200), Hard = year (300).
// Each player gets their OWN subject per round: never themselves, never repeated, and no two players share a subject in the same round.
import { makeRounds, FORMATS } from "./rounds";
import { LEVELS, BDAY_LIMITS } from "./consts";
import { db, GK } from "../store";
export { LEVELS };
export const LIMITS = BDAY_LIMITS;
export const PTS = { e: 100, m: 200, h: 300 };
export const defaults = { difficulty: "mixed", rounds: 6, answerSec: 20, maxPlayers: 23, format: "full" };
const LV = { easy: "e", medium: "m", hard: "h" };
const MON = [["Januari", "January"], ["Februari", "February"], ["Mac", "March"], ["April", "April"], ["Mei", "May"], ["Jun", "June"], ["Julai", "July"], ["Ogos", "August"], ["September", "September"], ["Oktober", "October"], ["November", "November"], ["Disember", "December"]];
const DIM = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const clean = (s) => String(s).replace(/[\u0000-\u001f\u007f<>]/g, "").replace(/\s+/g, " ").trim();

export function levelSeq(d, R) { // same even easy -> medium -> hard split as the emoji game
  if (d !== "mixed") return Array(R).fill(LV[d]);
  const base = Math.floor(R / 3), rem = R % 3, c = [base + (rem > 0 ? 1 : 0), base + (rem > 1 ? 1 : 0), base];
  return [...Array(c[0]).fill("e"), ...Array(c[1]).fill("m"), ...Array(c[2]).fill("h")];
}

// ---- dataset (admin import) ----
// rows: [{ name, month, day, year?, pid?, consent:true }]. Returns { list } or { error }. Each row needs explicit consent; nothing is stored without it.
export function cleanRows(input, rosterIds = null) {
  if (!Array.isArray(input) || !input.length) return { error: "Tiada baris untuk diimport." };
  if (input.length > 60) return { error: "Maksimum 60 baris." };
  const list = [], seen = new Set();
  for (let i = 0; i < input.length; i++) {
    const x = input[i], n = i + 1;
    if (!x || typeof x !== "object") return { error: `Baris ${n}: tidak sah.` };
    if (x.consent !== true) return { error: `Baris ${n}: persetujuan diperlukan.` };
    const name = typeof x.name === "string" ? clean(x.name).slice(0, 40) : "";
    const m = Number(x.month), d = Number(x.day), y = x.year === undefined || x.year === null || x.year === "" ? null : Number(x.year);
    if (name.length < 1) return { error: `Baris ${n}: nama diperlukan.` };
    if (!(Number.isInteger(m) && m >= 1 && m <= 12)) return { error: `Baris ${n}: bulan tidak sah.` };
    if (!(Number.isInteger(d) && d >= 1 && d <= DIM[m - 1])) return { error: `Baris ${n}: hari tidak sah.` };
    if (y !== null && !(Number.isInteger(y) && y >= 1900 && y <= 2026)) return { error: `Baris ${n}: tahun tidak sah.` };
    const pid = typeof x.pid === "string" && x.pid ? x.pid : null;
    if (pid && rosterIds && !rosterIds.includes(pid)) return { error: `Baris ${n}: peserta tidak dikenali.` };
    const key = name.toLowerCase();
    if (seen.has(key)) return { error: `Baris ${n}: nama berulang.` };
    seen.add(key);
    list.push({ id: "b" + String(i + 1).padStart(2, "0"), n: name, m, d, y, pid });
  }
  return { list };
}
// ---- private CSV import (V5.1): "name,dob" with dob = YYYY-MM-DD (or MM-DD when the year is unknown = age unverified) ----
const fold = (x) => String(x || "").toLowerCase().replace(/\s+/g, " ").trim();
const isLeap = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
// Returns { rows:[{line,name,month,day,year}], bad:[{line,code}] } where code is one of: format, name, date, leap, year, dup. Never echoes a date.
export function parseDobCsv(text) {
  const rows = [], bad = [], seen = new Map();
  const lines = String(text || "").replace(/^\uFEFF/, "").split(/\r?\n/);
  lines.forEach((raw, i) => {
    const line = i + 1, l = raw.trim();
    if (!l || /^name\s*,\s*dob$/i.test(l)) return;
    const k = l.lastIndexOf(",");
    if (k < 1) { bad.push({ line, code: "format" }); return; }
    const name = clean(l.slice(0, k).replace(/^"|"$/g, "")).slice(0, 40), dob = l.slice(k + 1).trim().replace(/^"|"$/g, "");
    if (!name) { bad.push({ line, code: "name" }); return; }
    const m = /^(?:(\d{4})-)?(\d{2})-(\d{2})$/.exec(dob);
    if (!m) { bad.push({ line, code: "format" }); return; }
    const y = m[1] ? Number(m[1]) : null, mo = Number(m[2]), d = Number(m[3]);
    if (!(mo >= 1 && mo <= 12) || !(d >= 1 && d <= DIM[mo - 1])) { bad.push({ line, code: "date" }); return; }
    if (y !== null && (y < 1900 || y > 2026)) { bad.push({ line, code: "year" }); return; }
    if (y !== null && mo === 2 && d === 29 && !isLeap(y)) { bad.push({ line, code: "leap" }); return; }
    const key = fold(name);
    if (seen.has(key)) { bad.push({ line, code: "dup" }); return; }
    seen.set(key, line);
    rows.push({ line, name, month: mo, day: d, year: y });
  });
  if (rows.length + bad.length > 60) return { rows: [], bad: [{ line: 0, code: "toomany" }] };
  return { rows, bad };
}
// Compare parsed rows with the stored set. status: new | same | conflict (same name, different date). Dates are never returned.
export function planUpsert(rows, existing) {
  const by = new Map(existing.map((s) => [fold(s.n), s]));
  return rows.map((r) => {
    const e = by.get(fold(r.name));
    if (!e) return { ...r, status: "new" };
    const same = e.m === r.month && e.d === r.day && (e.y || null) === (r.year || null);
    return { ...r, status: same ? "same" : "conflict", id: e.id };
  });
}
export const foldName = fold;

export const loadSubjects = async () => { const h = (await db().hgetall(GK.bday)) || {}; return Object.values(h).sort((a, b) => a.id.localeCompare(b.id)); };

// ---- question construction (pure) ----
const pickN = (rng, arr, n) => rng.shuffle(arr).slice(0, n);
export function makeQuestion(s, L, rng) {
  const mon = (m) => ({ ms: MON[m - 1][0], en: MON[m - 1][1] });
  const dm = (d, m) => ({ ms: `${d} ${MON[m - 1][0]}`, en: `${d} ${MON[m - 1][1]}` });
  const nm = s.n;
  if (L === "e") {
    const others = pickN(rng, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].filter((m) => m !== s.m), 3), all = rng.shuffle([s.m, ...others]);
    return { pts: PTS.e, q: { ms: `Bulan apakah ${nm} dilahirkan?`, en: `Which month was ${nm} born in?` }, opts: all.map(mon), ans: all.indexOf(s.m) };
  }
  if (L === "m") {
    const set = new Map([[`${s.d}/${s.m}`, [s.d, s.m]]]);
    let guard = 0;
    while (set.size < 4 && guard++ < 200) { const m = rng.int(1, 13), d = rng.int(1, DIM[m - 1] + 1); if (m === 2 && d === 29 && !(s.m === 2 && s.d === 29)) continue; set.set(`${d}/${m}`, [d, m]); }
    const all = rng.shuffle([...set.values()]), at = all.findIndex(([d, m]) => d === s.d && m === s.m);
    return { pts: PTS.m, q: { ms: `Tarikh (hari dan bulan) lahir ${nm}?`, en: `${nm}'s birthday (day and month)?` }, opts: all.map(([d, m]) => dm(d, m)), ans: at };
  }
  const ys = new Set([s.y]); let g = 0;
  while (ys.size < 4 && g++ < 200) { const y = s.y + (rng.int(0, 2) ? 1 : -1) * rng.int(1, 8); if (y >= 1900 && y <= 2026) ys.add(y); }
  const all = rng.shuffle([...ys]);
  return { pts: PTS.h, q: { ms: `Tahun berapakah ${nm} dilahirkan?`, en: `Which year was ${nm} born?` }, opts: all.map((y) => ({ ms: String(y), en: String(y) })), ans: all.indexOf(s.y) };
}

// Assign one subject per (player, round): eligible for the round's tier, never the player themselves, never repeated for that player,
// distinct between players within the round, and least-used first so exposure stays balanced. Randomised retries make failures a data problem, not bad luck.
export function build(room, rng, pids) {
  const subj = room.bd || [], R = room.cfg.rounds, seq = levelSeq(room.cfg.difficulty, R), N = pids.length;
  if (!subj.length) return { error: "Data tarikh lahir belum diimport oleh pentadbir." };
  for (const L of new Set(seq)) { const ok = subj.filter((s) => L !== "h" || s.y).length; if (ok < N + 1 || ok < seq.filter((x) => x === L).length) return { error: "Data tarikh lahir tidak cukup untuk bilangan pemain dan pusingan ini. Kurangkan pusingan atau pemain, atau minta pentadbir menambah data." }; }
  if (subj.length < R + 1) return { error: "Data tarikh lahir tidak cukup untuk bilangan pusingan ini. Kurangkan pusingan." };
  const used = Object.fromEntries(subj.map((s) => [s.id, 0])), had = Object.fromEntries(pids.map((p) => [p, new Set()]));
  const pool = [], plan = Object.fromEntries(pids.map((p) => [p, []]));
  for (let r = 0; r < R; r++) {
    const L = seq[r], elig = subj.filter((s) => L !== "h" || s.y);
    let got = null;
    for (let attempt = 0; attempt < 80 && !got; attempt++) {
      const taken = new Set(), pick = {}; let fail = false;
      for (const pid of rng.shuffle(pids)) {
        const cand = rng.shuffle(elig).filter((s) => s.pid !== pid && !taken.has(s.id) && !had[pid].has(s.id)).sort((a, b) => used[a.id] - used[b.id]);
        if (!cand.length) { fail = true; break; }
        pick[pid] = cand[0]; taken.add(cand[0].id);
      }
      if (!fail) got = pick;
    }
    if (!got) return { error: "Tidak dapat mengagihkan soalan secara adil dengan data semasa. Kurangkan pusingan atau pemain." };
    for (const pid of pids) { const s = got[pid]; used[s.id]++; had[pid].add(s.id); pool.push(makeQuestion(s, L, rng)); plan[pid].push(pool.length - 1); }
  }
  return { pool, plan, total: R };
}
export default makeRounds({
  id: "birthday", name: "Guess Family Birthday", defaults, limits: LIMITS,
  names: { rounds: "Bilangan pusingan", answerSec: "Masa menjawab", maxPlayers: "Bilangan pemain", difficulty: "Tahap kesukaran", format: "Format pemenang" },
  selects: { difficulty: Object.keys(LEVELS), format: Object.keys(FORMATS) },
  build, settings: (room) => ({ rounds: room.g.total, difficulty: room.cfg.difficulty, format: room.cfg.format }),
  officialOnly: true, // ranked, authenticated and private rooms only; no practice, no public listing
  scrub: true, // question pool (which contains the answers) is wiped from the room as soon as the match ends
  prepare: async (room) => { room.bd = await loadSubjects(); },
  extraView: (room) => ({ bdCount: room.status === "lobby" ? (room.bd || []).length : undefined }),
});
