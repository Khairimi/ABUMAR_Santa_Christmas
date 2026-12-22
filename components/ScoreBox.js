"use client";
import { useEffect, useState } from "react";
import { saveDevice, submitScore, getDeviceBest, currentRun } from "../lib/clientScores";
import { t } from "../lib/i18n";
import ParticipantSelect, { useRoster } from "./ParticipantSelect";
import { useLang } from "./LangProvider";

// Shown on a game-over / completion screen. The player picks their name from the family list (no typing, no PIN).
export default function ScoreBox({ game, score, ms, mode }) {
  useLang(); // re-render (without remounting) when the language changes
  const [pid, setPid] = useState("");
  const [state, setState] = useState({ busy: false, msg: "", kind: "" });
  const [best, setBest] = useState(0);
  const { list } = useRoster();

  useEffect(() => { saveDevice(game, "", "", score); setBest(getDeviceBest(game)); }, [game, score]);

  async function send() {
    if (!pid) return setState({ busy: false, kind: "err", msg: "Pilih nama anda daripada senarai." });
    const name = (list || []).find((p) => p.id === pid)?.name || "";
    setState({ busy: true, msg: "", kind: "" });
    saveDevice(game, pid, name, score);
    const r = await submitScore({ game, pid, score, ms, mode, run: await currentRun(game) });
    if (r.ok) {
      setBest(getDeviceBest(game));
      setState({ busy: false, kind: "ok", msg: `${r.improved ? t("Skor dihantar!") : t("Skor terbaik anda masih {best}.", { best: r.best })} ${t("Kedudukan anda: #{rank} daripada {total}.", { rank: r.rank, total: r.total })}` });
    } else if (!r.shared) {
      setState({ busy: false, kind: "info", msg: `${t(r.error)} ${t("Skor anda disimpan pada peranti ini sahaja dan TIDAK dikongsi dengan keluarga.")}` });
    } else {
      setState({ busy: false, kind: "err", msg: t(r.error) });
    }
  }

  return (
    <div className="scorebox">
      <ParticipantSelect id={"pid-" + game} label="Nama anda" value={pid} onChange={setPid} />
      <button type="button" className="btn green block" onClick={send} disabled={state.busy}>
        {state.busy ? t("Sila tunggu…") : t("Hantar ke Papan Markah")}
      </button>
      {state.msg && <div className={"msg " + state.kind} role="status">{state.msg}</div>}
      <p className="small">{t("Skor terbaik pada peranti ini:")} <strong>{best}</strong></p>
    </div>
  );
}
