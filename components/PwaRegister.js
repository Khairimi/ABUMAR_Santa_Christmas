"use client";
import { useEffect } from "react";
// Registers the safe static-asset service worker in production only. It never forces a reload.
export default function PwaRegister() {
  useEffect(() => { if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {}); }, []);
  return null;
}
