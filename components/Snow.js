// Subtle falling confetti (pure CSS, 22 specks). Hidden when the user prefers reduced motion.
const FLAKES = Array.from({ length: 22 }, (_, i) => ({
  left: (i * 47) % 100,
  size: 4 + ((i * 7) % 6),
  dur: 11 + ((i * 5) % 10),
  delay: -((i * 3.1) % 18),
  drift: ((i * 13) % 40) - 20,
  op: 0.35 + ((i * 11) % 40) / 100,
}));

export default function Snow() {
  return (
    <div className="snow" aria-hidden="true">
      {FLAKES.map((f, i) => (
        <span
          key={i}
          style={{ left: f.left + "%", width: f.size, height: f.size, opacity: f.op, animationDuration: f.dur + "s", animationDelay: f.delay + "s", "--drift": f.drift + "px" }}
        />
      ))}
    </div>
  );
}
