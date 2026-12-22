// Which participants are KNOWN adults according to the admin's birthday data (server-side only; only a boolean ever leaves this module).
// Unknown or unverified birth year = not known adult = the Event TV photo needs the admin-recorded age/guardian clearance (fails closed).
import { loadSubjects } from "./rooms/birthday";
import { ageOn } from "./bdcorner";
const now = () => (process.env.NODE_ENV !== "production" && process.env.BDAY_NOW_MS ? Number(process.env.BDAY_NOW_MS) : Date.now());
export async function adultSet() {
  try { return new Set((await loadSubjects()).filter((s) => s.pid && s.y && ageOn(s, now()) >= 18).map((s) => s.pid)); } catch { return new Set(); }
}
export const adultKnown = async (pid) => (await adultSet()).has(pid);
