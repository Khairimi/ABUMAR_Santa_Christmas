"use client";
// Short confetti burst on a temporary full-screen canvas. Skipped when the user prefers reduced motion.
export function fireConfetti({ count = 140, ms = 2600, z = 90, palette = null } = {}) {
  if (typeof window === "undefined") return;
  if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const cv = document.createElement("canvas");
  cv.setAttribute("aria-hidden", "true");
  cv.dataset.confetti = "1";
  Object.assign(cv.style, { position: "fixed", inset: "0", width: "100%", height: "100%", pointerEvents: "none", zIndex: String(z) });
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  cv.width = Math.floor(window.innerWidth * dpr);
  cv.height = Math.floor(window.innerHeight * dpr);
  document.body.appendChild(cv);
  const c = cv.getContext("2d");
  c.scale(dpr, dpr);
  const colors = palette || ["#A43131", "#20543C", "#C9A45C", "#FFFFFF", "#E8C97A", "#D96C6C"];
  const w = window.innerWidth;
  const ps = Array.from({ length: count }, () => ({
    x: w / 2 + (Math.random() - 0.5) * 80,
    y: window.innerHeight * 0.45,
    vx: (Math.random() - 0.5) * 11,
    vy: -4 - Math.random() * 10,
    s: 5 + Math.random() * 6,
    r: Math.random() * 6,
    vr: (Math.random() - 0.5) * 0.4,
    c: colors[Math.floor(Math.random() * colors.length)],
  }));
  const t0 = performance.now();
  let raf;
  (function frame(now) {
    const t = now - t0;
    c.clearRect(0, 0, window.innerWidth, window.innerHeight);
    for (const p of ps) {
      p.vy += 0.28; p.vx *= 0.995;
      p.x += p.vx; p.y += p.vy; p.r += p.vr;
      c.save();
      c.globalAlpha = Math.max(0, 1 - t / ms);
      c.translate(p.x, p.y); c.rotate(p.r);
      c.fillStyle = p.c;
      c.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2);
      c.restore();
    }
    if (t < ms) raf = requestAnimationFrame(frame);
    else cv.remove();
  })(t0);
  return () => { cancelAnimationFrame(raf); cv.remove(); };
}
