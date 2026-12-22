# Audio UI tests (Playwright). Needs a dev server at BASE.
import os, re, sys, json
from playwright.sync_api import sync_playwright
BASE=os.environ.get("BASE","http://localhost:3500"); P=F=0
def ok(c,m):
    global P,F
    if c: P+=1; print("  PASS",m)
    else: F+=1; print("  FAIL",m)
src=open("lib/music.js").read().replace("export ","")
def play(pg,sel="[data-testid=audio-toggle]"): return pg.get_attribute(sel,"data-playing")
with sync_playwright() as pw:
    br=pw.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--no-sandbox"])
    print("\n== Loudness (rendered offline, no speakers needed)")
    c=br.new_context(); pg=c.new_page(); pg.goto("about:blank")
    r=pg.evaluate("""async (src)=>{
      const M=new Function(src+";return {playStep,EIGHTH,LOOP_STEPS,musicBox,shakerChime,softTone,midiToHz}")();
      const measure=async(fn,secs)=>{const sr=44100;const o=new OfflineAudioContext(1,sr*secs,sr);const bus=o.createGain();bus.gain.value=fn.vol;bus.connect(o.destination);fn.run(o,bus,M);const b=await o.startRendering();const d=b.getChannelData(0);let pk=0,s=0;for(const x of d){const a=Math.abs(x);if(a>pk)pk=a;s+=x*x}return {peak:pk,rms:Math.sqrt(s/d.length)}};
      const music=await measure({vol:0.10,run:(o,bus,M)=>{for(let i=0;i<M.LOOP_STEPS;i++)M.playStep(o,bus,i,0.05+i*M.EIGHTH)}},Math.ceil(M.LOOP_STEPS*M.EIGHTH)+3);
      const fx=await measure({vol:0.32,run:(o,bus,M)=>{[79,83,86,91].forEach((m,i)=>M.musicBox(o,bus,M.midiToHz(m),0.05+i*0.06,0.35,0.5))}},2);
      return {music,fx}}""",src)
    m=r["music"]; print("   music peak %.3f rms %.4f | gift sfx peak %.3f"%(m["peak"],m["rms"],r["fx"]["peak"]))
    ok(m["rms"]>0.002,"music is audible, not silent (rms %.4f)"%m["rms"])
    ok(m["peak"]<0.30,"music stays low: peak %.3f of full scale (limit 0.30)"%m["peak"])
    ok(r["fx"]["peak"]<0.5 and r["fx"]["peak"]>m["peak"]*0.5,"effects clearly audible but not loud (peak %.3f)"%r["fx"]["peak"])
    c.close()
    print("\n== Behaviour on a phone-sized screen")
    c=br.new_context(viewport={"width":375,"height":812},has_touch=True,is_mobile=True,device_scale_factor=2)
    c.add_init_script("""window.__osc=0;const o=AudioContext.prototype.createOscillator;AudioContext.prototype.createOscillator=function(){window.__osc++;return o.apply(this,arguments)};""")
    pg=c.new_page(); errs=[]; pg.on("pageerror",lambda e:errs.append(str(e)))
    pg.goto(BASE+"/"); pg.wait_for_selector("[data-testid=audio-toggle]")
    btn=pg.locator("[data-testid=audio-toggle]")
    ok(btn.is_visible() and pg.get_attribute("[data-testid=audio-toggle]","aria-pressed")=="true","floating button visible; sound is on by default")
    bb=btn.bounding_box(); ok(bb["width"]>=44 and bb["height"]>=44 and abs(bb["width"]-bb["height"])<1,f"compact circular button is thumb-sized ({bb['width']:.0f}x{bb['height']:.0f}px)")
    ok(play(pg)=="0" and pg.evaluate("window.__osc")==0,"no sound before the first tap (browsers require a tap)")
    pg.mouse.click(120,25); pg.wait_for_function("document.querySelector('[data-testid=audio-toggle]').dataset.playing==='1'",timeout=5000)
    ok(True,"music starts after the first tap anywhere")
    pg.wait_for_timeout(1500); n=pg.evaluate("window.__osc"); ok(n>20,f"music is being scheduled continuously ({n} voices after 1.5 s)")
    pg.evaluate("window.__marker=123")
    pg.click("nav a[href='/bermain']"); pg.wait_for_url("**/bermain"); pg.wait_for_timeout(600)
    ok(pg.evaluate("window.__marker")==123 and play(pg)=="1","music keeps playing when moving to Playground (no page reload)")
    pg.click("nav a[href='/papan-markah']"); pg.wait_for_url("**/papan-markah"); pg.wait_for_timeout(300)
    ok(pg.evaluate("window.__marker")==123 and play(pg)=="1","...and to Leaderboard")
    pg.locator("nav a[href='/']").dispatch_event('click'); pg.wait_for_url(BASE+"/"); pg.wait_for_timeout(300); ok(play(pg)=="1","...and back to Utama")
    # mute
    btn.click(); pg.wait_for_timeout(300)
    ok(play(pg)=="0" and pg.get_attribute("[data-testid=audio-toggle]","aria-pressed")=="false" and "Hidupkan" in (btn.get_attribute("aria-label") or ""),"one tap mutes everything; button label offers to turn sound on")
    ok(pg.evaluate("localStorage.getItem('ss26_audio')")=="off","choice remembered on this device")
    n0=pg.evaluate("window.__osc"); pg.wait_for_timeout(1000); ok(pg.evaluate("window.__osc")==n0,"no new sounds are scheduled while muted")
    pg.goto(BASE+"/bermain"); pg.locator("[data-testid=acard-memory]").click(); pg.locator("[data-testid=sheet-play]").click(); pg.click("button:has-text('Mudah')"); pg.wait_for_selector("[data-testid=grid] button")
    pg.wait_for_timeout(300); n1=pg.evaluate("window.__osc"); pg.locator("[data-testid=grid] button").nth(0).click(); pg.wait_for_timeout(300)
    ok(pg.evaluate("window.__osc")==n1 and play(pg)=="0","muted: game effects are silent too (card flip makes no sound)")
    ok("Mati" in pg.inner_text("main"),"the in-game sound button also shows 'Mati'")
    # reload stays muted
    pg.reload(); pg.wait_for_selector("[data-testid=audio-toggle]"); pg.mouse.click(120,25); pg.wait_for_timeout(800)
    ok(play(pg)=="0" and pg.evaluate("window.__osc")==0,"after reload it stays muted and a tap does not start music")
    # unmute from in-game button
    pg.locator("[data-testid=acard-memory]").click(); pg.locator("[data-testid=sheet-play]").click(); pg.click("button:has-text('Mudah')"); pg.wait_for_selector("[data-testid=grid] button")
    pg.click("button:has-text('Bunyi: Mati')"); pg.wait_for_function("document.querySelector('[data-testid=audio-toggle]').dataset.playing==='1'",timeout=5000)
    ok(pg.get_attribute("[data-testid=audio-toggle]","aria-pressed")=="true","in-game button and floating button share one switch; music resumes")
    n2=pg.evaluate("window.__osc"); pg.locator("[data-testid=grid] button").nth(0).click(); pg.wait_for_timeout(200)
    ok(pg.evaluate("window.__osc")>n2,"unmuted: card flip plays an effect")
    # tab hidden / visible
    pg.evaluate("Object.defineProperty(document,'visibilityState',{value:'hidden',configurable:true});document.dispatchEvent(new Event('visibilitychange'))"); pg.wait_for_timeout(300)
    ok(play(pg)=="0","music pauses when the tab/app is hidden")
    pg.evaluate("Object.defineProperty(document,'visibilityState',{value:'visible',configurable:true});document.dispatchEvent(new Event('visibilitychange'))"); pg.wait_for_function("document.querySelector('[data-testid=audio-toggle]').dataset.playing==='1'",timeout=5000)
    ok(True,"music resumes when the tab/app returns")
    ok(not errs,"no JS errors "+str(errs[:2]))
    c.close()
    print("\n== Layout: button never covers headings or controls")
    for w,h in [(375,812),(390,844),(320,568),(768,1024),(1280,800)]:
        c=br.new_context(viewport={"width":w,"height":h},is_mobile=w<500,has_touch=w<500); pg=c.new_page()
        for path in ["/","/bermain","/papan-markah","/admin"]:
            pg.goto(BASE+path); pg.wait_for_selector("[data-testid=audio-toggle]"); pg.wait_for_timeout(300)
            hit=pg.evaluate("""()=>{const b=document.querySelector('[data-testid=audio-toggle]').getBoundingClientRect();const bad=[];
              document.querySelectorAll('h1,h2,button:not([data-testid=audio-toggle]),a,input,select').forEach(e=>{const r=e.getBoundingClientRect();if(!r.width||!r.height||e.closest('nav')&&false)return;
                if(getComputedStyle(e).position==='fixed'&&e.closest('.skip'))return; if(e.classList.contains('skip'))return;
                const ix=Math.min(b.right,r.right)-Math.max(b.left,r.left),iy=Math.min(b.bottom,r.bottom)-Math.max(b.top,r.top);
                if(ix>4&&iy>4)bad.push((e.textContent||e.tagName).trim().slice(0,25)+' '+Math.round(ix)+'x'+Math.round(iy))});return bad.slice(0,4)}""")
            ok(not hit,f"{w}px {path}: no overlap with headings/controls {hit}")
        c.close()
    c=br.new_context(viewport={"width":375,"height":812},is_mobile=True,has_touch=True); pg=c.new_page(); os.makedirs("/tmp/shots",exist_ok=True)
    for n,pth in [("audio-utama","/"),("audio-admin","/admin")]:
        pg.goto(BASE+pth); pg.wait_for_timeout(700); pg.screenshot(path=f"/tmp/shots/{n}.png")
    br.close()
print(f"\n{P} passed, {F} failed"); sys.exit(1 if F else 0)
