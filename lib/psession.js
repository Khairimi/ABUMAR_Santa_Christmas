// Narrow participant-PROFILE session: a signed HttpOnly cookie that proves "this browser verified participant <id>'s Gift Exchange PIN".
// It carries only the participant id and an expiry. It never grants admin, never reveals a gift result, and never changes a PIN.
import { createHmac, createHash, timingSafeEqual } from "node:crypto";
import { secret } from "./security";

// Session policy (V5.3): INACTIVITY-based with an absolute cap. The cookie lasts 2 hours from the last activity; while the app is open the browser
// pings GET /api/profile/session (on focus, on becoming visible and every 10 min) and the server re-issues the cookie with a fresh 2 hours.
// The original login time (iat) never moves, so a session can never outlive MAX_AGE (12 h) from the PIN login. No PIN is stored or re-asked.
const COOKIE = "ss_prof", MAX_AGE = 12 * 60 * 60;
const TTL = process.env.NODE_ENV !== "production" && Number(process.env.PSESSION_TTL_S) > 0 ? Number(process.env.PSESSION_TTL_S) : 2 * 60 * 60; // the override exists for local tests only and is ignored in production
const sig = (body) => createHmac("sha256", createHmac("sha256", secret()).update("profile-session").digest("hex")).update(body).digest("hex");
const eq = (a, b) => { const x = createHash("sha256").update(String(a)).digest(), y = createHash("sha256").update(String(b)).digest(); return timingSafeEqual(x, y); };

export function profCookie(pid, iat = Date.now(), now = Date.now()) {
  const exp = Math.min(now + TTL * 1000, iat + MAX_AGE * 1000);
  const body = Buffer.from(JSON.stringify({ pid, iat, exp })).toString("base64url");
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `${COOKIE}=${body}.${sig(body)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${Math.max(0, Math.floor((exp - now) / 1000))}${secure}`;
}
// A fresh cookie for an ALREADY-verified, unexpired session (same pid, same iat), or "" when there is nothing valid to extend.
export function refreshedProfCookie(req, now = Date.now()) {
  const c = readCookie(req); if (!c || c.exp <= now) return "";
  const iat = typeof c.iat === "number" ? c.iat : c.exp - TTL * 1000; // cookies issued before V5.3 carry no iat
  if (iat + MAX_AGE * 1000 <= now) return "";
  return profCookie(c.pid, iat, now);
}
export const clearProfCookie = () => `${COOKIE}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0`;

// Local test switch (ignored in production): keeps the older engine suites runnable without signing in. Never true in production.
export const authOptional = () => process.env.NODE_ENV !== "production" && process.env.GAME_AUTH_OPTIONAL === "1";

// The verified id for this request, or "" (no/expired/forged cookie). `kind` limits what is accepted:
//  profPid  -> ONLY gift/event participants (p01-p23): used by every ranked, score, room-ranked, certificate and gift route.
//  profAny  -> also the family-only account (f01): used ONLY by profile, avatar, feedback, birthday-corner and practice routes.
function readCookie(req) {
  try {
    const raw = req.cookies.get(COOKIE)?.value;
    if (!raw) return null;
    const [body, s] = raw.split(".");
    if (!body || !s || !eq(s, sig(body))) return null;
    const c = JSON.parse(Buffer.from(body, "base64url").toString());
    return typeof c.pid === "string" && typeof c.exp === "number" ? c : null;
  } catch { return null; }
}
function verified(req, re) {
  const c = readCookie(req);
  return c && re.test(c.pid) && c.exp > Date.now() ? c.pid : "";
}
export const profPid = (req) => verified(req, /^p\d{2}$/);
export const profAny = (req) => verified(req, /^[pf]\d{2}$/);
