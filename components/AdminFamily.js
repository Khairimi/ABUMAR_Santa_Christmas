"use client";
import { useCallback, useEffect, useState } from "react";
import { t } from "../lib/i18n";
import Dialog from "./Dialog";

const post = (path, body) => fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), cache: "no-store" }).then(async (r) => ({ ok: r.ok, j: await r.json().catch(() => ({})) }));

// Admin-only. (1) the single family-only account (Emi): previewed, confirmed, idempotent; the code is shown ONCE and only its hash is stored.
// (2) linking each birthday subject to an account by explicit choice (nothing is matched automatically; a name mismatch such as Ryan/Rayyan is flagged),
// correcting a verified date, and recording guardian consent. Dates are only ever typed in here, never displayed back.
export default function AdminFamily({ bd, reloadBd }) {
  const [roster, setRoster] = useState([]);
  useEffect(() => { fetch("/api/participants", { cache: "no-store" }).then((r) => r.json()).then((j) => setRoster(j.participants || [])).catch(() => {}); }, []);
  const [rot, setRot] = useState(false), [copied, setCopied] = useState(""), [st, setSt] = useState(null), [conf, setConf] = useState(""), [pin, setPin] = useState(""), [msg, setMsg] = useState(null);
  const [pick, setPick] = useState({}), [fix, setFix] = useState({}), [ok, setOk] = useState(false);
  const load = useCallback(async () => { const r = await post("/api/admin/action", { action: "family-status" }); if (r.ok) setSt(r.j); }, []);
  useEffect(() => { load(); }, [load]);
  const say = (r, good) => setMsg(r.ok ? { k: "info", x: good } : { k: "err", x: t(r.j.error || "Gagal.") });
  const accounts = [...(roster || []), { id: "f01", name: "Emi" }];
  return (
    <section className="card" data-testid="family-admin">
      <h2>{t("Akaun Ahli Keluarga dan pautan hari lahir")}</h2>
      <p className="small" data-testid="fam-counts">{st ? t("Akaun keluarga: {a} · Peserta hadiah/acara: {g}", { a: st.familyAccounts, g: st.giftParticipants }) : t("Memuatkan…")}</p>
      <p className="small">{t("Emi ialah ahli keluarga yang tidak menyertai acara 26 Dis. Akaun ini bukan peserta pertukaran hadiah dan tidak menyentuh undian, PIN peserta atau jadual.")}</p>
      {st && !st.provisioned.includes("f01") && <>
        <label htmlFor="fam-confirm">{t("Taip SAHKAN untuk mencipta akaun Emi (satu kod unik dijana dan dipaparkan sekali)")}</label>
        <input id="fam-confirm" className="field" value={conf} onChange={(e) => setConf(e.target.value)} data-testid="fam-confirm" autoComplete="off" />
        <button className="btn" disabled={conf !== "SAHKAN"} data-testid="fam-provision" onClick={async () => { const r = await post("/api/admin/action", { action: "family-provision", id: "f01", confirm: conf }); if (r.ok && r.j.pin) setPin(r.j.pin); setConf(""); say(r, t("Akaun Emi dicipta.")); load(); }}>{t("Cipta akaun Emi")}</button>
      </>}
      {st && st.provisioned.includes("f01") && <p data-testid="fam-done">✅ {t("Akaun Emi sudah wujud.")}</p>}
      {st && st.provisioned.includes("f01") && <button type="button" className="btn small ghost" data-testid="fam-rotate" onClick={() => setRot(true)}>{t("Jana semula kod Emi")}</button>}
      {rot && (
        <Dialog title={t("Jana semula kod Emi?")} onClose={() => setRot(false)} testid="fam-rotate-dlg">
          <p>{t("Kod lama Emi akan tidak sah. Kod baharu dipaparkan sekali sahaja. Tiada peserta lain terjejas.")}</p>
          <div className="row">
            <button type="button" className="btn ghost" data-autofocus data-testid="fam-rotate-cancel" onClick={() => setRot(false)}>{t("Batal")}</button>
            <button type="button" className="btn" data-testid="fam-rotate-ok" onClick={async () => { setRot(false); const r = await post("/api/admin/action", { action: "family-provision", id: "f01", confirm: "SAHKAN", rotate: true }); if (r.ok && r.j.pin) setPin(r.j.pin); say(r, t("Kod Emi dijana semula.")); load(); }}>{t("Ya, Jana Semula")}</button>
          </div>
        </Dialog>
      )}
      {pin && (
        <Dialog title={t("Kod baharu untuk Emi")} onClose={() => setPin("")} testid="fam-pin-dlg">
          <p>{t("Kod ini dipaparkan sekarang sahaja. Salin dan hantar secara peribadi.")}</p>
          <div className="pinshow" data-testid="fam-pin-code">{pin}</div>
          <div className="row">
            <button type="button" className="btn green" data-testid="fam-pin-copy" onClick={async () => { try { await navigator.clipboard.writeText(pin); setCopied("pin"); } catch { setCopied("fail"); } }}>{t("Salin Kod")}</button>
            <button type="button" className="btn" data-testid="fam-pin-copy-wa" onClick={async () => { try { await navigator.clipboard.writeText("✨ ABUMAR 2026\n\nHai Emi! Kod rahsia anda ialah: " + pin + "\nSimpan secara peribadi dan jangan kongsi."); setCopied("wa"); } catch { setCopied("fail"); } }}>{t("Salin Mesej WhatsApp")}</button>
          </div>
          {copied && <p className="small" role="status">{copied === "fail" ? t("Penyalinan tidak berjaya. Tahan teks dan salin sendiri.") : t("Disalin.")}</p>}
          <div className="row"><button type="button" className="btn ghost" data-autofocus data-testid="fam-pin-close" onClick={() => { setPin(""); setCopied(""); }}>{t("Tutup")}</button></div>
        </Dialog>
      )}
      <h3>{t("Pautan subjek hari lahir")}</h3>
      <label className="chk"><input type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} data-testid="bdlink-confirm" /> {t("Saya telah mengesahkan identiti sebelum memautkan atau membetulkan.")}</label>
      {!bd || !bd.items.length ? <p className="small">{t("Tiada data hari lahir diimport lagi.")}</p> : (
        <ul className="avlist">{bd.items.map((s) => (
          <li key={s.id} data-testid={"bdrow-" + s.id}>
            <div><b>{s.name}</b><br /><span className="small">{s.pid ? t("Dipautkan: {n}", { n: s.linkedName || s.pid }) : t("Belum dipautkan")}{s.nameMatch === false && <b className="tvwarn" data-testid={"bd-mismatch-" + s.id}> {t("Nama berbeza: semak")}</b>}</span></div>
            <div className="row">
              <select className="field" aria-label={t("Akaun")} value={pick[s.id] ?? (s.pid || "")} onChange={(e) => setPick({ ...pick, [s.id]: e.target.value })} data-testid={"bd-pick-" + s.id}>
                <option value="">{t("— Tiada —")}</option>{accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
              <button className="btn small" disabled={!ok} data-testid={"bd-link-" + s.id} onClick={async () => { const r = await post("/api/admin/birthdays", { action: "link", id: s.id, pid: (pick[s.id] ?? (s.pid || "")) || null, confirm: "SAHKAN" }); say(r, t("Pautan disimpan.")); reloadBd(); }}>{t("Pautkan")}</button>
            </div>
            <details><summary>{t("Betulkan tarikh (pentadbir sahaja)")}</summary>
              <div className="row">
                {["month", "day", "year"].map((k) => <input key={k} className="field" inputMode="numeric" placeholder={k === "month" ? "MM" : k === "day" ? "DD" : t("Tahun (pilihan)")} aria-label={k} value={(fix[s.id] || {})[k] || ""} onChange={(e) => setFix({ ...fix, [s.id]: { ...(fix[s.id] || {}), [k]: e.target.value.replace(/\D/g, "").slice(0, 4) } })} data-testid={`bd-fix-${k}-${s.id}`} />)}
                <button className="btn small" disabled={!ok} data-testid={"bd-correct-" + s.id} onClick={async () => { const f = fix[s.id] || {}; const r = await post("/api/admin/birthdays", { action: "correct", id: s.id, month: Number(f.month), day: Number(f.day), year: f.year ? Number(f.year) : null, confirm: "SAHKAN" }); say(r, t("Tarikh dibetulkan.")); if (r.ok) setFix({ ...fix, [s.id]: {} }); reloadBd(); }}>{t("Simpan tarikh")}</button>
              </div>
            </details>
            {s.pid && <div className="row">
              <button className="btn small ghost" disabled={!ok} data-testid={"bd-guard-on-" + s.id} onClick={async () => { const r = await post("/api/admin/birthdays", { action: "guardian", pid: s.pid, on: true, confirm: "SAHKAN" }); say(r, t("Kebenaran penjaga direkodkan.")); }}>{t("Rekod kebenaran penjaga")}</button>
              <button className="btn small ghost" disabled={!ok} data-testid={"bd-guard-off-" + s.id} onClick={async () => { const r = await post("/api/admin/birthdays", { action: "guardian", pid: s.pid, on: false, confirm: "SAHKAN" }); say(r, t("Kebenaran penjaga ditarik balik.")); }}>{t("Tarik balik kebenaran penjaga")}</button>
            </div>}
          </li>))}
        </ul>
      )}
      {msg && <div className={"msg " + (msg.k === "ok" || msg.k === "info" ? "info" : "err")} role="status" data-testid="fam-msg">{msg.x}</div>}
    </section>
  );
}
