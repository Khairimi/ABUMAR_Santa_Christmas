# Phase D UI: locked/unlocked catalog, NEW badges, locked entry page, event/history leaderboard, podium.
# MODE=pre (GAME_SCHEDULE_NOW_MS = 4 PM minus 90 s) or MODE=post (GAME_SCHEDULE_NOW_MS = 4 PM).
import os, json, urllib.request
from playwright.sync_api import sync_playwright
BASE=os.environ.get("BASE","http://localhost:4600"); MODE=os.environ.get("MODE","post"); P=F=0
def ok(c,m):
    global P,F
    if c: P+=1; print("  PASS",m)
    else: F+=1; print("  FAIL",m)
def ov(pg): return pg.evaluate("document.documentElement.scrollWidth-document.documentElement.clientWidth")
def api(path,body=None):
    r=urllib.request.Request(BASE+path,data=json.dumps(body).encode() if body else None,headers={"content-type":"application/json","x-forwarded-for":"10.9.%d.%d"%(hash(path+str(body))%200,hash(str(body))%200)})
    try: return json.loads(urllib.request.urlopen(r).read())
    except Exception as e: return {"err":str(e)}
def sw(pg,l): pg.locator("[data-testid=lang-toggle]").click(); pg.locator(f"[data-testid=lang-{l}]").click(); pg.wait_for_timeout(400)
with sync_playwright() as p:
    br=p.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--no-sandbox"])
    errs=[]
    for w in (375,390,430):
        c=br.new_context(viewport={"width":w,"height":812},has_touch=True,is_mobile=True); pg=c.new_page(); pg.on("pageerror",lambda e:errs.append(str(e)))
        pg.goto(BASE+"/bermain"); pg.wait_for_selector("[data-testid=agrid]"); pg.wait_for_timeout(900)
        if MODE=="pre":
            ok(pg.locator("[data-testid=upcoming]").count()==1 and pg.locator("[data-testid=upcoming] .acard").count()==3,f"{w}px: upcoming group holds the 3 locked games")
            ok(pg.evaluate("document.querySelector('[data-testid=upcoming]').compareDocumentPosition(document.querySelector('[data-testid=agrid]')) & 4")>0,f"{w}px: upcoming group sits before the playable games")
            ok(pg.locator("[data-testid=agrid] [data-testid=acard-quiz]").count()==0,f"{w}px: locked games are not among the playable cards")
            ok(all(pg.locator(f"[data-testid=new-{g}]").count()==1 for g in ("dice","gifts","number")) and pg.locator("[data-testid=new-quiz]").count()==0 and pg.locator("[data-testid=new-emoji]").count()==0,f"{w}px: NEW on dice, gifts, number only")
            ok(pg.locator("[data-testid=soon-quiz]").count()==1 and pg.locator("[data-testid=upcoming-count]").inner_text().strip()[:2]=="00",f"{w}px: locked cards show a countdown and Coming soon")
        else:
            ok(pg.locator("[data-testid=upcoming]").count()==0 and pg.locator("[data-testid=agrid] .acard").count()==8 and pg.locator("[data-testid=bonus-grid] .acard").count()==1,f"{w}px: nothing locked at 4 PM, 8 native games in the grid + 1 external card in Bonus Games")
            ok(all(pg.locator(f"[data-testid=new-{g}]").count()==1 for g in ("quiz","emoji","dice","gifts","number")),f"{w}px: NEW badges on all five (quiz/emoji switched on at 4 PM)")
            ok(pg.evaluate("[...document.querySelectorAll('[data-testid=agrid] .acard')].slice(0,2).map(x=>x.dataset.testid).join()")=="acard-quiz,acard-emoji",f"{w}px: quiz and emoji first")
        ok(ov(pg)<=0,f"{w}px: catalog no horizontal overflow"); c.close()
    c=br.new_context(viewport={"width":390,"height":844},has_touch=True,is_mobile=True); pg=c.new_page(); pg.on("pageerror",lambda e:errs.append(str(e)))
    if MODE=="pre":
        print("== locked card, sheet and entry page")
        pg.goto(BASE+"/bermain"); pg.wait_for_selector("[data-testid=upcoming]"); pg.locator("[data-testid=acard-quiz]").click(); pg.wait_for_selector("[data-testid=game-sheet]")
        ok(pg.locator("[data-testid=sheet-locked]").is_disabled() and pg.locator("[data-testid=sheet-play]").count()==0 and pg.locator("[data-testid=sheet-count]").count()==1,"locked sheet: info + countdown, play replaced by disabled button")
        pg.locator("[data-testid=sheet-close]").click(); sw(pg,"en"); pg.locator("[data-testid=acard-quiz]").click(); pg.wait_for_selector("[data-testid=game-sheet]")
        ok("opens Saturday 26 Dec 2026, 4:00 PM" in pg.inner_text("[data-testid=game-sheet]"),"English locked text in the sheet"); pg.locator("[data-testid=sheet-close]").click()
        ok("Coming Soon" in pg.inner_text("[data-testid=upcoming]"),"English: Coming Soon heading"); sw(pg,"ms")
        for path in ("/bermain/kuiz","/bermain/emoji"):
            pg.goto(BASE+path); pg.wait_for_selector("[data-testid=game-locked]")
            ok(pg.locator("[data-testid=room-create]").count()==0 and pg.locator("[data-testid=room-join]").count()==0 and pg.locator("[data-testid=scan-open]").count()==0 and pg.locator("[data-testid=locked-count]").count()==1,path+": no create/join/scan, countdown shown")
            ok(ov(pg)<=0,path+": no overflow")
        pg.goto(BASE+"/bermain/kuiz?r=ABCDE&i=abcdefgh12"); pg.wait_for_selector("[data-testid=game-locked]"); ok(pg.locator("[data-testid=room-join]").count()==0,"invite link to a locked game shows the locked page")
        print("== leaderboard before the event")
        pg.goto(BASE+"/papan-markah"); pg.wait_for_selector("[data-testid=season-tabs]"); pg.wait_for_timeout(900)
        ok(pg.locator("[data-testid=season-history]").get_attribute("aria-pressed")=="true","defaults to History before 4 PM")
        pg.locator("[data-testid=season-event]").click(); pg.wait_for_selector("[data-testid=empty-dice]")
        ok("untuk acara ini" in pg.inner_text("[data-testid=empty-dice]") and "untuk acara ini" in pg.inner_text("[data-testid=empty-champion]") and pg.locator("[data-testid^=podium-]").count()==0,"Event view: empty-state text and no podium")
    else:
        print("== leaderboard at/after 4 PM")
        for pid,sc in (("p01",50),("p02",50),("p03",30)): rn=api("/api/scores",{"action":"start","game":"catcher"})["run"]; api("/api/scores",{"game":"catcher","pid":pid,"score":sc,"ms":30000,"run":rn})
        pg.goto(BASE+"/papan-markah"); pg.wait_for_selector("[data-testid=season-tabs]"); pg.wait_for_selector("[data-testid=podium-catcher]")
        ok(pg.locator("[data-testid=season-event]").get_attribute("aria-pressed")=="true","defaults to Event from 4 PM")
        ok(pg.locator("[data-testid=pod-catcher-1]").get_attribute("data-count")=="2" and pg.locator("[data-testid=pod-catcher-2]").get_attribute("data-count")=="0" and pg.locator("[data-testid=pod-catcher-3]").get_attribute("data-count")=="1","podium handles a tie for first (two golds, no silver, one bronze)")
        ok(pg.locator("[data-testid=board-catcher] li").count()==3,"full numbered ranking still listed below the podium")
        ok(pg.evaluate("document.querySelector('[data-testid=podium-catcher]').compareDocumentPosition(document.querySelector('[data-testid=board-catcher]')) & 4")>0,"podium above the ranking")
        ok(pg.locator("[data-testid=rank-rules]").count()==1 and pg.locator("[data-testid=filter-select]").count()==1,"How Rankings Work and the filter are preserved")
        ok(pg.locator("[data-testid=podium-dice]").count()==0 and "untuk acara ini" in pg.inner_text("[data-testid=empty-dice]"),"empty event board: no podium, friendly text")
        pg.locator("[data-testid=season-history]").click(); pg.wait_for_timeout(800)
        ok(pg.locator("[data-testid=podium-catcher]").count()==0,"History view does not include event scores")
        pg.locator("[data-testid=season-event]").click(); pg.wait_for_selector("[data-testid=podium-catcher]")
        pg.select_option("[data-testid=filter-select]","champion"); ok(pg.locator("[data-testid=section-champion]").is_visible(),"champion section selectable")
        sw(pg,"en"); ok("Event" in pg.inner_text("[data-testid=season-tabs]"),"English season labels")
        ok(ov(pg)<=0,"leaderboard: no overflow at 390px")
    ok(errs==[],f"no JS errors {errs}")
    br.close()
print(f"{P} passed, {F} failed")
