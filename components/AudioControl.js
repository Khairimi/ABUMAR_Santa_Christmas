"use client";

import { useEffect } from "react";
import { initAudio, useAudio } from "../lib/sound";

// Floating sound button, always on screen so anyone can silence everything in one tap.
// It lives in the root layout, so the music carries on while moving between pages.
export default function AudioControl() {
  const { on, playing, toggle } = useAudio();
  useEffect(() => initAudio(), []);
  return (
    <button
      type="button"
      className={"audiobtn" + (on ? "" : " off")}
      onClick={toggle}
      aria-pressed={on}
      aria-label={on ? "Matikan semua bunyi dan muzik" : "Hidupkan muzik dan bunyi"}
      data-testid="audio-toggle"
      data-playing={playing ? "1" : "0"}
    >
      <span className="audiobtn-icon" aria-hidden="true">{on ? "🔊" : "🔇"}</span>
      <span className="audiobtn-label">{on ? "Bunyi" : "Senyap"}</span>
    </button>
  );
}
