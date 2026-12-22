"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { t } from "../lib/i18n";
import { useLang } from "./LangProvider";
import { QrScanner } from "./rooms/Invite";
import { gamePath, parseInvite } from "../lib/rooms/invite";
import { lockedMessage } from "../lib/schedule";

// Universal Join: one code box for every multiplayer game. The server decides which game/lobby the code belongs to
// (GET /api/rooms?resolve=1); this card only routes. Per-game join screens stay as secondary entry points.
export const joinReason = (v) => ({
  malformed: t("Kod bilik tidak sah (5 aksara)."),
  gone: t("Bilik tidak ditemui atau sudah tamat tempoh. Semak kod dengan hos."),
  locked: t(lockedMessage),
  started: t("Permainan sudah bermula. Anda tidak boleh menyertai sekarang."),
  full: t("Bilik sudah penuh."),
  limited: t("Terlalu banyak percubaan. Cuba lagi sebentar."),
}[v] || t("Bilik tidak dapat disertai sekarang."));

export async function resolveCode(code) {
  try {
    const r = await fetch(`/api/rooms?resolve=1&code=${encodeURIComponent(code)}`, { cache: "no-store" });
    const j = await r.json().catch(() => ({}));
    if (r.status === 429) return { valid: false, reason: "limited" };
    return r.ok ? j : { valid: false, reason: "gone" };
  } catch { return { valid: false, reason: "gone" }; }
}

export default function JoinRoomCard() {
  useLang();
  const router = useRouter();
  const [code, setCode] = useState(""), [busy, setBusy] = useState(false), [err, setErr] = useState("");
  async function go(c, inv) {
    setErr("");
    if (!/^[A-HJ-NP-Z2-9]{5}$/.test(c)) { setErr(joinReason("malformed")); return; }
    setBusy(true);
    const v = await resolveCode(c);
    setBusy(false);
    if (!v.valid) { setErr(joinReason(v.reason)); return; }
    router.push(gamePath(v.game) + `?r=${encodeURIComponent(c)}${inv ? "&i=" + encodeURIComponent(inv) : ""}`);
  }
  function onScan(p) { if (p && p.ok) { setCode(p.code); go(p.code, p.inv); } else setErr(t("QR ini tidak sah untuk bilik permainan.")); }
  return (
    <section className="card joincard" data-testid="join-card" aria-label={t("Sertai Bilik")}>
      <h2 style={{ marginTop: 0 }}>{t("🎟️ Sertai Bilik")}</h2>
      <form className="joinrow" onSubmit={(e) => { e.preventDefault(); go(code, ""); }}>
        <label htmlFor="uj-code" className="sr-only">{t("Kod bilik (5 aksara)")}</label>
        <input id="uj-code" className="field mono-in" data-testid="join-code" maxLength={5} autoComplete="off" autoCapitalize="characters" inputMode="text" value={code} onChange={(e) => { setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "")); setErr(""); }} placeholder={t("ABCDE")} />
        <button type="submit" className="btn green" disabled={busy || code.length !== 5} data-testid="join-go">{t("🎁 Sertai")}</button>
      </form>
      <div style={{ marginTop: 8 }}><QrScanner game={null} onFound={onScan} /></div>
      {err && <p className="msg err" role="alert" data-testid="join-err" style={{ marginBottom: 0 }}>{err}</p>}
    </section>
  );
}
