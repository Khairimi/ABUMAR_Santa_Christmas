"use client";
import { useMemo, useState } from "react";
import { t } from "../lib/i18n";

const post = (body) => fetch("/api/admin/birthdays", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), cache: "no-store" }).then(async (r) => ({ ok: r.ok, j: await r.json().catch(() => ({})) }));
const FILTERS = [["all", "Semua"], ["unlinked", "Belum dipautkan"], ["mismatch", "Nama berbeza"], ["minor", "Bawah umur"], ["unverified", "Umur tidak disahkan"], ["guard", "Perlu kebenaran penjaga"]];

// Compact admin list of birthday subjects: search, filters, one expandable record at a time. Dates are NEVER shown back; the date box starts empty
// (type or pick the verified date to correct it). Linking and guardian consent each need the explicit "I verified" box and a clear status.
export default function AdminBirthdays({ bd, roster, reload, say }) {
  const [q, setQ] = useState(""), [f, setF] = useState("all"), [open, setOpen] = useState(null);
  const [pick, setPick] = useState({}), [fix, setFix] = useState({}), [ok, setOk] = useState(false);
  const accounts = [...(roster || []), { id: "f01", name: "Emi" }];
  const norm = (x) => String(x || "").toLowerCase();
  const items = bd.items;
  const needsGuard = (s) => !!s.pid && s.ageClass !== "adult" && !s.guardian;
  const shown = useMemo(() => items.filter((s) => {
    if (q && !norm(s.name).includes(norm(q)) && !norm(s.linkedName).includes(norm(q))) return false;
    if (f === "unlinked") return !s.pid;
    if (f === "mismatch") return s.nameMatch === false;
    if (f === "minor") return s.ageClass === "minor";
    if (f === "unverified") return s.ageClass === "unverified";
    if (f === "guard") return needsGuard(s);
    return true;
  }), [items, q, f]); // eslint-disable-line react-hooks/exhaustive-deps
  const count = (k) => items.filter((s) => k === "all" || (k === "unlinked" ? !s.pid : k === "mismatch" ? s.nameMatch === false : k === "minor" ? s.ageClass === "minor" : k === "unverified" ? s.ageClass === "unverified" : needsGuard(s))).length;
  const classText = (s) => s.ageClass === "adult" ? t("Dewasa: perkongsian cukup dengan persetujuan pemilik, tiada kelulusan admin") : s.ageClass === "minor" ? t("Bawah umur: perlu kebenaran penjaga") : t("Umur tidak disahkan: perlu kebenaran penjaga atau tambah tahun");
  const guardText = (s) => !s.pid ? t("Belum dipautkan") : s.ageClass === "adult" ? t("Tidak diperlukan") : s.guardian ? t("Kebenaran penjaga direkodkan") : t("Belum ada kebenaran penjaga");
  const fx = (id) => fix[id] || {};
  const save = async (s) => {
    const f2 = fx(s.id); let month, day, year = null;
    if (f2.noyear) { month = Number(f2.m); day = Number(f2.dd); }
    else { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(f2.date || ""); if (!m) return say({ ok: false, j: { error: "Pilih tarikh penuh yang sah." } }); year = Number(m[1]); month = Number(m[2]); day = Number(m[3]); }
    const r = await post({ action: "correct", id: s.id, month, day, year, confirm: "SAHKAN" }); say(r, t("Tarikh dibetulkan.")); if (r.ok) setFix({ ...fix, [s.id]: {} }); reload();
  };
  return (
    <div data-testid="bd-manager">
      <h3>{t("Pengurusan tarikh lahir")} <span className="small">({items.length})</span></h3>
      <input className="field" type="search" placeholder={t("Cari nama…")} aria-label={t("Cari nama")} value={q} onChange={(e) => setQ(e.target.value)} data-testid="bd-search" />
      <div className="filters" role="group" aria-label={t("Tapis")} style={{ display: "flex", flexWrap: "wrap", gap: 6, margin: "8px 0" }}>
        {FILTERS.map(([k, l]) => <button key={k} type="button" className={"fchip" + (f === k ? " on" : "")} aria-pressed={f === k} data-testid={"bd-f-" + k} onClick={() => setF(k)}>{t(l)} ({count(k)})</button>)}
      </div>
      <label className="chk"><input type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} data-testid="bdlink-confirm" /> {t("Saya telah mengesahkan identiti sebelum memautkan atau membetulkan.")}</label>
      <p className="small" data-testid="bd-shown">{t("Dipaparkan {a} daripada {b}", { a: shown.length, b: items.length })}</p>
      <ul className="avlist bdlist">{shown.map((s) => {
        const isOpen = open === s.id;
        return (
          <li key={s.id} data-testid={"bdrow-" + s.id}>
            <button type="button" className="bdhead" aria-expanded={isOpen} data-testid={"bd-toggle-" + s.id} onClick={() => setOpen(isOpen ? null : s.id)}>
              <b>{s.name}</b>
              <span className="small">{s.pid ? "→ " + (s.linkedName || s.pid) : t("Belum dipautkan")}</span>
              <span className="bdbadges">
                {s.nameMatch === false && <span className="badge no" data-testid={"bd-mismatch-" + s.id}>{t("Nama berbeza")}</span>}
                <span className={"badge " + (s.ageClass === "adult" ? "yes" : "no")}>{s.ageClass === "adult" ? t("Dewasa") : s.ageClass === "minor" ? t("Bawah umur") : t("Tiada tahun")}</span>
                {s.pid && s.ageClass !== "adult" && <span className={"badge " + (s.guardian ? "yes" : "no")} data-testid={"bd-guardbadge-" + s.id}>{s.guardian ? t("Penjaga ✓") : t("Penjaga ✗")}</span>}
              </span>
            </button>
            {isOpen && (
              <div className="bdbody" data-testid={"bd-body-" + s.id}>
                <p className="small" data-testid={"bd-class-" + s.id}>{classText(s)}</p>
                <p className="small">{t("Status penjaga: {s}", { s: guardText(s) })}</p>
                <label className="small" htmlFor={"pk-" + s.id}>{t("Akaun")}</label>
                <div className="row">
                  <select id={"pk-" + s.id} className="field" value={pick[s.id] ?? (s.pid || "")} onChange={(e) => setPick({ ...pick, [s.id]: e.target.value })} data-testid={"bd-pick-" + s.id}>
                    <option value="">{t("— Tiada —")}</option>{accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                  </select>
                  <button type="button" className="btn small" disabled={!ok} data-testid={"bd-link-" + s.id} onClick={async () => { const r = await post({ action: "link", id: s.id, pid: (pick[s.id] ?? (s.pid || "")) || null, confirm: "SAHKAN" }); say(r, t("Pautan disimpan.")); reload(); }}>{t("Pautkan")}</button>
                </div>
                <p className="small" style={{ margin: "10px 0 4px" }}>{t("Betulkan tarikh (pentadbir sahaja; tarikh sedia ada tidak dipaparkan)")}</p>
                <div className="row">
                  {!fx(s.id).noyear
                    ? <input className="field" type="date" aria-label={t("Tarikh lahir")} value={fx(s.id).date || ""} onChange={(e) => setFix({ ...fix, [s.id]: { ...fx(s.id), date: e.target.value } })} data-testid={"bd-fix-date-" + s.id} />
                    : <>
                        <input className="field" inputMode="numeric" placeholder="MM" aria-label={t("Bulan")} value={fx(s.id).m || ""} onChange={(e) => setFix({ ...fix, [s.id]: { ...fx(s.id), m: e.target.value.replace(/\D/g, "").slice(0, 2) } })} data-testid={"bd-fix-month-" + s.id} />
                        <input className="field" inputMode="numeric" placeholder="DD" aria-label={t("Hari")} value={fx(s.id).dd || ""} onChange={(e) => setFix({ ...fix, [s.id]: { ...fx(s.id), dd: e.target.value.replace(/\D/g, "").slice(0, 2) } })} data-testid={"bd-fix-day-" + s.id} />
                      </>}
                </div>
                <label className="chk"><input type="checkbox" checked={!!fx(s.id).noyear} onChange={(e) => setFix({ ...fix, [s.id]: { ...fx(s.id), noyear: e.target.checked } })} data-testid={"bd-noyear-" + s.id} /> {t("Tanpa tahun (umur tidak disahkan)")}</label>
                <button type="button" className="btn small" disabled={!ok} data-testid={"bd-correct-" + s.id} onClick={() => save(s)}>{t("Simpan tarikh")}</button>
                {s.pid && s.ageClass !== "adult" && (
                  <div className="row" style={{ marginTop: 10 }}>
                    <button type="button" className="btn small ghost" disabled={!ok || s.guardian} data-testid={"bd-guard-on-" + s.id} onClick={async () => { const r = await post({ action: "guardian", pid: s.pid, on: true, confirm: "SAHKAN" }); say(r, t("Kebenaran penjaga direkodkan.")); reload(); }}>{t("Rekod kebenaran penjaga")}</button>
                    <button type="button" className="btn small ghost" disabled={!ok || !s.guardian} data-testid={"bd-guard-off-" + s.id} onClick={async () => { const r = await post({ action: "guardian", pid: s.pid, on: false, confirm: "SAHKAN" }); say(r, t("Kebenaran penjaga ditarik balik.")); reload(); }}>{t("Tarik balik kebenaran penjaga")}</button>
                  </div>
                )}
              </div>
            )}
          </li>
        );
      })}</ul>
      {shown.length === 0 && <p className="small" data-testid="bd-none">{t("Tiada rekod sepadan.")}</p>}
    </div>
  );
}
