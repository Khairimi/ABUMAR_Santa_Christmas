# Event TV presentation layout: real screenshots + geometry at 1363x936, 1920x1080, 768, 390. Safe aggregates only.
import os, sys
from playwright.sync_api import sync_playwright
BASE=os.environ.get("BASE","http://localhost:4600"); PRE=os.environ.get("GAME_SCHEDULE_NOW_MS")!="1798272000000"; P=F=0; OUT=os.environ.get("SHOTS","/tmp/tvshots"); os.makedirs(OUT,exist_ok=True)
def ok(c,m):
    global P,F
    if c: P+=1; print("  PASS",m)
    else: F+=1; print("  FAIL",m)
with sync_playwright() as p:
    br=p.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--no-sandbox"])
    for w,h in ((1363,936),(1920,1080),(768,1024),(390,844)):
        pg=br.new_page(viewport={"width":w,"height":h}); errs=[]; pg.on("pageerror",lambda e:errs.append(str(e)))
        pg.goto(BASE+"/event-tv"); pg.wait_for_selector("[data-testid=tv-clock]"); pg.wait_for_timeout(600)
        g=pg.evaluate("""()=>{const r=e=>e.getBoundingClientRect();const w=document.querySelector('.tvwrap');const cards=[...document.querySelectorAll('.tvcard')].map(c=>[Math.round(r(c).width),Math.round(r(c).height),Math.round(r(c).top)]);
          const sh=document.querySelector('.shell');return {ch:w.clientHeight,cw:w.clientWidth,top:r(w).top,shell:sh?getComputedStyle(sh).display:'none',nav:getComputedStyle(document.querySelector('nav.nav')||document.body).display,cards,ovx:document.documentElement.scrollWidth-document.documentElement.clientWidth,inner:[innerWidth,innerHeight]}}""")
        ok(g["ch"]==h and g["cw"]==w and g["top"]==0,f"{w}x{h}: presentation layer fills the whole viewport (client {g['cw']}x{g['ch']})")
        ok(g["shell"]=="none" and g["nav"]=="none","%dpx: ordinary nav/footer are hidden in presentation mode"%w)
        ok(len(g["cards"])==3 and all(c[0]>=300 and c[1]>=80 for c in g["cards"]),f"{w}px: three readable cards {g['cards']}")
        ok(g["ovx"]<=1,f"{w}px: no horizontal overflow")
        order=pg.evaluate("[...document.querySelectorAll('[data-testid=tv-clock] .tvrow')].map(e=>e.textContent.slice(0,5))")
        ok(order==["15:00","16:00","18:00"],f"{w}px: schedule is chronological 3 PM, 4 PM, 6 PM {order}")
        ok(pg.locator("[data-testid=tv-exit]").count()==1 and (pg.locator("[data-testid=tv-game-birthday]").inner_text().startswith("🔒") or not PRE) and "🎂" in pg.locator("[data-testid=tv-game-birthday]").inner_text() and "Guess Family Birthday" in pg.locator("[data-testid=tv-game-birthday]").inner_text(),f"{w}px: exit link present; Birthday shown as '🎂 Guess Family Birthday' with lock badge")
        clip=pg.evaluate("[...document.querySelectorAll('.tvcard')].map(c=>c.scrollHeight-c.clientHeight)")
        ok(w<=1100 or max(clip)<=1,f"{w}px: no card content is clipped on the fixed-size TV layout {clip}")
        ok(not errs,"no page errors")
        pg.screenshot(path=f"{OUT}/tv-{w}x{h}.png")
        if w==1363: pg.locator("[data-testid=tv-exit]").click(); pg.wait_for_url(BASE+"/"); pg.wait_for_timeout(500); ok("tvmode" not in (pg.evaluate("document.body.className") or "") and pg.locator("nav.nav").first.is_visible(),"exit returns to the normal app (chrome restored)")
        pg.close()
    br.close()
print(f"\n{P} passed, {F} failed"); sys.exit(1 if F else 0)
