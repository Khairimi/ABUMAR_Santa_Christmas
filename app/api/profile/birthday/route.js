// Birthday Corner data for ONE profile. Separate, minimal, authorized, never cached. The stored dataset (GK.bday) is read server-side only and
// no other API, bundle, cache, log or the Event TV ever receives a date. Consent is evaluated on every read, so revoking takes effect at once.
//   owner / admin  -> their authorised view (full date, age, animal, countdown)
//   family (signed in) -> ONLY what the owner opted into: day/month (+countdown) and/or age/year/animal; minors need admin-recorded guardian consent
//   guest / not shared / no record -> the same empty answer (the response never reveals whether a record exists)
// Quiz consent (the import) does NOT grant profile sharing: both sharing switches are off by default.
import { db, GK } from "../../../../lib/store";
import { loadSubjects } from "../../../../lib/rooms/birthday";
import { profAny } from "../../../../lib/psession";
import { ANY_RE } from "../../../../lib/roster";
import { ageOn, nextBirthday, sinceBirthday, zodiac } from "../../../../lib/bdcorner";
import { json, fail, readBody, sameOriginJson, isAdmin, hit } from "../../../../lib/security";

export const dynamic = "force-dynamic";
const NS = { "Cache-Control": "no-store, private", Vary: "Cookie" };
const bdNow = () => (process.env.NODE_ENV !== "production" && process.env.BDAY_NOW_MS ? Number(process.env.BDAY_NOW_MS) : Date.now()); // test clock, ignored in production

const EMPTY = () => json({ ok: true, visible: false }, 200, NS);

export async function GET(req) {
  try {
    const pid = new URL(req.url).searchParams.get("pid") || "";
    if (!ANY_RE.test(pid)) return EMPTY();
    const viewer = profAny(req), admin = isAdmin(req), owner = viewer === pid;
    if (!viewer && !admin) return EMPTY(); // guests never see a date, age, animal or countdown
    const [subs, prof] = await Promise.all([loadSubjects(), db().get(GK.profile(pid))]);
    const sub = subs.find((s) => s.pid === pid), pr = prof || {};
    const now = bdNow();
    if (!sub) return owner || admin ? json({ ok: true, visible: true, available: false, owner, admin: admin && !owner, ...(owner ? { share: { day: !!pr.bdDay, age: !!pr.bdAge } } : {}) }, 200, NS) : EMPTY();
    const age = ageOn(sub, now), minor = age !== null && age < 18, unverified = age === null; // no birth year = AGE UNVERIFIED (never assumed adult)
    const guardOk = (age !== null && age >= 18) || !!pr.bdGuard; // sharing for a minor or an unverified age needs the admin-recorded clearance
    const dayOk = !!pr.bdDay && guardOk, ageOk = !!pr.bdAge && guardOk;
    const full = owner || admin, showDay = full || dayOk, showAge = full || ageOk;
    if (!showDay && !showAge) return EMPTY();
    const out = { ok: true, visible: true, available: true, owner, admin: admin && !owner, now };
    if (showDay) {
      const nb = nextBirthday(sub, now), since = sinceBirthday(sub, now);
      out.month = sub.m; out.day = sub.d; out.next = nb ? { days: nb.days, y: nb.y } : null;
      out.greeting = since === 0 ? "today" : since !== null && since <= 3 ? "belated" : null;
    }
    if (showAge && sub.y) { out.year = sub.y; out.age = age; out.animal = zodiac(sub); }
    if (showAge && !sub.y) out.noYear = true;
    if (owner) { out.share = { day: !!pr.bdDay, age: !!pr.bdAge }; out.effective = { day: dayOk, age: ageOk }; out.minor = minor; out.ageUnverified = unverified; out.guardianOk = !!pr.bdGuard; }
    return json(out, 200, NS);
  } catch (e) { return fail(e); }
}

// The owner chooses what family may see. Nothing else about the date can be changed here (no date, year or derived value is accepted).
export async function POST(req) {
  try {
    if (!sameOriginJson(req)) return json({ error: "Permintaan tidak sah." }, 400);
    const me = profAny(req);
    if (!me) return json({ error: "Sila log masuk dahulu.", needAuth: true }, 401);
    if ((await hit(GK.rate("bd:" + me), 600)) > 30) return json({ error: "Terlalu banyak perubahan. Cuba lagi sebentar." }, 429);
    const b = await readBody(req), d = db();
    const prev = (await d.get(GK.profile(me))) || {};
    const next = { ...prev, at: Date.now() };
    if (typeof b.day === "boolean") next.bdDay = b.day;
    if (typeof b.age === "boolean") next.bdAge = b.age;
    await d.set(GK.profile(me), next);
    return json({ ok: true, share: { day: !!next.bdDay, age: !!next.bdAge } }, 200, NS);
  } catch (e) { return fail(e); }
}
