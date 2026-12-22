# Compact header controls, Malay/English switch, participant dropdowns and the unified leaderboard in a real browser.
#   BASE=http://localhost:4300 python3 scripts/test-header-i18n-ui.py     (fresh server)
import os, json, urllib.request
from playwright.sync_api import sync_playwright
BASE=os.environ.get("BASE","http://localhost:4300"); P=F=0
def ok(c,m):
    global P,F
    if c: P+=1; print("  PASS",m)
    else: F+=1; print("  FAIL",m)
def api(path,body=None):
    r=urllib.request.Request(BASE+path,data=json.dumps(body).encode() if body is not None else None,headers={"x-forwarded-for":"8.8.4.4","content-type":"application/json"})
    return json.loads(urllib.request.urlopen(r).read())
def sub(b):
    b["run"]=api("/api/scores",{"action":"start","game":b["game"]})["run"]; return api("/api/scores",b)
def overflow(pg): return pg.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
NAMES=["Papa","Ira","Adam"]
with sync_playwright() as p:
    br=p.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--no-sandbox"])
    c=br.new_context(viewport={"width":375,"height":812},device_scale_factor=2,has_touch=True,is_mobile=True); pg=c.new_page(); errs=[]
    pg.on("pageerror",lambda e:errs.append(str(e)))
    print("== Header controls (375px)")
    pg.goto(BASE+"/"); pg.wait_for_selector("[data-testid=audio-toggle]")
    a=pg.locator("[data-testid=audio-toggle]"); l=pg.locator("[data-testid=lang-toggle]")
    ba,bl=a.bounding_box(),l.bounding_box()
    ok(ba["width"]>=44 and ba["height"]>=44 and abs(ba["width"]-ba["height"])<1,f"speaker button is a {ba['width']:.0f}px circle (>=44px touch target)")
    ok(bl["width"]>=44 and bl["height"]>=44 and abs(bl["width"]-bl["height"])<1,"globe button is a >=44px circle")
    ok(pg.evaluate("getComputedStyle(document.querySelector('[data-testid=audio-toggle]')).borderRadius")!="0px","speaker button is round (border-radius set)")
    ok(not (a.inner_text() or "").strip() and "Bunyi" not in pg.inner_text("body").split("Utama")[0],"no text label on the speaker button, only an icon")
    ok(bool(a.get_attribute("aria-label")) and bool(l.get_attribute("aria-label")),"both controls have accessible labels")
    ok(a.get_attribute("aria-pressed") in ("true","false") and l.get_attribute("aria-haspopup")=="menu","speaker has aria-pressed; globe opens a menu")
    ok(a.locator("svg").count()==1,"speaker shows an SVG on/off symbol")
    ok(ba["x"]+ba["width"]<=pg.evaluate("innerWidth") and bl["x"]>=0 and (ba["x"]>=bl["x"]+bl["width"] or bl["x"]>=ba["x"]+ba["width"]),"the two controls sit side by side without overlapping")
    top=pg.evaluate("document.querySelector('.topbar').getBoundingClientRect().bottom"); h1=pg.evaluate("(document.querySelector('main h1, .hero h1')||document.querySelector('main')).getBoundingClientRect().top")
    ok(h1>=top-1,f"content starts below the fixed bar (bar bottom {top:.0f}, content top {h1:.0f})")
    pg.evaluate("window.scrollTo(0,900)"); pg.wait_for_timeout(300)
    ok(a.is_visible() and pg.evaluate("document.querySelector('.topbar').getBoundingClientRect().top")>=0,"controls stay in view while scrolling")
    pg.evaluate("window.scrollTo(0,0)")
    pg.goto(BASE+"/bermain"); pg.wait_for_timeout(300); ok(overflow(pg)<=0,"no horizontal overflow with the header on the Playground page")
    print("== Language switch")
    ok(pg.evaluate("document.documentElement.lang")=="ms" and "Pilih permainan" in pg.inner_text("body"),"default language is Bahasa Melayu (html lang=ms)")
    l.click(); ok(pg.locator("[data-testid=lang-en]").is_visible() and pg.locator("[data-testid=lang-ms]").is_visible(),"globe opens a menu with Bahasa Melayu / English")
    pg.keyboard.press("Escape"); ok(not pg.locator("[data-testid=lang-en]").is_visible(),"Escape closes the menu")
    l.click(); pg.locator("[data-testid=lang-en]").click(); pg.wait_for_timeout(500)
    ok(pg.evaluate("document.documentElement.lang")=="en" and pg.evaluate("localStorage.getItem('ss26-lang')")=="en","switching to English sets html lang=en and saves it on this device")
    t=pg.inner_text("body"); ok("Pick a game" in t and "Pilih permainan" not in t and pg.inner_text("[data-testid=afilter-all]")=="All","Arcade is in English")
    for path,must in [("/","Choose your name"),("/papan-markah","Leaderboard"),("/bermain/dadu","Create"),("/admin","Password")]:
        pg.goto(BASE+path); pg.wait_for_timeout(700); b=pg.inner_text("body")
        ok(must.lower() in b.lower(),f"{path} is in English (contains '{must}')")
    pg.goto(BASE+"/"); pg.wait_for_timeout(600); ok("Skip to content" in pg.inner_text("body") or pg.locator("a.skip").inner_text()=="Skip to content","skip link translated"); ok(pg.evaluate("document.documentElement.lang")=="en","English persists after navigation / reload")
    ok("Designed & Developed by Emi" in pg.inner_text("body") and "Made with code, creativity & love for ABUMAR." in pg.inner_text("body"),"developer credit unchanged in English")
    print("== Names are never translated")
    pg.goto(BASE+"/bermain/dadu"); pg.wait_for_function("document.querySelectorAll('#r-pid option').length>=24")
    opts=pg.locator("#r-pid option").all_inner_texts()
    ok(all(n in opts for n in ["Papa","Ira","Uncle Faizal","Aunty Teya","Bonda","Mami"]) and len(opts)==24,"dropdown lists all 23 names unchanged in English (+placeholder)")
    pg.goto(BASE+"/"); pg.wait_for_timeout(500)
    print("== Mute / sound toggle still works in English")
    a=pg.locator("[data-testid=audio-toggle]"); before=a.get_attribute("aria-pressed"); a.click(); pg.wait_for_timeout(300)
    ok(a.get_attribute("aria-pressed")!=before,"speaker toggles state"); a.click(); pg.wait_for_timeout(200)
    print("== Back to Malay")
    pg.locator("[data-testid=lang-toggle]").click(); pg.locator("[data-testid=lang-ms]").click(); pg.wait_for_timeout(500)
    ok(pg.evaluate("document.documentElement.lang")=="ms" and "Utama" in pg.inner_text("nav") and "Pilih nama anda" in pg.inner_text("body"),"switching back restores Bahasa Melayu")
    print("== Game score dropdown + unified leaderboard")
    pg.goto(BASE+"/papan-markah"); pg.wait_for_timeout(800)
    ok(pg.locator("[data-testid=filter-select] option").count()>=4,"one compact game dropdown (no big filter buttons)")
    ok(pg.locator("[data-testid=section-catcher]").count()==1 and pg.locator("[data-testid=section-memory]").count()==1 and pg.locator("[data-testid=section-dice]").count()==1,"sections for Catcher, Memory and Dice Race")
    pg.select_option("[data-testid=filter-select]","dice"); pg.wait_for_timeout(300)
    ok(pg.locator("[data-testid=section-dice]").is_visible() and not pg.locator("[data-testid=section-catcher]").is_visible(),"filtering by game type shows only that section")
    pg.select_option("[data-testid=filter-select]","all")
    ok(overflow(pg)<=0,"leaderboard: no horizontal overflow")
    # seed scores and a dice match through the real API
    ps={x["name"]:x["id"] for x in api("/api/participants")["participants"]}
    sub({"game":"catcher","pid":ps["Papa"],"score":250,"ms":30000}); sub({"game":"catcher","pid":ps["Ira"],"score":180,"ms":30000}); sub({"game":"catcher","pid":ps["Adam"],"score":120,"ms":30000})
    sub({"game":"memory","pid":ps["Ira"],"score":300,"ms":20000,"mode":"mudah"})
    h=api("/api/rooms",{"action":"create","game":"dice","pid":ps["Papa"]}); code=h["code"]; tk=[h["token"]]; ids=[h["room"]["you"]["id"]]
    j=api("/api/rooms",{"action":"join","code":code,"pid":ps["Ira"]}); tk.append(j["token"]); ids.append(j["room"]["you"]["id"])
    def act(t,b):
        r=urllib.request.Request(BASE+"/api/rooms/"+code,data=json.dumps(b).encode(),headers={"x-forwarded-for":"8.8.4.4","content-type":"application/json","authorization":"Bearer "+t})
        try: return json.loads(urllib.request.urlopen(r).read())
        except urllib.error.HTTPError as e: return json.loads(e.read())
    act(tk[0],{"action":"config","cfg":{"target":10,"turnSec":60,"format":"first"}}); room=act(tk[0],{"action":"start"})["room"]
    for _ in range(200):
        if room["status"]!="playing": break
        who=tk[ids.index(room["turn"]["playerId"])]; r=act(who,{"action":"roll","turnNo":room["turn"]["turnNo"]}); room=r.get("room",room) if "room" in r else act(tk[0],{"action":"noop"}).get("room",room)
        if "room" not in r:
            g=urllib.request.Request(BASE+"/api/rooms/"+code,headers={"x-forwarded-for":"8.8.4.4","authorization":"Bearer "+tk[0]}); room=json.loads(urllib.request.urlopen(g).read())["room"]
    pg.goto(BASE+"/papan-markah"); pg.wait_for_timeout(1000); t=pg.inner_text("main")
    ok(pg.locator("[data-testid=board-catcher] li, [data-testid=board-catcher] tr").count()>=3 and "Papa" in t,"Gift Catcher board lists participants by name")
    ok("🥇" in pg.inner_text("[data-testid=board-catcher]") and "🥈" in pg.inner_text("[data-testid=board-catcher]") and "🥉" in pg.inner_text("[data-testid=board-catcher]"),"medals for the Top 3")
    ok(pg.locator("[data-testid=board-dice] [data-pid]").count()==2,"Dice Race multiplayer ranking lists the two players")
    ok(pg.locator("[data-testid=recent-dice] [data-match]").count()==1,"recent completed match is listed once")
    rt=pg.inner_text("[data-testid=recent-dice]"); ok(("Papa" in rt) != ("Ira" in rt) and "2 pemain" in rt,"recent match respects the host's format: only the winner (Papa or Ira, whoever rolled first to the target) gets a position, 2 players shown as a count")
    sel=pg.locator("#pidq"); ok(sel.count()==1 and sel.locator("option").count()==24,"'my best' lookup is a dropdown of the 23 participants")
    sel.select_option(label="Ira"); pg.wait_for_timeout(600); ok(pg.locator("[data-testid=mybest]").count()>=1,"choosing a name shows that person's best")
    print("== Admin: legacy assign UI is admin-only")
    pg.goto(BASE+"/admin"); pg.wait_for_selector("#pw"); ok(pg.locator(".assign-select").count()==0,"assign controls are not on the public admin login page")
    ok(not errs,"no JS errors "+str(errs[:2])); br.close()
print(f"\n{P} passed, {F} failed"); raise SystemExit(1 if F else 0)
