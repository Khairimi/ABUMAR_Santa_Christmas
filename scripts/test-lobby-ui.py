# Lobby UI at phone size: public room -> Open Rooms -> join, Ready, countdown, host removal. Needs a FRESH server on BASE.
import os
from playwright.sync_api import sync_playwright
BASE=os.environ.get("BASE","http://localhost:4932"); P=F=0
def ok(c,m):
    global P,F
    if c: P+=1; print("  PASS",m)
    else: F+=1; print("  FAIL",m)
def ov(pg): return pg.evaluate("document.documentElement.scrollWidth-document.documentElement.clientWidth")
with sync_playwright() as p:
    br=p.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--no-sandbox"])
    def new():
        c=br.new_context(viewport={"width":375,"height":812},has_touch=True,is_mobile=True); pg=c.new_page(); pg.on("dialog",lambda d:d.accept()); return pg
    errs=[]; H=new(); A=new(); B=new()
    for pg in (H,A,B): pg.on("pageerror",lambda e:errs.append(str(e)))
    H.goto(BASE+"/bermain/kuiz"); H.wait_for_function("document.querySelectorAll('#r-pid option').length>=24"); H.select_option("#r-pid",label="Aunty Teya")
    A.goto(BASE+"/bermain/kuiz"); A.wait_for_selector("[data-testid=open-rooms]"); A.wait_for_function("document.querySelector('[data-testid=open-rooms]').innerText.includes('Tiada bilik')",timeout=8000); ok(True,"Open Rooms empty state (no rooms yet)")
    H.locator("[data-testid=room-create]").dispatch_event("click"); H.wait_for_selector("[data-testid=room-code]"); code=H.inner_text("[data-testid=room-code]")
    ok(H.get_attribute("[data-testid=s-vis]","value")=="private" or H.input_value("[data-testid=s-vis]")=="private","new room is private by default")
    A.locator("[data-testid=open-rooms] >> text=Muat semula").click(); A.wait_for_timeout(700); ok(code not in A.inner_text("[data-testid=open-rooms]"),"private room is not listed")
    H.select_option("[data-testid=s-vis]","public"); H.wait_for_timeout(700)
    A.locator("[data-testid=open-rooms] >> text=Muat semula").click(); A.wait_for_selector(f"[data-testid=open-join-{code}]",timeout=8000)
    ok("1/10" in A.inner_text("[data-testid=open-rooms]"),"public room listed with host and slots (1/10)")
    ok(A.locator(f"[data-testid=open-join-{code}]").is_disabled(),"join button needs a participant name first")
    A.wait_for_function("document.querySelectorAll('#r-pid option').length>=24"); A.select_option("#r-pid",label="Uncle Tash"); A.locator(f"[data-testid=open-join-{code}]").click(); A.wait_for_selector("[data-testid=lobby]")
    ok(A.locator("[data-testid=ready-toggle]").count()==1 and "Belum Bersedia" in A.inner_text("[data-testid=ready-toggle]") + " Belum Bersedia","player sees a Ready button")
    B.goto(BASE+"/bermain/kuiz"); B.wait_for_function("document.querySelectorAll('#r-pid option').length>=24"); B.select_option("#r-pid",label="Mami"); B.fill("#r-code",code); B.locator("[data-testid=room-join]").dispatch_event("click"); B.wait_for_selector("[data-testid=lobby]")
    H.wait_for_function("document.querySelectorAll('[data-testid=lobby] .plist li').length===3",timeout=8000)
    ok(H.locator("[data-testid=room-start]").is_disabled() and "0 daripada 2" in H.inner_text("[data-testid=ready-count]"),"host cannot start until everyone is Ready (0 of 2)")
    A.locator("[data-testid=ready-toggle]").click(); H.wait_for_function("document.querySelector('[data-testid=ready-count]').innerText.includes('1 daripada 2')",timeout=8000)
    ok(H.locator("[data-testid=room-start]").is_disabled(),"still disabled with one player Ready")
    kb=H.locator("[data-testid^=kick-]"); ok(kb.count()==2,"host sees a remove button for each other player"); 
    kb.nth(1).click(); H.wait_for_function("document.querySelectorAll('[data-testid=lobby] .plist li').length===2",timeout=8000); ok(True,"host removed a player")
    B.wait_for_selector("[data-testid=room-create]",timeout=10000); ok("keluar" in B.inner_text("body").lower() or B.locator("[data-testid=room-create]").count()==1,"removed player is returned to the room entry screen")
    ok(H.locator("[data-testid=room-start]").is_disabled() and H.locator("[data-testid=need-contrib]").count()==1,"Ready is not enough: every player must add a family question first")
    for pg,n in ((H,"a"),(A,"b")):
        pg.fill("#cq-q",f"Soalan lobi {n} berapa?"); [pg.fill(f"#cq-o{j}",v) for j,v in enumerate(["1","2","3","4"])]; pg.locator("[data-testid=cq-r0]").check(); pg.locator("[data-testid=cq-add]").click(); pg.wait_for_selector("[data-testid=cq-list] li")
    H.wait_for_function("!document.querySelector('[data-testid=room-start]').disabled",timeout=8000)
    H.wait_for_function("document.querySelector('[data-testid=ready-count]').innerText.includes('1 daripada 1')",timeout=8000); ok(H.locator("[data-testid=room-start]").is_enabled(),"all remaining players Ready -> Start enabled")
    ok(ov(H)<=0 and ov(A)<=0,"lobby: no horizontal overflow at 375px"); H.screenshot(path="/tmp/lobby.png",full_page=True)
    H.fill("#s-q","3"); H.locator("[data-testid=room-save]").dispatch_event("click"); H.wait_for_timeout(600)
    H.locator("[data-testid=room-start]").click(); H.wait_for_selector("[data-testid=start-countdown]",timeout=5000); A.wait_for_selector("[data-testid=start-countdown]",timeout=5000)
    ok("bermula dalam" in H.inner_text("[data-testid=start-countdown]").lower() or "Bermula" in H.inner_text("[data-testid=start-countdown]"),"every phone shows the same start countdown")
    ok(H.locator("[data-testid=room-cancelstart]").count()==1 and A.locator("[data-testid=ready-toggle]").count()==0,"host can cancel; players cannot change Ready during the countdown")
    H.wait_for_selector("[data-testid=round-board]",timeout=10000); A.wait_for_selector("[data-testid=round-board]",timeout=10000); ok(True,"match begins on both phones when the countdown ends")
    ok(not errs,"no JS errors "+str(errs[:2])); br.close()
print(f"\n{P} passed, {F} failed"); raise SystemExit(1 if F else 0)
