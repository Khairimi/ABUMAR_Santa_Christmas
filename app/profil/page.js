"use client";
import { useCallback, useEffect, useState } from "react";
import PageHeader from "../../components/PageHeader";
import ParticipantSelect, { useRoster } from "../../components/ParticipantSelect";
import { t, getLang } from "../../lib/i18n";
import { useLang } from "../../components/LangProvider";

const TITLE = { dice: "Santa Dice Race", gifts: "Mystery Gift Battle", number: "Guess the Secret Number", quiz: "ABUMAR Family Quiz", emoji: "Emoji Challenge" };
const initials = (n) => (n || "?").split(/\s+/).map((x) => x[0]).slice(0, 2).join("").toUpperCase();
const MEDAL = ["🥇", "🥈", "🥉"];
const TITLES = { Newcomer: "Pemain Baharu", "Rising Star": "Bintang Meningkat", "Game Master": "Pakar Permainan", "Elite Player": "Pemain Elit", "ABUMAR Legend": "Legenda ABUMAR" };
const BANNERS = { pine: "linear-gradient(135deg,#20543c,#2f7a58)", gold: "linear-gradient(135deg,#c99a2e,#f1d57a)", snow: "linear-gradient(135deg,#9fb8c9,#e8f1f7)", berry: "linear-gradient(135deg,#8a1c2b,#c4475a)" };
const jpost = (path, body) => fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), cache: "no-store" }).then(async (r) => ({ ok: r.ok, status: r.status, j: await r.json().catch(() => ({})) }));

// Player profile. Choosing a name here is NOT sign-in: stats are the same information the public boards already show.
// Editing (nickname, banner) needs the participant's Secret Santa PIN, verified on the server into a narrow profile session.
export default function Profil() {
  useLang();
  const [pid, setPid] = useState("");
  const [data, setData] = useState(null);
  const [season, setSeason] = useState("event");
  const [sess, setSess] = useState({ pid: null });
  const [pin, setPin] = useState(""), [msg, setMsg] = useState(null), [nick, setNick] = useState(""), [banner, setBanner] = useState("pine");
  const { list } = useRoster();
  const me = (list || []).find((p) => p.id === pid);
  const load = useCallback(async (id) => { if (!id) return setData(null); const r = await fetch("/api/profile?pid=" + id, { cache: "no-store" }); const j = await r.json().catch(() => null); if (r.ok && j) { setData(j); setNick(j.nickname || ""); setBanner(j.banner || "pine"); } else setData(null); }, []);
  const loadSess = useCallback(async () => { try { const r = await fetch("/api/profile/session", { cache: "no-store" }); setSess(await r.json()); } catch { setSess({ pid: null }); } }, []);
  useEffect(() => { loadSess(); }, [loadSess]);
  useEffect(() => { load(pid); setMsg(null); }, [pid, load]);
  const owner = !!pid && sess.pid === pid;
  const st = data ? data[season] : null;

  async function login(e) {
    e.preventDefault(); setMsg(null);
    const r = await jpost("/api/profile/session", { action: "login", pid, pin }); setPin("");
    if (r.ok) { await loadSess(); await load(pid); setMsg({ k: "ok", x: t("Identiti disahkan. Anda boleh mengubah profil anda.") }); } else setMsg({ k: "err", x: t(r.j.error || "Gagal mengesahkan.") });
  }
  async function logout() { await jpost("/api/profile/session", { action: "logout" }); await loadSess(); setMsg({ k: "ok", x: t("Anda telah log keluar daripada profil.") }); }
  async function save() {
    const r = await jpost("/api/profile", { pid, nickname: nick, banner });
    if (r.ok) { await load(pid); setMsg({ k: "ok", x: t("Profil disimpan.") }); } else { setMsg({ k: "err", x: t(r.j.error || "Gagal menyimpan.") }); if (r.status === 401) loadSess(); }
  }
  const lang = getLang() === "en" ? "en" : "ms";
  return (
    <>
      <PageHeader title="Profile" subtitle="Rekod permainan anda di papan markah keluarga." />
      <main className="wrap">
        <section className="card">
          <ParticipantSelect id="prof-pid" label={t("Saya ialah")} value={pid} onChange={setPid} />
          {!me && <p className="small">{t("Pilih nama anda untuk melihat rekod permainan. Ini bukan log masuk.")}</p>}
        </section>
        {me && data && st && (
          <div className="profgrid">
            <section className="card profmain" data-testid="prof-hero">
              <div className="profbanner" style={{ background: BANNERS[data.banner] || BANNERS.pine }} />
              <div className="profhero">
                <span className="avatar" aria-hidden="true">{initials(me.name)}</span>
                <div><h2>{me.name}</h2>{data.nickname && <p className="small" data-testid="prof-nick">“{data.nickname}”</p>}</div>
              </div>
              <div className="xpbox" data-testid="prof-xp">
                <b>{t("Tahap {n}", { n: st.level })} · {lang === "ms" ? TITLES[st.title] || st.title : st.title}</b>
                <div className="xpbar" role="progressbar" aria-valuemin={st.levelStart} aria-valuemax={st.nextLevelAt} aria-valuenow={st.xp}><i style={{ width: Math.min(100, Math.round(((st.xp - st.levelStart) / (st.nextLevelAt - st.levelStart)) * 100)) + "%" }} /></div>
                <span className="small">{st.xp} XP · {t("seterusnya pada {n} XP", { n: st.nextLevelAt })}</span>
                <p className="small">{t("XP ialah kemajuan, bukan markah pertandingan: 20 XP setiap padanan selesai, +10 untuk kemenangan, 10 XP setiap larian permainan solo (maksimum 5 sehari bagi setiap permainan).")}</p>
              </div>
              <div className="seasontabs" role="group"><button type="button" className={"fchip" + (season === "event" ? " on" : "")} aria-pressed={season === "event"} data-testid="prof-event" onClick={() => setSeason("event")}>{t("Acara")}</button><button type="button" className={"fchip" + (season === "history" ? " on" : "")} aria-pressed={season === "history"} data-testid="prof-history" onClick={() => setSeason("history")}>{t("Sejarah")}</button></div>
              <div className="stats" data-testid="prof-stats">
                <div className="stat"><b>{st.games}</b><span>{t("Padanan")}</span></div>
                <div className="stat"><b>{st.wins}</b><span>{t("Menang")}</span></div>
                <div className="stat"><b>{st.winRate == null ? "—" : st.winRate + "%"}</b><span>{t("Kadar menang")}</span></div>
                <div className="stat"><b>{st.currentStreak}/{st.bestStreak}</b><span>{t("Rentetan (kini/terbaik)")}</span></div>
              </div>
              <p data-testid="prof-medals">{MEDAL[0]} {st.gold} · {MEDAL[1]} {st.silver} · {MEDAL[2]} {st.bronze}</p>
              {st.games === 0 && <p className="small">{t("Belum ada padanan berbilang pemain untuk paparan ini.")}</p>}
            </section>
            <section className="card" data-testid="prof-ach">
              <h2>{t("Pencapaian")}</h2>
              <ul className="achgrid">
                {st.achievements.map((a) => <li key={a.id} className={a.earned ? "earned" : "locked"} data-testid={"ach-" + a.id} data-earned={a.earned ? "1" : "0"}><span aria-hidden="true">{a.earned ? a.icon : "🔒"}</span><b>{a[lang]}</b><small>{a.need[lang]}</small></li>)}
              </ul>
            </section>
            <section className="card">
              <h2>{t("Rekod mengikut permainan")}</h2>
              {Object.keys(st.perGame).length === 0 ? <p className="small">{t("Tiada rekod lagi.")}</p> : (
                <table className="proftable"><thead><tr><th>{t("Permainan")}</th><th>{t("Padanan")}</th><th>🥇</th><th>🥈</th><th>🥉</th></tr></thead>
                  <tbody>{Object.entries(st.perGame).map(([g, v]) => <tr key={g}><td>{TITLE[g] || g}</td><td>{v.games}</td><td>{v.gold}</td><td>{v.silver}</td><td>{v.bronze}</td></tr>)}</tbody></table>
              )}
              <p className="small">{t("Skor solo (Gift Catcher dan Memory Match) dipaparkan di Leaderboard.")}</p>
              {st.recent.length > 0 && <><h3>{t("Padanan terkini")}</h3><ul className="recent">{st.recent.map((r, i) => <li key={i}>{TITLE[r.game] || r.game} · {r.rank ? (r.rank <= 3 ? MEDAL[r.rank - 1] : "#" + r.rank) : t("tidak disenaraikan")}</li>)}</ul></>}
            </section>
            <section className="card" data-testid="prof-edit">
              <h2>{t("Tetapan profil")}</h2>
              {!owner ? (
                <form onSubmit={login}>
                  <p className="small">{t("Untuk mengubah nama panggilan atau sepanduk, sahkan dengan kod rahsia 4 digit Secret Santa anda. Bermain tidak memerlukan kod.")}</p>
                  <label htmlFor="prof-pin">{t("Kod rahsia")}</label>
                  <input id="prof-pin" className="field" type="password" inputMode="numeric" autoComplete="off" maxLength={4} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} />
                  <button className="btn block" type="submit" disabled={pin.length !== 4} data-testid="prof-login">{t("Sahkan")}</button>
                </form>
              ) : (
                <div>
                  <label htmlFor="prof-nick">{t("Nama panggilan (pilihan)")}</label>
                  <input id="prof-nick" className="field" maxLength={20} value={nick} onChange={(e) => setNick(e.target.value)} />
                  <label htmlFor="prof-banner">{t("Sepanduk")}</label>
                  <select id="prof-banner" className="field" value={banner} onChange={(e) => setBanner(e.target.value)}>{Object.keys(BANNERS).map((b) => <option key={b} value={b}>{b}</option>)}</select>
                  <div className="toolbar"><button className="btn" type="button" onClick={save} data-testid="prof-save">{t("Simpan")}</button><button className="btn ghost" type="button" onClick={logout} data-testid="prof-logout">{t("Log keluar profil")}</button></div>
                </div>
              )}
              {msg && <div className={"msg " + (msg.k === "ok" ? "info" : "err")} role="status" data-testid="prof-msg">{msg.x}</div>}
            </section>
          </div>
        )}
      </main>
    </>
  );
}
