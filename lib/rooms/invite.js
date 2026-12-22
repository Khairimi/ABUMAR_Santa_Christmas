// Invite links and QR payloads. A join invite is NOT a player session: it only carries the game, the room code and an
// invite generation that the server stops accepting once the host starts the match. No tokens, PINs or answers ever go in here.
export const SLUGS = { dice: "dadu", gifts: "hadiah", number: "nombor", quiz: "kuiz", emoji: "emoji", birthday: "lahir" };
const BY_SLUG = Object.fromEntries(Object.entries(SLUGS).map(([g, s]) => [s, g]));
const CODE = /^[A-HJ-NP-Z2-9]{5}$/, INV = /^[A-Za-z0-9_-]{8,40}$/;
export const gamePath = (game) => "/bermain/" + (SLUGS[game] || "");
export function buildInvite(origin, game, code, inv) {
  return `${origin}${gamePath(game)}?r=${encodeURIComponent(code)}${inv ? "&i=" + encodeURIComponent(inv) : ""}`;
}
// Parses what a QR code (or pasted link) contains. Only links to THIS site's game pages and bare room codes are accepted;
// anything else is rejected without being opened. expect = the game of the page that is scanning.
export function parseInvite(text, origin, expect) {
  const raw = String(text || "").trim().slice(0, 300);
  if (CODE.test(raw.toUpperCase()) && !/[:/]/.test(raw)) return { ok: true, code: raw.toUpperCase(), inv: "", game: expect };
  let u; try { u = new URL(raw); } catch { return { ok: false, why: "malformed" }; }
  if (u.origin !== origin) return { ok: false, why: "external" };
  const m = /^\/bermain\/([a-z]+)\/?$/.exec(u.pathname), game = m && BY_SLUG[m[1]];
  const code = (u.searchParams.get("r") || "").toUpperCase(), inv = u.searchParams.get("i") || "";
  if (!game || !CODE.test(code) || (inv && !INV.test(inv))) return { ok: false, why: "malformed" };
  if (expect && game !== expect) return { ok: false, why: "wrongGame", game, code, inv };
  return { ok: true, code, inv, game };
}
