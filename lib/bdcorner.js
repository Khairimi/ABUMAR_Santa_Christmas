// Birthday Corner maths (pure; no I/O, no secrets). All "today" logic is in Asia/Kuala_Lumpur (UTC+8, no daylight saving).
// Chinese zodiac: CULTURAL CALENDAR ONLY (the animal of the lunar year) - no fortune, astrology or personality.
// The lunar-year boundary is the Chinese New Year date for each Gregorian year (1900-2030), generated from two independent
// lunar-calendar libraries that agreed on every year and checked against known dates. A Gregorian "year mod 12" is NOT used.
// Years outside the table return null (never an unverified animal).
const LNY = { 1900:"01-31",1901:"02-19",1902:"02-08",1903:"01-29",1904:"02-16",1905:"02-04",1906:"01-25",1907:"02-13",1908:"02-02",1909:"01-22",1910:"02-10",1911:"01-30",1912:"02-18",1913:"02-06",1914:"01-26",1915:"02-14",1916:"02-03",1917:"01-23",1918:"02-11",1919:"02-01",1920:"02-20",1921:"02-08",1922:"01-28",1923:"02-16",1924:"02-05",1925:"01-24",1926:"02-13",1927:"02-02",1928:"01-23",1929:"02-10",1930:"01-30",1931:"02-17",1932:"02-06",1933:"01-26",1934:"02-14",1935:"02-04",1936:"01-24",1937:"02-11",1938:"01-31",1939:"02-19",1940:"02-08",1941:"01-27",1942:"02-15",1943:"02-05",1944:"01-25",1945:"02-13",1946:"02-02",1947:"01-22",1948:"02-10",1949:"01-29",1950:"02-17",1951:"02-06",1952:"01-27",1953:"02-14",1954:"02-03",1955:"01-24",1956:"02-12",1957:"01-31",1958:"02-18",1959:"02-08",1960:"01-28",1961:"02-15",1962:"02-05",1963:"01-25",1964:"02-13",1965:"02-02",1966:"01-21",1967:"02-09",1968:"01-30",1969:"02-17",1970:"02-06",1971:"01-27",1972:"02-15",1973:"02-03",1974:"01-23",1975:"02-11",1976:"01-31",1977:"02-18",1978:"02-07",1979:"01-28",1980:"02-16",1981:"02-05",1982:"01-25",1983:"02-13",1984:"02-02",1985:"02-20",1986:"02-09",1987:"01-29",1988:"02-17",1989:"02-06",1990:"01-27",1991:"02-15",1992:"02-04",1993:"01-23",1994:"02-10",1995:"01-31",1996:"02-19",1997:"02-07",1998:"01-28",1999:"02-16",2000:"02-05",2001:"01-24",2002:"02-12",2003:"02-01",2004:"01-22",2005:"02-09",2006:"01-29",2007:"02-18",2008:"02-07",2009:"01-26",2010:"02-14",2011:"02-03",2012:"01-23",2013:"02-10",2014:"01-31",2015:"02-19",2016:"02-08",2017:"01-28",2018:"02-16",2019:"02-05",2020:"01-25",2021:"02-12",2022:"02-01",2023:"01-22",2024:"02-10",2025:"01-29",2026:"02-17",2027:"02-06",2028:"01-26",2029:"02-13",2030:"02-03" };
export const LNY_FIRST = 1900, LNY_LAST = 2030;
const ANIMALS = [["Tikus", "Rat", "🐀"], ["Lembu", "Ox", "🐂"], ["Harimau", "Tiger", "🐅"], ["Arnab", "Rabbit", "🐇"], ["Naga", "Dragon", "🐉"], ["Ular", "Snake", "🐍"],
  ["Kuda", "Horse", "🐎"], ["Kambing", "Goat", "🐐"], ["Monyet", "Monkey", "🐒"], ["Ayam", "Rooster", "🐓"], ["Anjing", "Dog", "🐕"], ["Babi", "Pig", "🐖"]];
// Leap-day policy (owner-changeable): a 29 Feb birthday is celebrated on 28 Feb in non-leap years.
export const LEAP_POLICY = "feb28";
export const isLeap = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
export const dim = (y, m) => [31, isLeap(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];

// {y,m,d} of "today" in Kuala Lumpur for an epoch-ms instant.
export function myToday(nowMs) { const x = new Date(nowMs + 8 * 3600e3); return { y: x.getUTCFullYear(), m: x.getUTCMonth() + 1, d: x.getUTCDate() }; }
const dayNo = (y, m, d) => Math.floor(Date.UTC(y, m - 1, d) / 86400e3);
// the day this birthday is celebrated in year Y (29 Feb -> 28 Feb in a non-leap year)
export const celebrated = (m, d, Y) => (m === 2 && d === 29 && !isLeap(Y) ? { m: 2, d: 28 } : { m, d });

// Exact age in whole years (needs the year). null when the year is unknown.
export function ageOn(sub, nowMs) {
  if (!sub || !sub.y) return null;
  const t = myToday(nowMs), c = celebrated(sub.m, sub.d, t.y);
  let a = t.y - sub.y;
  if (t.m < c.m || (t.m === c.m && t.d < c.d)) a--;
  return a < 0 ? null : a;
}
// Days until the next birthday (0 = today) and which date it falls on.
export function nextBirthday(sub, nowMs) {
  const t = myToday(nowMs), today = dayNo(t.y, t.m, t.d);
  for (const Y of [t.y, t.y + 1]) {
    const c = celebrated(sub.m, sub.d, Y), n = dayNo(Y, c.m, c.d);
    if (n >= today) return { days: n - today, y: Y, m: c.m, d: c.d };
  }
  return null;
}
// Days since the most recent birthday (0 = today); used for the 3-day belated greeting.
export function sinceBirthday(sub, nowMs) {
  const t = myToday(nowMs), today = dayNo(t.y, t.m, t.d);
  for (const Y of [t.y, t.y - 1]) { const c = celebrated(sub.m, sub.d, Y), n = dayNo(Y, c.m, c.d); if (n <= today) return today - n; }
  return null;
}
// Chinese-calendar animal for a full birth date, or null when it cannot be verified (unknown year, outside the table).
export function zodiac(sub) {
  if (!sub || !sub.y || sub.y < LNY_FIRST || sub.y > LNY_LAST) return null;
  const [lm, ld] = LNY[sub.y].split("-").map(Number);
  const lunarYear = sub.m < lm || (sub.m === lm && sub.d < ld) ? sub.y - 1 : sub.y; // born before that year's Chinese New Year = previous animal
  if (lunarYear < LNY_FIRST - 1) return null;
  const a = ANIMALS[(((lunarYear - 4) % 12) + 12) % 12];
  return { ms: a[0], en: a[1], icon: a[2], lunarYear };
}
export const MONTHS = [["Januari", "January"], ["Februari", "February"], ["Mac", "March"], ["April", "April"], ["Mei", "May"], ["Jun", "June"], ["Julai", "July"], ["Ogos", "August"], ["September", "September"], ["Oktober", "October"], ["November", "November"], ["Disember", "December"]];
