import { t } from "./i18n";
// "14 minit 20 saat" for lockout countdowns.
export const fmtDur = (sec) => {
  const s = Math.max(1, Math.ceil(sec));
  const m = Math.floor(s / 60);
  return m > 0 ? t("{m} minit {s} saat", { m, s: s % 60 }) : t("{s} saat", { s });
};
