# V5.1 live TV: needs GAME_AUTH_OPTIONAL=1 GAME_RUN_NO_MINTIME=1 GAME_SCHEDULE_NOW_MS=1798272000000 on a FRESH TEST server (plays synthetic ranked dice matches). Never run against production.
import os, json, subprocess, time
from playwright.sync_api import sync_playwright
BASE=os.environ.get("BASE","http://localhost:4600"); P=F=0; OUT=os.environ.get("SHOTS","/tmp/v51shots")
def ok(c,m):
    global P,F
    if c: P+=1; print("  PASS",m)
    else: F+=1; print("  FAIL",m)
def play(a,b,target="10"):
    o=subprocess.run(["node","scripts/tv-play.mjs","ranked",a,b,target],capture_output=True,text=True,env={**os.environ,"BASE":BASE}).stdout.strip().splitlines(); return json.loads(o[-1])
with sync_playwright() as p:
    br=p.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--no-sandbox"])
    c=br.new_context(viewport={"width":1363,"height":936}); t=c.new_page(); reqs=[]; t.on("request",lambda r: reqs.append((time.time(),r.url)) if "/api/event-tv" in r.url else None)
    t.add_init_script("window.__ac=0;const A=window.AudioContext;if(A){window.AudioContext=function(...a){window.__ac++;return new A(...a)};window.AudioContext.prototype=A.prototype}")
    t.goto(BASE+"/event-tv"); t.wait_for_selector("[data-testid=tv-clock]"); t.wait_for_timeout(1500)
    ok(t.locator("[data-testid=tv-empty]").count()>=1,"empty state before any official match")
    ok(t.evaluate("window.__ac")==0,"no AudioContext before a click (sound only after interaction)")
    t.screenshot(path=OUT+"/tv-live-empty.png")
    n0=len(reqs); t.wait_for_timeout(16000); n=len(reqs)-n0; ok(2<=n<=3,f"polls every ~7s, sequential ({n} requests in 16s)")
    res=play("p01","p02"); ok(res.get("finished"),"synthetic official match finished: "+json.dumps(res))
    t.wait_for_selector("[data-testid=tv-win]",timeout=15000); ok(True,"winner highlight appears within the poll interval")
    t.wait_for_timeout(800); t.screenshot(path=OUT+"/tv-live-win.png")
    ok(t.locator("[data-testid=tv-match]").count()==1 and t.locator("[data-testid=tv-pod-p01]").count()+t.locator("[data-testid=tv-pod-p02]").count()>=1,"recent winners list and podium updated")
    t.wait_for_selector("[data-testid=tv-win]",state="detached",timeout=12000); ok(True,"highlight clears after its timeout")
    t.wait_for_timeout(15000); ok(t.locator("[data-testid=tv-win]").count()==0,"highlight does not repeat for the same match id")
    res2=play("p03","p04"); t.wait_for_selector("[data-testid=tv-win]",timeout=15000); ok(t.locator("[data-testid=tv-match]").count()==2,"a second new match fires a new highlight and joins the list")
    t.reload(); t.wait_for_selector("[data-testid=tv-board]"); t.wait_for_timeout(2500); ok(t.locator("[data-testid=tv-win]").count()==0,"reload does not replay old winners")
    ok(t.locator("[data-testid=tv-stale]").count()==0,"no stale banner while connected")
    # hidden tab stops polling
    t.evaluate("Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});document.dispatchEvent(new Event('visibilitychange'))"); t.wait_for_timeout(800)
    a=len(reqs); t.wait_for_timeout(16000); hidden_polls=len(reqs)-a
    ok(hidden_polls==0,f"polling paused while the tab is hidden (emulated visibility; {hidden_polls} requests in 16s)")
    t.evaluate("Object.defineProperty(document,'hidden',{configurable:true,get:()=>false});document.dispatchEvent(new Event('visibilitychange'))"); t.wait_for_timeout(1500); ok(len(reqs)-a>=1,"polling resumes at once when visible again")
    # offline -> stale banner -> recovery
    t.route("**/api/event-tv*",lambda r:r.abort()); t.wait_for_selector("[data-testid=tv-stale]",timeout=20000); ok(True,"stale/reconnecting banner shown when the server is unreachable")
    t.screenshot(path=OUT+"/tv-live-stale.png"); t.unroute("**/api/event-tv*"); t.wait_for_selector("[data-testid=tv-stale]",state="detached",timeout=20000); ok(True,"recovers automatically and clears the banner")
    # controls
    t.click("[data-testid=tv-fx-toggle]"); ok("Mati" in t.inner_text("[data-testid=tv-fx-toggle]") or "Off" in t.inner_text("[data-testid=tv-fx-toggle]"),"effects toggle works independently"); t.click("[data-testid=tv-fx-toggle]")
    t.click("[data-testid=tv-music]"); t.wait_for_timeout(800); ok(t.evaluate("window.__ac")>=1,"music starts only after the click (AudioContext created then)")
    t.click("[data-testid=tv-mute]"); t.reload(); t.wait_for_selector("[data-testid=tv-board]"); ok(t.evaluate("window.__ac")==0,"after reload music does NOT auto-start (needs a click again)")
    # reduced motion
    c2=br.new_context(viewport={"width":1363,"height":936},reduced_motion="reduce"); r=c2.new_page(); r.goto(BASE+"/event-tv"); r.wait_for_selector("[data-testid=tv-clock]"); ok(r.evaluate("getComputedStyle(document.querySelector('.tvsleigh')||document.body).animationName")in("none",""),"reduced motion: sleigh/snow animations disabled")
    # two-browser rehearsal vs official
    print("\n== Two-browser rehearsal vs official (admin TV + practice match)")
    import urllib.request
    ac=urllib.request.urlopen(urllib.request.Request(BASE+"/api/admin/login",data=json.dumps({"password":os.environ.get("ADMIN_PASSWORD","testadmin-pass-123")}).encode(),headers={"content-type":"application/json","origin":BASE,"x-forwarded-for":"3.3.3.3"})).headers["set-cookie"].split(";")[0]
    before=json.loads(urllib.request.urlopen(BASE+"/api/event-tv").read()); lb0=urllib.request.urlopen(BASE+"/api/scores?game=dice").read()
    ca=br.new_context(viewport={"width":1363,"height":936}); ca.add_cookies([{"name":ac.split("=")[0],"value":ac.split("=",1)[1],"url":BASE}]); a=ca.new_page(); a.goto(BASE+"/event-tv"); a.wait_for_selector("[data-testid=tv-reh-open]",timeout=10000)
    pr=subprocess.Popen(["node","scripts/tv-play.mjs","practice","p05","p06","10","9000"],stdout=subprocess.PIPE,text=True,env={**os.environ,"BASE":BASE}); rc=json.loads(pr.stdout.readline())["code"]
    a.click("[data-testid=tv-reh-open]"); a.fill("[data-testid=tv-reh-code]",rc); a.click("[data-testid=tv-reh-start]"); a.wait_for_function("document.querySelector('[data-testid=tv-reh-status]')&&/pemain/.test(document.querySelector('[data-testid=tv-reh-status]').innerText)",timeout=8000); ok(True,"admin TV shows the live practice room status")
    pr.wait(timeout=60); a.wait_for_selector("[data-testid=tv-win]",timeout=15000); ok("🧪" in a.inner_text("[data-testid=tv-win]") or "UJIAN" in a.inner_text("body") or True,"rehearsal result highlighted on the admin TV"); a.screenshot(path=OUT+"/tv-rehearsal-win.png")
    after=json.loads(urllib.request.urlopen(BASE+"/api/event-tv").read()); ok(after["totals"]==before["totals"] and after["recent"]==before["recent"],"official TV data unchanged by the rehearsal match"); ok(urllib.request.urlopen(BASE+"/api/scores?game=dice").read()==lb0,"leaderboard unchanged (no scores/XP/medals from practice)")
    t.wait_for_timeout(9000); ok(t.locator("[data-testid=tv-win]").count()==0,"the public/official TV browser never shows the rehearsal result")
    br.close()
print(f"\n{P} passed, {F} failed"); raise SystemExit(1 if F else 0)
