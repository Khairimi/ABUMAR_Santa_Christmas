import { db, GK } from "../../../../lib/store";
import { roster } from "../../../../lib/roster";
import { json, fail, isAdmin } from "../../../../lib/security";

export const dynamic = "force-dynamic";
const cell = (v) => { let s = String(v ?? ""); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };

// Admin-only aggregate: count, average, distribution and the comments with the participant's name. ?format=csv exports them.
export async function GET(req) {
  if (!isAdmin(req)) return json({ error: "Sesi tamat atau belum log masuk.", sessionExpired: true }, 401);
  try {
    const [all, people] = await Promise.all([db().hgetall(GK.feedback), roster()]);
    const names = Object.fromEntries(people.map((p) => [p.id, p.name]));
    const items = Object.entries(all || {}).filter(([pid]) => names[pid]).map(([pid, f]) => ({ name: names[pid], rating: f.r, message: f.m || "", at: f.at })).sort((a, b) => b.at - a.at);
    const dist = [1, 2, 3, 4, 5].map((n) => items.filter((i) => i.rating === n).length);
    const count = items.length, avg = count ? Math.round((items.reduce((s, i) => s + i.rating, 0) / count) * 100) / 100 : null;
    if (new URL(req.url).searchParams.get("format") === "csv") {
      const lines = [["Nama", "Bintang", "Mesej", "Masa"].join(",")].concat(items.map((i) => [i.name, i.rating, i.message, new Date(i.at).toISOString()].map(cell).join(",")));
      return new Response("\uFEFF" + lines.join("\r\n") + "\r\n", { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="abumar-penilaian.csv"', "Cache-Control": "no-store" } });
    }
    return json({ ok: true, count, avg, dist, items });
  } catch (e) { return fail(e); }
}
