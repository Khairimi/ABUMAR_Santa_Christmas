# Phase 1: switching BM/EN must not reset anything (no remount). Fresh server on BASE.
import os, json, urllib.request
from playwright.sync_api import sync_playwright
BASE=os.environ.get("BASE","http://localhost:4500"); P=F=0
def ok(c,m):
    global P,F
    if c: P+=1; print("  PASS",m)
    else: F+=1; print("  FAIL",m)
def sw(pg,l):
    pg.locator("[data-testid=lang-toggle]").click(); pg.locator(f"[data-testid=lang-{l}]").click(); pg.wait_for_timeout(500)
with sync_playwright() as p:
    br=p.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--no-sandbox"])
    c=br.new_context(viewport={"width":375,"height":812},has_touch=True,is_mobile=True); pg=c.new_page(); errs=[]; pg.on("pageerror",lambda e:errs.append(str(e)))
    print("== Home form + countdown")
    pg.goto(BASE+"/"); pg.wait_for_selector("#nama"); pg.wait_for_function("document.querySelectorAll('#nama option').length>20")
    pg.select_option("#nama",label="Papa"); pg.fill("#kod","12"); pg.evaluate("window.__mark=7; document.querySelector('#kod').dataset.x='keep'")
    cd0=pg.inner_text("[data-testid=countdown], .countdown") if pg.locator("[data-testid=countdown], .countdown").count() else ""
    sw(pg,"en")
    ok(pg.input_value("#kod")=="12" and pg.eval_on_selector("#nama","e=>e.selectedOptions[0].textContent")=="Papa","typed code and chosen name survive the switch to English")
    ok(pg.evaluate("document.querySelector('#kod').dataset.x")=="keep","the input element was not remounted (DOM node kept)")
    ok(pg.evaluate("window.__mark")==7,"no page reload")
    ok("Choose your name" in pg.inner_text("body"),"text is English")
    pg.wait_for_timeout(2100)
    sw(pg,"ms"); ok(pg.input_value("#kod")=="12" and "Pilih nama anda" in pg.inner_text("body"),"switch back to Malay: value kept, text Malay")
    ok(pg.evaluate("Object.keys(localStorage).concat(Object.keys(sessionStorage)).filter(k=>/recipient|assign|penerima|santa-result/i.test(k)).length")==0,"no gift assignment data in browser storage")
    print("== Catcher mid-game")
    pg.goto(BASE+"/bermain?test=1"); pg.locator("[data-testid=acard-catcher]").click(); pg.locator("[data-testid=sheet-play]").click(); pg.wait_for_selector("canvas"); pg.click("button:has-text('Mula Main')"); pg.wait_for_function("window.__SS_TEST__ && window.__SS_TEST__.state() && window.__SS_TEST__.state().t>0.2")
    pg.wait_for_timeout(1500); s0=pg.evaluate("window.__SS_TEST__.state().t")
    sw(pg,"en"); s1=pg.evaluate("window.__SS_TEST__.state()")
    ok(not s1["over"] and s1["t"]>=s0,f"Catcher keeps running through the language switch (t {s0:.1f}->{s1['t']:.1f})")
    pg.wait_for_timeout(800); ok(pg.evaluate("window.__SS_TEST__.state().t")>s1["t"],"timer keeps advancing")
    print("== Memory mid-game")
    pg.goto(BASE+"/bermain"); pg.locator("[data-testid=acard-memory]").click(); pg.locator("[data-testid=sheet-play]").click(); pg.click("button:has-text('Mudah'), button:has-text('Easy')"); pg.wait_for_selector("[data-testid=grid] button")
    pg.locator("[data-testid=grid] button").nth(0).click(); pg.wait_for_timeout(200); mv=pg.inner_text("[data-testid=moves]")
    sw(pg,"ms"); ok(pg.locator("[data-testid=grid] button").count()>=8 and pg.inner_text("[data-testid=moves]")==mv,"Memory board and move count kept")
    print("== Dice room: membership, host settings")
    ctx2=br.new_context(viewport={"width":375,"height":812}); pl=ctx2.new_page()
    pg.goto(BASE+"/bermain/dadu"); pg.wait_for_function("document.querySelectorAll('#r-pid option').length>=24"); pg.select_option("#r-pid",label="Aunty Teya")
    pg.locator("[data-testid=room-create]").dispatch_event("click"); pg.wait_for_selector("[data-testid=room-code]"); code=pg.inner_text("[data-testid=room-code]")
    pl.goto(BASE+"/bermain/dadu"); pl.wait_for_function("document.querySelectorAll('#r-pid option').length>=24"); pl.select_option("#r-pid",label="Mami"); pl.fill("#r-code",code); pl.locator("[data-testid=room-join]").dispatch_event("click"); pl.wait_for_selector("[data-testid=lobby]")
    pg.fill("#s-target","77")  # typed but NOT saved
    sw(pg,"en"); sw(pl,"en")
    ok(pg.input_value("#s-target")=="77","host's unsaved setting (77) kept")
    ok(pg.inner_text("[data-testid=room-code]")==code and pg.locator("[data-testid=room-start]").count()==1,"host still in the same room, still host")
    ok("Mami" in pg.inner_text("[data-testid=lobby]") and pl.locator("[data-testid=lobby]").count()==1,"player still a member; lobby unchanged")
    pg.locator("[data-testid=room-start]").dispatch_event("click"); pg.wait_for_selector("[data-testid=dice-board]"); pl.wait_for_selector("[data-testid=dice-board]",timeout=8000)
    sw(pl,"ms"); sw(pg,"ms")
    ok(pg.locator("[data-testid=dice-board]").count()==1 and pl.locator("[data-testid=dice-board]").count()==1,"mid-game: both still on the board")
    ok(pl.evaluate("localStorage.getItem('ssgame-room-session')") is not None,"room session kept")
    print("== Leaderboard filter + selected name")
    pg.goto(BASE+"/papan-markah"); pg.wait_for_selector("[data-testid=filter-select]"); pg.select_option("[data-testid=filter-select]","dice"); pg.wait_for_function("document.querySelectorAll('#pidq option').length>=24"); pg.select_option("#pidq",label="Ira")
    sw(pg,"en"); ok(pg.locator("[data-testid=section-dice]").is_visible() and not pg.locator("[data-testid=section-catcher]").is_visible(),"filter tab kept"); ok(pg.eval_on_selector("#pidq","e=>e.selectedOptions[0].textContent")=="Ira","selected participant kept")
    ok(not errs,"no JS errors "+str(errs[:2])); br.close()
print(f"\n{P} passed, {F} failed"); raise SystemExit(1 if F else 0)
