# Phase A lifecycle regressions (browser, 375px, FRESH server): nav lock, Exit dialog, stale-room restoration across games, finished rooms not restored.
import os, json, urllib.request
from playwright.sync_api import sync_playwright
BASE=os.environ.get("BASE","http://localhost:4801"); P=F=0
def ok(c,m):
    global P,F
    if c: P+=1; print("  PASS",m)
    else: F+=1; print("  FAIL",m)
def api(path,body=None,token=None):
    req=urllib.request.Request(BASE+path,data=json.dumps(body).encode() if body is not None else None,headers={"Content-Type":"application/json",**({"Authorization":"Bearer "+token} if token else {})})
    try:
        r=urllib.request.urlopen(req); return r.status,json.loads(r.read())
    except urllib.error.HTTPError as e: return e.code,json.loads(e.read() or b"{}")
def pick(pg,name):
    pg.wait_for_function("document.querySelectorAll('#r-pid option').length>=24"); pg.select_option("#r-pid",label=name)
with sync_playwright() as p:
    br=p.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--no-sandbox"])
    def new(): 
        c=br.new_context(viewport={"width":375,"height":812}); pg=c.new_page(); return pg
    errs=[]; H=new(); G=new()
    for pg in (H,G): pg.on("pageerror",lambda e:errs.append(str(e)))
    # --- finished dice-less quick match via API for stale-state tests: create+start a number game through UI is slow, so use quiz API for 'finished'
    H.goto(BASE+"/bermain/kuiz"); pick(H,"Aunty Teya"); H.locator("[data-testid=room-create]").dispatch_event("click"); H.wait_for_selector("[data-testid=lobby]")
    code=H.inner_text("[data-testid=room-code]")
    ok(H.locator("[data-testid^=navdis-]").count()==4 and H.locator(".nav a").count()==0,"nav: all 4 items disabled in an active lobby")
    ok(H.locator("[data-testid=lang-toggle]").count()==1 and H.locator("[data-testid=sound-toggle], [data-testid=lang-toggle]").first.is_enabled(),"language/sound controls still usable")
    H.locator("[data-testid=room-exit]").click(); ok(H.locator("[data-testid=exit-dialog]").is_visible(),"Exit opens a confirmation dialog")
    H.locator("[data-testid=exit-cancel]").click(); ok(H.locator("[data-testid=exit-dialog]").count()==0 and H.locator("[data-testid=lobby]").count()==1,"Cancel keeps the room")
    # cross-game: same browser opens another game's page -> must NOT reopen the quiz room
    H.goto(BASE+"/bermain/emoji"); H.wait_for_selector("[data-testid=room-create]"); ok(H.locator("[data-testid=lobby]").count()==0,"different game page does not reopen the other game's room")
    H.goto(BASE+"/bermain/kuiz"); H.wait_for_selector("[data-testid=lobby]",timeout=10000); ok(H.inner_text("[data-testid=room-code]")==code,"refresh/return to the SAME game reconnects to the live lobby")
    # guest joins, host starts quiz via API-driven flow: use two quick API players to finish a match
    st,j=api("/api/rooms",{"action":"join","code":code,"pid":"p02"}); tokG=j["token"]
    st,jr=api("/api/rooms",{"action":"create","game":"emoji","pid":"p03"}); ec=jr["code"]; eh=jr["token"]
    api("/api/rooms/"+ec,{"action":"config","cfg":{"rounds":3,"answerSec":5,"maxPlayers":4,"difficulty":"easy","format":"full"}},eh)
    st,jj=api("/api/rooms",{"action":"join","code":ec,"pid":"p04"}); eg=jj["token"]
    api("/api/rooms/"+ec,{"action":"start"},eh)
    for k in range(3):
        for tk in (eh,eg):
            for _ in range(40):
                s,v=api("/api/rooms/"+ec,None,tk) if False else (0,None)
                break
        break
    # H is host of the quiz room with a guest; confirm Exit really leaves and clears the pointer
    H.locator("[data-testid=room-exit]").click(); H.locator("[data-testid=exit-confirm]").click(); H.wait_for_selector("[data-testid=room-create]",timeout=10000)
    ok(H.evaluate("localStorage.getItem('ssgame-room-session')") is None and not H.locator("[data-testid=lobby]").count(),"confirmed Exit clears the local active-session pointer")
    ok(H.locator(".nav a").count()==4,"navigation re-enabled after exit")
    st,rr=api("/api/rooms/"+code,None,tokG); ok(st==200 and rr["room"]["players"] and any(pl["isHost"] and pl["id"]=="p02" and not pl.get("left") for pl in rr["room"]["players"]),"host departure: host role passed to the remaining player (room not stuck)")
    # a stale (other-participant) session is not restored
    mypid=H.evaluate("localStorage.getItem('ss26_pid')")
    H.evaluate("([pid])=>localStorage.setItem('ssgame-room-session', JSON.stringify({code:'ZZZZZ',token:'x'.repeat(40),game:'quiz',pid}))",[mypid]); H.goto(BASE+"/bermain/kuiz"); H.wait_for_selector("[data-testid=room-create]",timeout=8000)
    H.wait_for_function("localStorage.getItem('ssgame-room-session')===null",timeout=8000); ok(H.locator("[data-testid=lobby]").count()==0,"expired/unknown room reference is dropped, entry screen shown")
    H.evaluate("localStorage.setItem('ssgame-room-session', JSON.stringify({code:'ZZZZZ',token:'x'.repeat(40),game:'quiz',pid:'p09'}))"); H.goto(BASE+"/bermain/kuiz"); H.wait_for_selector("[data-testid=room-create]",timeout=8000)
    ok(H.locator("[data-testid=lobby]").count()==0,"session of a different participant is not restored")
    # old-format session (no game) is discarded
    H.evaluate("localStorage.setItem('ssgame-room-session', JSON.stringify({code:'ABCDE',token:'y'.repeat(40)}))"); H.goto(BASE+"/bermain/emoji"); H.wait_for_selector("[data-testid=room-create]"); ok(H.evaluate("localStorage.getItem('ssgame-room-session')") is None,"old-format session discarded")
    # --- finished match (no answers -> abandoned after 3 idle questions): result retires the session, never auto-restores
    X=new(); X.on("pageerror",lambda e:errs.append(str(e))); X.goto(BASE+"/bermain/emoji"); pick(X,"Papa"); X.locator("[data-testid=room-create]").dispatch_event("click"); X.wait_for_selector("[data-testid=lobby]")
    ec=X.inner_text("[data-testid=room-code]"); st,jg=api("/api/rooms",{"action":"join","code":ec,"pid":"p05"}); gt=jg["token"]; api("/api/rooms/"+ec,{"action":"ready","ready":True},gt)
    X.fill("#s-rounds","3"); X.fill("#s-ans","5"); X.locator("[data-testid=room-save]").dispatch_event("click"); X.wait_for_timeout(800)
    X.locator("[data-testid=room-start]").dispatch_event("click"); X.wait_for_selector("[data-testid=round-board]",timeout=15000)
    ok(X.locator("[data-testid=navdis-bermain]").count()==1 and X.locator(".nav a").count()==0,"nav stays disabled during the live match")
    X.wait_for_selector("[data-testid=round-final], [data-testid^=emoji-final], [data-testid=game-new]",timeout=60000)
    ok(X.evaluate("localStorage.getItem('ssgame-room-session')") is None,"finished match retires the active-session pointer")
    ok(X.locator(".nav a").count()==4,"navigation enabled again after the match ends")
    X.goto(BASE+"/papan-markah"); X.wait_for_selector("[data-testid=filter-select]")
    X.goto(BASE+"/bermain/kuiz"); X.wait_for_selector("[data-testid=room-create]"); ok(X.locator("[data-testid=game-new]").count()==0 and X.locator("[data-testid=lobby]").count()==0,"finished -> Leaderboard -> other game: fresh entry, old result NOT reopened")
    for _try in range(3):   # a click that lands before hydration attaches its handler is dropped (seen once as an intermittent timeout); retry only while no lobby exists
        X.locator("[data-testid=room-create]").dispatch_event("click")
        try: X.wait_for_selector("[data-testid=lobby]",timeout=5000); break
        except Exception: pass
    X.wait_for_selector("[data-testid=lobby]"); ok(X.inner_text("[data-testid=room-code]")!=ec and "Family Quiz" in X.inner_text("body"),"creating the other game makes a new room of that game")
    X.goto(BASE+"/bermain/emoji"); X.wait_for_selector("[data-testid=room-create]",timeout=8000); ok(X.locator("[data-testid=game-new]").count()==0,"finished emoji room not reopened while a live quiz room exists")
    X.goto(BASE+"/bermain/kuiz"); X.wait_for_selector("[data-testid=lobby]",timeout=8000)
    X.locator("[data-testid=room-exit]").click(); X.locator("[data-testid=exit-confirm]").click(); X.wait_for_selector("[data-testid=room-create]")
    X.goto(BASE+"/bermain/emoji"); X.wait_for_selector("[data-testid=room-create]"); ok(X.locator("[data-testid=game-new]").count()==0,"finished -> same game page: fresh entry, old result not reopened")
    X.locator("[data-testid=room-create]").dispatch_event("click"); X.wait_for_selector("[data-testid=lobby]"); ok(X.inner_text("[data-testid=room-code]")!=ec and X.input_value("#s-rounds")=="8" and X.locator("[data-testid=round-board]").count()==0,"new room: fresh lobby with default settings (8 rounds)")
    st,old=api("/api/rooms/"+ec,{"action":"answer","q":0,"choice":0},gt); ok(st in (403,404,409),"answering in the old finished room is refused")
    ok(not errs,"no page errors "+str(errs[:2])); br.close()
print(f"\n{P} passed, {F} failed"); raise SystemExit(1 if F else 0)
