import { db, K } from "../../../../lib/store";
import { getNames, getAssignment, getActiveIds } from "../../../../lib/data";
import { checkDraw } from "../../../../lib/integrity";
import { isAdmin, json, fail } from "../../../../lib/security";

export const dynamic = "force-dynamic";

const cell = (v) => {
  let s = String(v ?? "");
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // stops spreadsheet formula injection
  return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
};

// READ-ONLY. Full draw result for the administrator: reads the real stored assignment and writes nothing.
// It never touches PINs (only names are returned) and never creates or changes an assignment.
// GET            -> JSON { rows:[{no,giver,recipient}], checks, summary }
// GET ?format=csv -> CSV download of the same table
export async function GET(req) {
  if (!isAdmin(req)) return json({ error: "Sesi tamat atau belum log masuk.", sessionExpired: true }, 401);
  try {
    const [names, assign, drawnAt, ids] = await Promise.all([getNames(), getAssignment(), db().get(K.drawnAt), getActiveIds()]);
    if (!assign) return json({ error: "Undian belum dibuat.", noDraw: true }, 409);
    const rows = ids.map((id, i) => ({ no: i + 1, giver: names[id], recipient: names[assign[id]] ?? "(tiada)" }));
    const checks = checkDraw(ids, assign, drawnAt);
    const recvIds = ids.map((id) => assign[id]);
    const summary = {
      total: ids.length,
      uniqueGivers: new Set(ids).size,
      uniqueRecipients: new Set(recvIds).size,
      selfAssignments: ids.filter((id) => assign[id] === id).length,
      allPass: checks.every((c) => c.status === "PASS"),
    };
    const headers = { "Cache-Control": "no-store" };
    if (new URL(req.url).searchParams.get("format") === "csv") {
      const lines = [["No.", "Pemberi Hadiah", "Penerima Hadiah"].join(",")];
      for (const r of rows) lines.push([r.no, r.giver, r.recipient].map(cell).join(","));
      return new Response("\uFEFF" + lines.join("\r\n") + "\r\n", {
        headers: { ...headers, "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="abumar-secret-santa-keputusan-penuh.csv"' },
      });
    }
    return json({ ok: true, checkedAt: Date.now(), rows, checks, summary }, 200, headers);
  } catch (e) {
    return fail(e);
  }
}
