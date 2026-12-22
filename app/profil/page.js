"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import PageHeader from "../../components/PageHeader";
import ParticipantSelect, { useRoster } from "../../components/ParticipantSelect";
import { gameLabel } from "../../lib/gamemeta";
import BirthdayCorner from "../../components/BirthdayCorner";
import PlayerAvatar, { resetAvatars } from "../../components/PlayerAvatar";
import { useAuth, openLogin, logoutParticipant } from "../../lib/auth-client";
import { getPid } from "../../lib/who";
import { t, getLang } from "../../lib/i18n";
import { useLang } from "../../components/LangProvider";

const TITLE = new Proxy({}, { get: (_, g) => gameLabel(String(g)) });
const initials = (n) => (n || "?").split(/\s+/).map((x) => x[0]).slice(0, 2).join("").toUpperCase();
const MEDAL = ["🥇", "🥈", "🥉"];
const TITLES = { Newcomer: "Pemain Baharu", "Rising Star": "Bintang Meningkat", "Game Master": "Pakar Permainan", "Elite Player": "Pemain Elit", "ABUMAR Legend": "Legenda ABUMAR" };
const BANNERS = { pine: "linear-gradient(135deg,#173f30,#2f7a58)", gold: "linear-gradient(135deg,#b8923e,#e8d08c)", snow: "linear-gradient(135deg,#9fb8c9,#e8f1f7)", berry: "linear-gradient(135deg,#691a2c,#b04560)" };
const jpost = (path, body) => fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), cache: "no-store" }).then(async (r) => ({ ok: r.ok, status: r.status, j: await r.json().catch(() => ({})) }));

const PRESETS = ["star", "gift", "trophy", "rocket", "heart", "crown", "ball", "music"];
const PRESET_EMOJI = { star: "⭐", gift: "🎁", trophy: "🏆", rocket: "🚀", heart: "❤️", crown: "👑", ball: "⚽", music: "🎵" };

// Avatar crop: centre square with zoom and nudge, previewed on a 256x256 canvas; the server still decodes and re-encodes whatever arrives.
function PhotoEditor({ onDone, onCancel }) {
  const cv = useRef(null), img = useRef(null);
  const [z, setZ] = useState(1), [x, setX] = useState(0), [y, setY] = useState(0), [ready, setReady] = useState(false), [err, setErr] = useState("");
  function pick(e) {
    const f = e.target.files && e.target.files[0]; setErr(""); setReady(false);
    if (!f) return;
    if (!/^image\/(jpeg|png|webp)$/.test(f.type)) return setErr(t("Hanya JPG, PNG atau WebP dibenarkan."));
    if (f.size > 12_000_000) return setErr(t("Gambar terlalu besar."));
    const u = URL.createObjectURL(f), im = new Image();
    im.onload = () => { img.current = im; URL.revokeObjectURL(u); setZ(1); setX(0); setY(0); setReady(true); };
    im.onerror = () => { URL.revokeObjectURL(u); setErr(t("Gambar tidak dapat dibuka.")); };
    im.src = u;
  }
  useEffect(() => {
    const im = img.current, c = cv.current; if (!ready || !im || !c) return;
    const ctx = c.getContext("2d"), side = Math.min(im.width, im.height) / z;
    const sx = (im.width - side) / 2 + x * (im.width - side) / 2, sy = (im.height - side) / 2 + y * (im.height - side) / 2;
    ctx.fillStyle = "#fff3dc"; ctx.fillRect(0, 0, 256, 256); ctx.drawImage(im, Math.max(0, sx), Math.max(0, sy), side, side, 0, 0, 256, 256);
  }, [ready, z, x, y]);
  return (
    <div className="photoed" data-testid="photo-editor">
      <label htmlFor="prof-file">{t("Pilih gambar (JPG, PNG atau WebP)")}</label>
      <input id="prof-file" className="field" type="file" accept="image/jpeg,image/png,image/webp" onChange={pick} data-testid="prof-file" />
      {err && <div className="msg err" role="alert">{err}</div>}
      {ready && (
        <>
          <canvas ref={cv} width="256" height="256" className="cropcv" aria-label={t("Pratonton avatar")} data-testid="crop-preview" />
          <label htmlFor="cz">{t("Zum")}</label><input id="cz" type="range" min="1" max="3" step="0.05" value={z} onChange={(e) => setZ(+e.target.value)} />
          <label htmlFor="cx">{t("Kiri / kanan")}</label><input id="cx" type="range" min="-1" max="1" step="0.05" value={x} onChange={(e) => setX(+e.target.value)} />
          <label htmlFor="cy">{t("Atas / bawah")}</label><input id="cy" type="range" min="-1" max="1" step="0.05" value={y} onChange={(e) => setY(+e.target.value)} />
          <div className="toolbar"><button type="button" className="btn" onClick={() => onDone(cv.current.toDataURL("image/jpeg", 0.88))} data-testid="photo-upload">{t("Muat naik")}</button><button type="button" className="btn ghost" onClick={onCancel}>{t("Batal")}</button></div>
        </>
      )}
      {!ready && <button type="button" className="btn ghost" onClick={onCancel}>{t("Batal")}</button>}
    </div>
  );
}

// Player profile. Choosing a name here only changes WHICH profile you are viewing: it is not sign-in. Editing needs the verified
// participant session (secret code checked on the server). Level/XP/achievements are lifetime; the Event/History tabs only change the
// season statistics below them.
export default function Profil() {
  useLang();
  const auth = useAuth();
  const [view, setView] = useState("");
  const [data, setData] = useState(null); // { pid, ...api }
  const [season, setSeason] = useState("event");
  const [msg, setMsg] = useState(null), [nick, setNick] = useState(""), [banner, setBanner] = useState("pine"), [bio, setBio] = useState("");
  const [photoMode, setPhotoMode] = useState(false);
  const { list } = useRoster(true);
  const seq = useRef(0);
  useEffect(() => { if (!view && auth.ready) { const s = auth.pid || getPid(); if (s) setView(s); } }, [auth.pid, auth.ready]); // eslint-disable-line react-hooks/exhaustive-deps
  const me = (list || []).find((p) => p.id === view);
  const load = useCallback(async (id) => {
    const my = ++seq.current; // a slower, older response can never replace a newer profile
    if (!id) return setData(null);
    setData((d) => (d && d.pid === id ? d : null));
    try {
      const r = await fetch("/api/profile?pid=" + id, { cache: "no-store" }); const j = await r.json().catch(() => null);
      if (my !== seq.current) return;
      if (r.ok && j) { setData({ pid: id, ...j }); setNick(j.nickname || ""); setBanner(j.banner || "pine"); setBio(j.bio || ""); }
    } catch {}
  }, []);
  useEffect(() => { setMsg(null); setPhotoMode(false); load(view); }, [view, auth.pid, load]);
  const ready = data && data.pid === view;
  const owner = !!view && auth.pid === view && ready && data.owner;
  const st = ready ? data[season] : null, life = ready ? data.all : null;
  const lang = getLang() === "en" ? "en" : "ms";
  const av = ready ? data.avatar || {} : {};
  const fold = (x) => String(x || "").trim().toLowerCase();
  const nickShown = !!(ready && data.nickname && fold(data.nickname) !== fold(me && me.name)); // secondary name only when it adds something
  const bioShown = !!(ready && data.bio && fold(data.bio) && fold(data.bio) !== fold(me && me.name) && fold(data.bio) !== fold(data.nickname)); // saved text is kept; only the redundant echo is hidden

  async function call(path, body, okMsg) {
    const r = await jpost(path, body);
    if (r.ok) { await load(view); resetAvatars(); if (okMsg) setMsg({ k: "ok", x: okMsg }); return r; }
    setMsg({ k: "err", x: t(r.j.error || "Gagal menyimpan.") }); if (r.status === 401) openLogin("Sesi log masuk tamat. Log masuk semula untuk meneruskan.");
    return r;
  }
  const save = () => call("/api/profile", { pid: view, nickname: nick, banner, bio }, t("Profil disimpan."));
  return (
    <>
      <PageHeader title={t("Profil")} subtitle="Rekod permainan anda di papan markah keluarga." />
      <main className="wrap wide">
        <section className="card profbar" data-testid="prof-who">
          {auth.authed
            ? <p style={{ margin: 0 }} data-testid="prof-signed">👤 {t("Log masuk sebagai {name}", { name: auth.name })} · <button type="button" className="tbtn" onClick={() => { logoutParticipant().then(() => openLogin("Tukar pemain: log masuk dengan kod rahsia pemain lain.")); }} data-testid="prof-switch">{t("Tukar pemain")}</button> · <button type="button" className="tbtn" onClick={() => { logoutParticipant(); setMsg({ k: "ok", x: t("Anda telah log keluar.") }); }} data-testid="prof-logout">{t("Log keluar")}</button></p>
            : <p style={{ margin: 0 }}><button type="button" className="btn small" onClick={() => openLogin("Log masuk untuk mengedit profil dan bermain bermarkah.")} data-testid="prof-signin">{t("Log masuk")}</button> <span className="small">{t("Anda sedang melihat profil. Log masuk diperlukan untuk mengedit atau bermain bermarkah.")}</span></p>}
          <ParticipantSelect id="prof-pid" label={t("Lihat profil pemain")} value={view} onChange={setView} family />
          {!me && <p className="small">{t("Pilih nama untuk melihat rekod permainan. Ini bukan log masuk.")}</p>}
          {me && view !== auth.pid && <p className="small" data-testid="prof-viewing">{t("Anda sedang MELIHAT profil {name}.", { name: me.name })}</p>}
        </section>
        {me && !ready && <p className="center" aria-busy="true" data-testid="prof-loading">{t("Memuatkan…")}</p>}
        {me && ready && st && (
          <div className="profgrid" data-testid="prof-ready">
            <div className="profcol">
              <section className="card profmain" data-testid="prof-hero">
                <div className="profbanner" style={{ background: BANNERS[data.banner] || BANNERS.pine }} />
                <div className="phero" data-testid="prof-herobox">
                  <PlayerAvatar pid={view} name={me.name} size={96} preset={av.preset || ""} src={owner && av.photo ? `/api/avatar/${view}?v=${av.v}` : undefined} />
                  <div className="pid" data-testid="prof-id">
                    <h2 data-testid="prof-name">{me.name}</h2>
                    {nickShown && <p className="pnick" data-testid="prof-nick">“{data.nickname}”</p>}
                    {data.family && <span className="famtag" data-testid="prof-family">{t("Ahli Keluarga")}</span>}
                    <p className="small pevent" data-testid="prof-eventstatus">{data.family ? t("Tidak menyertai acara 26 Disember. Boleh bermain Mod Latihan sahaja.") : t("Peserta acara 26 Disember")}</p>
                    {bioShown && <p className="small pbio" data-testid="prof-bio">{data.bio}</p>}
                  </div>
                </div>
                <div className="xpbox" data-testid="prof-xp">
                  <b>{t("Tahap {n}", { n: life.level })} · {lang === "ms" ? TITLES[life.title] || life.title : life.title}</b>
                  <div className="xpbar" role="progressbar" aria-valuemin={life.levelStart} aria-valuemax={life.nextLevelAt} aria-valuenow={life.xp}><i style={{ width: Math.min(100, Math.round(((life.xp - life.levelStart) / (life.nextLevelAt - life.levelStart)) * 100)) + "%" }} /></div>
                  <span className="small" data-testid="prof-xp-total">{life.xp} XP · {t("seterusnya pada {n} XP", { n: life.nextLevelAt })}</span>
                  <details><summary>{t("Bagaimana XP dikira?")}</summary><p className="small" data-testid="prof-xp-season">{season === "event" ? t("XP diperoleh dalam Acara:") : t("XP diperoleh dalam Sejarah:")} <b>{st.xp}</b> · {t("Tahap dan XP ialah jumlah sepanjang masa dan tidak berubah antara tab.")}</p><p className="small">{t("XP ialah kemajuan, bukan markah pertandingan: 20 XP setiap padanan selesai, +10 untuk kemenangan, 10 XP setiap larian permainan solo (maksimum 5 sehari bagi setiap permainan). Hanya permainan bermarkah dikira; latihan tidak dikira.")}</p></details>
                </div>
              </section>
              <BirthdayCorner pid={view} name={me.name} owner={owner} authed={auth.authed} />
              <section className="card" data-testid="prof-edit">
                <h2>{t("Tetapan profil")}</h2>
                {!owner ? (
                  <div>
                    <p className="small">{view === auth.pid ? t("Memuatkan tetapan…") : t("Hanya pemilik profil yang boleh mengedit, selepas log masuk dengan kod rahsia 4 digit. Bermain latihan tidak memerlukan log masuk.")}</p>
                    {view !== auth.pid && <button type="button" className="btn block" onClick={() => openLogin("Log masuk dengan kod rahsia anda untuk mengedit profil.")} data-testid="prof-edit-login">{t("Log masuk untuk mengedit")}</button>}
                  </div>
                ) : (
                  <div>
                    <h3>{t("Maklumat")}</h3>
                    <label htmlFor="prof-nick">{t("Nama panggilan (pilihan)")}</label>
                    <input id="prof-nick" className="field" maxLength={20} value={nick} onChange={(e) => setNick(e.target.value)} />
                    <label htmlFor="prof-bio">{t("Bio pendek (pilihan)")}</label>
                    <input id="prof-bio" className="field" maxLength={120} value={bio} onChange={(e) => setBio(e.target.value)} data-testid="prof-bio-input" />
                    <label htmlFor="prof-banner">{t("Sepanduk")}</label>
                    <select id="prof-banner" className="field" value={banner} onChange={(e) => setBanner(e.target.value)}>{Object.keys(BANNERS).map((b) => <option key={b} value={b}>{b}</option>)}</select>
                    <button className="btn" type="button" onClick={save} data-testid="prof-save">{t("Simpan")}</button>
                    <h3>{t("Avatar")}</h3>
                    <p className="small">{t("Secara lalai avatar ialah inisial atau ikon. Foto hanya kelihatan kepada anda kecuali anda membenarkan paparan awam DAN pentadbir meluluskan (contohnya kebenaran penjaga bagi kanak-kanak).")}</p>
                    <div className="presets" role="group" aria-label={t("Ikon avatar")}>
                      {PRESETS.map((p) => <button key={p} type="button" className={"fchip" + (av.preset === p ? " on" : "")} aria-pressed={av.preset === p} aria-label={p} onClick={() => call("/api/profile/avatar", { action: "preset", preset: p })} data-testid={"preset-" + p}>{PRESET_EMOJI[p]}</button>)}
                      <button type="button" className={"fchip" + (!av.preset ? " on" : "")} aria-pressed={!av.preset} onClick={() => call("/api/profile/avatar", { action: "preset", preset: "" })} data-testid="preset-none">{t("Inisial")}</button>
                    </div>
                    {photoMode ? <PhotoEditor onCancel={() => setPhotoMode(false)} onDone={async (img) => { const r = await call("/api/profile/avatar", { action: "upload", image: img }, t("Foto disimpan dan disahkan. Ia tetap peribadi sehingga anda membenarkan paparan.")); if (r.ok) setPhotoMode(false); }} />
                      : <div className="toolbar"><button type="button" className="btn ghost" onClick={() => setPhotoMode(true)} data-testid="photo-open">{av.photo ? t("Tukar foto") : t("Muat naik foto")}</button>{av.photo && <button type="button" className="btn ghost" onClick={() => call("/api/profile/avatar", { action: "delete" }, t("Foto dipadam."))} data-testid="photo-delete">{t("Padam foto")}</button>}</div>}
                    {av.photo && (
                      <>
                        <label className="chk"><input type="checkbox" checked={!!av.share} onChange={(e) => call("/api/profile/avatar", { action: "share", on: e.target.checked })} data-testid="photo-share" /> {t("Benarkan foto dipaparkan kepada keluarga")}</label>
                        <label className="chk"><input type="checkbox" checked={!!av.tv} disabled={!av.share} onChange={(e) => call("/api/profile/avatar", { action: "tv", on: e.target.checked })} data-testid="photo-tv" /> {t("Benarkan foto dipaparkan di Event TV awam")}</label>
                        <p className="small" data-testid="photo-status">{
                          av.blocked ? t("Foto ini dihalang oleh pentadbir dan tidak dipaparkan kepada orang lain.")
                          : !av.share ? t("Foto anda peribadi: hanya anda boleh melihatnya.")
                          : !av.approved ? t("Foto menunggu kelulusan pentadbir. Sehingga itu foto hanya kelihatan kepada anda.")
                          : av.tv ? (av.tvOk ? t("Foto kelihatan kepada keluarga dan di Event TV awam.") : t("Foto kelihatan kepada keluarga. Event TV menggunakan inisial sehingga pentadbir mengesahkan umur atau kebenaran penjaga."))
                          : t("Foto kelihatan kepada keluarga. Event TV awam menggunakan inisial anda.")}</p>
                      </>
                    )}
                  </div>
                )}
                {owner && <div className="proflinks"><a href="/tentang#feedback" data-testid="prof-rate">⭐ {t("Nilai aplikasi")}</a></div>}
                {msg && <div className={"msg " + (msg.k === "ok" ? "info" : "err")} role="status" data-testid="prof-msg">{msg.x}</div>}
              </section>
            </div>
            <div className="profcol">
              <section className="card">
                <div className="seasontabs" role="group" aria-label={t("Musim papan markah")}><button type="button" className={"fchip" + (season === "event" ? " on" : "")} aria-pressed={season === "event"} data-testid="prof-event" onClick={() => setSeason("event")}>{t("Acara")}</button><button type="button" className={"fchip" + (season === "history" ? " on" : "")} aria-pressed={season === "history"} data-testid="prof-history" onClick={() => setSeason("history")}>{t("Sejarah")}</button></div>
                <p className="small" data-testid="prof-season-label">{season === "event" ? t("Statistik musim Acara (bermula 26 Dis 2026, 4:00 PM).") : t("Statistik Sejarah (sebelum acara).")}</p>
                <div className="stats" data-testid="prof-stats" data-season={season}>
                  <div className="stat"><b>{st.games}</b><span>{t("Padanan")}</span></div>
                  <div className="stat"><b>{st.wins}</b><span>{t("Menang")}</span></div>
                  <div className="stat"><b>{st.winRate == null ? "—" : st.winRate + "%"}</b><span>{t("Kadar menang")}</span></div>
                  <div className="stat" data-testid="stat-streak"><b><span className="sr-only">{t("Kini")} </span>{st.currentStreak}<small aria-hidden="true"> / {st.bestStreak}</small><span className="sr-only"> {t("Terbaik")} {st.bestStreak}</span></b><span>{t("Rentetan")}</span></div>
                </div>
                <p data-testid="prof-medals">{MEDAL[0]} {st.gold} · {MEDAL[1]} {st.silver} · {MEDAL[2]} {st.bronze}</p>
                {st.games === 0 && <p className="small">{t("Belum ada padanan berbilang pemain untuk paparan ini.")}</p>}
              </section>
              <section className="card" data-testid="prof-records">
                <h2>{t("Kegemaran dan rekod peribadi")}</h2>
                <p className="favbox" data-testid="prof-fav">{life.favorite.length === 0 ? t("Permainan kegemaran: belum ada permainan selesai.") : <>{t("Permainan kegemaran:")} <b>{life.favorite.map((g) => TITLE[g] || g).join(" · ")}</b> ({life.counts[life.favorite[0]]} {t("selesai")}{life.favorite.length > 1 ? " · " + t("seri") : ""})</>}</p>
                {Object.keys(life.bests).length === 0 ? <p className="small" data-testid="prof-pb-empty">{t("Rekod terbaik belum ada.")}</p> : (
                  <table className="proftable pbtable" data-testid="prof-pb"><thead><tr><th>{t("Permainan")}</th><th>{t("Skor terbaik")}</th></tr></thead>
                    <tbody>{Object.entries(life.bests).map(([g, v]) => <tr key={g} data-game={g}><td>{TITLE[g] || g}</td><td>{v}</td></tr>)}</tbody></table>
                )}
                <p className="small">{t("Rekod terbaik datang daripada padanan dan larian bermarkah yang disahkan pelayan, bukan skor pada peranti ini.")}</p>
              </section>
              <section className="card" data-testid="prof-trophies">
                <h2>{t("Kabinet Trofi")}</h2>
                <p data-testid="prof-trophy-medals">{MEDAL[0]} {life.gold} · {MEDAL[1]} {life.silver} · {MEDAL[2]} {life.bronze}</p>
                {life.achievements.some((a) => a.earned) ? <ul className="trophies" data-testid="prof-trophy-list">{life.achievements.filter((a) => a.earned).map((a) => <li key={a.id}><span aria-hidden="true">{a.icon}</span> {a[lang]}</li>)}</ul> : <p className="small" data-testid="prof-trophy-empty">{t("Belum ada pencapaian.")}</p>}
                {owner && !data.family && <div className="proflinks"><a href="/sijil" data-testid="prof-certs">🏅 {t("Sijil saya")}</a></div>}
              </section>
              <section className="card" data-testid="prof-ach">
                <h2>{t("Pencapaian")}</h2>
                <ul className="achgrid">
                  {life.achievements.map((a) => <li key={a.id} className={a.earned ? "earned" : "locked"} data-testid={"ach-" + a.id} data-earned={a.earned ? "1" : "0"}><span aria-hidden="true">{a.earned ? a.icon : "🔒"}</span><b>{a[lang]}</b><small>{a.need[lang]}</small></li>)}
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
            </div>
          </div>
        )}
      </main>
    </>
  );
}
