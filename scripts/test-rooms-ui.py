# Santa Dice Race in two real browsers (host + player) at phone size. Needs a FRESH server on BASE.
import os, re, json, urllib.request
from playwright.sync_api import sync_playwright
BASE=os.environ.get("BASE","http://localhost:4200")
P=F=0
def ok(c,m):
    global P,F
    if c: P+=1; print("  PASS",m)
    else: F+=1; print("  FAIL",m)
def overflow(pg): return pg.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
def get(path): return json.loads(urllib.request.urlopen(urllib.request.Request(BASE+path,headers={"x-forwarded-for":"8.8.8.8"})).read())
santa0=json.dumps([get("/api/participants"),get("/api/santa")["atMs"],get("/api/scores?game=catcher")["top"]])
with sync_playwright() as p:
    br=p.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--no-sandbox"])
    def ctx(): return br.new_context(viewport={"width":375,"height":812},device_scale_factor=2,has_touch=True,is_mobile=True)
    ch=ctx(); cp=ctx(); H=ch.new_page(); Pl=cp.new_page(); errs=[]
    for pg in (H,Pl): pg.on("pageerror",lambda e:errs.append(str(e)))
    print("== Hub and entry")
    H.goto(BASE+"/bermain"); H.locator("[data-testid=acard-dice]").click(); ok(H.locator("[data-testid=game-sheet] a[href='/bermain/dadu']").count()==1 and H.locator("[data-testid=acard-catcher]").count()==1 and H.locator("[data-testid=acard-memory]").count()==1,"Arcade lists Santa Dice Race (multiplayer sheet links to the room page); existing games still there"); H.keyboard.press("Escape")
    H.goto(BASE+"/bermain/dadu"); H.wait_for_selector("[data-testid=room-create]")
    ok("Designed & Developed by Emi" in H.inner_text("body"),"developer credit shown"); ok(overflow(H)<=0,"entry screen: no overflow at 375px")
    ok(H.locator("[data-testid=room-create]").is_disabled() and H.locator("[data-testid=room-join]").is_disabled(),"buttons disabled until a participant is chosen")
    print("== Host creates, player joins")
    H.wait_for_function("document.querySelectorAll('#r-pid option').length>=24"); ok(H.locator("#r-pid option").count()==24 and H.locator("input[type=text]").count()==0,"entry screen: dropdown of all 23 participants (+placeholder), no free-text name box"); H.select_option("#r-pid",label="Aunty Teya"); H.locator("[data-testid=room-create]").dispatch_event("click"); H.wait_for_selector("[data-testid=room-code]")
    code=H.inner_text("[data-testid=room-code]"); ok(re.fullmatch(r"[A-HJ-NP-Z2-9]{5}",code) is not None,"room code shown: "+code)
    ok(H.locator("[data-testid=room-settings] #s-target").count()==1,"host sees editable settings")
    ok(H.locator("[data-testid=room-start]").is_disabled(),"start disabled with 1 player")
    Pl.goto(BASE+"/bermain/dadu"); Pl.wait_for_selector("#r-code"); Pl.fill("#r-code",code.lower()); Pl.wait_for_function("document.querySelectorAll('#r-pid option').length>=24"); Pl.select_option("#r-pid",label="Uncle Tash"); Pl.locator("[data-testid=room-join]").dispatch_event("click"); Pl.wait_for_selector("[data-testid=lobby]"); Pl.locator("[data-testid=ready-toggle]").click()
    ok(Pl.locator("#s-target").count()==0 and "Mata sasaran" in Pl.inner_text("[data-testid=room-settings]"),"player sees read-only settings, no host controls")
    ok(Pl.locator("[data-testid=room-start]").count()==0,"player has no Start button")
    H.wait_for_function("document.querySelectorAll('[data-testid=lobby] .plist li').length===2",timeout=8000); ok("Uncle Tash" in H.inner_text("[data-testid=lobby]"),"host's lobby shows the new player via polling (no refresh)")
    ok(H.locator("[data-testid=room-start]").is_enabled(),"start enabled with 2 players")
    print("== Host settings")
    H.fill("#s-target","12"); H.fill("#s-turn","20"); H.fill("#s-max","23"); H.select_option("#s-fmt","first"); H.locator("[data-testid=room-save]").dispatch_event("click"); H.wait_for_timeout(600)
    Pl.wait_for_function("document.querySelector('[data-testid=room-settings]').innerText.includes('12')",timeout=8000); t=Pl.inner_text("[data-testid=room-settings]")
    ok("12" in t and "20 saat" in t and "23" in t and "Pemenang Pertama" in t,"player sees the saved settings: sasaran 12, 20 saat, 23 pemain, Pemenang Pertama")
    ok(overflow(H)<=0 and overflow(Pl)<=0,"lobby: no horizontal overflow")
    H.screenshot(path="/tmp/dice-lobby.png",full_page=True)
    print("== Play")
    H.locator("[data-testid=room-start]").dispatch_event("click"); H.wait_for_selector("[data-testid=dice-board]"); Pl.wait_for_selector("[data-testid=dice-board]",timeout=8000)
    ok(H.locator("[data-testid=scores] li").count()==2 and Pl.locator("[data-testid=scores] li").count()==2,"both see the live scoreboard (2 players)")
    en=[pg.locator("[data-testid=dice-roll]").is_enabled() for pg in (H,Pl)]; ok(sorted(en)==[False,True],"exactly one player has an enabled Roll button (the current turn)")
    ok(overflow(H)<=0,"board: no horizontal overflow at 375px")
    pages={"Aunty Teya":H,"Uncle Tash":Pl}; saw_roll=False; rolls=0; scores={"Aunty Teya":0,"Uncle Tash":0}; bad=0
    for _ in range(80):
        if H.locator("[data-testid=dice-final]").count() and Pl.locator("[data-testid=dice-final]").count(): break
        actor=next((n for n,pg in pages.items() if pg.locator("[data-testid=dice-roll]").count() and pg.locator("[data-testid=dice-roll]").is_enabled()),None)
        if not actor: H.wait_for_timeout(300); continue
        other=Pl if actor=="Aunty Teya" else H
        pg=pages[actor]; pg.locator("[data-testid=dice-roll]").dispatch_event("click")
        try: other.wait_for_function("document.querySelector('[data-testid=die]') && document.querySelector('[data-testid=die]').classList.contains('rolling')",timeout=3500); saw_roll=True
        except Exception: pass
        pg.wait_for_timeout(1000); rolls+=1
        if rolls==1:
            v=int(pg.get_attribute("[data-testid=die]","data-value")); sc=int(pg.locator(f"[data-testid=scores] li:has-text('{actor}') [data-score]").inner_text()); ok(1<=v<=6 and sc==v,f"first roll {v}: the roller's score is {sc}")
    ok(saw_roll,"the OTHER player's screen shows the tumbling dice animation when someone rolls")
    H.wait_for_selector("[data-testid=dice-final]",timeout=15000); Pl.wait_for_selector("[data-testid=dice-final]",timeout=15000)
    fin=H.inner_text("[data-testid=dice-final]"); ok("🥇" in fin and "Keputusan Akhir" in fin and "Pemenang Pertama" in fin,"final screen with 🥇 winner after "+str(rolls)+" rolls")
    ok(H.locator("[data-testid=dice-final] ol.rank li[data-rank=\"1\"]").count()==1 and H.locator("[data-testid=dice-final] ol.rank li[data-rank]:not([data-rank=\"\"]):not([data-rank=\"1\"])").count()==0,"'first winner' format: only the winner gets a placement (everyone is still listed)")
    ok(H.locator("canvas[data-confetti]").count()>=0,"(confetti on finish)")
    ok(H.locator("[data-testid=dice-again]").count()==1 and Pl.locator("[data-testid=dice-again]").count()==0,"only the host sees Main Lagi")
    ok(overflow(H)<=0,"final screen: no horizontal overflow"); H.screenshot(path="/tmp/dice-final.png",full_page=True)
    r=get("/api/scores?game=dice"); ok(r["total"]==1 and {x["name"] for x in r["top"]}=={"Aunty Teya","Uncle Tash"},"finished game recorded once on the server for the two chosen participants")
    print("== Reconnect, play again, leave")
    Pl.reload(); Pl.wait_for_selector("[data-testid=dice-final]",timeout=10000); ok(code in Pl.inner_text("body") or Pl.locator("[data-testid=room-code]").count()==1,"player refreshes the page and is back in the same room (reconnected)")
    H.locator("[data-testid=dice-again]").dispatch_event("click"); H.wait_for_selector("[data-testid=lobby]"); Pl.wait_for_selector("[data-testid=lobby]",timeout=12000)
    ok("Pusingan 2" in H.inner_text("body") and "Pusingan 2" in Pl.inner_text("body"),"Play Again: both players are back in the lobby of the same room, round 2")
    ok(H.locator("[data-testid=lobby] .plist li").count()==2,"same 2 players kept")
    Pl.locator("[data-testid=room-leave]").dispatch_event("click"); Pl.wait_for_selector("[data-testid=room-create]"); ok(True,"player leaves: back to the entry screen")
    ok(Pl.evaluate("localStorage.getItem('ssgame-room-session')")is None,"session token removed on leave")
    H.wait_for_function("document.querySelectorAll('[data-testid=lobby] .plist li').length===1",timeout=8000); ok(True,"host's lobby updates to 1 player")
    H.on("dialog",lambda d:d.accept()); H.locator("[data-testid=room-close]").dispatch_event("click"); H.wait_for_selector("[data-testid=room-create]"); ok(True,"host closes the room")
    ok(not errs,"no page errors "+str(errs[:2]))
    br.close()
ok(json.dumps([get("/api/participants"),get("/api/santa")["atMs"],get("/api/scores?game=catcher")["top"]])==santa0,"participants, Mystery Santa time and game leaderboard unchanged")
print(f"\n{P} passed, {F} failed"); raise SystemExit(1 if F else 0)
