// Draw integrity check. Pure function over the REAL stored assignment: nothing is hardcoded.
// Each check is PASS, FAIL or NOT RUN (no draw yet).
export function checkDraw(ids, assign, drawnAt) {
  const total = ids.length;
  const NOT = (key, label) => ({ key, label, status: "NOT RUN", detail: "Undian belum dibuat" });
  if (!assign || typeof assign !== "object") {
    return [
      NOT("assigned", `${total}/${total} peserta mendapat penerima`),
      NOT("unique", `${total}/${total} penerima unik`),
      NOT("self", "Tiada peserta mendapat diri sendiri"),
      NOT("dupes", "Tiada penerima berganda"),
      NOT("locked", "Undian berjaya dikunci"),
    ];
  }
  const set = new Set(ids);
  const givers = ids.filter((id) => typeof assign[id] === "string" && set.has(assign[id]));
  const recvs = givers.map((id) => assign[id]);
  const uniqueRecv = new Set(recvs).size;
  const selfCount = ids.filter((id) => assign[id] === id).length;
  const dupes = recvs.length - uniqueRecv;
  const extraKeys = Object.keys(assign).filter((k) => !set.has(k)).length;
  const P = (c) => (c ? "PASS" : "FAIL");
  return [
    { key: "assigned", label: `${total}/${total} peserta mendapat penerima`, status: P(givers.length === total && extraKeys === 0), detail: `${givers.length}/${total} ditugaskan` },
    { key: "unique", label: `${total}/${total} penerima unik`, status: P(uniqueRecv === total), detail: `${uniqueRecv}/${total} penerima unik` },
    { key: "self", label: "Tiada peserta mendapat diri sendiri", status: P(selfCount === 0), detail: `${selfCount} penugasan kepada diri sendiri` },
    { key: "dupes", label: "Tiada penerima berganda", status: P(dupes === 0), detail: `${dupes} penerima berganda` },
    {
      key: "locked",
      label: "Undian berjaya dikunci",
      status: P(typeof drawnAt === "number"),
      detail: typeof drawnAt === "number" ? "Undian tersimpan dan dikunci" : "Penugasan wujud tetapi cap masa kunci tiada",
    },
  ];
}
