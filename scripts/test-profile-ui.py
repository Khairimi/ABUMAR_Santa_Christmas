# V3 Phase 2 UI: profile page (stats, XP, achievements, event/history, PIN sign-in, edit, logout). Disposable server only.
import os, json, urllib.request
from playwright.sync_api import sync_playwright
BASE=os.environ.get("BASE","http://localhost:4600"); PW=os.environ.get("ADMIN_PASSWORD","testadmin-pass-123"); P=F=0
def ok(c,m):
    global P,F
    if c: P+=1; print("  PASS",m)
    else: F+=1; print("  FAIL",m)
def ov(pg): return pg.evaluate("document.documentElement.scrollWidth-document.documentElement.clientWidth")
with sync_playwright() as p:
    br=p.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--no-sandbox"]); errs=[]
    c=br.new_context(viewport={"width":390,"height":844},has_touch=True,is_mobile=True); pg=c.new_page(); pg.on("pageerror",lambda e:errs.append(str(e)))
    lg=pg.request.post(BASE+"/api/admin/login",data={"password":PW},headers={"origin":BASE}); ok(lg.status==200,"admin login (test server)")
    pins=pg.request.post(BASE+"/api/admin/action",data={"action":"pin","all":True},headers={"origin":BASE}).json()["pins"]
    pg.request.post(BASE+"/api/admin/logout",data={},headers={"origin":BASE})
    pg.goto(BASE+"/profil"); pg.wait_for_selector("#prof-pid"); pg.wait_for_function("document.querySelectorAll('#prof-pid option').length>=24"); pg.select_option("#prof-pid",index=1); pg.wait_for_selector("[data-testid=prof-hero]")
    pid=pg.eval_on_selector("#prof-pid","e=>e.value")
    ok(pg.locator("[data-testid=prof-xp]").count()==1 and "Tahap 1" in pg.inner_text("[data-testid=prof-xp]"),"level/XP shown (real data: starts at level 1)")
    ok(pg.locator("[data-testid^=ach-]").count()==6 and pg.locator("[data-testid^=ach-][data-earned='1']").count()==0,"six achievements, none earned, with criteria shown")
    ok("Belum ada padanan" in pg.inner_text("[data-testid=prof-stats]")+pg.inner_text("[data-testid=prof-hero]"),"honest empty state, no invented stats")
    ok(pg.locator("[data-testid=prof-edit] input#prof-nick").count()==0 and pg.locator("#prof-pin").count()==1,"not signed in: edit needs the PIN")
    pg.fill("#prof-pin","0000" if pins[pid]!="0000" else "1111"); pg.locator("[data-testid=prof-login]").click(); pg.wait_for_selector("[data-testid=prof-msg]"); ok(pg.locator("#prof-nick").count()==0,"wrong PIN does not sign in")
    pg.fill("#prof-pin",pins[pid]); pg.locator("[data-testid=prof-login]").click(); pg.wait_for_selector("#prof-nick")
    ok(pg.evaluate("Object.keys(localStorage).concat(Object.keys(sessionStorage)).join()").find("pin")<0 and pins[pid] not in pg.content(),"PIN not stored client-side or left in the page")
    pg.fill("#prof-nick","Bintang"); pg.select_option("#prof-banner","gold"); pg.locator("[data-testid=prof-save]").click(); pg.wait_for_selector("[data-testid=prof-nick]"); ok("Bintang" in pg.inner_text("[data-testid=prof-nick]"),"nickname saved and shown (official name still visible)")
    pg.select_option("#prof-pid",index=2); pg.wait_for_timeout(700); ok(pg.locator("#prof-nick").count()==0 and pg.locator("#prof-pin").count()==1,"switching to another player drops edit rights (profile is not authentication)")
    pg.select_option("#prof-pid",value=pid); pg.wait_for_selector("#prof-nick"); pg.locator("[data-testid=prof-logout]").click(); pg.wait_for_selector("#prof-pin"); ok(True,"explicit sign-out")
    pg.locator("[data-testid=prof-history]").click(); ok(pg.locator("[data-testid=prof-history]").get_attribute("aria-pressed")=="true","Event/History switch")
    for w in (375,768,1024,1440):
        pg.set_viewport_size({"width":w,"height":900}); pg.wait_for_timeout(300); ok(ov(pg)<=0,f"{w}px profile: no horizontal scroll")
    pg.locator("[data-testid=lang-toggle]").click(); pg.locator("[data-testid=lang-en]").click(); pg.wait_for_timeout(400); ok("Achievements" in pg.inner_text("[data-testid=prof-ach]") and "Win 1 multiplayer match" in pg.inner_text("[data-testid=prof-ach]"),"English labels and criteria")
    ok(errs==[],f"no JS errors {errs}"); br.close()
print(f"{P} passed, {F} failed")
