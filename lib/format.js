// "14 minit 20 saat" for lockout countdowns.
export const fmtDur = (sec) => {
  const s = Math.max(1, Math.ceil(sec));
  const m = Math.floor(s / 60);
  return m > 0 ? `${m} minit ${s % 60} saat` : `${s} saat`;
};
