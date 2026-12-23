"use client";
import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";

// Shared modal dialog. Rendered in a portal on <body> so no ancestor (stacking context, transform, overflow, animation) can displace it:
// it is fixed to the VISUAL viewport, centered, above the fixed header (z 90) and bottom navigation (z 60), at any scroll position.
// Escape and Cancel close it, Tab is trapped inside, focus returns to the opener and the page scroll position is restored.
export default function Dialog({ title, onClose, children, testid = "dialog", initialFocus = "cancel" }) {
  const ref = useRef(null);
  useEffect(() => {
    const opener = document.activeElement, y = window.scrollY, prevOv = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const box = ref.current;
    const pick = box && (box.querySelector(initialFocus === "cancel" ? "[data-autofocus]" : "button") || box.querySelector("button"));
    pick && pick.focus({ preventScroll: true });
    const key = (e) => {
      if (e.key === "Escape") { e.stopPropagation(); return onClose(); }
      if (e.key !== "Tab" || !box) return;
      const f = [...box.querySelectorAll("button, a[href], input, textarea, select, [tabindex]:not([tabindex='-1'])")].filter((x) => !x.disabled);
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && (document.activeElement === first || !box.contains(document.activeElement))) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && (document.activeElement === last || !box.contains(document.activeElement))) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", key, true);
    return () => {
      document.removeEventListener("keydown", key, true);
      document.body.style.overflow = prevOv;
      window.scrollTo(window.scrollX, y); // restore: closing must never jump the page
      opener && opener.focus && opener.isConnected && opener.focus({ preventScroll: true });
    };
  }, [onClose, initialFocus]);
  return createPortal(
    <div className="dlgback" role="presentation" onClick={onClose} data-testid={testid + "-back"}>
      <div className="dlgbox" role="dialog" aria-modal="true" aria-label={title} ref={ref} onClick={(e) => e.stopPropagation()} data-testid={testid}>
        <h2>{title}</h2>
        {children}
      </div>
    </div>,
    document.body
  );
}
