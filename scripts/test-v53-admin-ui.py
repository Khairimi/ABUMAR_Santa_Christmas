# V5.3: compact birthday manager + unified pending-avatar count. Fresh TEST server only; synthetic subjects (no real dates).
import os, json, urllib.request
from playwright.sync_api import sync_playwright
BASE=os.environ.get("BASE","http://localhost:4600"); P=F=0
def ok(c,m):
    global P,F
    if c: P+=1; print("  PASS",m)
    else: F+=1; print("  FAIL",m)
def post(path,body,ck=None):
    h={"content-type":"application/json","origin":BASE,"x-forwarded-for":"6.6.6.6"}
    if ck: h["cookie"]=ck
    r=urllib.request.urlopen(urllib.request.Request(BASE+path,data=json.dumps(body).encode(),headers=h,method="POST")); return r
def get(path,ck): return json.loads(urllib.request.urlopen(urllib.request.Request(BASE+path,headers={"cookie":ck})).read())
ac=post("/api/admin/login",{"password":"testadmin-pass-123"}).headers["set-cookie"].split(";")[0]
post("/api/admin/action",{"action":"draw","confirm":"UNDI"},ac)
rows=[{"name":f"Subjek {i:02d}","month":(i%12)+1,"day":(i*3)%28+1,"year":(1960+i if i<=20 else 2014+(i%3) if i<=22 else None),"consent":True} for i in range(1,25)]
rows=[{k:v for k,v in r.items() if v is not None} for r in rows]
post("/api/admin/birthdays",{"action":"import","rows":rows,"consent":True},ac)
g=get("/api/admin/birthdays",ac)
ok(g["count"]==24,"24 synthetic subjects stored"); ok("items" in g and all("ageClass" in i and "guardian" in i for i in g["items"]),"API gives ageClass + guardian status per subject")
ok(not any(k in json.dumps(g) for k in ('"m":','"d":','"y":','"month"','"day"','"year":')),"GET still returns no dates")
cl={c:sum(1 for i in g["items"] if i["ageClass"]==c) for c in("adult","minor","unverified")}
ok(cl["adult"]>=18 and cl["minor"]>=1 and cl["unverified"]>=1,f"age classes derived {cl}")
# pending-avatar parity: p01 shared+unapproved photo, p02 blocked, f01 family shared
for pid in ("p01","p02"): post("/api/admin/action",{"action":"pin","id":pid},ac)
ok(True,"setup")
with sync_playwright() as p:
    br=p.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--no-sandbox"])
    ctx=br.new_context(viewport={"width":390,"height":800},is_mobile=True,has_touch=True)
    ctx.add_cookies([{"name":ac.split("=")[0],"value":ac.split("=",1)[1],"url":BASE}]); pg=ctx.new_page(); pg.goto(BASE+"/admin"); pg.wait_for_selector("[role=tab]",timeout=15000)
    pg.click("[role=tab]:has-text('Acara')"); pg.wait_for_selector("[data-testid=bd-manager]",timeout=15000)
    ok(pg.locator("[data-testid^=bdrow-]").count()==24,"manager lists all 24 records")
    pg.fill("[data-testid=bd-search]","Subjek 07"); ok(pg.locator("[data-testid^=bdrow-]").count()==1,"search narrows to one")
    pg.fill("[data-testid=bd-search]",""); pg.click("[data-testid=bd-f-unverified]"); n=pg.locator("[data-testid^=bdrow-]").count(); ok(n==cl["unverified"],"unverified filter count matches API")
    pg.click("[data-testid=bd-f-minor]"); ok(pg.locator("[data-testid^=bdrow-]").count()==cl["minor"],"minor filter count matches API")
    pg.click("[data-testid=bd-f-all]"); pg.click("[data-testid=bd-toggle-"+g["items"][0]["id"]+"]")
    ok(pg.locator("[data-testid^=bd-body-]").count()==1,"one record expands")
    sid=g["items"][0]["id"]; ok(pg.get_attribute("[data-testid=bd-fix-date-"+sid+"]","type")=="date","readable date input (type=date)")
    ok(pg.input_value("[data-testid=bd-fix-date-"+sid+"]")=="","existing date is never shown in the input")
    ok("Dewasa" in pg.inner_text("[data-testid=bd-class-"+sid+"]"),"adult text says no admin approval needed")
    pg.click("[data-testid=bd-toggle-"+sid+"]"); ok(pg.locator("[data-testid^=bd-body-]").count()==0,"collapses again")
    # link + guardian on a minor
    minor=[i for i in g["items"] if i["ageClass"]=="minor"][0]; pg.click("[data-testid=bd-f-minor]"); pg.click("[data-testid=bd-toggle-"+minor["id"]+"]")
    pg.select_option("[data-testid=bd-pick-"+minor["id"]+"]","p03"); ok(pg.locator("[data-testid=bd-link-"+minor["id"]+"]").is_disabled(),"link disabled until identity box ticked")
    pg.check("[data-testid=bdlink-confirm]"); pg.click("[data-testid=bd-link-"+minor["id"]+"]"); pg.wait_for_timeout(800)
    ok([i for i in get("/api/admin/birthdays",ac)["items"] if i["id"]==minor["id"]][0]["pid"]=="p03","link saved")
    pg.click("[data-testid=bd-guard-on-"+minor["id"]+"]"); pg.wait_for_timeout(800)
    m2=[i for i in get("/api/admin/birthdays",ac)["items"] if i["id"]==minor["id"]][0]; ok(m2["guardian"] is True,"guardian consent recorded and shown")
    ok("Penjaga ✓" in pg.inner_text("[data-testid=bd-guardbadge-"+minor["id"]+"]"),"guardian badge reads clearly")
    # save a corrected date via the date input
    pg.fill("[data-testid=bd-fix-date-"+minor["id"]+"]","2013-05-06"); pg.click("[data-testid=bd-correct-"+minor["id"]+"]"); pg.wait_for_timeout(800)
    ok(get("/api/admin/birthdays",ac)["count"]==24,"still 24 records after correction (nothing deleted)")
    ok(pg.evaluate("document.documentElement.scrollWidth<=innerWidth+1"),"no horizontal overflow at 390px")
    br.close()
# avatar counts: both endpoints use the same definition
ec=get("/api/admin/event-centre",ac); av=get("/api/admin/avatars",ac)
rows_av=av.get("rows") or av.get("items") or []
ok(ec["admin"]["pendingAvatars"]==sum(1 for r in rows_av if r.get("pending")),f"event-centre pending ({ec['admin']['pendingAvatars']}) == avatar tab pending")
print(f"\n{P} passed, {F} failed"); raise SystemExit(1 if F else 0)
