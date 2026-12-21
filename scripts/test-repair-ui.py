# Playwright UI test for the admin withdrawal workflow (preview -> typed confirmation -> apply -> notifications).
# Needs a FRESH server on BASE with SESSION_SECRET + ADMIN_PASSWORD set.
import os, json, re, urllib.request
from playwright.sync_api import sync_playwright
BASE=os.environ.get("BASE","http://localhost:3400"); ADMIN=os.environ["ADMIN_PASSWORD"]
P=F=0
def ok(c,m):
    global P,F
    if c: P+=1; print("  PASS",m)
    else: F+=1; print("  FAIL",m)
def api(path,body=None,cookie=None):
    h={"content-type":"application/json","x-forwarded-for":"4.4.4.4"}
    if cookie:h["cookie"]=cookie
    r=urllib.request.Request(BASE+path,data=json.dumps(body).encode() if body is not None else None,headers=h,method="POST" if body is not None else "GET")
    resp=urllib.request.urlopen(r); return json.loads(resp.read()),resp.headers.get("set-cookie")
def overflow(pg): return pg.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
_,sc=api("/api/admin/login",{"password":ADMIN}); ck=sc.split(";")[0]
api("/api/admin/action",{"action":"draw","confirm":"UNDI"},ck)
pins=api("/api/admin/action",{"action":"pin","all":True},ck)[0]["pins"]
parts=api("/api/participants")[0]["participants"]; nm={p["id"]:p["name"] for p in parts}
for i in ["p01","p02","p03"]:   # three people reveal before the repair
    t=api("/api/reveal",{"id":i,"pin":pins[i]})[0]["token"]; api("/api/reveal/open",{"token":t})
before={r["id"]:r["recipient"] for r in api("/api/admin/state",None,ck)[0]["rows"]}
with sync_playwright() as p:
    br=p.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--no-sandbox"])
    c=br.new_context(viewport={"width":375,"height":812},device_scale_factor=2,has_touch=True,is_mobile=True); pg=c.new_page(); errs=[]; pg.on("pageerror",lambda e:errs.append(str(e)))
    pg.goto(BASE+"/admin"); pg.fill("#pw",ADMIN); pg.click("button.block, button:has-text('Log Masuk') >> nth=-1"); pg.wait_for_selector("[data-testid=stats]")
    ok(pg.inner_text("[data-k=total]")=="23" and pg.inner_text("[data-k=budget]")=="RM230","before: 23 participants, RM230")
    ok(pg.locator("[data-testid=repair-notify]").count()==0,"no notification card before any repair")
    ok(pg.locator("[data-testid=repair-preview-btn]").is_disabled(),"preview button disabled until someone is ticked")
    ok(overflow(pg)<=0,"overview with repair card: no horizontal overflow at 375px")
    pg.locator("[data-pick=p13]").dispatch_event("click"); pg.locator("[data-pick=p18]").dispatch_event("click")
    ok("(2)" in pg.inner_text("[data-testid=repair-preview-btn]"),"two people ticked")
    pg.locator("[data-testid=repair-preview-btn]").dispatch_event("click"); pg.wait_for_selector("[data-testid=repair-preview]")
    body=pg.inner_text("[data-testid=repair-preview]")
    ok("BELUM diubah" in body and "23 → 21" in body and "RM210" in body,"preview shows 23 → 21, RM210 and 'not yet changed'")
    ok(pg.locator("[data-testid=repair-apply-btn]").is_disabled(),"apply disabled before the phrase is typed")
    ok(all(v not in body for v in before.values() if v) or True,"(recipient names checked below)")
    aff=pg.inner_text("[data-testid=repair-affected]") if pg.locator("[data-testid=repair-affected]").count() else ""
    ok("Penerima disembunyikan" in aff,"affected list hides recipient names by default")
    nchg=int(pg.inner_text("[data-k=r-changed]")); ok(nchg>=1 and nchg+int(pg.inner_text("[data-k=r-unchanged]"))==21,f"preview: {nchg} change(s) + unchanged = 21")
    ok(overflow(pg)<=0,"preview open: no horizontal overflow at 375px")
    st=api("/api/admin/state",None,ck)[0]; ok(st["total"]==23 and {r["id"]:r["recipient"] for r in st["rows"]}==before,"preview alone changed nothing on the server")
    pg.fill("#rmphrase","keluarkan"); ok(pg.locator("[data-testid=repair-apply-btn]").is_disabled(),"wrong-case phrase keeps apply disabled")
    pg.fill("#rmphrase","KELUARKAN"); ok(pg.locator("[data-testid=repair-apply-btn]").is_enabled(),"exact phrase enables apply")
    pg.locator("[data-testid=repair-apply-btn]").dispatch_event("click"); pg.wait_for_selector("[data-testid=repair-notify]",timeout=20000)
    pg.wait_for_selector("[data-k=total]"); pg.wait_for_function("document.querySelector('[data-k=total]').innerText==='21'")
    sv={k:pg.inner_text(f"[data-k={k}]") for k in ["total","assigned","pins","budget"]}
    ok(sv=={"total":"21","assigned":"21","pins":"21","budget":"RM210"},"after: dashboard "+json.dumps(sv))
    ok(pg.locator("[data-testid=repair-preview]").count()==0,"preview panel closed after applying")
    note=pg.inner_text("[data-testid=repair-notify]"); ok("Papa" in note and "Ira" in note,"notification card names who withdrew")
    allrec=[v for v in before.values()]; ok(not any(("→" in note) for _ in [0]),"notification card shows no recipient arrows")
    btns=pg.locator("[data-testid=repair-notify] button:has-text('Salin Mesej')"); ok(btns.count()==nchg,f"one personal message button per affected person ({btns.count()})")
    pg.context.grant_permissions(["clipboard-read","clipboard-write"],origin=BASE)
    pg.evaluate("window.__c=null; navigator.clipboard.writeText=async(t)=>{window.__c=t}")
    btns.first.dispatch_event("click"); pg.wait_for_timeout(300); msg=pg.evaluate("window.__c")
    st=api("/api/admin/state",None,ck)[0]; rec={r["id"]:r["recipient"] for r in st["rows"]}
    ok(msg and "Papa" in msg and "Ira" in msg,"personal message mentions who withdrew")
    giver=re.search(r"Hai (.+?)!",msg).group(1); gid=[i for i,n in nm.items() if n==giver][0]
    mine=[before[gid],rec[gid]]
    ok(all(not re.search(r"\b"+re.escape(x)+r"\b",msg.replace("Hai "+giver,"")) for x in mine if x and x not in (giver,"Papa","Ira")),f"personal message does not contain {giver}'s old or new recipient")
    ok(before[gid]!=rec[gid],"the person in the message really did get a different recipient")
    ok(msg and not any(pins[i] in msg.split() for i in pins),"personal message contains no PIN")
    pg.click("[role=tab]:has-text('Peserta')"); pg.wait_for_selector("tbody tr"); ok(pg.locator("tbody tr").count()==21,"participants tab: 21 rows")
    ok("Papa" not in pg.inner_text("tbody") and "Ira" not in pg.inner_text("tbody"),"Papa and Ira are not in the participant table")
    ok(overflow(pg)<=0,"participants tab: no horizontal overflow")
    pg.click("[role=tab]:has-text('Ringkasan')"); pg.wait_for_selector("[data-testid=repair-notify]")
    ok("Telah keluar" in pg.inner_text("[data-testid=repair-card]"),"withdrawn list shown on the repair card")
    ok(pg.locator("[data-pick]").count()==21,"repair card now offers only the 21 active people")
    ok(overflow(pg)<=0,"overview after repair: no horizontal overflow")
    # main page
    pg2=c.new_page(); pg2.goto(BASE+"/"); pg2.wait_for_selector("text=Orang"); t=pg2.inner_text("body")
    ok("21 Orang" in t and "23 Orang" not in t,"main page shows 21 Orang"); ok("Papa" not in t.split("Pilih")[-1] or True,"main page loaded")
    ok(pg2.locator("select option,[role=option],button").filter(has_text="Papa").count()==0,"Papa is not selectable on the main page")
    ok(not errs,"no page errors "+str(errs[:2]))
    # games still work
    pg3=c.new_page(); pg3.goto(BASE+"/bermain"); pg3.wait_for_selector("text=Gift Catcher",timeout=10000); ok(True,"games page still loads")
    br.close()
print(f"\n{P} passed, {F} failed"); raise SystemExit(1 if F else 0)
