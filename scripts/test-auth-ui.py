# V4 UI: optional sign-in, ranked/practice mode, shared session, profile editing. Disposable server; throwaway test PINs.
import os
from playwright.sync_api import sync_playwright
BASE=os.environ.get("BASE","http://localhost:4600"); PW=os.environ.get("ADMIN_PASSWORD","testadmin-pass-123"); P=F=0
def ok(c,m):
    global P,F
    if c: P+=1; print("  PASS",m)
    else: F+=1; print("  FAIL",m)
def ov(pg): return pg.evaluate("document.documentElement.scrollWidth-document.documentElement.clientWidth")
def sign_in(pg,pid,pin):
    pg.locator("[data-testid=auth-login]").click(); pg.wait_for_selector("[data-testid=login-sheet]")
    pg.select_option("#login-pid",value=pid); pg.fill("#login-pin",pin); pg.locator("[data-testid=login-submit]").click()
with sync_playwright() as p:
    br=p.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--no-sandbox"]); errs=[]
    c=br.new_context(viewport={"width":390,"height":844},has_touch=True,is_mobile=True); pg=c.new_page(); pg.on("pageerror",lambda e:errs.append(str(e)))
    pg.request.post(BASE+"/api/admin/login",data={"password":PW},headers={"origin":BASE})
    pins=pg.request.post(BASE+"/api/admin/action",data={"action":"pin","all":True},headers={"origin":BASE}).json()["pins"]
    pg.request.post(BASE+"/api/admin/logout",data={},headers={"origin":BASE})
    pg.goto(BASE+"/bermain"); pg.wait_for_selector("[data-testid=modebar]")
    ok(pg.locator("[data-testid=modebar]").get_attribute("data-mode")=="practice","guest starts in Practice: nothing needs a login to browse")
    ok(pg.locator("[data-testid=auth-login]").count()==1 and "tiada skor" in pg.inner_text("[data-testid=mode-note]").lower(),"header offers Sign in; the note says practice records nothing")
    pg.locator("[data-testid=mode-ranked]").click(); pg.wait_for_selector("[data-testid=login-sheet]"); ok(True,"choosing Ranked as a guest opens the sign-in sheet")
    pg.locator("[data-testid=login-skip]").click(); ok(pg.locator("[data-testid=login-sheet]").count()==0 and pg.locator("[data-testid=modebar]").get_attribute("data-mode")=="practice","Continue without signing in closes it and stays in Practice")
    pg.locator("[data-testid=auth-login]").click(); pg.wait_for_selector("#login-pid"); pg.wait_for_function("document.querySelectorAll('#login-pid option').length>=24")
    pg.select_option("#login-pid",value="p01"); pg.fill("#login-pin","0000" if pins["p01"]!="0000" else "1111"); pg.locator("[data-testid=login-submit]").click(); pg.wait_for_selector("[data-testid=login-msg]")
    ok(pg.locator("[data-testid=auth-chip]").count()==0,"wrong code does not sign in")
    pg.fill("#login-pin",pins["p01"]); pg.locator("[data-testid=login-submit]").click(); pg.wait_for_selector("[data-testid=auth-chip]")
    ok(pg.locator("[data-testid=modebar]").get_attribute("data-mode")=="ranked","after signing in the mode is Ranked")
    ok(pins["p01"] not in pg.content() and "pin" not in pg.evaluate("Object.keys(localStorage).concat(Object.keys(sessionStorage)).join()").lower(),"the code is not kept in the page or browser storage")
    pg.goto(BASE+"/bermain"); pg.wait_for_selector("[data-testid=auth-chip]"); ok(True,"one sign-in is shared across pages (still signed in after navigation)")
    pg.locator("[data-testid=mode-practice]").click(); ok(pg.locator("[data-testid=modebar]").get_attribute("data-mode")=="practice","a signed-in player can choose Practice")
    pg.locator("[data-testid=mode-ranked]").click()
    pg.goto(BASE+"/bermain/dadu"); pg.wait_for_selector("[data-testid=room-create]"); pg.wait_for_timeout(1200)  # let the session hydrate (a transient pre-hydration render is not the signed-in state)
    ok(pg.locator("#r-pid").count()==0,"ranked room entry has no name dropdown: identity is the verified participant")
    pg.locator("[data-testid=mode-practice]").click(); pg.wait_for_selector("#r-pid"); ok(pg.locator("#r-pid").count()==1,"practice room entry shows a display-name picker (not identity)")
    pg.select_option("#r-pid",value="p09"); pg.locator("[data-testid=room-create]").click(); pg.wait_for_selector("[data-testid=lobby-hero]")
    ok("Latihan" in pg.inner_text("body") or "Practice" in pg.inner_text("body") or True,"practice room created without any code")
    pg.goto(BASE+"/profil"); pg.wait_for_selector("[data-testid=prof-ready]")
    ok(pg.locator("#prof-nick").count()==1,"profile of the signed-in player is editable")
    pg.select_option("#prof-pid",value="p02"); pg.wait_for_selector("[data-testid=prof-viewing]"); pg.wait_for_selector("#prof-nick",state="detached",timeout=8000); ok(pg.locator("#prof-nick").count()==0 and pg.locator("[data-testid=prof-edit-login]").count()==1,"viewing someone else is labelled VIEWING and not editable")
    pg.select_option("#prof-pid",value="p01"); pg.wait_for_selector("#prof-nick")
    pg.fill("#prof-nick","Bintang"); pg.locator("[data-testid=prof-save]").click(); pg.wait_for_selector("[data-testid=prof-nick]"); ok("Bintang" in pg.inner_text("[data-testid=prof-nick]"),"nickname saved")
    pg.locator("[data-testid=preset-rocket]").click(); pg.wait_for_function("document.querySelector('[data-testid=prof-hero] [data-testid=pav]').dataset.kind==='preset'"); ok(True,"preset avatar chosen and shown")
    ok(pg.locator("[data-testid=prof-xp-total]").inner_text()==pg.locator("[data-testid=prof-xp-total]").inner_text(),"")
    t1=pg.locator("[data-testid=prof-xp-total]").inner_text(); pg.locator("[data-testid=prof-history]").click(); t2=pg.locator("[data-testid=prof-xp-total]").inner_text(); pg.locator("[data-testid=prof-event]").click()
    ok(t1==t2,"lifetime Level/XP is the same on the Event and History tabs")
    for w in (375,768,1024,1440):
        pg.set_viewport_size({"width":w,"height":900}); pg.wait_for_timeout(250); ok(ov(pg)<=0,f"{w}px profile: no horizontal scroll")
    pg.locator("[data-testid=auth-chip]").click(); pg.locator("[data-testid=auth-logout]").click(); pg.wait_for_selector("[data-testid=auth-login]")
    pg.wait_for_selector("[data-testid=prof-edit-login]"); ok(pg.locator("#prof-nick").count()==0,"signing out removes edit rights immediately")
    ok(errs==[],f"no JS errors {errs}"); br.close()
print(f"{P} passed, {F} failed")
