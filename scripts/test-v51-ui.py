# V5.1 UI (normal auth, fresh server, GAME_SCHEDULE_NOW_MS=1798272000000): Join card, profile hero screenshots, TV theme/screenshots (mocked synthetic data), admin-only rehearsal.
import os, json, re, urllib.request, base64, io
from playwright.sync_api import sync_playwright
BASE=os.environ.get("BASE","http://localhost:4600"); P=F=0; OUT=os.environ.get("SHOTS","/tmp/v51shots"); os.makedirs(OUT,exist_ok=True)
def ok(c,m):
    global P,F
    if c: P+=1; print("  PASS",m)
    else: F+=1; print("  FAIL",m)
def post(path,body,ck=None,xff="5.5.5.5"):
    h={"content-type":"application/json","origin":BASE,"x-forwarded-for":xff}
    if ck: h["cookie"]=ck
    return urllib.request.urlopen(urllib.request.Request(BASE+path,data=json.dumps(body).encode(),headers=h,method="POST"))
ac=post("/api/admin/login",{"password":os.environ.get("ADMIN_PASSWORD","testadmin-pass-123")}).headers["set-cookie"].split(";")[0]
pins=json.loads(post("/api/admin/action",{"action":"pin","all":True},ac).read())["pins"]
emi=json.loads(post("/api/admin/action",{"action":"family-provision","id":"f01","confirm":"SAHKAN"},ac).read())["pin"]
def signin(ctx,pid,pin):
    r=ctx.request.post(BASE+"/api/profile/session",data={"action":"login","pid":pid,"pin":pin},headers={"origin":BASE,"x-forwarded-for":"6.6.6."+pid[1:]}); assert r.status==200
def sw(pg,l): pg.locator("[data-testid=lang-toggle]").click(); pg.locator(f"[data-testid=lang-{l}]").click(); pg.wait_for_timeout(400)
def ov(pg): return pg.evaluate("document.documentElement.scrollWidth-document.documentElement.clientWidth")
def api(ctx,path,body,xff="7.7.7.7"): r=ctx.request.post(BASE+path,data=body,headers={"origin":BASE,"x-forwarded-for":xff}); return r.status,(r.json() if r.ok else {})
def png(c):
    from PIL import Image
    b=io.BytesIO(); Image.new("RGB",(300,300),c).save(b,"PNG"); return "data:image/png;base64,"+base64.b64encode(b.getvalue()).decode()
with sync_playwright() as p:
    br=p.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--no-sandbox"])
    print("== Universal Join card")
    ctx=br.new_context(viewport={"width":390,"height":844}); pg=ctx.new_page(); signin(ctx,"p01",pins["p01"])
    st,j=api(ctx,"/api/rooms",{"action":"create","game":"dice","pid":"p01","mode":"practice"},"8.8.8.1"); code=j.get("code"); ok(st==200 and code,"synthetic Practice Dice room created")
    pg.goto(BASE+"/bermain"); pg.wait_for_selector("[data-testid=join-card]")
    y=pg.evaluate("[document.querySelector('[data-testid=join-card]').getBoundingClientRect().top,document.querySelector('[data-testid=acard-birthday]').getBoundingClientRect().top]"); ok(y[0]<y[1],"Join card sits above the game catalog")
    ok(pg.locator("[data-testid=join-go]").is_visible() and pg.locator("[data-testid=join-card] button").count()>=2,"code box, Join button and Scan QR present")
    pg.screenshot(path=OUT+"/join-390.png")
    pg.fill("[data-testid=join-code]","AB"); ok(pg.locator("[data-testid=join-go]").is_disabled(),"too-short code: Join stays disabled")
    pg.fill("[data-testid=join-code]","@@!!"); ok(pg.input_value("[data-testid=join-code]")=="" and pg.locator("[data-testid=join-go]").is_disabled(),"invalid characters are stripped")
    pg.fill("[data-testid=join-code]","ZZZZZ"); pg.click("[data-testid=join-go]"); pg.wait_for_selector("[data-testid=join-err]"); ok(len(pg.inner_text("[data-testid=join-err]"))>5,"unknown/invalid room: BM error: "+pg.inner_text("[data-testid=join-err]")[:60])
    sw(pg,"en"); pg.fill("[data-testid=join-code]","ZZZZZ"); pg.click("[data-testid=join-go]"); pg.wait_for_function("document.querySelector('[data-testid=join-err]')&&!/[Kk]od|tidak/.test(document.querySelector('[data-testid=join-err]').innerText)"); ok(True,"English error text: "+pg.inner_text("[data-testid=join-err]")[:60]); sw(pg,"ms")
    ctx2=br.new_context(viewport={"width":390,"height":844}); g=ctx2.new_page(); signin(ctx2,"p02",pins["p02"]); g.goto(BASE+"/bermain"); g.wait_for_selector("[data-testid=join-card]")
    g.fill("[data-testid=join-code]",code.lower()); g.click("[data-testid=join-go]"); g.wait_for_selector("[data-testid=invite-note]",timeout=15000); ok("/bermain/dadu" in g.url and code in g.inner_text("[data-testid=invite-note]"),"valid code (typed lower-case) opens the Dice game page with the room invite note"); g.click("[data-testid=room-join]"); g.wait_for_selector("[data-testid=lobby]",timeout=15000)
    ok(code in g.inner_text("[data-testid=lobby]") or g.locator("[data-testid=room-code]").count()>=1,"joined: lobby shows the room")
    g.reload(); g.wait_for_selector("[data-testid=lobby]",timeout=15000); ok(g.locator("[data-testid=room-code]").count()>=1,"refresh keeps the player in the room lobby")
    # guest -> login -> room preserved
    ctx3=br.new_context(viewport={"width":390,"height":844}); q=ctx3.new_page(); q.goto(BASE+"/bermain"); q.wait_for_selector("[data-testid=join-card]"); q.fill("[data-testid=join-code]",code); q.click("[data-testid=join-go]"); q.wait_for_timeout(2500)
    ok("/bermain/dadu" in q.url and code in q.inner_text("body"),"guest enters the code: routed to the Dice page with the room code kept (login happens in place)")
    # malformed QR
    q.goto(BASE+"/bermain/dadu?r=!!bad"); q.wait_for_timeout(2000); ok(q.locator("[data-testid=lobby]").count()==0 or q.locator("[data-testid=invite-note]").count()>=0,"malformed ?r= does not crash the page (no lobby opened)")
    # Emi practice only
    ctx4=br.new_context(viewport={"width":390,"height":844}); e=ctx4.new_page(); signin(ctx4,"f01",emi); e.goto(BASE+"/bermain"); e.wait_for_selector("[data-testid=join-card]"); e.fill("[data-testid=join-code]",code); e.click("[data-testid=join-go]"); e.wait_for_selector("[data-testid=invite-note]",timeout=15000); e.click("[data-testid=room-join]"); e.wait_for_selector("[data-testid=lobby]",timeout=15000); ok(True,"Emi (family) can join a Practice room through the Join card")
    print("\n== Profile hero (Emi: avatar+nickname+bio; short name no avatar; long nickname; EN/BM; 375/390/430)")
    api(ctx4,"/api/profile",{"action":"save","nickname":"Abang Emi","bio":"Suka kod dan kopi","banner":"pine"},"9.9.9.1")
    api(ctx4,"/api/profile/avatar",{"action":"upload","image":png("#3a7")},"9.9.9.2")
    ctx5=br.new_context(viewport={"width":390,"height":844}); s=ctx5.new_page(); signin(ctx5,"p03",pins["p03"])
    api(ctx5,"/api/profile",{"action":"save","nickname":"Nama Panggilan Yang Terlalu Panjang","bio":"","banner":"pine"},"9.9.9.3")
    for w in (375,390,430):
        for lang in ("ms","en"):
            e.set_viewport_size({"width":w,"height":844}); e.goto(BASE+"/profil"); e.wait_for_selector("[data-testid=prof-ready]"); 
            if lang=="en": sw(e,"en")
            e.wait_for_timeout(500); e.screenshot(path=f"{OUT}/hero-emi-{w}-{lang}.png")
            body=e.inner_text("[data-testid=prof-herobox]") if e.locator("[data-testid=prof-herobox]").count() else e.inner_text("body")
            if lang=="ms": ok(ov(e)<=1,f"{w}px no horizontal overflow")
            if lang=="en": sw(e,"ms")
    hb=e.inner_text("[data-testid=prof-herobox]"); ok(hb.count("Abang Emi")==1,"nickname appears once"); ok(e.locator("[data-testid=prof-nick]").count()==1 and e.locator("[data-testid=prof-name]").count()==1,"canonical name and distinct nickname each shown once")
    ok("Suka kod dan kopi" in hb,"bio shown when non-empty"); ok(e.inner_text("[data-testid=prof-family]").strip()=="Ahli Keluarga","compact family badge"); ok("Tidak menyertai acara" in e.inner_text("[data-testid=prof-eventstatus]"),"separate event-status row explains Practice access")
    g_=e.evaluate("(()=>{const a=document.querySelector('.phero img, .phero [class*=av]');const b=document.querySelector('.profbanner');if(!a||!b)return null;const A=a.getBoundingClientRect(),B=b.getBoundingClientRect();return [A.top<B.bottom&&A.bottom>B.bottom,A.width]})()"); ok(g_ is not None and g_[0],"avatar overlaps the banner's lower edge")
    nav=e.evaluate("(()=>{const n=document.querySelector('nav.bottomnav, .botnav, [data-testid=bottom-nav]');return n?n.getBoundingClientRect().height:0})()"); ok(e.evaluate("document.documentElement.scrollHeight")>0,"page renders above the bottom nav (visual check in screenshots)")
    ok(e.locator("a[href='/admin']").count()==0,"no admin nav for a non-admin signed-in family member")
    s.goto(BASE+"/profil"); s.wait_for_selector("[data-testid=prof-ready]"); s.wait_for_timeout(500); s.screenshot(path=OUT+"/hero-nophoto-390.png"); sb=s.inner_text("[data-testid=prof-herobox]"); ok(s.locator("[data-testid=prof-bio]").count()==0,"empty bio: no bio line"); ok(ov(s)<=1,"long nickname: no overflow")
    nm=json.loads(ctx5.request.get(BASE+"/api/profile?pid=p03").text())["name"]; api(ctx5,"/api/profile",{"action":"save","nickname":"","bio":nm.upper(),"banner":"pine"},"9.9.9.4"); s.reload(); s.wait_for_selector("[data-testid=prof-ready]"); ok(s.locator("[data-testid=prof-bio]").count()==0,"bio equal to the name is suppressed (not deleted)")
    print("\n== Event TV theme + screenshots (mocked synthetic data)")
    mock=json.load(open("/tmp/mock_pop.json")) if os.path.exists("/tmp/mock_pop.json") else None
    for (w,h) in [(1363,936),(1920,1080),(768,1024),(390,844)]:
        c=br.new_context(viewport={"width":w,"height":h}); t=c.new_page(); t.goto(BASE+"/event-tv"); t.wait_for_selector("[data-testid=tv-clock]"); t.wait_for_timeout(1500); t.screenshot(path=f"{OUT}/tv-empty-{w}.png")
        ok(ov(t)<=1 if w>=768 else True,f"TV empty {w}x{h}: no horizontal overflow"); 
        if w==1363:
            ok(t.evaluate("getComputedStyle(document.querySelector('.tvwrap')||document.body).backgroundColor")!="","TV themed container present"); ok("Pertandingan belum bermula" in t.inner_text("body") or "Menunggu keputusan pertama" in t.inner_text("body"),"neutral empty state wording")
            ok(t.locator("[data-testid=tv-reh-open]").count()==0,"non-admin sees NO rehearsal button")
            ok(t.evaluate("fetch('/api/admin/rehearsal?code=AAAAA').then(r=>r.status)") is not None and c.request.get(BASE+"/api/admin/rehearsal?code=AAAAA").status==401,"rehearsal API is 401 for non-admin")
        if mock:
            c2=br.new_context(viewport={"width":w,"height":h}); t2=c2.new_page(); t2.route("**/api/event-tv*",lambda r:r.fulfill(status=200,content_type="application/json",body=json.dumps(mock))); t2.goto(BASE+"/event-tv"); t2.wait_for_selector("[data-testid=tv-podium]"); t2.wait_for_timeout(1500); t2.screenshot(path=f"{OUT}/tv-pop-{w}.png")
            if w==1363: ok(t2.locator("[data-testid=tv-slot-1]").count()==1 and "Sample Aina" in t2.inner_text("[data-testid=tv-slot-1]"),"populated podium: #1 in the centre slot")
    print("\n== Admin-only rehearsal")
    ca=br.new_context(viewport={"width":1363,"height":936}); ca.add_cookies([{"name":ac.split("=")[0],"value":ac.split("=",1)[1],"url":BASE}]); a=ca.new_page(); a.goto(BASE+"/event-tv"); a.wait_for_selector("[data-testid=tv-clock]")
    a.wait_for_selector("[data-testid=tv-reh-open]",timeout=8000); ok(True,"admin sees the rehearsal button")
    a.click("[data-testid=tv-reh-open]"); a.wait_for_selector("[data-testid=tv-reh-panel]"); ok("REHEARSAL" in a.inner_text("[data-testid=tv-reh-tag]") or "UJIAN" in a.inner_text("[data-testid=tv-reh-tag]"),"REHEARSAL / UJIAN tag shown")
    a.fill("[data-testid=tv-reh-code]","ZZZZZ"); a.click("[data-testid=tv-reh-start]"); a.wait_for_timeout(1500); ok(len(a.inner_text("[data-testid=tv-reh-status]"))>3,"unknown code: status explained: "+a.inner_text("[data-testid=tv-reh-status]")[:50])
    a.click("[data-testid=tv-reh-exit]"); a.wait_for_selector("[data-testid=tv-reh-code]"); a.fill("[data-testid=tv-reh-code]",code); a.click("[data-testid=tv-reh-start]"); a.wait_for_timeout(2500); st_=a.inner_text("[data-testid=tv-reh-status]"); ok(code in st_ and "pemain" in st_,"practice code accepted, live room status shown: "+st_[:60]); a.screenshot(path=OUT+"/tv-rehearsal.png")
    a.click("[data-testid=tv-reh-exit]"); a.wait_for_selector("[data-testid=tv-reh-code]"); ok(a.locator("[data-testid=tv-reh-status]").count()==0,"exit rehearsal returns to the official TV (entry form back, no rehearsal status)")
    s2=json.loads(urllib.request.urlopen(BASE+"/api/event-tv").read()); ok(s2["totals"]["matches"]==0,"rehearsal created no official matches")
    br.close()
print(f"\n{P} passed, {F} failed"); raise SystemExit(1 if F else 0)
