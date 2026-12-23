"use client";
import { createPortal } from "react-dom";
import { useEffect, useRef, useState } from "react";
import qrcode from "qrcode-generator";
import { t } from "../../lib/i18n";
import { useLang } from "../LangProvider";
import { buildInvite, parseInvite } from "../../lib/rooms/invite";

function useEsc(onClose) { useEffect(() => { const k = (e) => { if (e.key === "Escape") onClose(); }; document.addEventListener("keydown", k); return () => document.removeEventListener("keydown", k); }, [onClose]); }

// Host invite actions in the waiting room: copy code is in the room header; here WhatsApp, copy message/link and QR.
export function InviteBar({ room }) {
  useLang();
  const [qr, setQr] = useState(false), [msg, setMsg] = useState("");
  if (!room.you.isHost) return null;
  if (!room.invite) return room.full && room.status === "lobby" ? <section className="card center" data-testid="invite-full"><p className="msg info" style={{ margin: 0 }}>{t("Bilik sudah penuh. Jemputan dan kod QR disembunyikan.")}</p></section> : null;
  const link = buildInvite(window.location.origin, room.game, room.code, room.invite);
  const text = `✨ ABUMAR Arcade · ${t(room.gameName)}\n${t("Kod bilik")}: ${room.code}\n${t("Sertai di sini")}: ${link}`;
  async function copyMsg() { try { await navigator.clipboard.writeText(text); setMsg(t("✔ Mesej jemputan disalin. Tampal di WhatsApp.")); } catch { setMsg(t("Tidak dapat menyalin. Cuba lagi.")); } setTimeout(() => setMsg(""), 3500); }
  async function nativeShare(e) { if (navigator.share) { e.preventDefault(); try { await navigator.share({ text }); } catch {} } }
  const live = room.players.filter((p) => !p.left), guests = live.filter((p) => !p.isHost), rdy = guests.filter((p) => p.ready).length;
  const iq = qrcode(0, "M"); iq.addData(link); iq.make(); const isvg = iq.createSvgTag({ cellSize: 6, margin: 4, scalable: true }); // margin 4 = the standard quiet zone
  return (
    <section className="card" data-testid="invite-bar">
      <h2>{t("Jemput Keluarga")}</h2>
      <div className="lobbyshare" data-testid="lobby-share">
        <p className="small center" style={{ margin: 0 }}><b>{t(room.gameName)}</b> · {room.ranked ? t("Bermarkah") : t("Latihan")} · {t("{n}/{m} pemain", { n: live.length, m: room.cfg.maxPlayers })} · {t("Bersedia: {r}/{g}", { r: rdy, g: guests.length })}</p>
        <div className="bigcode" data-testid="lobby-bigcode" aria-label={t("Kod bilik {c}", { c: room.code.split("").join(" ") })}>{room.code}</div>
        <div className="lobbyqr" data-testid="lobby-qr" role="img" aria-label={t("Kod QR jemputan")} dangerouslySetInnerHTML={{ __html: isvg }} />
        <p className="small center" style={{ margin: "4px 0 0" }} data-testid="lobby-wait">{t("Menunggu pemain menyertai… Imbas QR atau masukkan kod di atas.")}</p>
      </div>
      <div className="toolbar">
        <a className="btn green" href={"https://wa.me/?text=" + encodeURIComponent(text)} target="_blank" rel="noopener noreferrer" onClick={nativeShare} data-testid="invite-wa">{t("📲 Kongsi ke WhatsApp")}</a>
        <button type="button" className="btn ghost" onClick={() => setQr(true)} data-testid="invite-qr">{t("▦ Tunjuk QR")}</button>
        <button type="button" className="btn ghost" onClick={copyMsg} data-testid="invite-copy">{t("Salin Mesej Jemputan")}</button>
      </div>
      {msg && <p className="msg info" role="status" data-testid="invite-msg">{msg}</p>}
      {qr && <QrDialog room={room} link={link} onClose={() => setQr(false)} />}
    </section>
  );
}

function QrDialog({ room, link, onClose }) {
  useEsc(onClose);
  const q = qrcode(0, "M"); q.addData(link); q.make();
  const svg = q.createSvgTag({ cellSize: 6, margin: 2, scalable: true });
  return (
    <div className="modal-back" role="dialog" aria-modal="true" aria-label={t("Kod QR jemputan")} data-testid="qr-dialog">
      <div className="modal-box qrbox">
        <h2>{t(room.gameName)}</h2>
        <div className="qrimg" data-testid="qr-svg" dangerouslySetInnerHTML={{ __html: svg }} />
        <div className="rcode">{room.code}</div>
        <p className="small">{t("Imbas dengan kamera telefon atau butang Imbas QR dalam permainan.")}</p>
        <button type="button" className="btn" onClick={onClose} autoFocus data-testid="qr-close">{t("Tutup")}</button>
      </div>
    </div>
  );
}

// Camera QR scanner for the Join Room area. The camera is only requested after a tap and every track is stopped on close/unmount.
export function QrScanner({ game, onFound }) {
  useLang();
  const [open, setOpen] = useState(false), [err, setErr] = useState("");
  const vid = useRef(null), stream = useRef(null), raf = useRef(0), alive = useRef(false);
  const stop = () => { alive.current = false; cancelAnimationFrame(raf.current); clearTimeout(raf.current); try { stream.current && stream.current.getTracks().forEach((k) => k.stop()); } catch {} stream.current = null; if (vid.current) vid.current.srcObject = null; };
  useEffect(() => () => stop(), []);
  useEffect(() => { if (!open) return; const h = () => { stop(); setOpen(false); }; window.addEventListener("pagehide", h); return () => window.removeEventListener("pagehide", h); }, [open]);
  const close = () => { stop(); setOpen(false); };
  useEsc(close);
  async function start() {
    setErr(""); setOpen(true);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { setErr(t("Kamera tidak disokong pada pelayar ini. Masukkan kod bilik secara manual.")); return; }
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
      stream.current = s; alive.current = true;
      // the dialog is mounted by the render that setOpen(true) queued; wait (briefly) for the <video> instead of silently giving up
      let v = vid.current; for (let i = 0; !v && i < 40; i++) { await new Promise((r) => setTimeout(r, 50)); v = vid.current; }
      if (!v) { stop(); setErr(t("Kamera tidak dapat dibuka. Masukkan kod bilik secara manual.")); return; }
      v.srcObject = s; v.setAttribute("playsinline", "true"); v.muted = true; await v.play().catch(() => {});
      const det = typeof window.BarcodeDetector === "function" ? new window.BarcodeDetector({ formats: ["qr_code"] }) : null;
      let jsQR = null; if (!det) jsQR = (await import("jsqr")).default;
      const cv = document.createElement("canvas"), cx = cv.getContext("2d", { willReadFrequently: true });
      const tick = async () => {
        if (!alive.current) return;
        let text = "";
        try {
          if (v.readyState >= 2 && v.videoWidth) {
            if (det) { const r = await det.detect(v); text = r[0] ? r[0].rawValue : ""; }
            else { const w = 480, h = Math.round((v.videoHeight / v.videoWidth) * w); cv.width = w; cv.height = h; cx.drawImage(v, 0, 0, w, h); const r = jsQR(cx.getImageData(0, 0, w, h).data, w, h); text = r ? r.data : ""; }
          }
        } catch {}
        if (text) {
          const p = parseInvite(text, window.location.origin, game);
          if (p.ok || p.why === "wrongGame") { stop(); setOpen(false); onFound(p); return; }
          setErr(p.why === "external" ? t("QR ini bukan jemputan ABUMAR. Ia tidak dibuka.") : t("QR ini tidak sah untuk bilik permainan."));
        }
        raf.current = setTimeout(tick, 200);
      };
      tick();
    } catch (e) {
      stop();
      setErr(e && (e.name === "NotAllowedError" || e.name === "SecurityError") ? t("Kebenaran kamera ditolak. Anda masih boleh memasukkan kod bilik secara manual.") : t("Kamera tidak dapat dibuka. Masukkan kod bilik secara manual."));
    }
  }
  return (
    <>
      <button type="button" className="btn ghost block" onClick={start} data-testid="scan-open">{t("📷 Imbas QR")}</button>
      {open && typeof document !== "undefined" && createPortal(
        <div className="modal-back scanback" role="dialog" aria-modal="true" aria-label={t("Imbas kod QR")} data-testid="scan-dialog">
          <div className="modal-box">
            <h2>{t("Imbas kod QR")}</h2>
            <video ref={vid} className="scanvid" playsInline muted data-testid="scan-video" />
            {err && <p className="msg err" role="alert" data-testid="scan-err">{err}</p>}
            <button type="button" className="btn ghost" onClick={close} data-testid="scan-close">{t("Tutup")}</button>
          </div>
        </div>
      , document.body)}
    </>
  );
}

// Full-screen 3-2-1 overlay for everyone except the host during the server-timed start countdown. Each beat sounds once.
export function CountdownOverlay({ startAt, serverNow, isHost, sfx }) {
  useLang();
  const [, tick] = useState(0), beat = useRef(-1);
  useEffect(() => { const iv = setInterval(() => tick((n) => n + 1), 100); return () => clearInterval(iv); }, []);
  const ms = startAt - serverNow(), n = Math.max(0, Math.ceil(ms / 1000));
  useEffect(() => { if (beat.current !== n && ms > -1500) { beat.current = n; if (n > 0 && n <= 3) sfx("beep"); else if (n === 0) sfx("go"); } }); // eslint-disable-line react-hooks/exhaustive-deps
  if (isHost) return <div className="countdown" role="status" aria-live="assertive" data-testid="start-countdown">{n > 0 ? t("Permainan akan bermula dalam {n}…", { n }) : t("Bermula!")}</div>;
  return (
    <div className="cdover" role="status" aria-live="assertive" data-testid="start-countdown" data-n={n}>
      <div className="cdnum" key={n}>{n > 0 ? n : t("MULA!")}</div>
    </div>
  );
}
