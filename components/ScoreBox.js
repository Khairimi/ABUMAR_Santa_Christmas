"use client";
import { useEffect, useState } from "react";
import { saveDevice, submitScore, getDeviceBest, currentRun, currentRunInfo } from "../lib/clientScores";
import { t } from "../lib/i18n";
import { useLang } from "./LangProvider";
import { useAuth, openLogin } from "../lib/auth-client";

// Shown on a game-over / completion screen. Ranked runs are saved for the SIGNED-IN participant (the server ignores any other id);
// practice runs stay on this device and are never written to the shared leaderboard, medals or XP.
export default function ScoreBox({ game, score, ms, mode }) {
  useLang(); // re-render (without remounting) when the language changes
  const auth = useAuth();
  const [info, setInfo] = useState(undefined); // undefined = loading, null = no run, { ranked }
  const [state, setState] = useState({ busy: false, msg: "", kind: "", done: false });
  const [best, setBest] = useState(0);

  useEffect(() => { saveDevice(game, "", "", score); setBest(getDeviceBest(game)); currentRunInfo(game).then(setInfo); }, [game, score]);
  const rankedRun = !!(info && info.ranked);

  async function send() {
    if (!auth.authed) return openLogin("Sesi log masuk tamat. Log masuk semula untuk menghantar skor ini.");
    setState({ busy: true, msg: "", kind: "", done: false });
    saveDevice(game, auth.pid, auth.name, score);
    const r = await submitScore({ game, pid: auth.pid, score, ms, mode, run: await currentRun(game) });
    if (r.ok && r.practice) { setState({ busy: false, kind: "info", msg: t("Larian ini ialah latihan, jadi skor tidak direkodkan."), done: true }); }
    else if (r.ok) {
      setBest(getDeviceBest(game));
      setState({ busy: false, kind: "ok", done: true, msg: `${r.improved ? t("Skor dihantar!") : t("Skor terbaik anda masih {best}.", { best: r.best })} ${t("Kedudukan anda: #{rank} daripada {total}.", { rank: r.rank, total: r.total })}` });
    } else if (r.needLogin) { setState({ busy: false, kind: "err", msg: t(r.error), done: false }); openLogin("Sesi log masuk tamat. Log masuk semula untuk menghantar skor ini."); }
    else if (!r.shared) setState({ busy: false, kind: "info", msg: `${t(r.error)} ${t("Skor anda disimpan pada peranti ini sahaja dan TIDAK dikongsi dengan keluarga.")}`, done: false });
    else setState({ busy: false, kind: "err", msg: t(r.error), done: false });
  }

  return (
    <div className="scorebox" data-testid="scorebox" data-ranked={rankedRun ? "1" : "0"}>
      {rankedRun ? (
        <>
          <p className="small" style={{ marginTop: 0 }} data-testid="score-for">{auth.authed ? t("Skor ini akan direkodkan untuk {name}.", { name: auth.name }) : t("Log masuk untuk menyimpan skor ini.")}</p>
          <button type="button" className="btn green block" onClick={send} disabled={state.busy || state.done} data-testid="score-send">
            {state.busy ? t("Sila tunggu…") : auth.authed ? t("Hantar ke Papan Markah") : t("Log masuk untuk hantar skor")}
          </button>
        </>
      ) : (
        <>
          <div className="msg info" data-testid="score-practice">{t("Mod latihan: skor ini tidak direkodkan di papan markah, pingat atau XP.")}</div>
          <button type="button" className="btn ghost block" onClick={() => openLogin("Log masuk untuk bermain bermarkah: skor, pingat dan XP direkodkan atas nama anda.")} data-testid="score-login">{t("Log masuk untuk bermain bermarkah")}</button>
        </>
      )}
      {state.msg && <div className={"msg " + state.kind} role="status">{state.msg}</div>}
      <p className="small">{t("Skor terbaik pada peranti ini:")} <strong>{best}</strong></p>
    </div>
  );
}
