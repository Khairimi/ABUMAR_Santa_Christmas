# V5.3: locked-game cards and sheets stay readable before 16:00 MYT (contrast, size, no clipping). Pre-release server clock; synthetic.
import os
from playwright.sync_api import sync_playwright
BASE=os.environ.get("BASE","http://localhost:4600"); P=F=0
def ok(c,m):
    global P,F
    if c: P+=1; print("  PASS",m)
    else: F+=1; print("  FAIL",m)
JS="""(el)=>{const lum=c=>{const m=c.match(/[\\d.]+/g).map(Number);const f=v=>{v/=255;return v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4)};return .2126*f(m[0])+.7152*f(m[1])+.0722*f(m[2])};
let bg=null,n=el;while(n){const b=getComputedStyle(n).backgroundColor;const m=b.match(/[\\d.]+/g);if(m&&(m.length<4||Number(m[3])>0.9)){bg=b;break}n=n.parentElement}bg=bg||'rgb(255,255,255)';
const fg=getComputedStyle(el).color,a=lum(fg),b=lum(bg),hi=Math.max(a,b),lo=Math.min(a,b);const r=el.getBoundingClientRect();return {ratio:(hi+.05)/(lo+.05),size:parseFloat(getComputedStyle(el).fontSize),op:parseFloat(getComputedStyle(el).opacity),clipped:el.scrollWidth>el.clientWidth+1,inview:r.left>=0&&r.right<=innerWidth+1}}"""
with sync_playwright() as p:
    br=p.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--no-sandbox"])
    for w,h in [(375,667),(430,739)]:
        pg=br.new_context(viewport={"width":w,"height":h},is_mobile=True,has_touch=True).new_page(); pg.goto(BASE+"/bermain"); pg.wait_for_selector("[data-testid=upcoming]",timeout=15000)
        ok(pg.locator("[data-testid=upcoming] .acard").count()==3,f"{w}px: Quiz, Emoji, Birthday listed as locked")
        for gid in("quiz","emoji","birthday"):
            c=pg.locator(f"[data-testid=acard-{gid}]"); r=c.evaluate(JS)
            ok(r["ratio"]>=4.5 and r["size"]>=13 and not r["clipped"] and r["op"]>=0.7,f"{w}px {gid} card text: contrast {r['ratio']:.1f}, {r['size']}px, opacity {r['op']}")
            ds=c.locator(".adesc, .asub, p, small").first
            if ds.count(): rr=ds.evaluate(JS); ok(rr["ratio"]>=4.5 and rr["size"]>=12 and not rr["clipped"],f"{w}px {gid} description readable (contrast {rr['ratio']:.1f}, {rr['size']}px)")
            c.click(); pg.wait_for_selector("[role=dialog]"); sh=pg.locator("[role=dialog]"); body=sh.inner_text()
            ok(len(body)>60,f"{w}px {gid} sheet has a description ({len(body)} chars)")
            for q in sh.locator("p").all():
                if q.inner_text().strip():
                    rr=q.evaluate(JS); 
                    if rr["ratio"]<4.5 or rr["op"]<0.7: ok(False,f"{w}px {gid} sheet text low contrast: {q.inner_text()[:40]} ({rr['ratio']:.1f})")
            ok(sh.locator("p").count()>0 and sh.bounding_box()["width"]<=w+1,f"{w}px {gid} sheet fits the screen")
            pg.keyboard.press("Escape"); pg.wait_for_timeout(200)
    br.close()
print(f"\n{P} passed, {F} failed"); raise SystemExit(1 if F else 0)
