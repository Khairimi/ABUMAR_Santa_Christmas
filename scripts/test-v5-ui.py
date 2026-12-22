# V5 UI: Birthday label (BM/EN), Birthday sheet wording, streak label, Birthday Corner + profile additions + Emi.
# Run with a fresh server, NO GAME_AUTH_OPTIONAL, GAME_SCHEDULE_NOW_MS=1798271999999 (pre-release) and BDAY_NOW_MS=1798257600000 (26 Dec 2026 12:00 MYT). Synthetic data only.
import os, json, urllib.request
from playwright.sync_api import sync_playwright
BASE=os.environ.get("BASE","http://localhost:4600"); PRE=os.environ.get("GAME_SCHEDULE_NOW_MS")=="1798271999999"; P=F=0; OUT=os.environ.get("SHOTS","/tmp/v5shots"); os.makedirs(OUT,exist_ok=True)
def ok(c,m):
    global P,F
    if c: P+=1; print("  PASS",m)
    else: F+=1; print("  FAIL",m)
def post(path,body,ck=None,xff="5.5.5.5"):
    h={"content-type":"application/json","origin":BASE,"x-forwarded-for":xff}
    if ck: h["cookie"]=ck
    r=urllib.request.urlopen(urllib.request.Request(BASE+path,data=json.dumps(body).encode(),headers=h,method="POST")); return r
adm=post("/api/admin/login",{"password":os.environ.get("ADMIN_PASSWORD","testadmin-pass-123")}); ac=adm.headers["set-cookie"].split(";")[0]
pins=json.loads(post("/api/admin/action",{"action":"pin","all":True},ac).read())["pins"]
rows=[{"name":"Subjek Satu","month":12,"day":26,"year":1990,"pid":"p05","consent":True},{"name":"Subjek Dua","month":12,"day":24,"year":2015,"pid":"p06","consent":True},{"name":"Abg Emi Ujian","month":3,"day":3,"year":1992,"pid":"f01","consent":True}]
post("/api/admin/birthdays",{"action":"import","consent":True,"rows":rows},ac)
emi=json.loads(post("/api/admin/action",{"action":"family-provision","id":"f01","confirm":"SAHKAN"},ac).read())["pin"]
def signin(ctx,pid,pin):
    r=ctx.request.post(BASE+"/api/profile/session",data={"action":"login","pid":pid,"pin":pin},headers={"origin":BASE,"x-forwarded-for":"6.6.6."+pid[1:]}); assert r.status==200
def sw(pg,l): pg.locator("[data-testid=lang-toggle]").click(); pg.locator(f"[data-testid=lang-{l}]").click(); pg.wait_for_timeout(400)
def ov(pg): return pg.evaluate("document.documentElement.scrollWidth-document.documentElement.clientWidth")
with sync_playwright() as p:
    br=p.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--no-sandbox"])
    print("== Birthday label in the leaderboard (BM and EN)")
    ctx=br.new_context(viewport={"width":1363,"height":936}); pg=ctx.new_page()
    pg.goto(BASE+"/papan-markah"); pg.wait_for_selector("[data-testid=filter-select]")
    opt=pg.evaluate("[...document.querySelectorAll('#lbfilter option')].map(o=>o.textContent)")
    ok("🎂 Guess Family Birthday" in opt and not any(o.strip()=="🎂" for o in opt),"dropdown option reads '🎂 Guess Family Birthday' (not just the emoji)")
    pg.select_option("#lbfilter","birthday"); pg.wait_for_selector("[data-testid=section-birthday]")
    ok(pg.inner_text("[data-testid=section-birthday] h2").strip()=="🎂 Guess Family Birthday","board heading reads '🎂 Guess Family Birthday' (BM)")
    sw(pg,"en"); ok(pg.inner_text("[data-testid=section-birthday] h2").strip()=="🎂 Guess Family Birthday","same heading in English")
    ok(all(("undefined" not in o) for o in opt),"no 'undefined' labels in any game option")
    sw(pg,"ms")
    print("\n== Birthday dialog: ranked/private requirement, no Practice wording, still clickable + countdown while locked")
    pg.goto(BASE+"/bermain"); pg.wait_for_selector("[data-testid=upcoming]"); pg.locator("[data-testid=acard-birthday]").click(); pg.wait_for_selector("[data-testid=game-sheet]")
    mode=pg.inner_text("[data-testid=sheet-mode]")
    ok("Latihan" not in mode and "Practice" not in mode and "Bermarkah" in mode,"guest dialog: ranked/private login requirement, no 'Latihan' text")
    ok(pg.locator("[data-testid=sheet-login]").count()==1 and (pg.locator("[data-testid=sheet-play]").count()==0 if PRE else "Latihan" not in pg.inner_text("[data-testid=sheet-play]")),"login action offered; no practice action")
    sheet=pg.inner_text("[data-testid=game-sheet]"); ok(("26 Dis 2026" in sheet and pg.locator("[data-testid=sheet-count]").count()==1 and pg.locator("[data-testid=sheet-locked]").is_disabled()) if PRE else True,"countdown to 26 Dec 2026, 4:00 PM still shown while locked (pre-release clock)")
    ok("Latihan" not in sheet and "Practice" not in sheet,"nowhere in the dialog is Practice mentioned or offered for this game")
    pg.locator("[data-testid=sheet-close]").click(); sw(pg,"en"); pg.locator("[data-testid=acard-birthday]").click(); pg.wait_for_selector("[data-testid=game-sheet]")
    me=pg.inner_text("[data-testid=sheet-mode]"); ok("Practice" not in me and "Ranked" in me,"English dialog: Ranked-only requirement, no Practice wording")
    pg.locator("[data-testid=sheet-close]").click(); sw(pg,"ms")
    signin(ctx,"p05",pins["p05"]); pg.reload(); pg.wait_for_selector("[data-testid=upcoming]"); pg.locator("[data-testid=acard-birthday]").click(); pg.wait_for_selector("[data-testid=game-sheet]")
    ok("p05" not in pg.inner_text("[data-testid=sheet-mode]") and "Latihan" not in pg.inner_text("[data-testid=sheet-mode]"),"signed-in dialog also has no Practice wording")
    pg.locator("[data-testid=sheet-close]").click()
    print("\n== Profile: streak label, Birthday Corner, personal sections")
    for w,h in ((1363,936),(1024,768),(390,844)):
        pg.set_viewport_size({"width":w,"height":h}); pg.goto(BASE+"/profil"); pg.wait_for_selector("[data-testid=prof-ready]"); pg.wait_for_selector("[data-testid=bd-corner]"); pg.wait_for_timeout(500)
        lab=pg.evaluate("(()=>{const s=document.querySelector('[data-testid=stat-streak] > span:last-child');const o=document.querySelector('[data-testid=prof-stats] .stat span:not(.sr-only)');const lh=parseFloat(getComputedStyle(s).lineHeight)||20;return {txt:s.textContent,h:s.getBoundingClientRect().height,lh}})()")
        ok(lab["txt"]=="Rentetan" and lab["h"]<=lab["lh"]*1.5,f"{w}px: streak label is the short 'Rentetan' on one line ({lab['h']:.0f}px)")
        ok(pg.evaluate("document.querySelector('[data-testid=stat-streak] .sr-only')!==null && /Kini/.test(document.querySelector('[data-testid=stat-streak]').textContent)"),f"{w}px: accessible current/best text present")
        ok(ov(pg)<=1,f"{w}px: no horizontal overflow on the profile")
        pg.screenshot(path=f"{OUT}/profile-{w}.png",full_page=True)
    pg.set_viewport_size({"width":1363,"height":936}); pg.goto(BASE+"/profil"); pg.wait_for_selector("[data-testid=bd-data]")
    ok(pg.evaluate("document.querySelector('[data-testid=bd-corner]').compareDocumentPosition(document.querySelector('[data-testid=prof-stats]'))&Node.DOCUMENT_POSITION_FOLLOWING")>0,"Birthday Corner comes before the stats")
    bd=pg.inner_text("[data-testid=bd-data]"); ok("26" in bd and "1990" in bd and "36" in bd and "Kuda" in bd.replace("Kuda","Kuda"),"owner sees date, year, exact age 36 and the Chinese-calendar animal (BM: Kuda)")
    ok(pg.locator("[data-testid=bd-greet-today]").count()==1,"birthday-day greeting shown")
    ok(pg.locator("[data-testid=bd-corner]").evaluate("e=>!e.innerText.match(/Belum dibuka|🔒/)"),"Birthday Corner is NOT locked before the 4 PM unlock (pre-release clock)")
    ok(pg.locator("[data-testid=bd-share-day]").is_visible() and not pg.locator("[data-testid=bd-share-day]").is_checked(),"sharing switches exist and are off by default")
    pg.locator("[data-testid=bd-share-day]").click(); pg.wait_for_function("document.querySelector('[data-testid=bd-share-day]').checked"); ok(True,"owner can opt in")
    pg.locator("[data-testid=bd-share-day]").click(); pg.wait_for_function("!document.querySelector('[data-testid=bd-share-day]').checked")
    ok(pg.locator("[data-testid=prof-fav]").inner_text().find("belum ada")>=0 and pg.locator("[data-testid=prof-pb-empty]").count()==1,"Favorite Game and Personal Best are honest when empty")
    ok(pg.locator("[data-testid=prof-trophy-empty]").count()==1,"Trophy Cabinet empty state is honest")
    ok(pg.locator("[data-testid=prof-certs]").get_attribute("href")=="/sijil" and pg.locator("[data-testid=prof-rate]").get_attribute("href")=="/tentang#feedback","links to own certificates and to the existing feedback card")
    sw(pg,"en"); ok("Rate this app" in pg.inner_text("[data-testid=prof-rate]"),"English 'Rate this app' link"); ok("Birthday Corner" in pg.inner_text("[data-testid=bd-corner]") and "Horse" in pg.inner_text("[data-testid=bd-data]"),"English Birthday Corner with Horse"); sw(pg,"ms")
    pg.fill("#prof-bio","Suka main <b>dadu</b>"); pg.locator("[data-testid=prof-save]").click(); pg.wait_for_timeout(600)
    ok("<" not in (pg.locator("[data-testid=prof-bio]").inner_text() if pg.locator("[data-testid=prof-bio]").count() else ""),"bio is plain text (markup stripped, escaped on output)")
    print("\n== Guests and other viewers")
    g=br.new_context(viewport={"width":390,"height":844}); gp=g.new_page(); gp.goto(BASE+"/profil"); gp.wait_for_selector("[data-testid=prof-pid]",state="attached") if False else gp.wait_for_selector("#prof-pid")
    gp.select_option("#prof-pid","p05"); gp.wait_for_selector("[data-testid=bd-corner]"); gp.wait_for_timeout(500); gt=gp.inner_text("[data-testid=bd-corner]")
    ok(gp.locator("[data-testid=bd-data]").count()==0 and "1990" not in gt and "Kuda" not in gt and "26 Disember" not in gt,"guest sees no date, age, animal or countdown")
    ok(gp.locator("[data-testid=bd-login]").count()==1,"guest is invited to sign in instead")
    signin(g,"p07",pins["p07"]); gp.reload(); gp.wait_for_selector("#prof-pid"); gp.select_option("#prof-pid","p05"); gp.wait_for_selector("[data-testid=bd-na]")
    ok("Maklumat belum tersedia" in gp.inner_text("[data-testid=bd-na]"),"signed-in family member sees the graceful 'Maklumat belum tersedia' when nothing is shared")
    print("\n== Emi (family-only account)")
    e=br.new_context(viewport={"width":1363,"height":936}); ep=e.new_page(); ep.goto(BASE+"/profil"); ep.wait_for_selector("#prof-pid")
    ep.wait_for_function("[...document.querySelectorAll('#prof-pid option')].some(o=>o.textContent==='Emi')"); names=ep.evaluate("[...document.querySelectorAll('#prof-pid option')].map(o=>o.textContent)"); ok("Emi" in names and len(names)==25,"profile selector lists Emi (24 family accounts + placeholder)")
    ep.goto(BASE+"/"); ep.wait_for_selector("select"); ep.wait_for_timeout(600)
    rv=ep.evaluate("[...document.querySelectorAll('select option')].map(o=>o.textContent)"); ok(len(rv)>=23 and "Emi" not in rv,"gift reveal selector on the home page does not list Emi")
    ep.goto(BASE+"/bermain/dadu"); ep.wait_for_selector("#r-pid"); ep.wait_for_timeout(600)
    rv=ep.evaluate("[...document.querySelectorAll('#r-pid option')].map(o=>o.textContent)"); ok("Emi" not in rv,"practice-room dropdown (not signed in) lists only the 23 participants; Emi must sign in to play")
    signin(e,"f01",emi); ep.goto(BASE+"/profil"); ep.wait_for_selector("[data-testid=prof-ready]"); ep.wait_for_selector("[data-testid=bd-data]")
    ok(ep.inner_text("[data-testid=prof-family]").strip()=="Ahli Keluarga" and "Tidak menyertai acara" in ep.inner_text("[data-testid=prof-eventstatus]"),"Emi: compact 'Ahli Keluarga' badge plus a separate 'Tidak menyertai acara' status row")
    sw(ep,"en"); ok("Family Member" in ep.inner_text("[data-testid=prof-family]") and "Not attending" in ep.inner_text("[data-testid=prof-eventstatus]"),"English badge and event row"); sw(ep,"ms")
    ok("Monyet" in ep.inner_text("[data-testid=bd-data]") and ep.locator("[data-testid=prof-certs]").count()==0,"Emi's Birthday Corner works; no event certificates link")
    ep.screenshot(path=f"{OUT}/emi-1363.png",full_page=True)
    ep.goto(BASE+"/bermain/dadu"); ep.wait_for_selector("[data-testid=modebar]")
    ok(ep.locator("[data-testid=mode-ranked]").count()==0 and ep.locator("[data-testid=modebar]").get_attribute("data-family")=="1","Emi's game screen has no Ranked toggle (Practice only)")
    ep.locator("[data-testid=room-create]").click(); ep.wait_for_selector("[data-testid=room-code], [data-testid=lobby]",timeout=10000) if ep.locator("[data-testid=room-code], [data-testid=lobby]").count()==0 else None
    ep.wait_for_timeout(800); ok(ep.evaluate("document.body.innerText.includes('Latihan') || document.body.innerText.toLowerCase().includes('lobi') || document.body.innerText.includes('Kod bilik')"),"Emi creates a casual practice room from the UI")
    ep.goto(BASE+"/bermain/lahir"); ep.wait_for_timeout(2000)
    if ep.locator("[data-testid=official-family]").count(): ok(ep.locator("[data-testid=official-login]").count()==0 and (ep.locator("[data-testid=room-create]").count()==0 or ep.locator("[data-testid=room-create]").is_disabled()),"after unlock: Guess Family Birthday shows Emi the Ranked-only message and offers no way in")
    else: ok("🔒" in ep.inner_text("body") or "Belum dibuka" in ep.inner_text("body"),"before 4 PM: the Birthday entry page is locked for everyone (Emi included)")
    ok(ep.evaluate("fetch('/api/profile/session').then(r=>r.json()).then(j=>j.family===true)"),"client knows Emi is a family-only (never ranked) session")
    br.close()
print(f"\n{P} passed, {F} failed"); import sys; sys.exit(1 if F else 0)
