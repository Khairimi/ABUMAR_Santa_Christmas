import { db, K, GK } from "../../../../lib/store";
import { getNames, cleanName, getActiveIds, getAssignment } from "../../../../lib/data";
import { IDS, plannedBudget } from "../../../../lib/participants";
import { planRemoval, stateFingerprint } from "../../../../lib/repair";
import { randomInt } from "node:crypto";
import { randomDerangement, validateAssignment } from "../../../../lib/draw";
import { klToIso } from "../../../../lib/countdown";
import { GAMES } from "../../../../lib/scores";
import { whoIs } from "../../../../lib/roster";
import { familyList, provisionFamily, isFamilyId, whoFamily, FAMILY } from "../../../../lib/family";
import { isPendingAvatar } from "../../../../lib/avatar";
import { json, fail, readBody, sameOriginJson, isAdmin, randomPin, pinFp, makePinRecord, newToken } from "../../../../lib/security";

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
    const ACTIVE = await getActiveIds(); // people still taking part (withdrawn people are excluded everywhere)
    const validId = typeof body.id === "string" && ACTIVE.includes(body.id);

    // ---- one-time secure draw ----
    if (body.action === "draw") {
      if (body.confirm !== "UNDI") return json({ error: "Pengesahan tidak betul." }, 400);
      const map = randomDerangement(ACTIVE);
      const bad = validateAssignment(ACTIVE, map);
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
        for (const id of body.all === true ? ACTIVE : [body.id]) pins[id] = await issuePin(d, id);
        return pins;
      });
      if (r.busy) return json({ error: "Sedang memproses kod rahsia lain. Cuba lagi sebentar.", busy: true }, 409);
      return json({ ok: true, pins: r.value });
    }

    // ---- participant withdrawal + assignment repair (two steps: preview, then explicit confirmation) ----
    if (body.action === "repair-preview") {
      const remove = Array.isArray(body.remove) ? body.remove.filter((x) => typeof x === "string") : [];
      const [assign, drawnAt, epoch, names] = await Promise.all([getAssignment(), d.get(K.drawnAt), d.get(K.epoch), getNames()]);
      const viewedRecs = await Promise.all(ACTIVE.map((id) => d.get(K.viewed(id))));
      const viewed = new Set(ACTIVE.filter((_, i) => viewedRecs[i]));
      const plan = planRemoval({ ids: ACTIVE, removeIds: remove, assign, viewed, rng: () => randomInt(0, 1000000) / 1000000 });
      if (plan.error) return json({ error: plan.error }, 400);
      const removedSet = new Set(remove);
      const fp = stateFingerprint({ assign, removed: IDS.filter((x) => !ACTIVE.includes(x)), epoch, drawnAt });
      const planId = newToken();
      // The new assignment stays on the server; only the plan id goes back to the browser.
      await d.set(K.repairPlan(planId), { fp, remove, newAssign: plan.newAssign, changes: plan.changes.map((c) => ({ giver: c.giver, forced: c.forced })), viewedAtPreview: [...viewed], at: Date.now() }, { ex: 600 });
      const resetCount = plan.changes.filter((c) => c.wasRevealed).length;
      const revealedLeaving = remove.filter((id) => viewed.has(id)).length;
      return json({
        ok: true,
        planId,
        expiresInSec: 600,
        noDraw: plan.noDraw,
        removed: remove.map((id) => ({ id, name: names[id], hadRevealed: viewed.has(id) })),
        activeBefore: ACTIVE.length,
        activeAfter: plan.active.length,
        plannedBudgetAfter: plannedBudget(plan.active.length),
        forced: plan.forced,
        extra: plan.extra,
        changed: plan.changes.map((c) => ({ id: c.giver, name: names[c.giver], forced: c.forced, wasRevealed: c.wasRevealed, from: names[c.from], to: names[c.to] })),
        revealedBefore: viewed.size,
        revealedKept: [...viewed].filter((id) => !removedSet.has(id) && !plan.changes.some((c) => c.giver === id)).length,
        revealedReset: resetCount,
        revealedAfter: viewed.size - revealedLeaving - resetCount,
        unchangedCount: plan.active.length - plan.changes.length,
      });
    }

    if (body.action === "repair-apply") {
      if (body.confirm !== "KELUARKAN") return json({ error: "Pengesahan tidak betul. Taip KELUARKAN untuk meneruskan." }, 400);
      if (typeof body.planId !== "string" || body.planId.length < 20 || body.planId.length > 100) return json({ error: "Pratonton tidak sah." }, 400);
      const plan = await d.get(K.repairPlan(body.planId));
      if (!plan) return json({ error: "Pratonton telah tamat tempoh atau sudah digunakan. Sila pratonton semula.", stale: true }, 410);

      // 1) Pause reveals, 2) block PIN operations, 3) let any reveal already in flight finish, 4) re-check, 5) write everything at once.
      if ((await d.set(K.maint, Date.now(), { nx: true, ex: 90 })) === null) return json({ error: "Pembetulan lain sedang berjalan. Cuba lagi sebentar.", busy: true }, 409);
      let pinLocked = false;
      try {
        if ((await d.set(K.pinlock, Date.now(), { nx: true, ex: 30 })) === null) return json({ error: "Operasi kod rahsia sedang berjalan. Cuba lagi sebentar.", busy: true }, 409);
        pinLocked = true;
        await new Promise((r) => setTimeout(r, 1500));

        const [assign, drawnAt, epoch, active] = await Promise.all([getAssignment(), d.get(K.drawnAt), d.get(K.epoch), getActiveIds()]);
        const fpNow = stateFingerprint({ assign, removed: IDS.filter((x) => !active.includes(x)), epoch, drawnAt });
        if (fpNow !== plan.fp || !plan.remove.every((id) => active.includes(id))) {
          await d.del(K.repairPlan(body.planId));
          return json({ error: "Data telah berubah sejak pratonton. Tiada apa-apa diubah. Sila pratonton semula.", stale: true }, 409);
        }
        // Someone who was NOT revealed at preview time but revealed since must not have their (unforced) assignment changed.
        const nowViewedRecs = await Promise.all(active.map((id) => d.get(K.viewed(id))));
        const nowViewed = new Set(active.filter((_, i) => nowViewedRecs[i]));
        const was = new Set(plan.viewedAtPreview);
        if (plan.changes.some((c) => !c.forced && nowViewed.has(c.giver) && !was.has(c.giver))) {
          await d.del(K.repairPlan(body.planId));
          return json({ error: "Seorang peserta baru sahaja membuka hadiah dan terkesan oleh pelan ini. Tiada apa-apa diubah. Sila pratonton semula.", stale: true }, 409);
        }

        const pinRecs = await Promise.all(plan.remove.map((id) => d.get(K.pin(id))));
        const now = Date.now();
        const changedIds = plan.changes.map((c) => c.giver);
        const changedInfo = plan.changes.map((c) => ({ id: c.giver, wasRevealed: nowViewed.has(c.giver) }));
        const log = [...((await d.get(K.repairLog)) || []), { at: now, removed: plan.remove, changed: changedInfo, activeCount: active.length - plan.remove.length }].slice(-10);

        const t = d.multi(); // one atomic transaction: all of it happens, or none of it
        if (assign && plan.newAssign) {
          t.set(K.assignPrev, { at: now, removed: plan.remove, assign }); // backup of the old map
          t.set(K.assign, plan.newAssign);
        }
        plan.remove.forEach((id, i) => {
          t.hset(K.removed, { [id]: { at: now } });
          t.del(K.pin(id)); // revokes their access
          t.del(K.viewed(id));
          t.del(K.tries(id));
          t.del(K.lock(id));
          if (pinRecs[i] && pinRecs[i].fp) t.hdel(K.pinfp, pinRecs[i].fp);
        });
        changedIds.forEach((g) => t.del(K.viewed(g))); // viewing status resets ONLY where the recipient changed
        t.incr(K.epoch); // voids every outstanding reveal token
        t.set(K.repairLog, log);
        await t.exec();

        // Verify what was actually saved.
        const [after, activeAfter] = await Promise.all([getAssignment(), getActiveIds()]);
        const bad = after ? validateAssignment(activeAfter, after) : null;
        await d.del(K.repairPlan(body.planId));
        if (bad || activeAfter.length !== active.length - plan.remove.length) return json({ error: "Perubahan disimpan tetapi pengesahan akhir gagal (" + (bad || "bilangan") + "). Semak tab Integriti segera. Salinan lama ada dalam sandaran.", verifyFailed: true }, 500);

        const names = await getNames();
        return json({
          ok: true,
          activeCount: activeAfter.length,
          plannedBudget: plannedBudget(activeAfter.length),
          removed: plan.remove.map((id) => ({ id, name: names[id] })),
          changed: changedInfo.map((c) => ({ id: c.id, name: names[c.id], wasRevealed: c.wasRevealed })),
        });
      } finally {
        if (pinLocked) await d.del(K.pinlock);
        await d.del(K.maint);
      }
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

    // ---- Mystery Giver reveal schedule (separate from the gift-exchange date above) ----
    if (body.action === "santa-set-time") {
      if (body.confirm !== "UBAH") return json({ error: "Pengesahan tidak betul. Taip UBAH untuk mengesahkan." }, 400);
      const iso = klToIso(body.date, body.time);
      if (!iso) return json({ error: "Tarikh atau masa tidak sah." }, 400);
      await d.set(K.santaAt, { at: iso, updatedAt: Date.now() });
      return json({ ok: true, at: iso });
    }
    if (body.action === "santa-reset-time") {
      if (body.confirm !== "UBAH") return json({ error: "Pengesahan tidak betul. Taip UBAH untuk mengesahkan." }, 400);
      await d.del(K.santaAt);
      return json({ ok: true });
    }

    // ---- family-only account (Emi, f01): NOT a gift/event participant. Narrow, previewed, confirmed, idempotent. Never touches participant PINs, the draw or the roster. ----
    if (body.action === "family-status") {
      const fam = await familyList();
      return json({ ok: true, giftParticipants: (await getActiveIds()).length, familyOnly: fam.length, familyAccounts: (await getActiveIds()).length + fam.length, provisioned: fam.map((f) => f.id), available: [{ id: "f01", name: "Emi" }] });
    }
    if (body.action === "family-provision") {
      if (!isFamilyId(body.id)) return json({ error: "Akaun keluarga tidak sah." }, 400);
      if (body.confirm !== "SAHKAN") return json({ error: "Pengesahan diperlukan: taip SAHKAN.", preview: { id: body.id, name: "Emi", effect: "Cipta akaun ahli keluarga sahaja (bukan peserta pertukaran hadiah). Satu kod unik dijana dan dipaparkan sekali." } }, 400);
      const r = await provisionFamily(body.id, { rotate: body.rotate === true });
      if (r.error) return json({ error: r.error }, r.code || 400);
      return json(r, 200, { "Cache-Control": "no-store" });
    }

    // ---- avatar photos: public display needs the owner's opt-in AND this approval (use it for guardian-approved cases) ----
    if (body.action === "avatar-approve" || body.action === "avatar-remove") {
      if (typeof body.pid !== "string" || !((await whoIs(body.pid)) || (await whoFamily(body.pid)))) return json({ error: "Peserta tidak sah." }, 400);
      const prof = (await d.get(GK.profile(body.pid))) || {};
      // Withdrawing or removing a photo BLOCKS it (blk): retries and re-uploads are never auto-approved again until an admin approves explicitly.
      if (body.action === "avatar-remove") { await d.del(GK.avatar(body.pid)); await d.set(GK.profile(body.pid), { ...prof, photo: 0, share: false, tv: false, approved: false, blk: true, av: (prof.av || 0) + 1, at: Date.now() }); }
      else if (body.on === true) await d.set(GK.profile(body.pid), { ...prof, approved: true, blk: false, av: (prof.av || 0) + 1, at: Date.now() });
      else await d.set(GK.profile(body.pid), { ...prof, approved: false, blk: true, tv: false, av: (prof.av || 0) + 1, at: Date.now() });
      return json({ ok: true });
    }
    // One-time review for photos uploaded before auto-approval: a photo is a candidate only if it exists, is not approved, is not blocked and
    // the owner opted in to sharing. The admin sees the list first and must confirm; nothing blocked or private is touched.
    if (body.action === "avatar-approve-pending") {
      if (body.confirm !== "SAHKAN") return json({ error: "Pengesahan diperlukan: taip SAHKAN." }, 400);
      const ids = [...(await getActiveIds()), ...Object.keys(FAMILY)];
      const want = Array.isArray(body.pids) ? new Set(body.pids.filter((x) => typeof x === "string")) : null;
      let n = 0;
      for (const id of ids) {
        if (want && !want.has(id)) continue;
        const pr = await d.get(GK.profile(id));
        if (isPendingAvatar(pr)) { await d.set(GK.profile(id), { ...pr, approved: true, av: (pr.av || 0) + 1, at: Date.now() }); n++; }
      }
      return json({ ok: true, approved: n });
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

    // Old nickname scores are only ever moved to a participant by an administrator, after an explicit confirmation.
    if (body.action === "lb-assign") {
      if (!GAMES[body.game] || typeof body.key !== "string" || !body.key || body.confirm !== "SAHKAN") return json({ error: "Pengesahan tidak betul. Taip SAHKAN untuk mengesahkan." }, 400);
      const who = await whoIs(body.pid);
      if (!who) return json({ error: "Peserta tidak sah." }, 400);
      const board = GK.board(body.game);
      const old = await d.hget(board, body.key);
      if (!old || old.pid) return json({ error: "Skor lama tidak ditemui." }, 404);
      const cur = await d.hget(board, "id:" + who.id);
      if (!cur || old.score > cur.score) await d.hset(board, { ["id:" + who.id]: { pid: who.id, nick: who.name, score: old.score, mode: old.mode || null, at: old.at } });
      await d.hdel(board, body.key);
      return json({ ok: true });
    }
    if (body.action === "dice-delete") {
      if (typeof body.id !== "string" || !body.id) return json({ error: "Data tidak sah." }, 400);
      await d.hdel(GK.diceMatches, body.id);
      return json({ ok: true });
    }
    if (body.action === "dice-clear") {
      if (body.confirm !== "KOSONGKAN") return json({ error: "Pengesahan tidak betul." }, 400);
      const g = body.game === undefined ? "dice" : body.game; // a game's results only: other games are untouched
      if (!["dice", "gifts", "number", "quiz", "emoji", "birthday"].includes(g)) return json({ error: "Data tidak sah." }, 400);
      const ids = Object.values((await d.hgetall(GK.diceMatches)) || {}).filter((m) => (m.game || "dice") === g).map((m) => m.id);
      if (ids.length) await d.hdel(GK.diceMatches, ...ids);
      return json({ ok: true, removed: ids.length });
    }

    return json({ error: "Tindakan tidak dikenali." }, 400);
  } catch (e) {
    return fail(e);
  }
}
