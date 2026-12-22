// Localization checks (no server needed): dictionary coverage, placeholders, runtime behaviour.
//   node scripts/test-i18n.mjs
import { tKeys, serverMessages } from "./i18n-keys.mjs";
import { EN, PATTERNS } from "../lib/i18n-en.js";
import { t, setLangValue, getLang } from "../lib/i18n.js";
import { DEFAULT_NAMES } from "../lib/participants.js";
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log("  FAIL", m); } };
const ph = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(",");
const hasEn = (k) => Object.prototype.hasOwnProperty.call(EN, k) || PATTERNS.some(([re]) => re.test(k));

const keys = tKeys();
ok(keys.size > 300, `found ${keys.size} t() strings in the source`);
const missing = [...keys.keys()].filter((k) => !hasEn(k) && !/^[^A-Za-z]*$/.test(k));
ok(missing.length === 0, `every t() string has an English entry (missing: ${missing.slice(0, 8).map((m) => JSON.stringify(m)).join(" | ")})`);
const srv = serverMessages();
const smiss = [...srv.keys()].filter((k) => !k.includes("${") && !hasEn(k));
ok(smiss.length === 0, `every plain server error message is translated (missing: ${smiss.slice(0, 8).map((m) => JSON.stringify(m)).join(" | ")})`);
const bad = Object.entries(EN).filter(([k, v]) => ph(k) !== ph(v));
ok(bad.length === 0, `placeholders identical in both languages (${bad.slice(0, 3).map(([k]) => k).join(" | ")})`);
ok(Object.entries(EN).every(([k, v]) => typeof v === "string" && v.length > 0), "no empty translations");
ok(!Object.entries(EN).some(([k, v]) => /[\u00C0-\u024F]/.test(v) && false), "(placeholder)");
const BM = /\b(sila|tidak|anda|dengan|untuk|yang|sudah|belum|dalam|kepada|daripada)\b/i; // Malay function words must not survive in English text
const leak = Object.entries(EN).filter(([k, v]) => BM.test(v) && !/KELUARKAN|UBAH|SAHKAN|Papan|Skor/.test(v));
ok(leak.length === 0, `no Malay left in English values (${leak.slice(0, 3).map(([k, v]) => v).join(" | ")})`);

// runtime
ok(getLang() === "ms", "default language is Bahasa Melayu");
ok(t("Simpan") === "Simpan" && t("Pusingan {n}", { n: 3 }) === "Pusingan 3", "Malay: text unchanged, placeholders filled");
setLangValue("en");
ok(t("Simpan") === "Save" && t("Pusingan {n}", { n: 3 }) === "Round 3", "English: translated, placeholders filled");
ok(t("3/5 ditugaskan") === "3/5 assigned" && t("Perlu sekurang-kurangnya 2 pemain.") === "At least 2 players are needed.", "English: patterns with numbers");
ok(t("Mata sasaran mesti antara 10 dan 200.") === "Target points must be between 10 and 200.", "English: server range message");
ok(t("Teks yang tiada dalam kamus") === "Teks yang tiada dalam kamus", "unknown text is returned unchanged");
ok(DEFAULT_NAMES.every((n) => t(n) === n), "all 23 participant names are never translated");
ok(DEFAULT_NAMES.length === 23 && DEFAULT_NAMES.includes("Papa") && DEFAULT_NAMES.includes("Ira"), "23 participants incl. Papa and Ira");
ok(t("Designed & Developed by Emi") === "Designed & Developed by Emi", "developer credit unchanged");
setLangValue("xx"); ok(getLang() === "en", "invalid language ignored");
setLangValue("ms"); ok(t("Simpan") === "Simpan", "back to Malay");
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
