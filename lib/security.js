import { createHmac, randomBytes, randomInt, scryptSync, timingSafeEqual, createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { db } from "./store";

// ---------- secrets (set as environment variables on the server, never in code) ----------
export function secret() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) {
    const e = new Error("CONFIG");
    e.code = "CONFIG";
    throw e;
  }
  return s;
}

const hmac = (key, data) => createHmac("sha256", key).update(data).digest("hex");

function safeEq(a, b) {
  const x = createHash("sha256").update(String(a)).digest();
  const y = createHash("sha256").update(String(b)).digest();
  return timingSafeEqual(x, y);
}

// ---------- PIN handling ----------
export const isPin = (v) => typeof v === "string" && /^\d{4}$/.test(v);

export function randomPin() {
  return String(randomInt(0, 10000)).padStart(4, "0"); // keeps leading zeroes
}

// keyed fingerprint, only used to keep all 23 PINs unique (useless without the server secret)
export const pinFp = (pin) => hmac(secret(), "fp:" + pin);

export function makePinRecord(pin) {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(pin, salt + secret(), 32).toString("hex");
  return { salt, hash, fp: pinFp(pin), at: Date.now() };
}

export function checkPin(rec, pin) {
  if (!rec || !rec.salt || !rec.hash) return false;
  const h = scryptSync(pin, rec.salt + secret(), 32);
  return timingSafeEqual(h, Buffer.from(rec.hash, "hex"));
}

// ---------- reveal token (short-lived, single-use, stored hashed) ----------
export const newToken = () => randomBytes(32).toString("base64url");
export const tokenHash = (t) => createHash("sha256").update(String(t)).digest("hex");

// ---------- rate limiting (enforced here, on the server) ----------
// Counts BEFORE checking, so parallel guesses cannot exceed the limit.
export async function hit(key, windowSec) {
  const d = db();
  const n = await d.incr(key);
  const t = await d.ttl(key);
  if (n === 1 || t < 0) await d.expire(key, windowSec); // never leave a counter without expiry
  return n;
}

export async function remaining(key) {
  const t = await db().ttl(key);
  return t > 0 ? t : 0;
}

export function clientIp(req) {
  const xf = req.headers.get("x-forwarded-for");
  return (xf ? xf.split(",")[0].trim() : req.headers.get("x-real-ip")) || "unknown";
}

// ---------- admin session (signed, HttpOnly cookie) ----------
const COOKIE = "ss26_admin";
const ADMIN_TTL = 8 * 60 * 60;

function adminKey() {
  const pw = process.env.ADMIN_PASSWORD;
  if (!pw || pw.length < 8) {
    const e = new Error("CONFIG");
    e.code = "CONFIG";
    throw e;
  }
  // changing the admin password also invalidates every existing admin session
  return hmac(secret(), "admin:" + createHash("sha256").update(pw).digest("hex"));
}

export function adminPasswordOk(input) {
  adminKey(); // validates config
  return safeEq(input ?? "", process.env.ADMIN_PASSWORD);
}

export function adminCookie() {
  const body = Buffer.from(JSON.stringify({ exp: Date.now() + ADMIN_TTL * 1000 })).toString("base64url");
  const sig = hmac(adminKey(), body);
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `${COOKIE}=${body}.${sig}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${ADMIN_TTL}${secure}`;
}

export function clearAdminCookie() {
  return `${COOKIE}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0`;
}

// Returns the session expiry (ms epoch) when the signed cookie is valid, otherwise 0.
export function adminExp(req) {
  try {
    const raw = req.cookies.get(COOKIE)?.value;
    if (!raw) return 0;
    const [body, sig] = raw.split(".");
    if (!body || !sig || !safeEq(sig, hmac(adminKey(), body))) return 0;
    const { exp } = JSON.parse(Buffer.from(body, "base64url").toString());
    return typeof exp === "number" && exp > Date.now() ? exp : 0;
  } catch {
    return 0;
  }
}

export const isAdmin = (req) => adminExp(req) > 0;

// ---------- request helpers ----------
export function json(data, status = 200, headers = {}) {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "no-store", ...headers } });
}

// Blocks cross-site POSTs (CSRF) and anything that is not JSON.
export function sameOriginJson(req) {
  const origin = req.headers.get("origin");
  const host = req.headers.get("host");
  if (origin) {
    try {
      if (new URL(origin).host !== host) return false;
    } catch {
      return false;
    }
  }
  return (req.headers.get("content-type") || "").includes("application/json");
}

export async function readBody(req) {
  try {
    const b = await req.json();
    return b && typeof b === "object" ? b : {};
  } catch {
    return {};
  }
}

export function fail(e) {
  if (e && (e.code === "DB_NOT_CONFIGURED" || e.code === "CONFIG")) {
    return json({ error: "Aplikasi belum disediakan sepenuhnya. Sila hubungi pentadbir." }, 500);
  }
  console.error("server error", e && e.message);
  return json({ error: "Ralat pelayan. Sila cuba sebentar lagi." }, 500);
}
