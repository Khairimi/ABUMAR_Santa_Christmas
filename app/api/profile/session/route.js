// Participant profile sign-in: verifies the participant's Gift Exchange PIN through the existing audited check, then sets a narrow
// HttpOnly profile cookie. No gift/recipient data is ever read or returned; PINs, draw and reveal state are untouched.
import { authenticateParticipant } from "../../../../lib/auth";
import { authenticateFamily, isFamilyId, whoFamily } from "../../../../lib/family";
import { profCookie, refreshedProfCookie, clearProfCookie, profAny } from "../../../../lib/psession";
import { whoIs } from "../../../../lib/roster";
import { json, fail, readBody, sameOriginJson } from "../../../../lib/security";

export const dynamic = "force-dynamic";

export async function GET(req) {
  try { const pid = profAny(req); const who = pid ? (isFamilyId(pid) ? await whoFamily(pid) : await whoIs(pid)) : null; const fresh = who ? refreshedProfCookie(req) : ""; /* sliding: activity extends the session, capped at 12 h from login */ return json({ pid: who ? who.id : null, name: who ? who.name : null, family: !!(who && who.family) }, 200, fresh ? { "Set-Cookie": fresh } : undefined); } catch (e) { return fail(e); }
}
export async function POST(req) {
  try {
    if (!sameOriginJson(req)) return json({ error: "Permintaan tidak sah." }, 400);
    const b = await readBody(req);
    if (b.action === "logout") return json({ ok: true }, 200, { "Set-Cookie": clearProfCookie() });
    if (b.action !== "login") return json({ error: "Tindakan tidak sah." }, 400);
    const fam = isFamilyId(b.pid); // the family-only account has its own credential store; same lockout/limits
    const a = fam ? await authenticateFamily(req, b.pid, b.pin) : await authenticateParticipant(req, b.pid, b.pin); // lockout, per-IP limits and attempt counting live there
    if (a.res) return a.res;
    const who = fam ? await whoFamily(b.pid) : await whoIs(b.pid);
    if (!who) return json({ error: "Sila pilih nama anda." }, 400);
    return json({ ok: true, pid: who.id, name: who.name, family: !!who.family }, 200, { "Set-Cookie": profCookie(who.id) });
  } catch (e) { return fail(e); }
}
