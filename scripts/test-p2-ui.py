# V4 P2 UI: live-fix checks, admin avatar tab, Birthday card + schedule, TV, About/feedback, certificate gate. Disposable server, post-release clock.
import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from playwright.sync_api import sync_playwright
from _ui import choose
BASE=os.environ.get("BASE","http://localhost:4600"); PW=os.environ.get("ADMIN_PASSWORD","testadmin-pass-123"); P=F=0
def ok(c,m):
    global P,F
    if c: P+=1; print("  PASS",m)
    else: F+=1; print("  FAIL",m)
def ov(pg): return pg.evaluate("document.documentElement.scrollWidth-document.documentElement.clientWidth")
def rgb(s): return [int(x) for x in s[s.index("(")+1:s.index(")")].split(",")[:3]]
def lum(c):
    f=lambda v:(v/255/12.92) if v/255<=.03928 else ((v/255+.055)/1.055)**2.4
    r,g,b=[f(v) for v in c]; return .2126*r+.7152*g+.0722*b
def contrast(a,b):
    la,lb=sorted([lum(a),lum(b)],reverse=True); return (la+.05)/(lb+.05)
with sync_playwright() as p:
    br=p.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--no-sandbox"]); errs=[]
    c=br.new_context(viewport={"width":390,"height":844},has_touch=True,is_mobile=True); pg=c.new_page(); pg.on("pageerror",lambda e:errs.append(str(e)))
    print("== Arcade: ranked/practice wording, Birthday card, nav")
    pg.goto(BASE+"/bermain"); pg.wait_for_selector("[data-testid=modebar]")
    ok("Birthday" in pg.inner_text("main"),"Guess Family Birthday is in the catalogue (8th game)")
    ok(not pg.evaluate("[...document.querySelectorAll('nav .sub')].some(e=>e.textContent.trim())"),"navigation subtitles are gone")
    pg.get_by_text("Gift Catcher").first.click(); pg.wait_for_selector("[data-testid=sheet-mode]")
    ok("Latihan" in pg.inner_text("[data-testid=sheet-mode]") and "tiada rekod" in pg.inner_text("[data-testid=sheet-mode]").lower(),"guest sheet says Practice = no records")
    pg.locator("[data-testid=sheet-close]").click()
    print("== Catcher artwork has no Santa/Christmas")
    src=open(os.path.join(os.path.dirname(__file__),"..","components","CatcherGame.js")).read().lower()
    ok("santa" not in src and "snow" not in src and "night sky" not in src,"catcher source is neutral (no Santa/snow/night-sky artwork or names)")
    print("== Leaderboard label")
    pg.goto(BASE+"/papan-markah"); pg.wait_for_selector("#pidq"); ok("Lihat rekod pemain" in pg.inner_text("main"),"guest identity selector is 'Lihat rekod pemain'")
    print("== Button + profile contrast")
    pg.goto(BASE+"/"); pg.locator("[data-testid=auth-login]").click(); pg.wait_for_selector("[data-testid=login-submit]")
    col=pg.evaluate("(()=>{const e=document.querySelector('[data-testid=login-submit]');const s=getComputedStyle(e);return [s.color,s.backgroundColor]})()")
    ok(contrast(rgb(col[0]),rgb(col[1]))>=7 and rgb(col[0])==[255,255,255],"login button: white text on burgundy, contrast %.1f"%contrast(rgb(col[0]),rgb(col[1])))
    pg.locator("[data-testid=login-skip]").click()
    for w,h in ((390,844),(1280,800)):
        pg.set_viewport_size({"width":w,"height":h}); pg.goto(BASE+"/profil"); pg.select_option("#prof-pid",value="p03"); pg.wait_for_selector("[data-testid=prof-stats]")
        box=pg.evaluate("(()=>{const n=document.querySelector('.phero .pid');const card=document.querySelector('.profmain');const s=getComputedStyle(n);return [1,s.color,getComputedStyle(card).backgroundColor]})()")
        ok(contrast(rgb(box[1]),rgb(box[2]))>=7,"%dpx profile name is high-contrast on the card (contrast %.1f)"%(w,contrast(rgb(box[1]),rgb(box[2]))))
        ok(ov(pg)<=1,"%dpx profile has no horizontal scroll"%w)
        st=pg.evaluate("(()=>{const e=[...document.querySelectorAll('.stat')].find(x=>/Rentetan/.test(x.textContent));if(!e)return document.body.innerText.slice(0,200);const b=e.querySelector('b').getBoundingClientRect();const o=document.querySelector('.stat b').getBoundingClientRect().height;return [b.height-o,e.getBoundingClientRect().width,e.scrollWidth]})()")
        print('   ',st if not isinstance(st,list) else '');ok(isinstance(st,list) and st[0]<=2 and st[2]<=st[1]+1,"%dpx win-streak card: value on one line, no overflow"%w)
    print("== Event TV")
    t=c.new_page(); t.goto(BASE+"/event-tv"); t.wait_for_selector("[data-testid=tv-clock]")
    ok(t.locator("[data-testid=tv-game-birthday]").count()==1 and "🔓" not in t.inner_text("body"),"TV shows schedule and game lock status without login")
    ok(not t.locator(".tvwrap input:not([type=range]), .tvwrap textarea, .tvwrap select").count() and t.locator("[data-testid=tv-exit]").count()==1,"TV (public) has no text fields; only exit, fullscreen, effects/music controls")
    print("== About + feedback + certificate")
    pg.set_viewport_size({"width":390,"height":844}); pg.goto(BASE+"/tentang"); pg.wait_for_selector("[data-testid=about]")
    ok("Next.js" in pg.inner_text("[data-testid=about]") and "Seronok menggunakan ABUMAR Gift Exchange?" in pg.inner_text("[data-testid=feedback]"),"About lists the real stack; feedback prompt present")
    ok(pg.locator("[data-testid=fb-login]").count()==1,"guest is asked to sign in to rate")
    choose(pg,pid="p04") if False else None
    import json,urllib.request
    pg.goto(BASE+"/profil")
    from _ui import _admin_pins
    pg.request.post(BASE+"/api/profile/session",data={"action":"login","pid":"p04","pin":_admin_pins()["p04"]},headers={"origin":BASE,"x-forwarded-for":"6.6.6.4"})
    pg.goto(BASE+"/tentang"); pg.wait_for_selector("[data-testid=fb-star-1]")
    pg.locator("[data-testid=fb-star-4]").click(); pg.fill("[data-testid=fb-msg]","Seronok!"); pg.locator("[data-testid=fb-send]").click(); pg.wait_for_selector("[data-testid=fb-msg-out]")
    ok("disimpan" in pg.inner_text("[data-testid=fb-msg-out]"),"signed-in rating saved")
    pg.reload(); pg.wait_for_selector("[data-testid=fb-remove]"); ok(pg.locator("[data-testid=fb-msg]").input_value()=="Seronok!","rating is loaded back (upsert); can be removed")
    pg.goto(BASE+"/sijil"); pg.wait_for_selector("[data-testid=cert-none]"); ok(True,"certificate page says none without a real podium result")
    print("== Admin: avatar approval tab + event centre")
    a=br.new_context(viewport={"width":1100,"height":900}).new_page(); a.goto(BASE+"/admin"); a.fill("input[type=password]",PW); a.keyboard.press("Enter")
    a.wait_for_selector("[role=tab]"); a.locator("[role=tab]:has-text('Gambar Profil')").click(); a.wait_for_selector("[data-testid=admin-avatars]")
    a.wait_for_selector("[data-testid=avatars-empty]"); ok(a.locator("[data-testid=avatars-empty]").count()==1,"admin avatar tab loads (empty list when nobody uploaded)")
    a.locator("[role=tab]:has-text('Acara')").click(); a.wait_for_selector("[data-testid=event-centre]"); a.wait_for_selector("[data-testid=fb-summary]")
    ok("1 penilaian" in a.inner_text("[data-testid=fb-summary]"),"admin sees the feedback aggregate")
    ok(a.locator("[data-testid=bday-admin]").count()==1 and a.locator("[data-testid=bd-preview]").is_disabled() and a.locator("[data-testid=bd-upsert]").count()==0,"birthday import: Check is disabled with no text, and the import button does not exist before a dry-run preview")
    ok(not errs,"no page errors"+(" "+str(errs[:1]) if errs else ""))
    br.close()
print(f"\n{P} passed, {F} failed"); sys.exit(1 if F else 0)
