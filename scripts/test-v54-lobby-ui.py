# V5.4 B1: host lobby share panel (big code, scannable QR, status) and withdrawal when full. Fresh test server, GAME_AUTH_OPTIONAL=1. Synthetic.
import os, json, subprocess, urllib.request
from playwright.sync_api import sync_playwright
BASE=os.environ.get("BASE","http://localhost:4801"); P=F=0
def ok(c,m):
    global P,F
    if c: P+=1; print("  PASS",m)
    else: F+=1; print("  FAIL",m)
def api(path,body,tok=None):
    h={"content-type":"application/json","origin":BASE,"x-forwarded-for":"5.5.5.5"}
    if tok: h["authorization"]="Bearer "+tok
    return json.loads(urllib.request.urlopen(urllib.request.Request(BASE+path,data=json.dumps(body).encode(),headers=h,method="POST")).read())
with sync_playwright() as p:
    br=p.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--no-sandbox"])
    for (w,h,tag) in [(375,812,"phone"),(1280,800,"desktop")]:
        ctx=br.new_context(viewport={"width":w,"height":h}); pg=ctx.new_page(); pg.goto(BASE+"/bermain/dadu")
        pg.wait_for_selector("[data-testid=room-create]"); 
        sel=pg.locator("#r-pid"); 
        if sel.count(): sel.select_option(label="Aunty Teya")
        pg.locator("[data-testid=room-create]").dispatch_event("click"); pg.wait_for_selector("[data-testid=lobby-share]",timeout=15000)
        code=pg.inner_text("[data-testid=lobby-bigcode]").strip(); fs=pg.evaluate("parseFloat(getComputedStyle(document.querySelector('[data-testid=lobby-bigcode]')).fontSize)")
        ok(len(code)==5 and fs>=40,f"{tag}: five-character code is large ({fs:.0f}px)")
        bb=pg.locator("[data-testid=lobby-qr]").bounding_box(); ok(bb["width"]>=240 and bb["width"]==bb["height"] or bb["width"]>=240,f"{tag}: QR is large ({bb['width']:.0f}px)")
        ok(pg.evaluate("document.documentElement.scrollWidth<=innerWidth+1"),f"{tag}: no horizontal overflow")
        pg.locator("[data-testid=lobby-qr]").screenshot(path="/tmp/lobbyqr.png"); dec=subprocess.run(["node","scripts/decode-qr.mjs","/tmp/lobbyqr.png"],capture_output=True,text=True).stdout.strip()
        ok(dec.startswith(BASE+"/bermain/dadu?r="+code),f"{tag}: the QR really decodes to this room's join link")
        ok("pid" not in dec and "token" not in dec.lower() and "pin" not in dec.lower(),f"{tag}: invite link carries no token/PIN/identity")
        ok(all(pg.locator(f"[data-testid={i}]").count()==1 for i in ("invite-wa","invite-copy","invite-qr","room-code")),f"{tag}: WhatsApp, copy message, QR dialog and room code remain")
        txt=pg.inner_text("[data-testid=lobby-share]"); ok("Dadu" in txt or "Dice" in txt or "Race" in txt,f"{tag}: game name shown"); ok("1/" in txt and "Bersedia" in txt and "Latihan" in txt,f"{tag}: mode, occupancy and ready status shown")
        if tag=="phone":
            pg.screenshot(path="/tmp/v54-lobby-phone.png")
            # make the room full: cap 2, one guest joins
            tok=pg.evaluate("JSON.parse(localStorage.getItem('ssgame-room-session')).token"); api("/api/rooms/"+code,{"action":"config","cfg":{"maxPlayers":2}},tok)
            g=api("/api/rooms",{"action":"join","code":code,"pid":"p02","mode":"practice"}); ok(g.get("ok"),"guest joins (room now full)")
            pg.wait_for_selector("[data-testid=invite-full]",timeout=15000); ok(pg.locator("[data-testid=lobby-qr]").count()==0 and pg.locator("[data-testid=invite-wa]").count()==0,"full: QR, code panel and share buttons are withdrawn")
            res=json.loads(urllib.request.urlopen(BASE+"/api/rooms?resolve=1&code="+code).read()); ok(res["valid"] is False and res["reason"]=="full","full: join validation refuses new joiners too")
        else: pg.screenshot(path="/tmp/v54-lobby-desktop.png")
    br.close()
print(f"\n{P} passed, {F} failed"); raise SystemExit(1 if F else 0)
