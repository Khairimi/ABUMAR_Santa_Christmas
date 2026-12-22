"use client";
import { useEffect, useState } from "react";
import { t } from "../../lib/i18n";
import { useLang } from "../LangProvider";
import { MAX_CUSTOM } from "../../lib/rooms/quiz";

const blank = () => ({ q: "", opts: ["", "", "", ""], ans: 0 });
// Lobby editor for the host's own family questions (Family Quiz). Players only see how many there are; answers stay with the host and server.
export default function CustomQuestions({ room, act, busy }) {
  useLang(); // re-render (without remounting) when the language changes
  const host = room.you.isHost;
  const [list, setList] = useState(room.custom || []);
  const [draft, setDraft] = useState(blank());
  const [note, setNote] = useState("");
  useEffect(() => { if (host && room.custom) setList(room.custom); }, [room.custom]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!host) return <section className="card" data-testid="custom-info"><h2>{t("Soalan keluarga")}</h2><p className="small" style={{ margin: 0 }}>{t("{n} soalan ditulis oleh hos", { n: room.customCount || 0 })}</p></section>;
  const ok = draft.q.trim().length >= 3 && draft.opts.every((o) => o.trim()) && new Set(draft.opts.map((o) => o.trim().toLowerCase())).size === 4;
  const save = async (next) => { const r = await act({ action: "custom", list: next }); if (r && r.ok) { setList(next); setNote(t("✔ Disimpan")); } else setNote(""); return r; };
  const add = async () => { if (!ok || list.length >= MAX_CUSTOM) return; const r = await save([...list, { q: draft.q.trim(), opts: draft.opts.map((o) => o.trim()), ans: draft.ans }]); if (r && r.ok) setDraft(blank()); };
  return (
    <section className="card" data-testid="custom-editor">
      <h2>{t("Soalan keluarga (pilihan)")}</h2>
      <p className="small" style={{ marginTop: 0 }}>{t("Tulis soalan anda sendiri dengan empat pilihan dan satu jawapan betul. Hos yang menulis soalan tahu jawapannya. Pilih sumber soalan dalam Tetapan.")}</p>
      <label htmlFor="cq-q">{t("Soalan")}</label>
      <input id="cq-q" className="field" maxLength={140} value={draft.q} onChange={(e) => setDraft({ ...draft, q: e.target.value })} data-testid="cq-q" />
      {draft.opts.map((o, i) => (
        <div key={i} className="cqopt">
          <input type="radio" name="cq-ans" id={"cq-r" + i} checked={draft.ans === i} onChange={() => setDraft({ ...draft, ans: i })} aria-label={t("Jawapan betul {n}", { n: "ABCD"[i] })} data-testid={"cq-r" + i} />
          <input id={"cq-o" + i} className="field" maxLength={60} placeholder={t("Pilihan {n}", { n: "ABCD"[i] })} value={o} onChange={(e) => { const opts = [...draft.opts]; opts[i] = e.target.value; setDraft({ ...draft, opts }); }} data-testid={"cq-o" + i} />
        </div>
      ))}
      <button type="button" className="btn green block" disabled={busy || !ok || list.length >= MAX_CUSTOM} onClick={add} data-testid="cq-add">{t("➕ Tambah soalan")}</button>
      {note && <p className="small" role="status">{note}</p>}
      {list.length > 0 && (
        <ol className="plist" data-testid="cq-list">
          {list.map((x, i) => <li key={i}><span>{x.q}</span><button type="button" className="btn small ghost" disabled={busy} onClick={() => save(list.filter((_, j) => j !== i))} aria-label={t("Padam soalan {n}", { n: i + 1 })}>🗑</button></li>)}
        </ol>
      )}
    </section>
  );
}
