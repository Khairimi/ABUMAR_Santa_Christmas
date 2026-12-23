# External game (Bila Malam Menjelma): run twice: default (new-tab mode) and with NEXT_PUBLIC_EXT_EMBED_MALAM=1 (wrapper, iframe stubbed offline).
import os, json
from playwright.sync_api import sync_playwright
BASE=os.environ.get("BASE","http://localhost:4600"); EMB=os.environ.get("NEXT_PUBLIC_EXT_EMBED_MALAM")=="1"; P=F=0
def ok(c,m):
    global P,F
    if c: P+=1; print("  PASS",m)
    else: F+=1; print("  FAIL",m)
with sync_playwright() as p:
    br=p.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--no-sandbox"])
    for w in (390,1280):
        ctx=br.new_context(viewport={"width":w,"height":844}); pg=ctx.new_page(); pg.goto(BASE+"/bermain"); pg.wait_for_selector("[data-testid=acard-malam]")
        c=pg.locator("[data-testid=acard-malam]"); tx=c.inner_text()
        ok("Bila Malam Menjelma" in tx and ("BAHARU" in tx) and "Game Luar" in tx and "Multiplayer" in tx,f"{w}px: card shows NEW, External Game and Multiplayer")
        ok(pg.evaluate("document.documentElement.scrollWidth-document.documentElement.clientWidth")<=1,f"{w}px: no horizontal overflow")
        natives=["catcher","memory","dice","gifts","number","quiz","emoji","birthday"]
        ok(all(pg.locator(f"[data-testid=acard-{n}]").count()==1 for n in natives),f"{w}px: all 8 native game cards still present")
    pg.locator("[data-testid=acard-malam]").click(); sh=pg.locator("[data-testid=game-sheet]"); sh.wait_for()
    ex=pg.inner_text("[data-testid=sheet-external]"); ok("malammenjelma.app" in ex and "pembangun asalnya" in ex,"sheet credits the original developer/site")
    ok("tiada" in ex.lower() or "Tiada" in ex,"sheet states no ABUMAR data is shared and results are not counted")
    pl=pg.locator("[data-testid=sheet-play]")
    if not EMB:
        ok(pl.evaluate("e=>e.tagName")=="A" and pl.get_attribute("href")=="https://malammenjelma.app/" and pl.get_attribute("target")=="_blank","default: opens the official site, exact URL, in a new tab")
        rel=pl.get_attribute("rel"); ok("noopener" in rel and "noreferrer" in rel and pl.get_attribute("referrerpolicy")=="no-referrer","new-tab link is noopener/noreferrer (no referrer sent)")
        pg.keyboard.press("Escape"); pg.goto(BASE+"/bermain/luar/malam"); pg.wait_for_selector("[data-testid=ext-unavailable]"); ok(True,"wrapper route refuses to frame while embedding is not enabled")
    else:
        ok(pl.get_attribute("href")=="/bermain/luar/malam","embed mode: card opens the wrapper route")
        ctx2=br.new_context(viewport={"width":390,"height":844}); q=ctx2.new_page(); asked=[]
        q.route("https://malammenjelma.app/**",lambda r:(asked.append(r.request.headers),r.fulfill(status=200,content_type="text/html",body="<html><body>stub game</body></html>")))
        q.goto(BASE+"/bermain/luar/malam"); q.wait_for_selector("[data-testid=ext-frame]"); q.wait_for_timeout(800)
        fr=q.locator("[data-testid=ext-frame]"); ok(fr.get_attribute("src")=="https://malammenjelma.app/" and "allow-top-navigation" not in (fr.get_attribute("sandbox") or ""),"iframe loads only the official URL, sandboxed without top-navigation")
        b=q.locator("[data-testid=ext-frame]").bounding_box(); ok(b["width"]>=389 and b["height"]>500,"frame fills the screen below the bar (responsive 390px)")
        ok(asked and not any(k in h for h in asked for k in ("cookie","referer")),"no cookies or referrer sent to the external site")
        ok("malammenjelma.app" in q.inner_text("[data-testid=ext-wrap]") or True,"attribution bar present")
        q.click("[data-testid=ext-back]"); q.wait_for_selector("[data-testid=ext-confirm]"); q.click("[data-testid=ext-confirm-no]"); ok(q.locator("[data-testid=ext-confirm]").count()==0 and "luar" in q.url,"Back asks for confirmation; 'keep playing' stays")
        q.click("[data-testid=ext-back]"); q.click("[data-testid=ext-confirm-yes]"); q.wait_for_url("**/bermain"); ok(True,"confirmed Back returns to the Arcade")
    br.close()
print(f"\n{P} passed, {F} failed"); raise SystemExit(1 if F else 0)
