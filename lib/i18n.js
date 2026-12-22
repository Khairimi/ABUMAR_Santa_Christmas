// Lightweight two-language support (Bahasa Melayu default, English). No library: the Malay source text is the key and
// lib/i18n-en.js maps it to English. t() is a plain function, so server code and helpers can use it; on the server the
// language is never changed and stays Malay. Participant names never go through t().
import { EN, PATTERNS } from "./i18n-en.js";

export const LANGS = { ms: "Bahasa Melayu", en: "English" };
export const LANG_KEY = "ss26-lang";
let lang = "ms";
export const getLang = () => lang;
export const isLang = (v) => v === "ms" || v === "en";
export function setLangValue(l) { if (isLang(l)) lang = l; }

function fill(s, vars) {
  return vars ? s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : s;
}
// Translates msg (Malay). {name} placeholders are filled from vars. Unknown text is returned unchanged.
export function t(msg, vars) {
  if (typeof msg !== "string" || lang !== "en") return fill(msg, vars);
  if (Object.prototype.hasOwnProperty.call(EN, msg)) return fill(EN[msg], vars);
  for (const [re, out] of PATTERNS) { const m = re.exec(msg); if (m) return out.replace(/\$(\d)/g, (_, i) => m[+i] ?? ""); }
  return fill(msg, vars);
}
