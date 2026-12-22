"use client";
import { useSyncExternalStore } from "react";
// Tiny client store: true while this browser is in a live multiplayer room (lobby, countdown or match).
// Only the bottom/desktop navigation reads it, to prevent accidental exits. Never persisted.
let locked = false; const subs = new Set();
export const setGameLock = (v) => { if (locked !== v) { locked = v; subs.forEach((f) => f()); } };
export const useGameLock = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => locked, () => false);
