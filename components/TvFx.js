"use client";
// Festive background for the Event TV ONLY: a few CSS-transform snowflakes/snowballs and an occasional small original sleigh.
// Pure decoration behind the content (pointer-events: none, aria-hidden), no images or video. Disabled by prefers-reduced-motion
// (see CSS), by the Effects switch, and paused while the tab is hidden.
const FLAKES = Array.from({ length: 22 }, (_, i) => ({ left: (i * 37 + 11) % 100, size: 5 + ((i * 5) % 9), dur: 15 + ((i * 7) % 12), delay: -((i * 3) % 15), dx: ((i * 13) % 50) - 25, ball: i % 5 === 0 }));
export default function TvFx() {
  return (
    <div className="tvfx" aria-hidden="true" data-testid="tv-fx">
      {FLAKES.map((f, i) => <i key={i} className={"tvflake" + (f.ball ? " ball" : "")} style={{ left: f.left + "%", width: f.size, height: f.size, animationDuration: f.dur + "s", animationDelay: f.delay + "s", "--dx": f.dx + "px" }} />)}
      <div className="tvsleigh" data-testid="tv-sleigh">
        <svg viewBox="0 0 120 50" width="100%" height="100%" focusable="false">
          <path d="M8 34 Q6 22 18 22 H70 Q80 22 82 30 L84 34 Z" fill="#691A2C" /><path d="M4 40 H90 Q96 40 96 34" stroke="#D9BA76" strokeWidth="3" fill="none" strokeLinecap="round" />
          <path d="M18 22 V16 H34 V22" fill="#8c2a3f" /><circle cx="58" cy="17" r="7" fill="#FFE1D2" /><path d="M51 15 Q58 5 65 15 Z" fill="#691A2C" /><rect x="40" y="12" width="12" height="10" rx="4" fill="#D9BA76" />
          <path d="M96 34 H112" stroke="#173F30" strokeWidth="1.5" /><ellipse cx="116" cy="30" rx="6" ry="4" fill="#8a5a12" /><path d="M118 25 l3 -6 m-1 7 l4 -4" stroke="#8a5a12" strokeWidth="1.5" fill="none" strokeLinecap="round" />
        </svg>
      </div>
    </div>
  );
}
