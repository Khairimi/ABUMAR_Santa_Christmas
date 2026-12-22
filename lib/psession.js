// Narrow participant-PROFILE session: a signed HttpOnly cookie that proves "this browser verified participant <id>'s Gift Exchange PIN".
// It carries only the participant id and an expiry. It never grants admin, never reveals a gift result, and never changes a PIN.
import { createHmac, createHash, timingSafeEqual } from "node:crypto";
import { secret } from "./security";

const COOKIE = "ss_prof", TTL = 2 * 60 * 60; // 2 hours
const sig = (body) => createHmac("sha256", createHmac("sha256", secret()).update("profile-session").digest("hex")).update(body).digest("hex");
const eq = (a, b) => { const x = createHash("sha256").update(String(a)).digest(), y = createHash("sha256").update(String(b)).digest(); return timingSafeEqual(x, y); };

export function profCookie(pid) {
  const body = Buffer.from(JSON.stringify({ pid, exp: Date.now() + TTL * 1000 })).toString("base64url");
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `${COOKIE}=${body}.${sig(body)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${TTL}${secure}`;
}
export const clearProfCookie = () => `${COOKIE}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0`;

// Local test switch (ignored in production): keeps the older engine suites runnable without signing in. Never true in production.
export const authOptional = () => process.env.NODE_ENV !== "production" && process.env.GAME_AUTH_OPTIONAL === "1";

// The verified id for this request, or "" (no/expired/forged cookie). `kind` limits what is accepted:
//  profPid  -> ONLY gift/event participants (p01-p23): used by every ranked, score, room-ranked, certificate and gift route.
//  profAny  -> also the family-only account (f01): used ONLY by profile, avatar, feedback, birthday-corner and practice routes.
function verified(req, re) {
  try {
    const raw = req.cookies.get(COOKIE)?.value;
    if (!raw) return "";
    const [body, s] = raw.split(".");
    if (!body || !s || !eq(s, sig(body))) return "";
    const { pid, exp } = JSON.parse(Buffer.from(body, "base64url").toString());
    return typeof pid === "string" && re.test(pid) && typeof exp === "number" && exp > Date.now() ? pid : "";
  } catch { return ""; }
}
export const profPid = (req) => verified(req, /^p\d{2}$/);
export const profAny = (req) => verified(req, /^[pf]\d{2}$/);
