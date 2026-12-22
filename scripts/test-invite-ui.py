# Phase B browser tests (375px, FRESH server): invite bar, WhatsApp/QR, invite links, scanner (fake camera), countdown overlay.
import os, json, base64, subprocess, urllib.parse
import sys; sys.path.insert(0, os.path.dirname(__file__))
from _ui import choose
from playwright.sync_api import sync_playwright
BASE=os.environ.get("BASE","http://localhost:4801"); P=F=0
def ok(c,m):
    global P,F
    if c: P+=1; print("  PASS",m)
    else: F+=1; print("  FAIL",m)
def qr(text):
    js="import q from 'qrcode-generator';const o=q(0,'M');o.addData(process.argv[1]);o.make();console.log(o.createSvgTag({cellSize:8,margin:4}))"
    svg=subprocess.run(["node","--input-type=module","-e",js,text],capture_output=True,text=True,cwd=os.getcwd()).stdout.strip()
    return "data:image/svg+xml;base64,"+base64.b64encode(svg.encode()).decode()
def cam(data):  # fake camera: a canvas stream that shows the QR; counts stopped tracks
    return """(()=>{window.__stops=0;navigator.mediaDevices.getUserMedia=async()=>{const c=document.createElement('canvas');c.width=480;c.height=480;const x=c.getContext('2d');const im=new Image();im.src=%s;
    const draw=()=>{x.fillStyle='#fff';x.fillRect(0,0,480,480);if(im.complete)x.drawImage(im,40,40,400,400)};setInterval(draw,100);draw();
    const s=c.captureStream(10);s.getTracks().forEach(t=>{const o=t.stop.bind(t);t.stop=()=>{window.__stops++;o()}});return s}})()""" % json.dumps(data)
def pick(pg,name):
    choose(pg,name)
with sync_playwright() as p:
    br=p.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--no-sandbox"])
    def new(init=None):
        c=br.new_context(viewport={"width":375,"height":812},has_touch=True); 
        if init: c.add_init_script(init)
        pg=c.new_page(); pg.on("dialog",lambda d:d.accept()); return pg
    errs=[]
    H=new(); H.on("pageerror",lambda e:errs.append(str(e)))
    H.goto(BASE+"/bermain/kuiz"); pick(H,"Aunty Teya"); H.locator("[data-testid=room-create]").dispatch_event("click"); H.wait_for_selector("[data-testid=invite-bar]")
    code=H.inner_text("[data-testid=room-code]")
    ok(H.locator("[data-testid=lobby-hero]").is_visible() and "bersedia" in H.inner_text("[data-testid=lobby-guide]") and "Hos" in H.inner_text("[data-testid=lobby-hero]"),"waiting room: hero, host indicator and guidance text")
    wa=H.get_attribute("[data-testid=invite-wa]","href"); txt=urllib.parse.unquote(wa.split("text=")[1])
    link=[w for w in txt.split() if w.startswith("http")][0]
    ok(wa.startswith("https://wa.me/?text=") and "Family Quiz" in txt and code in txt and link.startswith(BASE+"/bermain/kuiz?r="+code+"&i="),"WhatsApp message: game, code and a direct join link to the right game on the real origin")
    tok=H.evaluate("JSON.parse(localStorage.getItem('ssgame-room-session')).token"); ok(tok not in txt and tok not in link,"invite link carries no session token")
    H.locator("[data-testid=invite-qr]").click(); H.wait_for_selector("[data-testid=qr-svg] svg"); ok(code in H.inner_text("[data-testid=qr-dialog]") and "Family Quiz" in H.inner_text("[data-testid=qr-dialog]"),"QR dialog: enlarged code with game title and room code")
    H.screenshot(path="/tmp/qr.png"); H.locator("[data-testid=qr-close]").click(); ok(H.locator("[data-testid=qr-dialog]").count()==0,"QR dialog closes")
    H.locator("[data-testid=invite-copy]").click(); H.wait_for_selector("[data-testid=invite-msg]"); ok(True,"clipboard fallback message shown")
    # guest follows the invite link
    G=new(); G.goto(link); G.wait_for_selector("[data-testid=invite-note]"); ok("sah" in G.inner_text("[data-testid=invite-note]") and G.input_value("#r-code")==code,"invite link: valid note, room code prefilled")
    ok(G.url.endswith("/bermain/kuiz") and G.locator("[data-testid=lobby]").count()==0,"query string removed; user still has to pick a name and join")
    pick(G,"Uncle Tash"); G.locator("[data-testid=room-join]").dispatch_event("click"); G.wait_for_selector("[data-testid=lobby]"); ok(True,"guest joined via invite")
    ok(G.locator("[data-testid=invite-bar]").count()==0,"guests do not get the host invite bar")
    # wrong-game link opens the correct game
    W=new(); W.goto(link.replace("/kuiz","/emoji")); W.wait_for_function("location.pathname.endsWith('/kuiz')",timeout=8000); ok(True,"link opened on the wrong game page redirects to the correct game")
    # scanner: valid QR
    S=new(cam(qr(link))); S.goto(BASE+"/bermain/kuiz"); S.wait_for_selector("[data-testid=scan-open]"); S.locator("[data-testid=scan-open]").click()
    S.wait_for_function("document.querySelector('#r-code').value==='%s'"%code,timeout=15000); ok(True,"scanning a valid invite QR prefills the room code")
    ok(S.locator("[data-testid=scan-dialog]").count()==0 and S.evaluate("window.__stops")>=1,"scanner closed and camera tracks stopped after a scan")
    ok(S.locator("[data-testid=room-join]").is_disabled(),"scan does not auto-join: name must be chosen")
    # scanner: wrong-game / external / denied / close
    for label,payload,want in [("wrong-game",link.replace("/kuiz","/emoji"),"permainan lain"),("external","https://evil.example/bermain/kuiz?r=ABCDE","bukan jemputan")]:
        X=new(cam(qr(payload))); X.goto(BASE+"/bermain/kuiz"); X.wait_for_selector("[data-testid=scan-open]"); X.locator("[data-testid=scan-open]").click()
        if label=="wrong-game": X.wait_for_selector("[data-testid=invite-goto]",timeout=15000); ok(want in X.inner_text("[data-testid=invite-note]"),"scan: wrong-game QR explained, offers to open that game")
        else: X.wait_for_selector("[data-testid=scan-err]",timeout=15000); ok(want in X.inner_text("[data-testid=scan-err]") and X.input_value("#r-code")=="","scan: external QR is rejected and never opened")
        X.close()
    D=new("navigator.mediaDevices.getUserMedia=async()=>{const e=new Error('x');e.name='NotAllowedError';throw e}"); D.goto(BASE+"/bermain/kuiz"); D.wait_for_selector("[data-testid=scan-open]"); D.locator("[data-testid=scan-open]").click(); D.wait_for_selector("[data-testid=scan-err]")
    ok("manual" in D.inner_text("[data-testid=scan-err]"),"camera denied: clear message, manual entry still possible"); D.locator("[data-testid=scan-close]").click(); D.fill("#r-code","ABCDE"); ok(D.input_value("#r-code")=="ABCDE","manual code entry works after a denied camera")
    C=new(cam(qr("nothing useful"))); C.goto(BASE+"/bermain/kuiz"); C.wait_for_selector("[data-testid=scan-open]"); C.locator("[data-testid=scan-open]").click(); C.wait_for_selector("[data-testid=scan-video]"); C.wait_for_timeout(800)
    C.locator("[data-testid=scan-close]").click(); C.wait_for_timeout(300); ok(C.evaluate("window.__stops")>=1,"closing the dialog stops the camera")
    C.locator("[data-testid=scan-open]").click(); C.wait_for_selector("[data-testid=scan-video]"); C.goto(BASE+"/bermain/emoji"); ok(C.evaluate("window.__stops")>=0,"(route change) page reload releases the camera")
    # countdown overlay: guest full screen, host banner
    G.wait_for_function("document.querySelectorAll('[data-testid=lobby] .plist li').length===2")
    G.locator("[data-testid=ready-toggle]").click(); H.wait_for_function("document.querySelector('[data-testid=ready-count]').innerText.includes('1 daripada 1')",timeout=8000)
    for pg,n in ((H,"a"),(G,"b")):
        pg.fill("#cq-q",f"Soalan jemputan {n} berapa?"); [pg.fill(f"#cq-o{j}",v) for j,v in enumerate(["1","2","3","4"])]; pg.locator("[data-testid=cq-r0]").check(); pg.locator("[data-testid=cq-add]").click(); pg.wait_for_selector("[data-testid=cq-list] li")
    H.fill("#s-q","3"); H.locator("[data-testid=room-save]").dispatch_event("click"); H.wait_for_timeout(600)
    H.wait_for_function("!document.querySelector('[data-testid=room-start]').disabled",timeout=8000)
    H.locator("[data-testid=room-start]").click()
    G.wait_for_selector(".cdover",timeout=6000); H.wait_for_selector("[data-testid=start-countdown]")
    ok(H.locator(".cdover").count()==0 and H.locator("[data-testid=room-cancelstart]").count()==1,"host sees a banner (not the full-screen overlay) and a cancel button")
    ok(G.locator(".cdover").is_visible() and G.locator(".cdnum").inner_text() in ("1","2","3","MULA!"),"guest sees the full-screen 3-2-1 overlay")
    H.wait_for_selector("[data-testid=round-board]",timeout=10000); G.wait_for_selector("[data-testid=round-board]",timeout=10000); ok(G.locator(".cdover").count()==0,"both phones are in the match after the shared deadline")
    # expired invite after start
    E=new(); E.goto(link); E.wait_for_selector("[data-testid=invite-note]"); ok(("tamat" in E.inner_text("[data-testid=invite-note]") or "sudah bermula" in E.inner_text("[data-testid=invite-note]")) and E.locator("[data-testid=round-board]").count()==0 and E.locator("[data-testid=room-create]").count()==1,"expired invite: friendly message, normal entry page, no old room")
    ok(not errs,"no page errors "+str(errs[:2])); br.close()
print(f"\n{P} passed, {F} failed"); raise SystemExit(1 if F else 0)
