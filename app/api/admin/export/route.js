import { db, K } from "../../../../lib/store";
import { getNames } from "../../../../lib/data";
import { IDS } from "../../../../lib/participants";
import { isAdmin, remaining, json, fail } from "../../../../lib/security";

export const dynamic = "force-dynamic";

const cell = (v) => {
  let s = String(v ?? "");
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // stops spreadsheet formula injection
  return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
};

// Status export for the administrator only. It NEVER contains PINs (they are not even stored in
// readable form) and it never contains who gives to whom.
export async function GET(req) {
  if (!isAdmin(req)) return json({ error: "Sesi tamat atau belum log masuk.", sessionExpired: true }, 401);
  try {
    const d = db();
    const names = await getNames();
    const lines = [["Nama", "Kod dijana", "Sudah dibuka", "Masa dibuka (Waktu Malaysia)", "Terkunci"].join(",")];
    for (const id of IDS) {
      const [pin, viewed, lock] = await Promise.all([d.get(K.pin(id)), d.get(K.viewed(id)), remaining(K.lock(id))]);
      const when = viewed ? new Date(viewed.at + 8 * 3600 * 1000).toISOString().replace("T", " ").slice(0, 16) : "";
      lines.push([names[id], pin ? "Ya" : "Tidak", viewed ? "Ya" : "Tidak", when, lock > 0 ? "Ya" : "Tidak"].map(cell).join(","));
    }
    return new Response("\uFEFF" + lines.join("\r\n") + "\r\n", {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="abumar-secret-santa-status.csv"',
        "Cache-Control": "no-store",
      },
    });
  } catch (e) {
    return fail(e);
  }
}
