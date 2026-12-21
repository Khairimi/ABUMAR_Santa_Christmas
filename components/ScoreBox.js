"use client";
import { useEffect, useState } from "react";
import { getNick, setNick, saveDevice, submitScore, getDeviceBest } from "../lib/clientScores";
import { cleanNick } from "../lib/scores";

// Shown on a game-over / completion screen. A nickname is optional and is NOT linked to Secret Santa names.
export default function ScoreBox({ game, score, ms, mode }) {
  const [nick, setN] = useState("");
  const [state, setState] = useState({ busy: false, msg: "", kind: "" });
  const [best, setBest] = useState(0);

  useEffect(() => { setN(getNick()); saveDevice(game, "", score); setBest(getDeviceBest(game)); }, [game, score]);

  async function send() {
    const n = cleanNick(nick);
    if (n.length < 2) return setState({ busy: false, kind: "err", msg: "Taip nama panggilan 2 hingga 16 huruf atau nombor." });
    setState({ busy: true, msg: "", kind: "" });
    setNick(n);
    saveDevice(game, n, score);
    const r = await submitScore({ game, nick: n, score, ms, mode });
    if (r.ok) {
      setBest(getDeviceBest(game));
      setState({ busy: false, kind: "ok", msg: `${r.improved ? "Skor dihantar!" : "Skor terbaik anda masih " + r.best + "."} Kedudukan anda: #${r.rank} daripada ${r.total}.` });
    } else if (!r.shared) {
      setState({ busy: false, kind: "info", msg: `${r.error} Skor anda disimpan pada peranti ini sahaja dan TIDAK dikongsi dengan keluarga.` });
    } else {
      setState({ busy: false, kind: "err", msg: r.error });
    }
  }

  return (
    <div className="scorebox">
      <label htmlFor={"nick-" + game}>Nama panggilan (pilihan)</label>
      <input id={"nick-" + game} className="field" maxLength={16} value={nick} onChange={(e) => setN(e.target.value)} placeholder="Contoh: Adam" autoComplete="off" />
      <button type="button" className="btn green block" onClick={send} disabled={state.busy}>
        {state.busy ? "Sila tunggu…" : "Hantar ke Papan Markah"}
      </button>
      {state.msg && <div className={"msg " + state.kind} role="status">{state.msg}</div>}
      <p className="small">Skor terbaik pada peranti ini: <strong>{best}</strong></p>
    </div>
  );
}
