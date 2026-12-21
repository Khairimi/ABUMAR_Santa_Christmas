"use client";
import { useCallback, useEffect, useState } from "react";
import PageHeader from "../../components/PageHeader";
import { fetchBoard, getNick, setNick, getDeviceBoard, getDeviceBest } from "../../lib/clientScores";
import { GAMES, cleanNick } from "../../lib/scores";

const MEDAL = ["🥇", "🥈", "🥉"];
const MODE = { mudah: "Mudah", biasa: "Biasa" };

export default function Leaderboard() {
  const [game, setGame] = useState("catcher");
  const [nick, setN] = useState("");
  const [data, setData] = useState(null); // { shared, top, me, total }
  const [loading, setLoading] = useState(true);
  const [pb, setPb] = useState({ catcher: 0, memory: 0 });

  useEffect(() => { setN(getNick()); setPb({ catcher: getDeviceBest("catcher"), memory: getDeviceBest("memory") }); }, []);

  const load = useCallback(async (g, n) => {
    setLoading(true);
    setData(await fetchBoard(g, cleanNick(n)));
    setLoading(false);
  }, []);
  useEffect(() => { load(game, getNick()); }, [game, load]);

  const rows = data && data.shared ? data.top : getDeviceBoard(game);
  const me = data && data.shared ? data.me : null;

  return (
    <>
      <PageHeader title="Leaderboard" subtitle="Skor keluarga. Siapa juara?" />
      <main className="wrap">
        <div className="tabs" role="tablist" aria-label="Pilih permainan">
          {Object.entries(GAMES).map(([k, v]) => (
            <button key={k} type="button" role="tab" aria-selected={game === k} className={"tab" + (game === k ? " on" : "")} onClick={() => setGame(k)}>
              {k === "catcher" ? "🎅" : "🃏"} {v.label}
            </button>
          ))}
        </div>

        <section className="card">
          <label htmlFor="nickq">Nama panggilan anda (pilihan)</label>
          <div className="pin-row">
            <input id="nickq" className="field" style={{ letterSpacing: 0, textAlign: "left", fontSize: "1.2rem" }} maxLength={16} value={nick} onChange={(e) => setN(e.target.value)} placeholder="Contoh: Adam" autoComplete="off" />
            <button type="button" className="btn ghost toggle-pin" onClick={() => { setNick(cleanNick(nick)); load(game, nick); }}>Semak</button>
          </div>
          <div className="mybest" data-testid="mybest">
            <div>Skor terbaik pada peranti ini: <strong>{pb[game]}</strong></div>
            {me && <div>Skor terbaik <strong>{me.nick}</strong> di papan markah: <strong>{me.score}</strong> (#{me.rank})</div>}
          </div>
        </section>

        {data && !data.shared && (
          <div className="msg info" role="status" data-testid="device-only">
            Papan markah dikongsi tidak tersedia sekarang. Senarai di bawah <strong>hanya skor pada peranti ini</strong> dan tidak dikongsi dengan keluarga.
          </div>
        )}

        <section className="card" aria-busy={loading}>
          <div className="lbhead">
            <h2>{GAMES[game].label}</h2>
            <button type="button" className="btn small ghost" onClick={() => load(game, nick)}>↻ Segarkan</button>
          </div>
          {loading && <p className="center">Memuatkan…</p>}
          {!loading && rows.length === 0 && <p className="center">Belum ada skor. Jadilah yang pertama!</p>}
          <ol className="lb" data-testid="board">
            {rows.map((r) => (
              <li key={r.rank + r.nick} className={"lbrow" + (r.rank <= 3 ? " top" + r.rank : "") + (nick && r.nick.toLowerCase() === cleanNick(nick).toLowerCase() ? " me" : "")}>
                <span className="rk" aria-label={`Tempat ${r.rank}`}>{r.rank <= 3 ? MEDAL[r.rank - 1] : r.rank}</span>
                <span className="nm">{r.nick}{r.mode ? <em> · {MODE[r.mode]}</em> : null}</span>
                <b className="sc">{r.score}</b>
              </li>
            ))}
          </ol>
        </section>

        <p className="small center">
          Papan markah ini santai dan <strong>tidak kalis tipu</strong>: sesiapa boleh menggunakan nama panggilan mana-mana. Ia tidak berkaitan dengan nama atau keputusan Secret Santa anda.
        </p>
      </main>
    </>
  );
}
