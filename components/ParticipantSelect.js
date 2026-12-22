"use client";
import { useEffect, useState } from "react";
import { t } from "../lib/i18n";
import { getPid, setPid } from "../lib/who";
import { useLang } from "./LangProvider";

let cache = null; // the gift roster is public (ids and names only) and is fetched once per page load
let famCache = null; // provisioned family-only members (Emi): only the profile/login selectors ask for them, gift selectors never do
export function useRoster(family = false) {
  const [list, setList] = useState(cache);
  const [fam, setFam] = useState(famCache);
  const [err, setErr] = useState(false);
  useEffect(() => {
    let dead = false;
    if (!cache) fetch("/api/participants", { cache: "no-store" }).then((r) => r.json()).then((j) => { cache = j.participants || []; if (!dead) setList(cache); }).catch(() => !dead && setErr(true));
    if (family && !famCache) fetch("/api/family-members", { cache: "no-store" }).then((r) => r.json()).then((j) => { famCache = (j && j.members) || []; if (!dead) setFam(famCache); }).catch(() => { famCache = []; if (!dead) setFam([]); });
    return () => { dead = true; };
  }, [family]);
  return { list: list && family ? [...list, ...(fam || [])] : list, err };
}

// Dropdown of the active ABUMAR participants. value = participant id ("" = nothing chosen). Names are never translated.
export default function ParticipantSelect({ id, value, onChange, label, family = false }) {
  useLang(); // re-render (without remounting) when the language changes
  const { list, err } = useRoster(family);
  useEffect(() => { if (list && !value) { const saved = getPid(); if (saved && list.some((p) => p.id === saved)) onChange(saved); } }, [list]); // eslint-disable-line react-hooks/exhaustive-deps
  const valid = list && list.some((p) => p.id === value) ? value : "";
  return (
    <>
      {label && <label htmlFor={id}>{t(label)}</label>}
      <select id={id} className="field" value={valid} onChange={(e) => { setPid(e.target.value); onChange(e.target.value); }} disabled={!list} autoComplete="off" data-testid="pid-select">
        <option value="">{list ? t("— Pilih nama anda —") : t("Memuatkan…")}</option>
        {(list || []).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
      </select>
      {err && <div className="msg err" role="alert">{t("Senarai nama tidak dapat dimuatkan. Cuba muat semula halaman.")}</div>}
    </>
  );
}
