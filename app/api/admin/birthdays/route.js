import { db, GK } from "../../../../lib/store";
import { getActiveIds, getNames } from "../../../../lib/data";
import { FAMILY, isFamilyId } from "../../../../lib/family";
import { cleanRows, loadSubjects, parseDobCsv, planUpsert, foldName } from "../../../../lib/rooms/birthday";
import { ageOn } from "../../../../lib/bdcorner";
import { json, fail, isAdmin, readBody, sameOriginJson } from "../../../../lib/security";

export const dynamic = "force-dynamic";

// Admin-only dataset for Guess Family Birthday. IMPORTANT: this API never returns a stored date. GET lists names and whether a year exists
// (so the admin can see what is loaded); the dates themselves only ever exist on the server and inside one player's current question.
export async function GET(req) {
  if (!isAdmin(req)) return json({ error: "Sesi tamat atau belum log masuk.", sessionExpired: true }, 401);
  try {
    const [list, names] = await Promise.all([loadSubjects(), getNames()]);
    const who = (pid) => (pid ? (FAMILY[pid] ? FAMILY[pid].name : names[pid] || null) : null);
    const norm = (x) => String(x || "").toLowerCase().replace(/\s+/g, " ").trim();
    // nameMatch=false flags a linked subject whose name differs from the account name (e.g. Rayyan vs Ryan): the admin must confirm it, nothing is guessed.
    const d = db(), now = Date.now(), profs = {};
    for (const s of list) if (s.pid) profs[s.pid] = (await d.get(GK.profile(s.pid))) || {};
    // ageClass is derived (never a date): adult (known year, 18+), minor (known year, under 18) or unverified (no year: fails closed).
    const ageClass = (s) => { const a = ageOn(s, now); return a === null ? "unverified" : a >= 18 ? "adult" : "minor"; };
    return json({ count: list.length, withYear: list.filter((s) => s.y).length, items: list.map((s) => ({ id: s.id, name: s.n, hasYear: !!s.y, ageClass: ageClass(s), guardian: s.pid ? !!(profs[s.pid] && profs[s.pid].bdGuard) : false, player: !!s.pid, pid: s.pid || null, linkedName: who(s.pid), nameMatch: s.pid ? norm(who(s.pid)) === norm(s.n) : null })) });
  } catch (e) { return fail(e); }
}

export async function POST(req) {
  if (!isAdmin(req)) return json({ error: "Sesi tamat atau belum log masuk.", sessionExpired: true }, 401);
  if (!sameOriginJson(req)) return json({ error: "Permintaan tidak sah." }, 400);
  try {
    const b = await readBody(req), d = db();
    if (b.action === "clear") {
      if (b.confirm !== "PADAM") return json({ error: "Pengesahan tidak betul. Taip PADAM untuk mengesahkan." }, 400);
      await d.del(GK.bday);
      return json({ ok: true });
    }
    // V5.1 private CSV import. "preview" writes nothing and never returns a date; "upsert" needs explicit confirmation, never deletes,
    // never relinks accounts, and overwrites a differing existing date only for the names the admin explicitly ticked.
    if (b.action === "preview" || b.action === "upsert") {
      const csv = typeof b.csv === "string" ? b.csv.slice(0, 20000) : "";
      const p = parseDobCsv(csv);
      if (p.bad.length === 1 && p.bad[0].code === "toomany") return json({ error: "Maksimum 60 baris." }, 400);
      const list = await loadSubjects(), plan = planUpsert(p.rows, list);
      const cnt = (st) => plan.filter((x) => x.status === st).length;
      const summary = { rows: p.rows.length + p.bad.length, valid: p.rows.length, invalid: p.bad, new: cnt("new"), same: cnt("same"), conflicts: plan.filter((x) => x.status === "conflict").map((x) => ({ line: x.line, name: x.name })), noYear: p.rows.filter((x) => !x.year).length, totalAfter: list.length + cnt("new"), unlinkedAfter: list.filter((s) => !s.pid).length + cnt("new") };
      if (b.action === "preview") return json({ ok: true, ...summary }, 200, { "Cache-Control": "no-store" });
      if (b.confirm !== "SAHKAN") return json({ error: "Pengesahan diperlukan: taip SAHKAN." }, 400);
      if (b.consent !== true) return json({ error: "Anda mesti mengesahkan bahawa setiap orang telah memberi persetujuan." }, 400);
      if (p.bad.length) return json({ error: "Betulkan baris yang tidak sah dahulu (guna Semak).", invalid: p.bad }, 400);
      if (!p.rows.length) return json({ error: "Tiada baris untuk diimport." }, 400);
      const ow = new Set((Array.isArray(b.overwrite) ? b.overwrite : []).filter((x) => typeof x === "string").map(foldName));
      const used = new Set(list.map((s) => s.id)); let nextN = 1; const nid = () => { for (;;) { const id = "b" + String(nextN++).padStart(2, "0"); if (!used.has(id)) { used.add(id); return id; } } };
      let added = 0, updated = 0, skipped = 0;
      for (const r of plan) {
        if (r.status === "same") continue;
        if (r.status === "conflict") { if (!ow.has(foldName(r.name))) { skipped++; continue; } const cur = list.find((s) => s.id === r.id); await d.hset(GK.bday, { [r.id]: { ...cur, m: r.month, d: r.day, y: r.year, fixedAt: Date.now() } }); updated++; continue; }
        const id = nid(); await d.hset(GK.bday, { [id]: { id, n: r.name, m: r.month, d: r.day, y: r.year, pid: null } }); added++;
      }
      return json({ ok: true, added, updated, skipped, unchanged: cnt("same"), count: list.length + added }, 200, { "Cache-Control": "no-store" });
    }
    if (b.action === "import") {
      if (b.consent !== true) return json({ error: "Anda mesti mengesahkan bahawa setiap orang telah memberi persetujuan." }, 400);
      const c = cleanRows(b.rows, [...(await getActiveIds()), ...Object.keys(FAMILY)]);
      if (c.error) return json({ error: c.error }, 400);
      await d.del(GK.bday); // replace the whole set so removed people really disappear
      await d.hset(GK.bday, Object.fromEntries(c.list.map((s) => [s.id, s])));
      return json({ ok: true, count: c.list.length });
    }
    // Link a subject to an account (or unlink with pid:null). Explicit and confirmed: a name is NEVER matched automatically.
    if (b.action === "link") {
      if (b.confirm !== "SAHKAN") return json({ error: "Pengesahan diperlukan: taip SAHKAN selepas mengesahkan identiti." }, 400);
      const list = await loadSubjects(), sub = list.find((x) => x.id === b.id);
      if (!sub) return json({ error: "Subjek tidak ditemui." }, 404);
      const pid = b.pid === null ? null : b.pid;
      if (pid !== null) {
        const ok = (await getActiveIds()).includes(pid) || isFamilyId(pid);
        if (!ok) return json({ error: "Akaun tidak sah." }, 400);
        if (list.some((x) => x.id !== sub.id && x.pid === pid)) return json({ error: "Akaun ini sudah dipautkan kepada subjek lain." }, 409);
      }
      await d.hset(GK.bday, { [sub.id]: { ...sub, pid } });
      return json({ ok: true });
    }
    // Admin-only correction of a verified date. Participants have no route that can change a birth date, year or anything derived from it.
    if (b.action === "correct") {
      if (b.confirm !== "SAHKAN") return json({ error: "Pengesahan diperlukan: taip SAHKAN." }, 400);
      const list = await loadSubjects(), sub = list.find((x) => x.id === b.id);
      if (!sub) return json({ error: "Subjek tidak ditemui." }, 404);
      const c = cleanRows([{ name: sub.n, month: b.month, day: b.day, year: b.year, pid: sub.pid || undefined, consent: true }], null);
      if (c.error) return json({ error: c.error.replace(/^Baris 1: /, "") }, 400);
      const n = c.list[0];
      await d.hset(GK.bday, { [sub.id]: { ...sub, m: n.m, d: n.d, y: n.y, fixedAt: Date.now() } });
      return json({ ok: true });
    }
    // Guardian consent for a minor's profile sharing (admin only; a participant can never set it).
    if (b.action === "guardian") {
      if (b.confirm !== "SAHKAN") return json({ error: "Pengesahan diperlukan: taip SAHKAN." }, 400);
      if (typeof b.pid !== "string" || !((await getActiveIds()).includes(b.pid) || isFamilyId(b.pid))) return json({ error: "Akaun tidak sah." }, 400);
      const prof = (await d.get(GK.profile(b.pid))) || {};
      await d.set(GK.profile(b.pid), { ...prof, bdGuard: b.on === true, at: Date.now() });
      return json({ ok: true });
    }
    return json({ error: "Tindakan tidak dikenali." }, 400);
  } catch (e) { return fail(e); }
}
