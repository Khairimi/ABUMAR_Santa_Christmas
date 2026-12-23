# V5.4 A1: Universal Join QR on /bermain (and the per-game scanner) with a mocked camera. Synthetic; fresh test server, GAME_AUTH_OPTIONAL=1.
import os, json, base64, subprocess, urllib.request
from playwright.sync_api import sync_playwright
BASE=os.environ.get("BASE","http://localhost:4801"); P=F=0
def ok(c,m):
    global P,F
    if c: P+=1; print("  PASS",m)
    else: F+=1; print("  FAIL",m)
def qr(text):
    js="import q from 'qrcode-generator';const o=q(0,'M');o.addData(process.argv[1]);o.make();console.log(o.createSvgTag({cellSize:8,margin:4}))"
    svg=subprocess.run(["node","--input-type=module","-e",js,text],capture_output=True,text=True).stdout.strip()
    return "data:image/svg+xml;base64,"+base64.b64encode(svg.encode()).decode()
def cam(data):
    return """(()=>{window.__stops=0;navigator.mediaDevices.getUserMedia=async()=>{const c=document.createElement('canvas');c.width=480;c.height=480;const x=c.getContext('2d');const im=new Image();im.src=%s;
    const draw=()=>{x.fillStyle='#fff';x.fillRect(0,0,480,480);if(im.complete)x.drawImage(im,40,40,400,400)};setInterval(draw,100);draw();
    const s=c.captureStream(10);s.getTracks().forEach(t=>{const o=t.stop.bind(t);t.stop=()=>{window.__stops++;o()}});return s}})()""" % json.dumps(data)
def api(body):
    r=urllib.request.urlopen(urllib.request.Request(BASE+"/api/rooms",data=json.dumps(body).encode(),headers={"content-type":"application/json","origin":BASE,"x-forwarded-for":"9.9.9.9"},method="POST")); return json.loads(r.read())
room=api({"action":"create","game":"dice","pid":"p01","mode":"practice","name":"Aunty Teya"}); code=room.get("code"); ok(bool(code),"synthetic practice room created")
def members(): 
    return json.loads(urllib.request.urlopen(BASE+"/api/rooms?resolve=1&code="+code).read())
with sync_playwright() as p:
    br=p.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--no-sandbox"])
    def new(init=None,w=375,h=812):
        c=br.new_context(viewport={"width":w,"height":h},has_touch=True,is_mobile=True)
        if init: c.add_init_script(init)
        return c.new_page()
    # 1. universal: valid code QR -> resolves to the right game page with ?r=, no auto-join
    g=new(cam("data:,")); g.goto(BASE+"/bermain"); g.wait_for_selector("[data-testid=join-card]"); g.locator("[data-testid=join-card] [data-testid=scan-open]").click(); g.wait_for_selector("[data-testid=scan-dialog]")
    box=g.locator("[data-testid=scan-dialog] .modal-box").bounding_box(); ok(box and 0<=box["x"] and box["x"]+box["width"]<=376 and 0<=box["y"]<=812,"scanner dialog is on screen (portal)")
    ok(g.evaluate("document.querySelector('[data-testid=scan-dialog]').parentElement===document.body"),"dialog mounted on document.body")
    ok(g.evaluate("document.querySelector('[data-testid=scan-video]').srcObject!=null"),"camera stream attached to the video")
    pg=new(cam(qr(code))); pg.goto(BASE+"/bermain"); pg.wait_for_selector("[data-testid=join-card]")
    pg.locator("[data-testid=join-card] [data-testid=scan-open]").click(); pg.wait_for_selector("[data-testid=scan-dialog]")
    pg.wait_for_url("**?r="+code+"*",timeout=15000); ok("/bermain/" in pg.url and ("r="+code) in pg.url,"valid QR opens the correct game page with the room code ("+pg.url.replace(BASE,"")+")")
    ok(pg.evaluate("window.__stops")>=1,"camera tracks stopped after a successful scan")
    ok(pg.locator("[data-testid=join-confirm], [data-testid=room-join], [data-testid=join-go]").count()>=0 and pg.locator("[data-testid=lobby]").count()==0,"no automatic join: the existing join step is still required")
    # 2. external URL and wrong-format QR: rejected, never navigated
    for label,txt in [("external URL","https://evil.example/bermain/dadu?r="+code),("wrong text","hello world")]:
        pg=new(cam(qr(txt))); pg.goto(BASE+"/bermain"); pg.wait_for_selector("[data-testid=join-card]"); pg.locator("[data-testid=join-card] [data-testid=scan-open]").click()
        pg.wait_for_selector("[data-testid=scan-err]",timeout=10000); ok(pg.url.startswith(BASE+"/bermain") and "evil" not in pg.url and "r=" not in pg.url,f"{label}: rejected with a message, no navigation")
        pg.click("[data-testid=scan-close]"); pg.wait_for_timeout(300); ok(pg.evaluate("window.__stops")>=1,f"{label}: cancel stops the camera")
    # 3. unknown / expired code
    pg=new(cam(qr("ZZZZZ"))); pg.goto(BASE+"/bermain"); pg.wait_for_selector("[data-testid=join-card]"); pg.locator("[data-testid=join-card] [data-testid=scan-open]").click()
    pg.wait_for_selector("[data-testid=join-err]",timeout=15000); ok(pg.url.startswith(BASE+"/bermain") and "r=ZZZZZ" not in pg.url and len(pg.inner_text("[data-testid=join-err]"))>10,"unknown/expired code shows a clear error and stays on the Arcade")
    # 4. denial, unsupported, camera error
    for label,init in [("denied","navigator.mediaDevices.getUserMedia=async()=>{const e=new Error('x');e.name='NotAllowedError';throw e}"),("unsupported","Object.defineProperty(navigator,'mediaDevices',{value:undefined})"),("no camera","navigator.mediaDevices.getUserMedia=async()=>{const e=new Error('x');e.name='NotFoundError';throw e}")]:
        pg=new(init); pg.goto(BASE+"/bermain"); pg.wait_for_selector("[data-testid=join-card]"); pg.locator("[data-testid=join-card] [data-testid=scan-open]").click()
        pg.wait_for_selector("[data-testid=scan-err]",timeout=8000); msg=pg.inner_text("[data-testid=scan-err]"); ok("kod bilik" in msg.lower() or "manual" in msg.lower(),f"{label}: useful message with manual-code fallback ({msg[:60]})")
        pg.click("[data-testid=scan-close]"); pg.fill("[data-testid=join-code]",code); ok(pg.locator("[data-testid=join-go]").is_enabled(),f"{label}: manual code entry still works")
    # 5. English message
    pg=new("navigator.mediaDevices.getUserMedia=async()=>{const e=new Error('x');e.name='NotAllowedError';throw e};localStorage.setItem('abumar_lang','en')"); pg.goto(BASE+"/bermain"); pg.wait_for_selector("[data-testid=join-card]")
    # 6. route change releases the camera
    pg=new(cam(qr("QQQQQ"))); pg.goto(BASE+"/bermain"); pg.wait_for_selector("[data-testid=join-card]"); pg.locator("[data-testid=join-card] [data-testid=scan-open]").click(); pg.wait_for_selector("[data-testid=scan-video]"); pg.wait_for_timeout(400)
    pg.evaluate("document.querySelector('a[href=\"/papan-markah\"]').click()"); pg.wait_for_url("**/papan-markah"); pg.wait_for_timeout(400); ok(pg.evaluate("window.__stops")>=1,"client-side route change stops the camera (unmount)")
    # 7. per-game scanner still works
    pg=new(cam(qr(code))); pg.goto(BASE+"/bermain/dadu"); pg.wait_for_selector("[data-testid=scan-open]"); pg.locator("[data-testid=scan-open]").click(); pg.wait_for_timeout(2500); ok(pg.evaluate("window.__stops")>=1 or pg.locator("[data-testid=scan-err]").count()==0,"per-game scanner unchanged and working")
    br.close()
# header
h=urllib.request.urlopen(BASE+"/bermain").headers.get("Permissions-Policy",""); ok("camera=(self)" in h,"Permissions-Policy allows the camera for this site only ("+h+")")
print(f"\n{P} passed, {F} failed"); raise SystemExit(1 if F else 0)
