# Two real browsers (host + player) at phone size for the two new multiplayer games. Needs a FRESH server on BASE.
import os, re, json, urllib.request
from playwright.sync_api import sync_playwright
import sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from _ui import choose
BASE=os.environ.get("BASE","http://localhost:4800"); P=F=0
def ok(c,m):
    global P,F
    if c: P+=1; print("  PASS",m)
    else: F+=1; print("  FAIL",m)
def ov(pg): return pg.evaluate("document.documentElement.scrollWidth-document.documentElement.clientWidth")
def api(path): return json.loads(urllib.request.urlopen(urllib.request.Request(BASE+path,headers={"x-forwarded-for":"8.8.8.8"})).read())
def sw(pg,l): pg.locator("[data-testid=lang-toggle]").click(); pg.locator(f"[data-testid=lang-{l}]").click(); pg.wait_for_timeout(400)
def enter(pg,path,name,code=None):
    pg.goto(BASE+path); pg.wait_for_function("document.querySelectorAll('#r-pid option').length>=24"); choose(pg,label=name)
    if code: pg.fill("#r-code",code); pg.locator("[data-testid=room-join]").dispatch_event("click"); pg.wait_for_selector("[data-testid=lobby]"); pg.locator("[data-testid=ready-toggle]").click()
    else: pg.locator("[data-testid=room-create]").dispatch_event("click"); pg.wait_for_selector("[data-testid=room-code]")
with sync_playwright() as p:
    br=p.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--no-sandbox"])
    def ctx(): return br.new_context(viewport={"width":375,"height":812},device_scale_factor=2,has_touch=True,is_mobile=True)
    ch=ctx(); cp=ctx(); H=ch.new_page(); Pl=cp.new_page(); errs=[]
    for pg in (H,Pl): pg.on("pageerror",lambda e:errs.append(str(e)))
    print("== Arcade lists the new games")
    H.goto(BASE+"/bermain"); H.wait_for_selector("[data-testid=agrid]")
    ok(H.locator(".acard:not([data-testid=acard-malam])").count()==8,"8 playable games in the catalog")
    ok(H.locator(".acard:not([data-testid=acard-malam])[data-kind=multi]").count()==6 and H.locator(".acard:not([data-testid=acard-malam])[data-kind=single]").count()==2,"2 single-player + 6 multiplayer")
    H.locator("[data-testid=acard-gifts]").click(); sh=H.locator("[data-testid=game-sheet]"); ok("Mystery Gift Battle" in sh.inner_text() and "Multiplayer" in sh.inner_text() and "2–23" in sh.inner_text(),"gift sheet: title, Multiplayer label, 2-23 players")
    H.locator("[data-testid=sheet-play]").click(); H.wait_for_selector("[data-testid=room-create]"); ok(H.url.endswith("/bermain/hadiah"),"Play opens the Create/Join Room page")
    print("== Mystery Gift Battle (two browsers)")
    choose(H,label="Aunty Teya"); H.locator("[data-testid=room-create]").dispatch_event("click"); H.wait_for_selector("[data-testid=room-code]"); code=H.inner_text("[data-testid=room-code]")
    ok(H.locator("#s-rounds").count()==1 and H.locator("#s-max").count()==1 and H.locator("#s-turn").count()==1 and H.locator("#s-target").count()==0,"host sees rounds / max players / turn time settings (no dice settings)")
    enter(Pl,"/bermain/hadiah","Uncle Tash",code)
    ok(Pl.locator("#s-rounds").count()==0 and "Pusingan" in Pl.inner_text("[data-testid=room-settings]"),"player sees the settings read-only")
    H.wait_for_function("document.querySelectorAll('[data-testid=lobby] .plist li').length===2",timeout=8000)
    H.fill("#s-rounds","1"); H.fill("#s-turn","30"); H.locator("[data-testid=room-save]").dispatch_event("click"); H.wait_for_timeout(600)
    ok(ov(H)<=0 and ov(Pl)<=0,"lobby: no horizontal overflow")
    H.locator("[data-testid=room-start]").dispatch_event("click"); H.wait_for_selector("[data-testid=gift-board]"); Pl.wait_for_selector("[data-testid=gift-board]",timeout=8000)
    ok(H.locator(".gbox").count()==4 and H.locator(".gbox[data-open='1']").count()==0,"4 closed boxes (2 players + 2); no contents shown")
    ok(not re.search(r"[+-]\d+",H.inner_text("[data-testid=gift-board] .gboxes")),"no point values visible on closed boxes")
    ok(ov(H)<=0,"board: no horizontal overflow at 375px"); H.screenshot(path="/tmp/gift-board.png",full_page=True)
    pages={"Aunty Teya":H,"Uncle Tash":Pl}; picks=0
    for _ in range(12):
        if H.locator("[data-testid=gift-final]").count() and Pl.locator("[data-testid=gift-final]").count(): break
        actor=next((n for n,pg in pages.items() if pg.locator(".gbox:not([disabled])").count()>0),None)
        if not actor: H.wait_for_timeout(300); continue
        other=Pl if actor=="Aunty Teya" else H; pg=pages[actor]
        if picks==0:
            ok(other.locator(".gbox:not([disabled])").count()==0,"the player whose turn it is NOT: all boxes disabled")
            sw(pg,"en"); ok(pg.locator(".gbox:not([disabled])").count()>0 and "YOUR turn" in pg.inner_text("[data-testid=turn-line]"),"language switch mid-game: still my turn, boxes still enabled, text English"); 
        pg.locator(".gbox:not([disabled])").first.click(); picks+=1; pg.wait_for_timeout(700)
        if picks==1:
            other.wait_for_function("document.querySelectorAll('.gbox[data-open=\"1\"]').length===1",timeout=6000)
            ok(re.fullmatch(r"[+-]\d+",other.locator(".gbox[data-open='1'] .gv").inner_text()) is not None,"the OTHER player sees the opened box's points (live)")
            ok(pg.locator(".gbox[data-open='1']").is_disabled(),"an opened box cannot be picked again")
    H.wait_for_selector("[data-testid=gift-final]",timeout=15000); Pl.wait_for_selector("[data-testid=gift-final]",timeout=15000)
    ok("🥇" in H.inner_text("[data-testid=gift-final]") and H.locator("[data-testid=gift-final] ol.rank li").count()==2,"final screen: medals and both players ranked")
    ok(H.locator("[data-testid=game-new]").count()==1 and H.locator("[data-testid=game-again]").count()==0,"Main Baharu replaces Play Again")
    g=api("/api/scores?game=gifts"); ok(g["total"]==1 and len(g["top"])==2,"match recorded once on the server")
    H.goto(BASE+"/papan-markah"); H.wait_for_selector("[data-testid=section-gifts]"); ok(H.locator("[data-testid=board-gifts] li").count()==2 and H.locator("[data-testid=recent-gifts] [data-match]").count()==1,"leaderboard: Mystery Gift Battle section lists standings and the recent match")
    ok(H.locator("[data-testid=section-dice]").count()==1 and H.locator("[data-testid=section-number]").count()==1,"separate sections for each multiplayer game")
    H.select_option("[data-testid=filter-select]","gifts"); ok(H.locator("[data-testid=section-gifts]").is_visible() and not H.locator("[data-testid=section-number]").is_visible(),"filter by game type")
    print("== Guess the Secret Number (two browsers)")
    H2=ctx().new_page(); P2=ctx().new_page()
    for pg in (H2,P2): pg.on("pageerror",lambda e:errs.append(str(e)))
    enter(H2,"/bermain/nombor","Papa"); code=H2.inner_text("[data-testid=room-code]")
    ok(all(H2.locator(i).count()==1 for i in ["#s-nmin","#s-nmax","#s-wins","#s-max","#s-turn"]),"host sees range / wins / players / turn settings")
    enter(P2,"/bermain/nombor","Ira",code)
    H2.wait_for_function("document.querySelectorAll('[data-testid=lobby] .plist li').length===2",timeout=8000)
    H2.fill("#s-nmin","1"); H2.fill("#s-nmax","40"); H2.fill("#s-wins","1"); H2.locator("[data-testid=room-save]").dispatch_event("click"); H2.wait_for_timeout(600)
    H2.locator("[data-testid=room-start]").dispatch_event("click"); H2.wait_for_selector("[data-testid=num-board]"); P2.wait_for_selector("[data-testid=num-board]",timeout=8000)
    ok(re.search(r"1\s*–\s*40",H2.inner_text("[data-testid=num-range]")) is not None,"range 1 – 40 shown")
    ok(ov(H2)<=0 and ov(P2)<=0,"no overflow"); H2.screenshot(path="/tmp/num-board.png",full_page=True)
    body_html=H2.content()+P2.content(); ok("secret" not in H2.evaluate("JSON.stringify(window.__NEXT_DATA__||{})").lower(),"nothing secret in page data")
    pgs={"Papa":H2,"Ira":P2}; solved=False; hinted=False
    for _ in range(40):
        if H2.locator("[data-testid=num-final]").count(): break
        actor=next((n for n,pg in pgs.items() if pg.locator("[data-testid=num-submit]").count() and pg.locator("[data-testid=num-submit]").is_enabled()==False and pg.locator("[data-testid=num-input]").is_enabled()),None)
        actor=next((n for n,pg in pgs.items() if pg.locator("[data-testid=num-input]").count() and pg.locator("[data-testid=num-input]").is_enabled()),None)
        if not actor: H2.wait_for_timeout(300); continue
        pg=pgs[actor]; m=re.search(r"(\d+)\s*–\s*(\d+)",pg.inner_text("[data-testid=num-range]")); lo,hi=int(m.group(1)),int(m.group(2)); g=(lo+hi)//2
        if not hinted:
            other=P2 if actor=="Papa" else H2; ok(other.locator("[data-testid=num-input]").is_disabled(),"the other player's input is disabled (not their turn)"); hinted=True
            pg.fill("[data-testid=num-input]","999"); pg.locator("[data-testid=num-submit]").click(); pg.wait_for_timeout(500); ok(pg.evaluate("document.querySelector('#n-guess').validity.rangeOverflow") and pg.locator("[data-testid=num-input]").is_enabled(),"out-of-range guess is blocked by the browser form check (server also rejects: API suite) and keeps my turn"); sw(pg,"en"); sw(pg,"ms")
            ok(pg.locator("[data-testid=num-input]").is_enabled(),"language switch keeps my turn and input")
        pg.fill("[data-testid=num-input]",str(g)); pg.locator("[data-testid=num-submit]").click(); pg.wait_for_timeout(700)
    H2.wait_for_selector("[data-testid=num-final]",timeout=15000); P2.wait_for_selector("[data-testid=num-final]",timeout=15000)
    ok("🥇" in H2.inner_text("[data-testid=num-final]") and "1 kemenangan" in H2.inner_text("[data-testid=num-final]"),"final ranking with medal and win counts")
    n=api("/api/scores?game=number"); ok(n["total"]==1 and n["top"][0]["wins"]==1,"number match recorded once")
    ok(not errs,"no JS errors "+str(errs[:2])); br.close()
print(f"\n{P} passed, {F} failed"); raise SystemExit(1 if F else 0)
