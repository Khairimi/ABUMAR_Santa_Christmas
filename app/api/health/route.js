import { db, isMemoryStore } from "../../../lib/store";
import { json } from "../../../lib/security";

export const dynamic = "force-dynamic";

// Deployment check. Says whether the real database answers. Never returns secrets or event data.
export async function GET() {
  const base = { app: "abumar-secret-santa-2026", production: process.env.NODE_ENV === "production" };
  const configured = {
    adminPassword: !!process.env.ADMIN_PASSWORD && process.env.ADMIN_PASSWORD.length >= 8,
    sessionSecret: !!process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 32,
  };
  try {
    const d = db();
    await d.get("ssgame:health");
    return json({ ...base, ...configured, storage: isMemoryStore() ? "memory-dev-only" : "redis", ok: true });
  } catch (e) {
    return json({ ...base, ...configured, storage: e && e.code === "DB_NOT_CONFIGURED" ? "not-configured" : "error", ok: false }, 503);
  }
}
