"use client";
import { createContext, useCallback, useContext, useEffect, useState, Fragment } from "react";
import { LANG_KEY, getLang, isLang, setLangValue } from "../lib/i18n";

const Ctx = createContext({ lang: "ms", setLang: () => {} });
export const useLang = () => useContext(Ctx);

// Wraps the whole app. Changing the language re-keys `children`, so every plain t() call re-renders in the new language.
// The header controls sit outside the keyed part, so the music is never interrupted.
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
      <Fragment key={lang}>{children}</Fragment>
    </Ctx.Provider>
  );
}
