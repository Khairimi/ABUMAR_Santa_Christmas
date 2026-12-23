"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import PlayerAvatar from "../../components/PlayerAvatar";
import PageHeader from "../../components/PageHeader";
import { gameName, gameIcon } from "../../lib/gamemeta";
import ParticipantSelect from "../../components/ParticipantSelect";
import { fetchBoard, getDeviceBoard, getDeviceBest } from "../../lib/clientScores";
import { GAMES } from "../../lib/scores";
import { FORMATS } from "../../lib/rooms/dice";
import { SOURCES, LEVELS } from "../../lib/rooms/consts";
import { getLang, t } from "../../lib/i18n";
import { useLang } from "../../components/LangProvider";
import { useSchedule } from "../../lib/useSchedule";

const MEDAL = ["🥇", "🥈", "🥉"];
const TITLE = new Proxy({}, { get: (_, g) => gameName(String(g)) });
const ICON = new Proxy({}, { get: (_, g) => gameIcon(String(g)) });
const ORDER = ["catcher", "memory", "dice", "gifts", "number", "quiz", "emoji", "birthday"];
const MULTI = ["dice", "gifts", "number", "quiz", "emoji", "birthday"]; // multiplayer games: ranked by wins / Top 3, never by summed raw scores
const medal = (r) => (r >= 1 && r <= 3 ? MEDAL[r - 1] : String(r));
const ORDW = ["Pertama", "Kedua", "Ketiga"];
// Readable position badge: a medal and a localized place name for the podium, "Tempat n" beyond it. The rank itself always comes from the server (shared ranks stay shared).
function RankBadge({ rank }) {
  if (!rank) return null;
  return <span className={"rbadge" + (rank <= 3 ? " rb" + rank : "")} data-rank={rank}><span aria-hidden="true">{rank <= 3 ? MEDAL[rank - 1] : ""}</span> {rank <= 3 ? t(ORDW[rank - 1]) : t("Tempat {n}", { n: rank })}</span>;
}
const whenDate = (ms) => new Intl.DateTimeFormat(getLang() === "en" ? "en-GB" : "ms-MY", { timeZone: "Asia/Kuala_Lumpur", day: "numeric", month: "short", year: "numeric" }).format(new Date(ms));
const whenTime = (ms) => new Intl.DateTimeFormat(getLang() === "en" ? "en-GB" : "ms-MY", { timeZone: "Asia/Kuala_Lumpur", hour: "numeric", minute: "2-digit" }).format(new Date(ms));
const when = (ms) => new Intl.DateTimeFormat(getLang() === "en" ? "en-GB" : "ms-MY", { timeZone: "Asia/Kuala_Lumpur", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(new Date(ms));

// Unified family leaderboard: single-player best scores and multiplayer (Dice Race) rankings in one place.
export default function Leaderboard() {
  useLang(); // re-render (without remounting) when the language changes
  const [filter, setFilter] = useState("all"); // all | catcher | memory | dice
  const [pid, setPid] = useState("");
  const [loaded, setLoaded] = useState({ season: null, data: {} }); // game -> response, tagged with the season it belongs to
  const [loading, setLoading] = useState(true);
  const sch = useSchedule();
  const [pick, setPick] = useState(null); // season chosen by the person; otherwise Event once the event has started, History before
  const season = pick || (sch.ready && !sch.locked("quiz") ? "event" : "history");

  const req = useRef(0);
  const load = useCallback(async (who, sn) => {
    const my = ++req.current; // a slower, older request must never overwrite a newer one
    setLoading(true);
    const all = [...ORDER, "champion"];
    const res = await Promise.all(all.map((g) => fetchBoard(g, who, sn)));
    if (my !== req.current) return;
    setLoaded({ season: sn, data: Object.fromEntries(all.map((g, i) => [g, res[i]])) });
    setLoading(false);
  }, []);
  const [waited, setWaited] = useState(false); // don't flash the wrong season: wait for the server schedule (but never longer than 2.5 s)
  useEffect(() => { const x = setTimeout(() => setWaited(true), 2500); return () => clearTimeout(x); }, []);
  const go = sch.ready || waited || !!pick;
  useEffect(() => { if (go) load(pid, season); }, [pid, season, load, go]);
  const ev = season === "event";
  const data = loaded.season === season ? loaded.data : {}; // never show the other season's rows under this heading while loading

  const shown = filter === "all" ? ORDER : filter === "champion" ? [] : [filter];
  const offline = ORDER.some((g) => data[g] && !data[g].shared);

  return (
    <>
      <PageHeader title="Leaderboard" subtitle="Skor keluarga. Siapa juara?" />
      <main className="wrap lbwrap">
        <div className="lbfilter">
          <label htmlFor="lbfilter">{t("Permainan")}</label>
          <select id="lbfilter" className="field" value={filter} onChange={(e) => setFilter(e.target.value)} data-testid="filter-select">
            <option value="all">{t("Semua Permainan")}</option>
            <option value="champion">🏅 {t("Juara Keluarga ABUMAR")}</option>
            {ORDER.map((k) => <option key={k} value={k}>{ICON[k]} {TITLE[k]}</option>)}
          </select>
        </div>

        <div className="seasontabs" role="group" aria-label={t("Musim papan markah")} data-testid="season-tabs">
          <button type="button" className={"fchip" + (ev ? " on" : "")} aria-pressed={ev} data-testid="season-event" onClick={() => setPick("event")}>{t("Acara")}</button>
          <button type="button" className={"fchip" + (!ev ? " on" : "")} aria-pressed={!ev} data-testid="season-history" onClick={() => setPick("history")}>{t("Sejarah")}</button>
        </div>
        <p className="small" data-testid="season-note" style={{ marginTop: 0 }}>{ev ? t("Papan markah acara bermula Sabtu 26 Dis 2026, 4:00 PM. Rekod sebelum itu disimpan di Sejarah.") : t("Sejarah: semua rekod sebelum acara bermula. Tiada apa-apa dipadam.")}</p>

        <details className="card rankrules" data-testid="rank-rules">
          <summary>{t("Cara Kedudukan Dikira")}</summary>
          <ul className="small">
            <li>{t("Kedudukan: kemenangan dahulu, kemudian Top 3 (termasuk kemenangan). Markah mentah tidak dicampur kerana tetapan setiap bilik berbeza.")}</li>
            <li>{t("Kedudukan keseluruhan semua permainan berbilang pemain, ikut bilangan pingat: emas (menang), kemudian perak, kemudian gangsa. Jika sama: lebih sedikit permainan dimainkan. Markah mentah antara permainan tidak dicampur. Pemain yang sama dalam semua perkara berkongsi kedudukan.")}</li>
            <li>{t("Pingat: 🥇 menang, 🥈 tempat kedua, 🥉 tempat ketiga. Kedudukan ikut menang dahulu.")}</li>
            <li>{t("Papan markah ini santai dan tidak kalis tipu: tiada kod rahsia diperlukan, jadi sesiapa boleh memilih mana-mana nama. Ia tidak berkaitan dengan keputusan pertukaran hadiah anda.")}</li>
          </ul>
        </details>

        <section className="card">
          <ParticipantSelect id="pidq" label="Lihat rekod pemain" value={pid} onChange={setPid} />
          <div className="mybest" data-testid="mybest">
            {ORDER.map((g) => {
              const multi = MULTI.includes(g);
              const e = multi ? (data[g] && data[g].top && data[g].top.find((x) => x.pid === pid)) : (data[g] && data[g].me); // server-recorded record for the chosen player in the chosen season
              let body;
              if (!pid && !multi) body = <>{t("skor terbaik pada peranti ini")}: <strong>{getDeviceBest(g)}</strong></>; // nobody chosen: only this device's own best is known
              else if (!pid) return null;
              else if (!e) body = <span className="norec">{t("Belum ada rekod")}</span>;
              else if (multi) body = <><strong>{t("{w} kemenangan · {g} permainan", { w: e.wins, g: e.games })}</strong> <RankBadge rank={e.rank} /></>;
              else body = <><strong>{e.score}</strong> <RankBadge rank={e.rank} /></>;
              return <div className="recrow" key={g} data-testid={"rec-" + g}><span className="recg">{ICON[g]} {TITLE[g]}</span><span className="recv">{body}</span></div>;
            })}
          </div>
        </section>

        {offline && (
          <div className="msg info" role="status" data-testid="device-only">
            {t("Papan markah dikongsi tidak tersedia sekarang. Senarai di bawah hanya skor pada peranti ini dan tidak dikongsi dengan keluarga.")}
          </div>
        )}
        <div className="lbhead" style={{ justifyContent: "flex-end" }}>
          <button type="button" className="btn small ghost" onClick={() => load(pid, season)}>{t("↻ Segarkan")}</button>
        </div>
        {loading && <p className="center" aria-busy="true">{t("Memuatkan…")}</p>}

        {(filter === "all" || filter === "champion") && data.champion && <Champion d={data.champion} pid={pid} loading={loading} ev={ev} />}

        {shown.map((g) => {
          const d = data[g];
          if (!d) return null;
          if (MULTI.includes(g)) return <MultiSection key={g} game={g} d={d} pid={pid} ev={ev} loading={loading} />;
          const rows = d.shared ? d.top : getDeviceBoard(g);
          return (
            <section className="card" key={g} data-testid={"section-" + g}>
              <h2>{ICON[g]} {TITLE[g]}</h2>
              {!loading && rows.length === 0 && <p className="center" data-testid={"empty-" + g}>{ev ? t("Belum ada skor/keputusan untuk acara ini") : d.legacy && d.legacy.length > 0 ? t("Belum ada skor berdaftar") : t("Belum ada skor. Jadilah yang pertama!")}</p>}
              <Podium id={g} rows={rows} keyOf={(r) => r.score} sub={(r) => String(r.score)} nameOf={(r) => r.nick} />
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
  if (game === "emoji" || game === "birthday") return `${t("{n} pusingan", { n: st.rounds })} · ${t(LEVELS[st.difficulty] || st.difficulty)}`;
  return t("Julat {a}–{b} · Menang {w} pusingan", { a: st.min, b: st.max, w: st.wins });
}

function MultiSection({ game, d, pid, ev, loading }) {
  const top = d.top || [], recent = d.recent || [];
  return (
    <section className="card" data-testid={"section-" + game}>
      <h2>{ICON[game]} {TITLE[game]}</h2>
      <p className="small" style={{ marginTop: 0 }}>{t("Jumlah permainan selesai: {n}", { n: d.total || 0 })}</p>
      {!d.shared && <p className="center">{t("Papan markah dikongsi tidak tersedia sekarang.")}</p>}
      {d.shared && !loading && top.length === 0 && <p className="center" data-testid={"empty-" + game}>{ev ? t("Belum ada skor/keputusan untuk acara ini") : t("Belum ada permainan selesai.")}</p>}
      <Podium id={game} rows={top} keyOf={(r) => `${r.wins}|${r.top3}|${r.games}`} sub={(r) => `🥇${r.wins}`} nameOf={(r) => r.name} />
      <ol className="lb" data-testid={"board-" + game}>
        {top.map((r) => (
          <li key={r.pid} className={"lbrow" + (r.rank <= 3 ? " top" + r.rank : "") + (pid && r.pid === pid ? " me" : "")} data-pid={r.pid}>
            <span className="rk" aria-label={t("Tempat {n}", { n: r.rank })}>{medal(r.rank)}</span>
            <span className="nm"><PlayerAvatar pid={r.pid} name={r.name} size={26} /> {r.name}<em className="dstat"> · {t("Main {n}", { n: r.games })}</em></span>
            <b className="sc" title={t("Pingat dan permainan")}>🥇<span data-k="wins">{r.wins}</span> 🥈<span data-k="silver">{r.silver || 0}</span> 🥉<span data-k="bronze">{r.bronze || 0}</span><span hidden data-k="top3">{r.top3}</span></b>
          </li>
        ))}
      </ol>
      {recent.length > 0 && (
        <>
          <h3>{t("Padanan terkini")}</h3>
          <ul className="recent" data-testid={"recent-" + game}>
            {recent.map((m) => (
              <li key={m.ref} data-match={m.ref} className="rmcard">
                <div className="rmh"><b>{ICON[game]} {TITLE[game]}</b><span className="rmwhen">{whenDate(m.at)} · {whenTime(m.at)}</span></div>
                <div className="rmmeta small">{settingsText(game, m)} · {t("{n} pemain", { n: m.n })}</div>
                <ul className="rmr">
                  {m.results.filter((r) => r.rank && (game === "dice" || r.rank <= 3)).map((r) => <li key={r.pid} className={"rmrow" + (r.rank <= 3 ? " top" + r.rank : "")}><RankBadge rank={r.rank} /><span className="rmn"><PlayerAvatar pid={r.pid} name={r.name} size={24} /> {r.name}</span><b className="rms">{r.score}{game === "number" ? " " + t("menang") : game === "quiz" || game === "emoji" ? " " + t("betul") : ""}</b></li>)}
                  {!m.results.some((r) => r.rank) && <li className="small">{t("Tiada pemain sampai sasaran.")}</li>}
                </ul>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

function Champion({ d, pid, loading, ev }) {
  const top = d.top || [];
  return (
    <section className="card" data-testid="section-champion">
      <h2>🏅 {t("Juara Keluarga ABUMAR")}</h2>
      {!d.shared && <p className="center">{t("Papan markah dikongsi tidak tersedia sekarang.")}</p>}
      {d.shared && !loading && top.length === 0 && <p className="center" data-testid="empty-champion">{ev ? t("Belum ada skor/keputusan untuk acara ini") : t("Belum ada permainan selesai.")}</p>}
      <Podium id="champion" rows={top} keyOf={(r) => `${r.gold}|${r.silver}|${r.bronze}|${r.games}`} sub={(r) => `🥇${r.gold} 🥈${r.silver} 🥉${r.bronze}`} nameOf={(r) => r.name} />
      <ol className="lb" data-testid="board-champion">
        {top.map((r) => (
          <li key={r.pid} className={"lbrow" + (r.rank <= 3 ? " top" + r.rank : "") + (pid && r.pid === pid ? " me" : "")} data-pid={r.pid}>
            <span className="rk" aria-label={t("Tempat {n}", { n: r.rank })}>{medal(r.rank)}</span>
            <span className="nm"><PlayerAvatar pid={r.pid} name={r.name} size={26} /> {r.name}<em className="dstat"> · {t("Main {n}", { n: r.games })}</em></span>
            <b className="sc">🥇{r.gold} 🥈{r.silver} 🥉{r.bronze}</b>
          </li>
        ))}
      </ol>
    </section>
  );
}

// Gold / silver / bronze stage for the top three PLACES. Players equal on every ranking measure share a place (competition ranking: two golds -> next place is 3rd).
function Podium({ id, rows, keyOf, sub, nameOf }) {
  if (!rows || rows.length === 0) return null;
  const rk = [];
  rows.forEach((r, i) => rk.push(i > 0 && keyOf(r) === keyOf(rows[i - 1]) ? rk[i - 1] : i + 1));
  const tier = (n) => rows.filter((_, i) => rk[i] === n);
  const col = (n) => {
    const who = tier(n), shown = who.slice(0, 3);
    return (
      <div className={"pod pod" + n} data-testid={`pod-${id}-${n}`} data-count={who.length} key={n}>
        <div className="podwho">
          {shown.map((r) => <div key={r.pid || nameOf(r)}><b>{nameOf(r)}</b><small>{sub(r)}</small></div>)}
          {who.length > shown.length && <small>+{who.length - shown.length}</small>}
          {who.length === 0 && <small>{t("Tidak diberikan")}</small>}
        </div>
        <div className="podblock"><span aria-hidden="true">{MEDAL[n - 1]}</span><span className="sr">{t("Tempat {n}", { n })}</span></div>
      </div>
    );
  };
  return <div className="podium" data-testid={"podium-" + id}>{[2, 1, 3].map(col)}</div>;
}
