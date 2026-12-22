"use client";
import { useCallback, useEffect, useState } from "react";
import PageHeader from "../../components/PageHeader";
import ParticipantSelect from "../../components/ParticipantSelect";
import { fetchBoard, getDeviceBoard, getDeviceBest } from "../../lib/clientScores";
import { GAMES } from "../../lib/scores";
import { FORMATS } from "../../lib/rooms/dice";
import { SOURCES } from "../../lib/rooms/quiz";
import { LEVELS } from "../../lib/rooms/emoji";
import { getLang, t } from "../../lib/i18n";
import { useLang } from "../../components/LangProvider";

const MEDAL = ["🥇", "🥈", "🥉"];
const ICON = { catcher: "🎅", memory: "🃏", dice: "🎲", gifts: "🎁", number: "🔢", quiz: "🧠", emoji: "😀" };
const TITLE = { ...Object.fromEntries(Object.entries(GAMES).map(([k, v]) => [k, v.label])), dice: "Santa Dice Race", gifts: "Mystery Gift Battle", number: "Guess the Secret Number", quiz: "ABUMAR Family Quiz", emoji: "Emoji Challenge" };
const ORDER = ["catcher", "memory", "dice", "gifts", "number", "quiz", "emoji"];
const MULTI = ["dice", "gifts", "number", "quiz", "emoji"]; // multiplayer games: ranked by wins / Top 3, never by summed raw scores
const medal = (r) => (r >= 1 && r <= 3 ? MEDAL[r - 1] : String(r));
const when = (ms) => new Intl.DateTimeFormat(getLang() === "en" ? "en-GB" : "ms-MY", { timeZone: "Asia/Kuala_Lumpur", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(new Date(ms));

// Unified family leaderboard: single-player best scores and multiplayer (Dice Race) rankings in one place.
export default function Leaderboard() {
  useLang(); // re-render (without remounting) when the language changes
  const [filter, setFilter] = useState("all"); // all | catcher | memory | dice
  const [pid, setPid] = useState("");
  const [data, setData] = useState({}); // game -> response
  const [loading, setLoading] = useState(true);

  const load = useCallback(async (who) => {
    setLoading(true);
    const all = [...ORDER, "champion"];
    const res = await Promise.all(all.map((g) => fetchBoard(g, who)));
    setData(Object.fromEntries(all.map((g, i) => [g, res[i]])));
    setLoading(false);
  }, []);
  useEffect(() => { load(pid); }, [pid, load]);

  const shown = filter === "all" ? ORDER : filter === "champion" ? [] : [filter];
  const offline = ORDER.some((g) => data[g] && !data[g].shared);

  return (
    <>
      <PageHeader title="Leaderboard" subtitle="Skor keluarga. Siapa juara?" />
      <main className="wrap">
        <div className="lbfilter">
          <label htmlFor="lbfilter">{t("Permainan")}</label>
          <select id="lbfilter" className="field" value={filter} onChange={(e) => setFilter(e.target.value)} data-testid="filter-select">
            <option value="all">{t("Semua Permainan")}</option>
            <option value="champion">🏅 {t("Juara Keluarga ABUMAR")}</option>
            {ORDER.map((k) => <option key={k} value={k}>{ICON[k]} {TITLE[k]}</option>)}
          </select>
        </div>

        <details className="card rankrules" data-testid="rank-rules">
          <summary>{t("Cara Kedudukan Dikira")}</summary>
          <ul className="small">
            <li>{t("Kedudukan: kemenangan dahulu, kemudian Top 3 (termasuk kemenangan). Markah mentah tidak dicampur kerana tetapan setiap bilik berbeza.")}</li>
            <li>{t("Kedudukan keseluruhan semua permainan berbilang pemain, ikut bilangan pingat: emas (menang), kemudian perak, kemudian gangsa. Jika sama: lebih sedikit permainan dimainkan. Markah mentah antara permainan tidak dicampur. Pemain yang sama dalam semua perkara berkongsi kedudukan.")}</li>
            <li>{t("Pingat: 🥇 menang, 🥈 tempat kedua, 🥉 tempat ketiga. Kedudukan ikut menang dahulu.")}</li>
            <li>{t("Papan markah ini santai dan tidak kalis tipu: tiada kod rahsia diperlukan, jadi sesiapa boleh memilih mana-mana nama. Ia tidak berkaitan dengan keputusan Secret Santa anda.")}</li>
          </ul>
        </details>

        <section className="card">
          <ParticipantSelect id="pidq" label="Saya ialah (pilihan)" value={pid} onChange={setPid} />
          <div className="mybest" data-testid="mybest">
            {ORDER.filter((g) => !MULTI.includes(g)).map((g) => <div key={g}>{TITLE[g]}: {t("skor terbaik pada peranti ini")} <strong>{getDeviceBest(g)}</strong>{data[g] && data[g].me ? <> · {t("papan markah")}: <strong>{data[g].me.score}</strong> (#{data[g].me.rank})</> : null}</div>)}
            {pid && MULTI.map((g) => { const e = data[g] && data[g].top && data[g].top.find((x) => x.pid === pid); return e ? <div key={g}>{TITLE[g]}: {t("{w} kemenangan · {g} permainan", { w: e.wins, g: e.games })} (#{e.rank})</div> : null; })}
          </div>
        </section>

        {offline && (
          <div className="msg info" role="status" data-testid="device-only">
            {t("Papan markah dikongsi tidak tersedia sekarang. Senarai di bawah hanya skor pada peranti ini dan tidak dikongsi dengan keluarga.")}
          </div>
        )}
        <div className="lbhead" style={{ justifyContent: "flex-end" }}>
          <button type="button" className="btn small ghost" onClick={() => load(pid)}>{t("↻ Segarkan")}</button>
        </div>
        {loading && <p className="center" aria-busy="true">{t("Memuatkan…")}</p>}

        {(filter === "all" || filter === "champion") && data.champion && <Champion d={data.champion} pid={pid} loading={loading} />}

        {shown.map((g) => {
          const d = data[g];
          if (!d) return null;
          if (MULTI.includes(g)) return <MultiSection key={g} game={g} d={d} pid={pid} />;
          const rows = d.shared ? d.top : getDeviceBoard(g);
          return (
            <section className="card" key={g} data-testid={"section-" + g}>
              <h2>{ICON[g]} {TITLE[g]}</h2>
              {!loading && rows.length === 0 && <p className="center" data-testid={"empty-" + g}>{d.legacy && d.legacy.length > 0 ? t("Belum ada skor berdaftar") : t("Belum ada skor. Jadilah yang pertama!")}</p>}
              <ol className="lb" data-testid={"board-" + g}>
                {rows.map((r) => (
                  <li key={r.rank + (r.pid || r.nick)} className={"lbrow" + (r.rank <= 3 ? " top" + r.rank : "") + (pid && r.pid === pid ? " me" : "")}>
                    <span className="rk" aria-label={t("Tempat {n}", { n: r.rank })}>{medal(r.rank)}</span>
                    <span className="nm">{r.nick}{r.mode ? <em> · {t(r.mode === "mudah" ? "Mudah" : "Biasa")}</em> : null}</span>
                    <b className="sc">{r.score}</b>
                  </li>
                ))}
              </ol>
              {d.legacy && d.legacy.length > 0 && (
                <details data-testid={"legacy-" + g}>
                  <summary>{t("Skor lama tanpa nama peserta ({n})", { n: d.legacy.length })}</summary>
                  <p className="small">{t("Skor lama ini dihantar sebelum senarai nama digunakan. Ia disimpan berasingan dan tidak dikira dalam kedudukan sehingga pentadbir mengesahkan pemiliknya.")}</p>
                  <ol className="lb">{d.legacy.map((r, i) => <li key={i} className="lbrow"><span className="rk">·</span><span className="nm">{r.nick}</span><b className="sc">{r.score}</b></li>)}</ol>
                </details>
              )}
            </section>
          );
        })}
      </main>
    </>
  );
}

// Each game's own settings line: rooms are never compared across different settings.
function settingsText(game, m) {
  if (game === "dice") return `${t(FORMATS[m.format] || m.format)} · ${t("Sasaran {n} mata", { n: m.target })}`;
  const st = m.settings || {};
  if (game === "gifts") return t("{n} pusingan", { n: st.rounds });
  if (game === "quiz") return `${t("{n} soalan", { n: st.rounds })} · ${t(SOURCES[st.source] || st.source)}`;
  if (game === "emoji") return `${t("{n} pusingan", { n: st.rounds })} · ${t(LEVELS[st.difficulty] || st.difficulty)}`;
  return t("Julat {a}–{b} · Menang {w} pusingan", { a: st.min, b: st.max, w: st.wins });
}

function MultiSection({ game, d, pid }) {
  const top = d.top || [], recent = d.recent || [];
  return (
    <section className="card" data-testid={"section-" + game}>
      <h2>{ICON[game]} {TITLE[game]}</h2>
      <p className="small" style={{ marginTop: 0 }}>{t("Jumlah permainan selesai: {n}", { n: d.total || 0 })}</p>
      {!d.shared && <p className="center">{t("Papan markah dikongsi tidak tersedia sekarang.")}</p>}
      {d.shared && top.length === 0 && <p className="center">{t("Belum ada permainan selesai.")}</p>}
      <ol className="lb" data-testid={"board-" + game}>
        {top.map((r) => (
          <li key={r.pid} className={"lbrow" + (r.rank <= 3 ? " top" + r.rank : "") + (pid && r.pid === pid ? " me" : "")} data-pid={r.pid}>
            <span className="rk" aria-label={t("Tempat {n}", { n: r.rank })}>{medal(r.rank)}</span>
            <span className="nm">{r.name}<em className="dstat"> · {t("Main {n}", { n: r.games })}</em></span>
            <b className="sc" title={t("Pingat dan permainan")}>🥇<span data-k="wins">{r.wins}</span> 🥈<span data-k="silver">{r.silver || 0}</span> 🥉<span data-k="bronze">{r.bronze || 0}</span><span hidden data-k="top3">{r.top3}</span></b>
          </li>
        ))}
      </ol>
      {recent.length > 0 && (
        <>
          <h3>{t("Padanan terkini")}</h3>
          <ul className="recent" data-testid={"recent-" + game}>
            {recent.map((m) => (
              <li key={m.id} data-match={m.id}>
                <div className="rmh"><b>{m.code}</b> · {when(m.at)} · {settingsText(game, m)} · {t("{n} pemain", { n: m.n })}</div>
                <div className="rmr">
                  {m.results.filter((r) => r.rank && (game === "dice" || r.rank <= 3)).map((r) => <span key={r.pid}>{medal(r.rank)} {r.name} <small>({r.score}{game === "number" ? " " + t("menang") : game === "quiz" || game === "emoji" ? " " + t("betul") : ""})</small></span>)}
                  {!m.results.some((r) => r.rank) && <span>{t("Tiada pemain sampai sasaran.")}</span>}
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

function Champion({ d, pid, loading }) {
  const top = d.top || [];
  return (
    <section className="card" data-testid="section-champion">
      <h2>🏅 {t("Juara Keluarga ABUMAR")}</h2>
      {!d.shared && <p className="center">{t("Papan markah dikongsi tidak tersedia sekarang.")}</p>}
      {d.shared && !loading && top.length === 0 && <p className="center">{t("Belum ada permainan selesai.")}</p>}
      <ol className="lb" data-testid="board-champion">
        {top.map((r) => (
          <li key={r.pid} className={"lbrow" + (r.rank <= 3 ? " top" + r.rank : "") + (pid && r.pid === pid ? " me" : "")} data-pid={r.pid}>
            <span className="rk" aria-label={t("Tempat {n}", { n: r.rank })}>{medal(r.rank)}</span>
            <span className="nm">{r.name}<em className="dstat"> · {t("Main {n}", { n: r.games })}</em></span>
            <b className="sc">🥇{r.gold} 🥈{r.silver} 🥉{r.bronze}</b>
          </li>
        ))}
      </ol>
    </section>
  );
}
