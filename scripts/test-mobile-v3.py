# Mobile layout at 375/390/430: compact heroes, equal-height cards, one-row filters, leaderboard dropdown, BM badge, header/nav clearance.
import os
from playwright.sync_api import sync_playwright
BASE=os.environ.get("BASE","http://localhost:4800"); P=F=0
def ok(c,m):
    global P,F
    if c: P+=1; print("  PASS",m)
    else: F+=1; print("  FAIL",m)
with sync_playwright() as p:
    br=p.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--no-sandbox"])
    for w in (375,390,430):
        print("== width",w)
        c=br.new_context(viewport={"width":w,"height":800},has_touch=True,is_mobile=True); pg=c.new_page()
        pg.goto(BASE+"/bermain"); pg.wait_for_selector("[data-testid=agrid]")
        hh=pg.evaluate("document.querySelector('.phead').getBoundingClientRect().height"); ok(hh<=110,f"Arcade header compact ({hh:.0f}px)")
        ok(pg.evaluate("document.documentElement.scrollWidth-document.documentElement.clientWidth")<=0,"no horizontal overflow")
        fr=pg.evaluate("[...document.querySelectorAll('.fchip')].map(e=>{const r=e.getBoundingClientRect();return [r.top,r.height,r.width]})")
        ok(len({round(x[0]) for x in fr})==1 and all(x[1]>=44 for x in fr),"3 filters on one row, touch height >=44px")
        rows=pg.evaluate("""(()=>{const m={};document.querySelectorAll('.acard').forEach(e=>{const r=e.getBoundingClientRect();(m[Math.round(r.top)]=m[Math.round(r.top)]||[]).push(r.height)});return Object.values(m)})()""")
        ok(all(max(r)-min(r)<1 for r in rows),"cards in each row have equal height")
        al=pg.evaluate("""(()=>{const m={};document.querySelectorAll('.acard').forEach(e=>{const a=e.querySelector('.athumb').getBoundingClientRect(),g=e.querySelector('.gtag').getBoundingClientRect(),c=e.getBoundingClientRect();(m[Math.round(c.top)]=m[Math.round(c.top)]||[]).push([a.top-c.top,g.bottom-c.bottom,a.height])});return Object.values(m)})()""")
        ok(all(max(x[0] for x in r)-min(x[0] for x in r)<1 and max(x[1] for x in r)-min(x[1] for x in r)<1 and max(x[2] for x in r)-min(x[2] for x in r)<1 for r in al),"thumbnails and mode labels aligned across each row")
        ok(pg.inner_text("[data-testid=lang-toggle]").strip()=="BM","globe badge says BM")
        pg.locator("[data-testid=lang-toggle]").click(); ok(pg.get_attribute("[data-testid=lang-ms]","lang")=="ms","internal locale id stays ms"); pg.keyboard.press("Escape")
        pg.evaluate("window.scrollTo(0,document.body.scrollHeight)"); pg.wait_for_timeout(200)
        nav=pg.evaluate("document.querySelector('.nav').getBoundingClientRect().top"); last=pg.evaluate("[...document.querySelectorAll('main,footer,.credit')].map(e=>e.getBoundingClientRect().bottom).reduce((a,b)=>Math.max(a,b),0)")
        ok(last<=nav+1,"last content clears the bottom navigation")
        pg.evaluate("window.scrollTo(0,0)"); top=pg.evaluate("document.querySelector('.phead').getBoundingClientRect().top"); tb=pg.evaluate("document.querySelector('.topbar').getBoundingClientRect().bottom"); ok(top>=tb-1,"content starts below the fixed top bar")
        pg.goto(BASE+"/papan-markah"); pg.wait_for_selector("[data-testid=filter-select]")
        hh=pg.evaluate("document.querySelector('.phead').getBoundingClientRect().height"); ok(hh<=110,f"Leaderboard header compact ({hh:.0f}px)")
        ok(pg.locator(".tab").count()==0 and pg.locator("[data-testid=filter-select] option").count()>=6,"six big buttons replaced by one dropdown with All Games")
        ok(pg.evaluate("document.documentElement.scrollWidth-document.documentElement.clientWidth")<=0,"leaderboard: no overflow")
        c.close()
    br.close()
print(f"\n{P} passed, {F} failed"); raise SystemExit(1 if F else 0)
