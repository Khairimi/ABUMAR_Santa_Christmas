"use client";
// Remembers which family member this device last picked (an id such as "p05", never a typed name).
const KEY = "ss26_pid";
export const getPid = () => { try { return localStorage.getItem(KEY) || ""; } catch { return ""; } };
export const setPid = (pid) => { try { if (pid) localStorage.setItem(KEY, pid); } catch {} };
