"use client";
import { useState } from "react";
import { t } from "../../lib/i18n";
import { useLang } from "../LangProvider";
import { MAX_CONTRIB, MIN_CONTRIB } from "../../lib/rooms/consts";

const blank = () => ({ q: "", opts: ["", "", "", ""], ans: 0, cat: "", diff: "" });
// Family Quiz lobby: EVERY player (host included) writes at least one original question. Players only ever see HOW MANY questions
// each person has sent; the text and answers of other players stay on the server until a question is played to someone else.
export default function CustomQuestions({ room, act, busy }) {
  useLang(); // re-render (without remounting) when the language changes
  const mine = room.myQs || [], live = room.players.filter((p) => !p.left), counts = room.contrib || {};
  const [draft, setDraft] = useState(blank());
  const [edit, setEdit] = useState(-1);
  const [note, setNote] = useState("");
  const counting = !!room.startAt;
  const ok = draft.q.trim().length >= 3 && draft.opts.every((o) => o.trim()) && new Set(draft.opts.map((o) => o.trim().toLowerCase())).size === 4;
  const done = live.filter((p) => (counts[p.id] || 0) >= MIN_CONTRIB).length;
  const save = async (next) => { const r = await act({ action: "custom", list: next }); setNote(r && r.ok ? t("✔ Disimpan") : ""); return r; };
  const submit = async () => {
    if (!ok) return;
    const item = { q: draft.q.trim(), opts: draft.opts.map((o) => o.trim()), ans: draft.ans, cat: draft.cat.trim(), diff: draft.diff };
    const next = edit >= 0 ? mine.map((x, i) => (i === edit ? item : x)) : [...mine, item];
    const r = await save(next); if (r && r.ok) { setDraft(blank()); setEdit(-1); }
  };
  const full = edit < 0 && mine.length >= MAX_CONTRIB;
  return (
    <section className="card" data-testid="custom-editor">
      <h2>{t("Soalan keluarga")}</h2>
      <p className="small" style={{ marginTop: 0 }} data-testid="custom-info">{t("Semua pemain, termasuk hos, mesti menghantar sekurang-kurangnya {n} soalan asal dengan empat pilihan dan satu jawapan betul. Anda tidak akan menerima soalan anda sendiri. Jangan tulis rahsia keluarga.", { n: MIN_CONTRIB })}</p>
      <p className={"badge " + (done === live.length ? "yes" : "no")} data-testid="contrib-summary">{t("{a} daripada {n} pemain sudah menghantar soalan", { a: done, n: live.length })}</p>
      <ul className="plist" aria-label={t("Status soalan")}>
        {live.map((p) => <li key={p.id} data-testid={"contrib-" + p.id}><span>{p.name}{p.id === room.you.id ? " " + t("(anda)") : ""}</span><span className={"badge " + ((counts[p.id] || 0) >= MIN_CONTRIB ? "yes" : "no")}>{(counts[p.id] || 0) >= MIN_CONTRIB ? "✔ " + t("{n} soalan", { n: counts[p.id] }) : t("Belum hantar")}</span></li>)}
      </ul>
      {room.maxQuestions !== undefined && room.cfg.questions > room.maxQuestions && (
        <p className="msg err" role="status" data-testid="mix-warning">{room.maxQuestions > 0 ? t("Soalan keluarga belum mencukupi untuk {n} soalan. Maksimum sekarang: {m}. Tambah soalan atau kurangkan bilangan soalan.", { n: room.cfg.questions, m: room.maxQuestions }) : t("Soalan keluarga belum mencukupi. Setiap pemain perlu menerima soalan daripada pemain lain: tambah lebih banyak soalan.")}</p>
      )}
      {!counting && (
        <>
          <h3>{edit >= 0 ? t("Ubah soalan anda") : t("Soalan anda ({a}/{m})", { a: mine.length, m: MAX_CONTRIB })}</h3>
          <label htmlFor="cq-q">{t("Soalan")}</label>
          <input id="cq-q" className="field" maxLength={140} value={draft.q} onChange={(e) => setDraft({ ...draft, q: e.target.value })} data-testid="cq-q" />
          {draft.opts.map((o, i) => (
            <div key={i} className="cqopt">
              <input type="radio" name="cq-ans" id={"cq-r" + i} checked={draft.ans === i} onChange={() => setDraft({ ...draft, ans: i })} aria-label={t("Jawapan betul {n}", { n: "ABCD"[i] })} data-testid={"cq-r" + i} />
              <input id={"cq-o" + i} className="field" maxLength={60} placeholder={t("Pilihan {n}", { n: "ABCD"[i] })} value={o} onChange={(e) => { const opts = [...draft.opts]; opts[i] = e.target.value; setDraft({ ...draft, opts }); }} data-testid={"cq-o" + i} />
            </div>
          ))}
          <div className="cqopt">
            <select className="field" aria-label={t("Kesukaran (pilihan)")} value={draft.diff} onChange={(e) => setDraft({ ...draft, diff: e.target.value })} data-testid="cq-diff">
              <option value="">{t("Kesukaran (pilihan)")}</option><option value="e">{t("Mudah")}</option><option value="m">{t("Sederhana")}</option><option value="h">{t("Sukar")}</option>
            </select>
            <input className="field" maxLength={20} placeholder={t("Kategori (pilihan)")} value={draft.cat} onChange={(e) => setDraft({ ...draft, cat: e.target.value })} data-testid="cq-cat" />
          </div>
          <div className="toolbar">
            <button type="button" className="btn green" disabled={busy || !ok || full} onClick={submit} data-testid="cq-add">{edit >= 0 ? t("✔ Simpan perubahan") : t("➕ Tambah soalan")}</button>
            {edit >= 0 && <button type="button" className="btn ghost" onClick={() => { setEdit(-1); setDraft(blank()); }}>{t("Batal")}</button>}
          </div>
          {full && <p className="small">{t("Had {m} soalan seorang dicapai.", { m: MAX_CONTRIB })}</p>}
        </>
      )}
      {note && <p className="small" role="status" data-testid="cq-note">{note}</p>}
      {mine.length > 0 && (
        <ol className="plist" data-testid="cq-list">
          {mine.map((x, i) => (
            <li key={i}><span>{x.q}</span>
              <span className="lobrow">
                <button type="button" className="btn small ghost" disabled={busy || counting} onClick={() => { setEdit(i); setDraft({ q: x.q, opts: [...x.opts], ans: x.ans, cat: x.cat || "", diff: x.diff || "" }); }} aria-label={t("Ubah soalan {n}", { n: i + 1 })} data-testid={"cq-edit-" + i}>✏️</button>
                <button type="button" className="btn small ghost" disabled={busy || counting} onClick={() => save(mine.filter((_, j) => j !== i))} aria-label={t("Padam soalan {n}", { n: i + 1 })} data-testid={"cq-del-" + i}>🗑</button>
              </span></li>
          ))}
        </ol>
      )}
    </section>
  );
}
