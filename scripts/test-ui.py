# Playwright UI tests: gift flow, privacy, games, leaderboard, admin, mobile layout. Needs server on BASE with env.
import os, json, sys, time, re, urllib.request
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from playwright.sync_api import sync_playwright
BASE=os.environ.get("BASE","http://localhost:3200"); ADMIN=os.environ["ADMIN_PASSWORD"]
P=F=0
def ok(c,m):
    global P,F
    if c: P+=1; print("  PASS",m)
    else: F+=1; print("  FAIL",m)
def api(path,body=None,cookie=None):
    h={"content-type":"application/json","x-forwarded-for":"3.3.3.3"}
    if cookie:h["cookie"]=cookie
    r=urllib.request.Request(BASE+path,data=json.dumps(body).encode() if body is not None else None,headers=h,method="POST" if body is not None else "GET")
    resp=urllib.request.urlopen(r); return json.loads(resp.read()),resp.headers.get("set-cookie")
_,sc=api("/api/admin/login",{"password":ADMIN}); ck=sc.split(";")[0]
parts,_=api("/api/participants"); ids=[p["id"] for p in parts["participants"]]; names={p["id"]:p["name"] for p in parts["participants"]}
api("/api/admin/action",{"action":"draw","confirm":"UNDI"},ck)
pins=api("/api/admin/action",{"action":"pin","all":True},ck)[0]["pins"]
st=api("/api/admin/state",None,ck)[0]; rec={r["id"]:r["recipient"] for r in st["rows"]}
api("/api/admin/action",{"action":"set-event","date":"2031-12-25","time":"10:00"},ck)
who=ids[3]
VIEWS={"iPhone 375x812":(375,812),"iPhone 390x844":(390,844),"small 320x568":(320,568),"tablet 768x1024":(768,1024),"desktop 1280x800":(1280,800)}
def overflow(pg): return pg.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
def clipped(pg):
    return pg.evaluate("""()=>{const bad=[];document.querySelectorAll('button,a:not(.skip),input,select,h1,h2,.stat,.card').forEach(e=>{const r=e.getBoundingClientRect();if(r.width===0||r.height===0)return;if(r.right>innerWidth+1||r.left<-1)bad.push((e.className||e.tagName)+':'+Math.round(r.left)+'-'+Math.round(r.right))});return bad.slice(0,5)}""")
def small_targets(pg):
    return pg.evaluate("""()=>{const bad=[];document.querySelectorAll('button:not(:disabled),a[href],select').forEach(e=>{const r=e.getBoundingClientRect();if(!r.width)return;if(r.height<30||r.width<30)bad.push((e.textContent||e.tagName).trim().slice(0,20)+' '+Math.round(r.width)+'x'+Math.round(r.height))});return bad.slice(0,8)}""")
with sync_playwright() as pw:
    br=pw.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--no-sandbox"])
    def ctx(w=375,h=812):
        return br.new_context(viewport={"width":w,"height":h},device_scale_factor=2,has_touch=True,is_mobile=w<500)
    print("\n== Gift reveal flow (375x812)")
    c=ctx(); pg=c.new_page(); errs=[]; pg.on("pageerror",lambda e:errs.append(str(e)))
    reqs=[]; pg.on("request",lambda r:reqs.append(r.url))
    pg.goto(BASE+"/"); pg.wait_for_selector("select option",state="attached")
    pg.wait_for_selector("[data-testid=countdown]",timeout=5000); ok("Hari" in pg.inner_text("[data-testid=countdown]") and "Saat" in pg.inner_text("[data-testid=countdown]"),"countdown shows Hari/Jam/Minit/Saat when a date is configured")
    pg.select_option("select",who); pg.fill("input[inputmode=numeric], input[type=password]",pins[who]); pg.click("button[type=submit]")
    pg.wait_for_selector("text=Tekan hadiah untuk membuka")
    ok(names[who] in pg.inner_text("main"),"greets the participant by name")
    ok(rec[who] not in pg.content(),"recipient NOT in the page before the gift is tapped")
    ok(not any("/api/reveal/open" in r for r in reqs),"no request for the recipient before the tap")
    ok(not api("/api/admin/state",None,ck)[0]["rows"][3]["viewedAt"],"not marked viewed before the tap")
    pg.click("button.giftbtn, button:has-text('Tekan hadiah')")
    pg.wait_for_selector("[data-testid=result]",timeout=8000)
    ok(rec[who] in pg.inner_text("[data-testid=result]") and "RM10" in pg.inner_text("[data-testid=result]"),"recipient + RM10 shown after the tap")
    ok("Selamat berkumpul" in pg.inner_text("main"),"personalised gathering greeting")
    ok(api("/api/admin/state",None,ck)[0]["rows"][3]["viewedAt"] is not None,"marked viewed only now")
    ls=pg.evaluate("JSON.stringify(Object.entries(localStorage))+JSON.stringify(Object.entries(sessionStorage))")
    ok(rec[who] not in ls and pins[who] not in ls,"no secret result or PIN in localStorage/sessionStorage")
    ok(overflow(pg)<=0,"no horizontal overflow on reveal")
    pg.click("button:has-text('Sembunyikan Keputusan')"); pg.wait_for_timeout(300)
    ok(pg.locator("[data-testid=result]").count()==0,"'Sembunyikan Keputusan' removes the result from the page")
    # visibility change clears
    pg.reload(); pg.wait_for_selector("select option",state="attached"); pg.select_option("select",who); pg.fill("input[inputmode=numeric], input[type=password]",pins[who]); pg.click("button[type=submit]")
    pg.wait_for_selector("text=Tekan hadiah"); pg.click("button.giftbtn, button:has-text('Tekan hadiah')"); pg.wait_for_selector("[data-testid=result]")
    pg.evaluate("Object.defineProperty(document,'hidden',{value:true,configurable:true});Object.defineProperty(document,'visibilityState',{value:'hidden',configurable:true});document.dispatchEvent(new Event('visibilitychange'))")
    pg.wait_for_timeout(400); ok(pg.locator("[data-testid=result]").count()==0,"result cleared when the tab is hidden / app switched")
    # navigating away
    pg.reload(); pg.wait_for_selector("select option",state="attached"); pg.select_option("select",who); pg.fill("input[inputmode=numeric], input[type=password]",pins[who]); pg.click("button[type=submit]")
    pg.wait_for_selector("text=Tekan hadiah"); pg.click("button.giftbtn, button:has-text('Tekan hadiah')"); pg.wait_for_selector("[data-testid=result]")
    pg.click("nav a[href='/bermain']"); pg.wait_for_url("**/bermain"); pg.go_back(); pg.wait_for_selector("select option",state="attached")
    ok(pg.locator("[data-testid=result]").count()==0,"navigating away and back does not restore the result")
    # 2-minute auto-hide using fake clock
    pg.reload(); pg.wait_for_selector("select option",state="attached")
    pg.clock.install(); pg.select_option("select",who); pg.fill("input[inputmode=numeric], input[type=password]",pins[who]); pg.click("button[type=submit]")
    pg.wait_for_selector("text=Tekan hadiah"); pg.click("button.giftbtn, button:has-text('Tekan hadiah')"); pg.wait_for_selector("[data-testid=result]")
    pg.clock.fast_forward(119000); pg.wait_for_timeout(100); still=pg.locator("[data-testid=result]").count()==1
    pg.clock.fast_forward(2500); pg.wait_for_timeout(300)
    ok(still and pg.locator("[data-testid=result]").count()==0,"result auto-hides at 2 minutes (still visible at 119 s, gone after 121.5 s)")
    ok(not errs,"no JS errors on the Utama page "+str(errs[:2])); c.close()
    # token single-use in browser: replay
    print("\n== Lockout UI")
    c=ctx(); pg=c.new_page(); v=ids[9]; bad="0000" if pins[v]!="0000" else "1111"
    pg.goto(BASE+"/"); pg.wait_for_selector("select option",state="attached"); pg.select_option("select",v)
    for i in range(5):
        pg.fill("input[inputmode=numeric], input[type=password]",bad); pg.click("button[type=submit]"); pg.wait_for_timeout(350)
    txt=pg.inner_text("main"); ok("15 minit" in txt or "14 minit" in txt,"lockout message shows the real remaining time: "+re.findall(r"\d+ minit[^.]*",txt)[:1].__str__())
    api("/api/admin/action",{"action":"unlock","id":v},ck); c.close()

    print("\n== Catcher game (375x812)")
    c=ctx(); pg=c.new_page(); errs=[]; pg.on("pageerror",lambda e:errs.append(str(e)))
    pg.goto(BASE+"/bermain"); ok("PIN" not in pg.inner_text("main") or "Tidak perlu" in pg.inner_text("main"),"Playground reachable without a PIN")
    ok(overflow(pg)<=0,"hub: no horizontal overflow")
    from _ui import _admin_pins, pid_of
    pg.request.post(BASE+"/api/profile/session",data={"action":"login","pid":pid_of("Zharif"),"pin":_admin_pins()[pid_of("Zharif")]},headers={"origin":BASE,"x-forwarded-for":"6.6.6.9"})
    pg.goto(BASE+"/bermain?test=1"); pg.wait_for_selector("[data-testid=auth-chip]"); pg.locator("[data-testid=acard-catcher]").click(); pg.locator("[data-testid=sheet-play]").click()
    pg.wait_for_selector("canvas"); pg.click("button:has-text('Mula Main')"); pg.wait_for_function("window.__SS_TEST__ && window.__SS_TEST__.state() && window.__SS_TEST__.state().t>0.2")
    pg.evaluate("document.querySelector('.game').scrollIntoView({block:'start'})"); gb=pg.evaluate("(()=>{const r=document.querySelector('.game').getBoundingClientRect(),n=document.querySelector('nav').getBoundingClientRect();return [r.height,n.top-0]})()"); ok(gb[0]<=gb[1]+2,f"Catcher (canvas + controls) fits above the bottom nav on 375x812: game {gb[0]:.0f}px of {gb[1]:.0f}px")
    ok(pg.locator("button[aria-label='Gerak ke kiri']").count()>0 and pg.locator("button[aria-label='Gerak ke kanan']").count()>0,"large on-screen left/right buttons present")
    x0=pg.evaluate("window.__SS_TEST__.state().basketX"); pg.keyboard.down("ArrowLeft"); pg.wait_for_timeout(500); pg.keyboard.up("ArrowLeft"); x1=pg.evaluate("window.__SS_TEST__.state().basketX")
    ok(x1<x0-20,f"keyboard ArrowLeft moves Santa ({x0:.0f}->{x1:.0f})")
    kb=pg.locator("button[aria-label='Gerak ke kanan']").first; bx=kb.bounding_box(); pg.mouse.move(bx["x"]+bx["width"]/2,bx["y"]+bx["height"]/2); pg.mouse.down(); pg.wait_for_timeout(500); pg.mouse.up()
    x2=pg.evaluate("window.__SS_TEST__.state().basketX"); ok(x2>x1+20,f"hold-button 'Kanan' moves Santa right ({x1:.0f}->{x2:.0f})")
    cv=pg.locator("canvas").bounding_box(); pg.mouse.move(cv["x"]+cv["width"]*0.2,cv["y"]+cv["height"]*0.8); pg.mouse.down(); pg.mouse.move(cv["x"]+cv["width"]*0.2,cv["y"]+cv["height"]*0.8); pg.wait_for_timeout(700); pg.mouse.up()
    ok(pg.evaluate("window.__SS_TEST__.state().basketX")<cv["width"]/1.0*0.45*(360/cv["width"]),"touch/pointer drag steers Santa")
    # bot to the end
    t0=time.time()
    while time.time()-t0<40:
        s=pg.evaluate("(()=>{const s=window.__SS_TEST__.state();const g=s.gifts.filter(x=>x.y<418).sort((a,b)=>b.y-a.y)[0];if(g)window.__SS_TEST__.setTarget(g.x);return {over:s.over,score:s.score,t:s.t,missed:s.missed}})()")
        if s["over"]: break
        pg.wait_for_timeout(60)
    pg.wait_for_selector("text=Main Semula",timeout=5000)
    ok(s["over"] and s["t"]>=29.5,f"round ends at ~30 s (t={s['t']:.1f}); score {s['score']}, missed {s['missed']}")
    ok(s["missed"]>=0 and s["score"]>0,"missed gifts did not end the game early; score recorded")
    ok(pg.locator("button:has-text('Main Semula')").count()>0 and pg.locator("button:has-text('Kembali')").count()>0,"game-over screen: restart and return")
    ok(overflow(pg)<=0,"no horizontal overflow after game over")
    # submit score through UI
    pg.click("button:has-text('Hantar ke Papan Markah')"); pg.wait_for_timeout(1000)
    lb,_=api("/api/scores?game=catcher"); ok(any(e["nick"]=="Zharif" for e in lb["top"]),"score submitted from the UI appears on the shared leaderboard")
    pg.click("button:has-text('Main Semula')"); pg.wait_for_function("window.__SS_TEST__.state().t<2"); ok(True,"restart works")
    ok(not errs,"no JS errors in Catcher "+str(errs[:2])); c.close()

    print("\n== Memory Match")
    for mode,label,n in [("mudah","Mudah",8),("biasa","Biasa",16)]:
        c=ctx(); pg=c.new_page(); pg.goto(BASE+"/bermain"); pg.locator("[data-testid=acard-memory]").click(); pg.locator("[data-testid=sheet-play]").click()
        pg.click(f"button:has-text('{label}')"); pg.wait_for_selector("[data-testid=grid] button")
        cards=pg.locator("[data-testid=grid] button"); ok(cards.count()==n,f"{label}: {n} cards")
        ok(overflow(pg)<=0,f"{label}: no horizontal overflow at 375px")
        pg.evaluate("document.querySelector('[data-testid=grid]').scrollIntoView({block:'center'})")
        gb=pg.evaluate("(()=>{const r=document.querySelector('[data-testid=grid]').getBoundingClientRect();return [r.top,r.bottom,document.querySelector('nav').getBoundingClientRect().top]})()")
        ok(gb[0]>=0 and gb[1]<=gb[2]+2,f"{label}: whole grid visible at once above the nav (grid {gb[1]-gb[0]:.0f}px tall)")
        c.close()
    c=ctx(); pg=c.new_page(); pg.goto(BASE+"/bermain"); pg.locator("[data-testid=acard-memory]").click(); pg.locator("[data-testid=sheet-play]").click(); pg.click("button:has-text('Mudah')"); pg.wait_for_selector("[data-testid=grid] button")
    def lab(i): return pg.evaluate("(i)=>document.querySelectorAll('[data-testid=grid] button')[i].getAttribute('aria-label')",i)
    known={}; done=set(); cards=pg.locator("[data-testid=grid] button"); n=cards.count(); ok(n==8,"Mudah: 8 cards")
    def typ(i): return re.sub(r"^Kad \d+: ","",lab(i)).replace(" (padan)","")
    flips=0
    while len(done)<n and flips<60:
        todo=[i for i in range(n) if i not in done]
        a=next((i for i in todo if i not in known),None)
        if a is None:
            # all known: match pairs
            t={}
            for i in todo: t.setdefault(known[i],[]).append(i)
            x,y=next(v for v in t.values() if len(v)==2); cards.nth(x).click(); cards.nth(y).click(); done|={x,y}; flips+=2; pg.wait_for_timeout(250); continue
        cards.nth(a).click(); known[a]=typ(a); flips+=1
        m=[i for i in todo if i!=a and known.get(i)==known[a]]
        if m: cards.nth(m[0]).click(); done|={a,m[0]}; flips+=1; pg.wait_for_timeout(250); continue
        b=next((i for i in todo if i!=a and i not in known),None)
        if b is None: break
        cards.nth(b).click(); known[b]=typ(b); flips+=1
        if known[b]==known[a]: done|={a,b}; pg.wait_for_timeout(250)
        else: pg.wait_for_timeout(1050)
    pg.wait_for_selector("[data-testid=win]",timeout=5000)
    ok(pg.locator("[data-testid=win]").count()==1,"Memory Easy solved: win/celebration card shown")
    mv=int(pg.inner_text("[data-testid=moves]")); ok(4<=mv<=12,f"moves tracked ({mv})"); ok("s" in pg.inner_text("[data-testid=mtime]"),"time tracked")
    ok(pg.locator("button:has-text('Main Semula'), button:has-text('Main Lagi')").count()>0 and pg.locator("button:has-text('Keluar'), button:has-text('Kembali')").count()>0,"replay and exit offered")
    ok(overflow(pg)<=0,"win screen: no horizontal overflow"); c.close()
    print("\n== Leaderboard page")
    c=ctx(); pg=c.new_page(); pg.goto(BASE+"/papan-markah"); pg.wait_for_timeout(800)
    pg.evaluate("document.querySelector('[data-testid=rank-rules]').open=true"); t=pg.inner_text("main"); ok("Zharif" in t,"leaderboard lists the participant who submitted"); ok(re.search(r"tidak kalis tipu|cheat",t,re.I) is not None,"states rankings are not cheat-proof")
    ok("🥇" in t or pg.locator(".medal, .gold").count()>0,"gold medal for rank 1"); ok(overflow(pg)<=0,"no horizontal overflow"); c.close()
    # offline fallback
    c=ctx(); pg=c.new_page(); pg.goto(BASE+"/papan-markah"); pg.wait_for_timeout(500); pg.route("**/api/scores**",lambda r:r.abort()); pg.reload(); pg.wait_for_timeout(1200)
    ok(re.search(r"peranti ini|dalam peranti|tidak dapat|sahaja",pg.inner_text("main"),re.I) is not None,"shared storage unavailable -> labelled device-only / error shown"); c.close()

    print("\n== Admin console")
    c=ctx(); pg=c.new_page(); pg.goto(BASE+"/admin"); pg.wait_for_selector("#pw")
    ok("Designed & Developed by Emi" in pg.inner_text("body") and "Irfan" not in pg.inner_text("body"),"developer credit on the admin login page (Emi, not Irfan)")
    pg.fill("#pw",ADMIN); pg.click("button.block, button:has-text('Log Masuk') >> nth=-1"); pg.wait_for_selector("[data-testid=stats]")
    sv={k:pg.inner_text(f"[data-k={k}]") for k in ["total","assigned","revealed","notrevealed","pins","locked","pct","budget"]}
    ok(sv["total"]=="23" and sv["assigned"]=="23" and sv["pins"]=="23" and sv["budget"]=="RM230","dashboard stats: "+json.dumps(sv))
    ok("bukan perbelanjaan sebenar" in pg.inner_text("main"),"planned budget labelled as planned, not actual spend")
    ok(overflow(pg)<=0,"admin overview: no horizontal overflow at 375px")
    pg.click("[role=tab]:has-text('Peserta')"); pg.wait_for_selector("tbody tr")
    ok(pg.locator("tbody tr").count()==23,"23 participant rows"); ok(pg.locator("td:has-text('Disembunyikan')").count()==23,"recipients hidden by default (23 x locked placeholder)")
    pg.fill("input[type=search]","ry"); ok("daripada 23" in pg.inner_text("[data-testid=count]") and pg.locator("tbody tr").count()<23,"search filters rows")
    pg.fill("input[type=search]",""); pg.select_option("select[aria-label*='status buka' i]","dibuka"); n=pg.locator("tbody tr").count(); ok(n==1 or n>=1,f"filter 'sudah buka' shows {n} row(s)")
    pg.select_option("select[aria-label*='status buka' i]","semua")
    ok(overflow(pg)<=0,"admin participants (cards on mobile): no horizontal overflow")
    ok(pg.evaluate("getComputedStyle(document.querySelector('thead')).display")=="none" or pg.evaluate("document.querySelector('thead').getBoundingClientRect().height")<2,"table switches to cards on mobile")
    pg.click("[role=tab]:has-text('Integriti')"); pg.wait_for_function("document.querySelectorAll('[data-status]').length===5")
    stt=pg.evaluate("[...document.querySelectorAll('[data-status]')].map(e=>e.dataset.status)"); ok(len(stt)==5 and all(s=="PASS" for s in stt),"integrity panel: 5 checks, "+",".join(stt))
    pg.click("[role=tab]:has-text('Skor')"); pg.wait_for_selector("[data-testid=admin-board-catcher]"); ok(pg.locator("[data-testid=admin-board-catcher]").count()==1,"leaderboard management section is present (event-season scores are not editable there)")
    # expiry: delete cookie server side by clearing -> 401 -> login screen with data wiped
    pg.click("[role=tab]:has-text('Ringkasan')"); c.clear_cookies(); pg.click("button:has-text('Segarkan')"); pg.wait_for_selector("#pw",timeout=5000)
    ok("tamat" in pg.inner_text("main").lower() and "stats" not in pg.content() and rec[who] not in pg.content(),"expired session: admin data wiped from screen, 'sesi tamat' shown")
    # network failure keeps UI usable
    c.close(); c=ctx(); pg=c.new_page(); pg.goto(BASE+"/admin"); pg.fill("#pw",ADMIN); pg.click("button.block, button:has-text('Log Masuk') >> nth=-1"); pg.wait_for_selector("[data-testid=stats]")
    pg.route("**/api/admin/state",lambda r:r.abort()); pg.click("button:has-text('Segarkan')"); pg.wait_for_timeout(800)
    ok("lapuk" in pg.inner_text("main").lower() or "sambungan" in pg.inner_text("main").lower(),"network failure shows a stale-data warning instead of crashing")
    c.close()

    print("\n== Footer credit + nav + responsive matrix")
    for name,(w,h) in VIEWS.items():
        c=ctx(w,h); pg=c.new_page(); errs=[]; pg.on("pageerror",lambda e:errs.append(str(e)))
        for path in ["/","/bermain","/papan-markah","/admin"]:
            pg.goto(BASE+path); pg.wait_for_timeout(500)
            o=overflow(pg); cl=clipped(pg)
            ok(o<=0 and not cl,f"{name} {path}: overflow {o}px, clipped {cl}")
        pg.goto(BASE+"/"); 
        cr=pg.inner_text("body"); ok(all(x in cr for x in ["Designed & Developed by Emi","Computer Science · Mobile Computing","Made with code, creativity & love for ABUMAR.","© 2026 ABUMAR Gift Exchange"]),f"{name}: full developer credit present")
        navok=pg.evaluate("[...document.querySelectorAll('nav a')].map(a=>{const r=a.getBoundingClientRect();return [a.textContent.trim(),Math.round(r.width),a.scrollWidth>a.clientWidth+1]})")
        ok(len(navok)==4 and not any(x[2] for x in navok),f"{name}: 4 nav items, none truncated {navok if w<400 else ''}")
        ok(not errs,f"{name}: no JS errors {errs[:1]}")
        if w<=390:
            ts=small_targets(pg); ok(not ts,f"{name} /: tap targets >=30px (small: {ts})")
            fs=pg.evaluate("Math.min(...[...document.querySelectorAll('p,label,li,td,span,button')].filter(e=>e.offsetParent&&e.textContent.trim()&&!e.closest('.deco,.snow')).map(e=>parseFloat(getComputedStyle(e).fontSize)))"); ok(fs>=12,f"{name}: smallest text {fs}px")
        c.close()
    print("\n== Reduced motion")
    c=br.new_context(viewport={"width":375,"height":812},reduced_motion="reduce"); pg=c.new_page(); pg.goto(BASE+"/"); pg.wait_for_timeout(400)
    ok(pg.evaluate("[...document.querySelectorAll('.snow,.flake')].every(e=>getComputedStyle(e).display==='none'||getComputedStyle(e).animationName==='none')"),"snow disabled under prefers-reduced-motion"); c.close()
    print("\n== Screenshots"); os.makedirs("/tmp/shots",exist_ok=True)
    c=ctx(); pg=c.new_page()
    for n,path in [("utama","/"),("bermain","/bermain"),("papan","/papan-markah")]:
        pg.goto(BASE+path); pg.wait_for_timeout(700); pg.screenshot(path=f"/tmp/shots/{n}.png")
    br.close()
print(f"\n{P} passed, {F} failed"); sys.exit(1 if F else 0)
