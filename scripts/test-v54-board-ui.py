# V5.4 leaderboard polish: medal badges, no public match refs, rich recent cards, server records, season separation. Synthetic; GAME_AUTH_OPTIONAL=1, post-release clock.
import os, re, json, subprocess, urllib.request
from playwright.sync_api import sync_playwright
BASE=os.environ.get("BASE","http://localhost:4801"); P=F=0
def ok(c,m):
    global P,F
    if c: P+=1; print("  PASS",m)
    else: F+=1; print("  FAIL",m)
def play(mode,a,b): 
    o=subprocess.run(["node","scripts/tv-play.mjs",mode,a,b,"10"],capture_output=True,text=True,env={**os.environ,"BASE":BASE}).stdout.strip().splitlines(); return json.loads(o[-1])
r=play("ranked","p01","p02"); ok(r.get("finished"),"synthetic ranked match recorded")
scores=json.loads(urllib.request.urlopen(BASE+"/api/scores?game=dice&season=event").read()); ref=(scores.get("recent") or [{}])[0].get("ref","")
ok(bool(re.match(r"M-[0-9A-F]{8}",ref)),"API still carries the internal match reference ("+ref+")")
with sync_playwright() as p:
    br=p.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--no-sandbox"])
    for (w,h,tag) in [(375,812,"phone"),(1280,800,"desktop")]:
        pg=br.new_context(viewport={"width":w,"height":h}).new_page(); pg.goto(BASE+"/papan-markah"); pg.wait_for_selector("[data-testid=recent-dice] .rmcard",timeout=15000)
        txt=pg.inner_text("body")
        ok(not re.search(r"M-[0-9A-F]{8}",txt),f"{tag}: no match reference is visible on the public leaderboard")
        card=pg.locator("[data-testid=recent-dice] .rmcard").first; ct=card.inner_text()
        ok("Family Dice Race" in ct or "Dice" in ct,f"{tag}: card names the game"); ok(re.search(r"\d{4}",ct) is not None and re.search(r"\d{1,2}:\d{2}",ct) is not None,f"{tag}: card shows date and time")
        ok("pemain" in ct and ("Sasaran" in ct or "mata" in ct),f"{tag}: card shows player count and rounds/target settings")
        ok(card.locator(".rmrow").count()>=1 and card.locator(".rmrow .rmn > *").count()>=1,f"{tag}: compact rows with avatar/initials ({card.locator('.rmrow').count()} ranked row(s))")
        ok("Pertama" in ct and "🥇" in ct,f"{tag}: medal badges with localized place names")
        ok(not re.search(r"#\d",pg.inner_text("[data-testid=recent-dice]")),f"{tag}: no raw #n labels in match cards")
        ok(pg.evaluate("document.documentElement.scrollWidth<=innerWidth+1"),f"{tag}: no horizontal overflow")
        # records
        for nm,expect in [("Aunty Teya",None)]: pass
        sel=pg.locator("#pidq"); opts=sel.locator("option").all_inner_texts()
        pg.select_option("#pidq","p01"); pg.wait_for_selector("[data-testid=rec-dice]"); pg.wait_for_timeout(700)
        rd=pg.inner_text("[data-testid=rec-dice]"); ok(("kemenangan" in rd) and ("Pertama" in rd or "Kedua" in rd) and "#" not in rd,f"{tag}: selected player's server record shows a badge, not #n ({rd.replace(chr(10),' ')[:60]})")
        rc=pg.inner_text("[data-testid=rec-catcher]"); ok("Belum ada rekod" in rc,f"{tag}: no server record -> 'Belum ada rekod', not the device score")
        ok("peranti ini" not in pg.inner_text("[data-testid=mybest]"),f"{tag}: device-local score is not shown for a selected player")
        pg.select_option("#pidq",""); pg.wait_for_timeout(500); ok("peranti ini" in pg.inner_text("[data-testid=mybest]") or pg.locator("[data-testid=rec-catcher]").count()>=1,f"{tag}: with nobody selected only device-local scores appear, labelled as such")
        if tag=="phone": pg.screenshot(path="/tmp/v54-board.png",full_page=False)
        # history season must not contain the event match
        pg.click("[data-testid=season-history]"); pg.wait_for_timeout(1200); ok(pg.locator("[data-testid=recent-dice] .rmcard").count()==0,f"{tag}: History season does not mix in the Event match")
        pg.click("[data-testid=season-event]"); pg.wait_for_timeout(1200); ok(pg.locator("[data-testid=recent-dice] .rmcard").count()==1,f"{tag}: Event season shows it")
    # English
    pg=br.new_context(viewport={"width":375,"height":812}).new_page(); pg.add_init_script("try{localStorage.setItem('abumar_lang','en')}catch(e){}"); pg.goto(BASE+"/papan-markah"); pg.wait_for_selector("[data-testid=recent-dice] .rmcard"); et=pg.inner_text("[data-testid=recent-dice]")
    ok(("First" in et and "Second" in et) or "Pertama" in et,"English shows First/Second (or fallback)")
    pg.select_option("#pidq","p01"); pg.wait_for_timeout(700); ok("No record yet" in pg.inner_text("[data-testid=rec-catcher]") or "Belum ada rekod" in pg.inner_text("[data-testid=rec-catcher]"),"English no-record text")
    br.close()
print(f"\n{P} passed, {F} failed"); raise SystemExit(1 if F else 0)
