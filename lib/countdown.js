// Countdown + Malaysia time helpers (Asia/Kuala_Lumpur is UTC+8, no daylight saving).
export const TZ = "Asia/Kuala_Lumpur";

// Splits the time left into whole days / hours / minutes / seconds.
export function parts(targetMs, nowMs) {
  const left = Math.max(0, targetMs - nowMs);
  const total = Math.floor(left / 1000);
  return {
    done: left <= 0,
    days: Math.floor(total / 86400),
    hours: Math.floor((total % 86400) / 3600),
    minutes: Math.floor((total % 3600) / 60),
    seconds: total % 60,
  };
}

// "2026-12-25" + "10:00" entered by the admin (Malaysia time) -> ISO string with +08:00. null if invalid.
export function klToIso(date, time) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || "") || !/^\d{2}:\d{2}$/.test(time || "")) return null;
  const iso = `${date}T${time}:00+08:00`;
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return null;
  // reject impossible dates such as 2026-02-31 (Date would roll them over)
  const back = new Date(t + 8 * 3600 * 1000).toISOString();
  if (back.slice(0, 10) !== date || back.slice(11, 16) !== time) return null;
  return iso;
}

export function formatKL(ms, lang = "ms") {
  return new Intl.DateTimeFormat(lang === "en" ? "en-GB" : "ms-MY", {
    timeZone: TZ, weekday: "long", day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: true,
  }).format(new Date(ms));
}

// Splits a stored ISO string back into the two admin inputs.
export function isoToKlInputs(iso) {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return { date: "", time: "" };
  const s = new Date(t + 8 * 3600 * 1000).toISOString();
  return { date: s.slice(0, 10), time: s.slice(11, 16) };
}

// "Sabtu, 26 Disember 2026, 6:00 petang" (Malaysia time, natural Bahasa Melayu day-parts).
export function formatKLMalay(ms, lang = "ms") { // lang "en" gives e.g. "Saturday, 26 December 2026, 6:00 PM"
  if (lang === "en") return new Intl.DateTimeFormat("en-GB", { timeZone: TZ, weekday: "long", day: "numeric", month: "long", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true }).format(new Date(ms)).replace(" at ", ", ").replace(/\s?([ap])m$/i, (_, x) => " " + x.toUpperCase() + "M");
  const f = new Intl.DateTimeFormat("ms-MY", { timeZone: TZ, weekday: "long", day: "numeric", month: "long", year: "numeric", hour: "numeric", minute: "2-digit", hourCycle: "h23" });
  const o = Object.fromEntries(f.formatToParts(new Date(ms)).map((p) => [p.type, p.value]));
  const h = Number(o.hour);
  const h12 = h % 12 === 0 ? 12 : h % 12;
  const part = h < 12 ? "pagi" : h < 14 ? "tengah hari" : h < 19 ? "petang" : "malam";
  return `${o.weekday}, ${o.day} ${o.month} ${o.year}, ${h12}:${o.minute} ${part}`;
}
