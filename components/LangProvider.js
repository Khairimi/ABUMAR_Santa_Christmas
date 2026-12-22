"use client";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { LANG_KEY, getLang, isLang, setLangValue } from "../lib/i18n";

const Ctx = createContext({ lang: "ms", setLang: () => {} });
export const useLang = () => useContext(Ctx);

// Components that call t() also call useLang(), so a language change re-renders them in place (no remount):
// game, form, room and timer state is kept.
export default function LangProvider({ controls, children }) {
  const [lang, set] = useState("ms");
  const apply = useCallback((l) => {
    if (!isLang(l)) return;
    setLangValue(l);
    try { document.documentElement.lang = l; } catch {}
    set(l);
  }, []);
  useEffect(() => { // restore the saved choice after hydration (the server always renders Malay)
    let saved = "ms";
    try { saved = localStorage.getItem(LANG_KEY) || "ms"; } catch {}
    if (saved !== getLang()) apply(saved);
  }, [apply]);
  const setLang = useCallback((l) => { try { localStorage.setItem(LANG_KEY, l); } catch {} apply(l); }, [apply]);
  return (
    <Ctx.Provider value={{ lang, setLang }}>
      {controls}
      {children}
    </Ctx.Provider>
  );
}
