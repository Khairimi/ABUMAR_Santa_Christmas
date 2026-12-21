// Christmas Memory Match: pure game logic (no DOM) so it can be tested headlessly.
export const TYPES = ["santa", "gift", "bell", "snowman", "ornament", "tree", "star", "cane"];
export const MODES = { mudah: { pairs: 4, label: "Mudah", cols: 4 }, biasa: { pairs: 8, label: "Biasa", cols: 4 } };

function shuffle(arr, rng) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Fresh shuffle every call: both the choice of pictures and their positions change.
export function newGame(mode, rng = Math.random) {
  const pairs = MODES[mode].pairs;
  const picked = shuffle(TYPES, rng).slice(0, pairs);
  const cards = shuffle([...picked, ...picked], rng).map((type, i) => ({ id: i, type, up: false, done: false }));
  return { mode, pairs, cards, open: [], moves: 0, matched: 0, startMs: null, endMs: null, locked: false };
}

// Turn one card face-up. Returns a NEW state (or the same one if the tap is ignored).
export function flip(s, i, nowMs) {
  const c = s.cards[i];
  if (!c || s.locked || c.up || c.done || s.endMs) return s;
  const cards = s.cards.map((x, k) => (k === i ? { ...x, up: true } : x));
  const n = { ...s, cards, open: [...s.open, i], startMs: s.startMs ?? nowMs };
  if (n.open.length === 2) {
    n.moves = s.moves + 1;
    const [a, b] = n.open;
    if (cards[a].type === cards[b].type) {
      n.cards = cards.map((x, k) => (k === a || k === b ? { ...x, done: true } : x));
      n.matched = s.matched + 1;
      n.open = [];
      if (n.matched === s.pairs) n.endMs = nowMs;
    } else {
      n.locked = true; // wait for resolveMismatch (the UI calls it after a short pause)
    }
  }
  return n;
}

export function resolveMismatch(s) {
  if (!s.locked) return s;
  const cards = s.cards.map((x, k) => (s.open.includes(k) ? { ...x, up: false } : x));
  return { ...s, cards, open: [], locked: false };
}

export const seconds = (s) => (s.endMs && s.startMs ? Math.max(0, Math.round((s.endMs - s.startMs) / 1000)) : 0);

// pairs*100, minus 5 per extra move beyond the minimum, minus 1 per second. Never below 10.
export function score(s) {
  const extra = Math.max(0, s.moves - s.pairs);
  return Math.max(10, s.pairs * 100 - extra * 5 - seconds(s));
}
