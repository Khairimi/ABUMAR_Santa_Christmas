// Finds every translatable Malay string used with t(...) in the app source (and server-side error messages).
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
const walk = (d, o = []) => { for (const f of readdirSync(d)) { const p = join(d, f); if (f === "node_modules" || f === ".next") continue; statSync(p).isDirectory() ? walk(p, o) : /\.(js|mjs)$/.test(f) && o.push(p); } return o; };
export function tKeys(root = ".") {
  const keys = new Map();
  for (const f of [...walk(join(root, "app")), ...walk(join(root, "components")), ...walk(join(root, "lib"))]) {
    if (f.endsWith("i18n-en.js") || f.endsWith("i18n.js")) continue;
    const s = readFileSync(f, "utf8");
    for (const m of s.matchAll(/(?<![\w.$])t\(/g)) {
      let i = m.index + 2, depth = 1, q = null, buf = "", qStart = 0;
      for (; i < s.length && depth > 0; i++) {
        const c = s[i];
        if (q) { if (c === "\\") { buf += s[++i]; continue; } if (c === q) { q = null; if (!/[=!]==?\s*$/.test(s.slice(Math.max(0, qStart - 8), qStart)) && q !== "`") keys.set(buf, f); buf = ""; continue; } buf += c; continue; }
        if (c === '"' || c === "'") { q = c; qStart = i; buf = ""; continue; }
        if (c === "`") { q = c; buf = ""; continue; }
        if (c === "(" || c === "{" || c === "[") depth++;
        if (c === ")" || c === "}" || c === "]") depth--;
        if (depth === 1 && c === ",") break; // only the first argument
      }
    }
  }
  return keys;
}
// Malay error messages the server can send to the browser (validation, lockouts, limits).
export function serverMessages(root = ".") {
  const out = new Map();
  for (const f of [...walk(join(root, "app", "api")), ...walk(join(root, "lib"))]) {
    if (f.endsWith("i18n-en.js")) continue;
    const s = readFileSync(f, "utf8");
    for (const m of s.matchAll(/error:\s*(["`])((?:\\.|(?!\1)[^\\])*)\1/g)) out.set(m[2], f);
  }
  return out;
}
if (process.argv[1] && process.argv[1].endsWith("i18n-keys.mjs")) {
  const k = tKeys(); for (const [key] of k) console.log(JSON.stringify(key));
  console.error("--- server messages ---"); for (const [key] of serverMessages()) console.error(JSON.stringify(key));
}
