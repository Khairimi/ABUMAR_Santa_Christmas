// Gift Catcher: pure game engine (no DOM) so it can be tested headlessly.
// Logical playfield is W x H; the canvas scales it to the screen.
export const W = 360;
export const H = 480;
export const DURATION = 30; // seconds
export const BASKET_W = 76;
export const BASKET_Y = H - 62; // top of Santa
export const GIFT = 30;
const KEY_SPEED = 330; // px/s when using arrow keys or on-screen buttons
const DRAG_SPEED = 1100; // px/s chase speed toward a dragged finger

export const TYPES = [
  { id: "red", pts: 10, body: "#A43131", ribbon: "#F9F5EB" },
  { id: "green", pts: 10, body: "#20543C", ribbon: "#C9A45C" },
  { id: "blue", pts: 10, body: "#2F5D8C", ribbon: "#FFFFFF" },
  { id: "gold", pts: 25, body: "#C9A45C", ribbon: "#A43131" },
];

export function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Difficulty rises gradually: gifts fall faster and appear more often.
export function difficulty(t) {
  const k = Math.min(1, Math.max(0, t / DURATION));
  return { speed: 120 + 140 * k, interval: 1.0 - 0.55 * k };
}

export function createState(rng = Math.random) {
  return { t: 0, score: 0, caught: 0, missed: 0, basketX: W / 2, gifts: [], spawnIn: 0.5, nextId: 1, over: false, rng, events: [] };
}

// input: { dir: -1 | 0 | 1, targetX: number | null }. Returns the same (mutated) state.
export function step(s, dt, input = {}) {
  if (s.over) return s;
  s.events = [];
  const half = BASKET_W / 2;
  if (typeof input.targetX === "number") {
    const d = input.targetX - s.basketX;
    const mv = Math.min(Math.abs(d), DRAG_SPEED * dt);
    s.basketX += Math.sign(d) * mv;
  } else if (input.dir) {
    s.basketX += input.dir * KEY_SPEED * dt;
  }
  s.basketX = Math.min(W - half, Math.max(half, s.basketX));

  s.t += dt;
  const d = difficulty(s.t);
  s.spawnIn -= dt;
  while (s.spawnIn <= 0 && s.t < DURATION) {
    const gold = s.rng() < 0.15;
    const type = gold ? TYPES[3] : TYPES[Math.floor(s.rng() * 3)];
    s.gifts.push({ id: s.nextId++, x: GIFT / 2 + s.rng() * (W - GIFT), y: -GIFT, type, vy: d.speed * (0.9 + 0.2 * s.rng()), rot: (s.rng() - 0.5) * 0.6 });
    s.spawnIn += d.interval;
  }

  const keep = [];
  for (const g of s.gifts) {
    g.y += g.vy * dt;
    const caught = g.y + GIFT / 2 >= BASKET_Y && g.y - GIFT / 2 <= BASKET_Y + 30 && Math.abs(g.x - s.basketX) <= half + GIFT / 2 - 6;
    if (caught) {
      s.score += g.type.pts;
      s.caught++;
      s.events.push({ type: "catch", x: g.x, y: g.y, pts: g.type.pts });
    } else if (g.y - GIFT / 2 > H) {
      s.missed++; // a miss never ends the game
      s.events.push({ type: "miss" });
    } else keep.push(g);
  }
  s.gifts = keep;
  if (s.t >= DURATION) { s.t = DURATION; s.over = true; }
  return s;
}
