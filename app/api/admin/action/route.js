import { db, K, GK } from "../../../../lib/store";
import { getNames, cleanName } from "../../../../lib/data";
import { IDS } from "../../../../lib/participants";
import { randomDerangement, validateAssignment } from "../../../../lib/draw";
import { klToIso } from "../../../../lib/countdown";
import { GAMES } from "../../../../lib/scores";
import { json, fail, readBody, sameOriginJson, isAdmin, randomPin, pinFp, makePinRecord } from "../../../../lib/security";

export const dynamic = "force-dynamic";

// ---- PIN uniqueness, enforced atomically in Redis ----
// Every PIN is claimed through HSETNX on a keyed-fingerprint index, so two admin requests running at the
// same time can never hand out the same PIN. A short lock also serialises PIN operations.
async function withPinLock(d, fn) {
  const got = await d.set(K.pinlock, Date.now(), { nx: true, ex: 30 });
  if (got === null) return { busy: true };
  try {
    return { value: await fn() };
  } finally {
    await d.del(K.pinlock);
  }
}

// Heals the index (older deployments had none; interrupted runs may leave stale claims).
async function syncIndex(d) {
  const recs = await Promise.all(IDS.map((id) => d.get(K.pin(id))));
  const index = (await d.hgetall(K.pinfp)) || {};
  const live = new Map(recs.map((r, i) => [r && r.fp, IDS[i]]).filter(([fp]) => fp));
  const stale = Object.keys(index).filter((fp) => live.get(fp) !== index[fp]);
  if (stale.length) await d.hdel(K.pinfp, ...stale);
  for (const [fp, id] of live) await d.hsetnx(K.pinfp, fp, id);
}

async function claimPin(d, id) {
  for (let i = 0; i < 2000; i++) {
    const p = randomPin();
    const fp = pinFp(p);
    if ((await d.hsetnx(K.pinfp, fp, id)) === 1) return { p, fp };
  }
  throw new Error("pin");
}

async function issuePin(d, id) {
  const old = await d.get(K.pin(id));
  const { p, fp } = await claimPin(d, id);
  await d.set(K.pin(id), makePinRecord(p)); // makePinRecord computes the same fp
  if (old && old.fp && old.fp !== fp) await d.hdel(K.pinfp, old.fp); // release the old PIN
  await d.del(K.tries(id));
  await d.del(K.lock(id));
  return p;
}

export async function POST(req) {
  if (!sameOriginJson(req)) return json({ error: "Permintaan tidak sah." }, 400);
  if (!isAdmin(req)) return json({ error: "Sesi tamat atau belum log masuk.", sessionExpired: true }, 401);
  try {
    const body = await readBody(req);
    const d = db();
    const validId = typeof body.id === "string" && IDS.includes(body.id);

    // ---- one-time secure draw ----
    if (body.action === "draw") {
      if (body.confirm !== "UNDI") return json({ error: "Pengesahan tidak betul." }, 400);
      const map = randomDerangement(IDS);
      const bad = validateAssignment(IDS, map);
      if (bad) return json({ error: "Undian gagal disahkan: " + bad }, 500);
      const saved = await d.set(K.assign, map, { nx: true }); // NX: only the very first draw is ever saved
      if (saved === null) return json({ error: "Undian sudah dibuat dan dikunci. Tidak boleh diundi semula.", alreadyDrawn: true }, 409);
      await d.set(K.drawnAt, Date.now());
      return json({ ok: true });
    }

    // ---- PIN generation / regeneration (assignments are never touched) ----
    if (body.action === "pin") {
      if (body.all !== true && !validId) return json({ error: "Peserta tidak sah." }, 400);
      const r = await withPinLock(d, async () => {
        await syncIndex(d);
        const pins = {};
        for (const id of body.all === true ? IDS : [body.id]) pins[id] = await issuePin(d, id);
        return pins;
      });
      if (r.busy) return json({ error: "Sedang memproses kod rahsia lain. Cuba lagi sebentar.", busy: true }, 409);
      return json({ ok: true, pins: r.value });
    }

    if (body.action === "unlock") {
      if (!validId) return json({ error: "Peserta tidak sah." }, 400);
      await d.del(K.lock(body.id));
      await d.del(K.tries(body.id));
      return json({ ok: true });
    }

    if (body.action === "rename") {
      if (!validId) return json({ error: "Peserta tidak sah." }, 400);
      const name = cleanName(body.name);
      if (!name) return json({ error: "Nama tidak boleh kosong." }, 400);
      const saved = (await d.get(K.names)) || {};
      saved[body.id] = name;
      await d.set(K.names, saved);
      return json({ ok: true, names: await getNames() });
    }

    // ---- gift exchange date (Malaysia time) ----
    if (body.action === "set-event") {
      const iso = klToIso(body.date, body.time);
      if (!iso) return json({ error: "Tarikh atau masa tidak sah." }, 400);
      await d.set(K.event, { at: iso, updatedAt: Date.now() });
      return json({ ok: true, event: iso });
    }
    if (body.action === "clear-event") {
      await d.del(K.event);
      return json({ ok: true });
    }

    // ---- leaderboard management (game namespace only) ----
    if (body.action === "lb-delete") {
      if (!GAMES[body.game] || typeof body.key !== "string" || !body.key) return json({ error: "Data tidak sah." }, 400);
      await d.hdel(GK.board(body.game), body.key);
      return json({ ok: true });
    }
    if (body.action === "lb-clear") {
      if (!GAMES[body.game] || body.confirm !== "KOSONGKAN") return json({ error: "Pengesahan tidak betul." }, 400);
      await d.del(GK.board(body.game));
      return json({ ok: true });
    }

    return json({ error: "Tindakan tidak dikenali." }, 400);
  } catch (e) {
    return fail(e);
  }
}
