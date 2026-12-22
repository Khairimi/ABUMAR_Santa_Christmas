# V3 Phase 1: role-aware navigation, branding, titles, responsive layout, help text. Fresh server on BASE; ADMIN_PASSWORD from env.
import os
from playwright.sync_api import sync_playwright
BASE=os.environ.get("BASE","http://localhost:4600"); PW=os.environ.get("ADMIN_PASSWORD","testadmin-pass-123"); P=F=0
def ok(c,m):
    global P,F
    if c: P+=1; print("  PASS",m)
    else: F+=1; print("  FAIL",m)
def ov(pg): return pg.evaluate("document.documentElement.scrollWidth-document.documentElement.clientWidth")
def navn(pg): return pg.locator("nav.nav li").count()
def sw(pg,l): pg.locator("[data-testid=lang-toggle]").click(); pg.locator(f"[data-testid=lang-{l}]").click(); pg.wait_for_timeout(400)
with sync_playwright() as p:
    br=p.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--no-sandbox"]); errs=[]
    c=br.new_context(viewport={"width":390,"height":844},has_touch=True,is_mobile=True); pg=c.new_page(); pg.on("pageerror",lambda e:errs.append(str(e)))
    print("== ordinary visitor")
    pg.goto(BASE+"/"); pg.wait_for_timeout(800)
    ok(navn(pg)==4 and pg.locator("nav.nav a[href='/admin']").count()==0 and pg.locator("nav.nav a[href='/profil']").count()==1,"visitor sees Home, Arcade, Leaderboard, Profile only")
    ok("Christmas Event Management & Gaming Centre" in pg.inner_text("[data-testid=brand-sub]") and "ABUMAR Gift Exchange" in pg.inner_text("header.hero h1") and "Christmas Edition 2026" in pg.inner_text("header.hero h1"),"official brand + subtitle on Home")
    ok(pg.title()=="Home — Christmas Gift Exchange 2026","Home page title")
    for path,title in (("/bermain","ABUMAR Arcade"),("/papan-markah","Leaderboard — ABUMAR Hall of Fame"),("/profil","Player Profile"),("/admin","Event Control Centre")):
        pg.goto(BASE+path); ok(pg.title()==title,f"{path} title = {title}")
    ok(pg.locator("nav.nav a[href='/admin']").count()==0,"visiting /admin does not add Admin to the nav (not signed in)")
    ok(pg.request.get(BASE+"/api/admin/session").json()=={"admin":False},"session endpoint: admin false, no secrets")
    ok(pg.request.get(BASE+"/api/admin/state").status==401,"protected admin API still 401 for a visitor")
    print("== selected participant / local flags never grant admin")
    pg.goto(BASE+"/profil"); pg.wait_for_selector("#prof-pid"); pg.select_option("#prof-pid",index=1); pg.evaluate("localStorage.setItem('admin','1');localStorage.setItem('isAdmin','true')"); pg.reload(); pg.wait_for_timeout(700)
    ok(navn(pg)==4,"participant selection and local flags do not show Admin")
    print("== admin session")
    r=pg.request.post(BASE+"/api/admin/login",data={"password":PW},headers={"origin":BASE}); ok(r.status==200,"admin login")
    pg.goto(BASE+"/bermain"); pg.wait_for_selector("nav.nav a[href='/admin']"); ok(navn(pg)==5,"verified admin sees 5 items")
    ok(pg.evaluate("Object.keys(localStorage).join()").find("token")<0,"no admin token in localStorage")
    pg.set_viewport_size({"width":1280,"height":900}); ok(navn(pg)==5 and pg.locator("nav.nav a[href='/admin']").is_visible(),"desktop nav shows 5 too")
    pg.request.post(BASE+"/api/admin/logout",data={},headers={"origin":BASE}); pg.locator("nav.nav a[href='/papan-markah']").click(); pg.wait_for_function("document.querySelectorAll('nav.nav li').length===4",timeout=8000); ok(True,"after logout, Admin disappears on the next navigation")
    print("== responsive widths")
    for w in (375,430,768,1024,1440):
        cc=br.new_context(viewport={"width":w,"height":900}); q=cc.new_page(); q.on("pageerror",lambda e:errs.append(str(e)))
        for path in ("/","/bermain","/papan-markah","/profil"):
            q.goto(BASE+path); q.wait_for_timeout(700); ok(ov(q)<=0,f"{w}px {path}: no horizontal scroll")
        q.goto(BASE+"/bermain"); q.wait_for_timeout(900)
        cols=len({round(q.locator('.acard').nth(i).bounding_box()['x']) for i in range(q.locator('.acard').count())})
        ok((w<640 and cols==2) or (640<=w<960 and cols==3) or (w>=960 and cols in (3,4)),f"{w}px arcade columns={cols}")
        hs={round(q.locator('.acard').nth(i).bounding_box()['height']) for i in range(q.locator('.acard').count())}
        ok(max(hs)-min(hs)<=2,f"{w}px equal card heights")
        sw(q,"en"); q.goto(BASE+"/papan-markah"); q.wait_for_timeout(700); ok(ov(q)<=0,f"{w}px leaderboard EN: no overflow"); cc.close()
    print("== desktop lobby")
    for w in (1024,1440):
        cc=br.new_context(viewport={"width":w,"height":900}); q=cc.new_page(); q.on("pageerror",lambda e:errs.append(str(e)))
        q.goto(BASE+"/bermain/dadu"); q.wait_for_function("document.querySelectorAll('#r-pid option').length>=24"); q.select_option("#r-pid",label="Aunty Teya"); q.locator("[data-testid=room-create]").dispatch_event("click"); q.wait_for_selector("[data-testid=lobby]"); q.wait_for_timeout(500)
        a=q.locator("[data-testid=invite-bar]").bounding_box(); b=q.locator("[data-testid=lobby]").bounding_box(); sset=q.locator("[data-testid=room-settings]").bounding_box()
        ok(b["x"]>a["x"]+a["width"]-5 and abs(sset["x"]-a["x"])<4,f"{w}px lobby: invite+settings left, roster right (two columns)"); ok(ov(q)<=0,f"{w}px lobby: no horizontal scroll"); cc.close()
    ok(errs==[],f"no JS errors {errs}")
    br.close()
print(f"{P} passed, {F} failed")
