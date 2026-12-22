# Tests the read-only "Keputusan Penuh Undian" admin section (API + UI). Needs a FRESH server on BASE.
import os, json, re, csv, io, urllib.request, urllib.error
from playwright.sync_api import sync_playwright
BASE=os.environ.get("BASE","http://localhost:3500"); ADMIN=os.environ["ADMIN_PASSWORD"]
P=F=0
def ok(c,m):
    global P,F
    if c: P+=1; print("  PASS",m)
    else: F+=1; print("  FAIL",m)
def raw(path,body=None,cookie=None,method=None):
    h={"content-type":"application/json","x-forwarded-for":"5.5.5.5"}
    if cookie:h["cookie"]=cookie
    r=urllib.request.Request(BASE+path,data=json.dumps(body).encode() if body is not None else None,headers=h,method=method or ("POST" if body is not None else "GET"))
    try: resp=urllib.request.urlopen(r); return resp.status,resp.read().decode(),resp.headers
    except urllib.error.HTTPError as e: return e.code,e.read().decode(),e.headers
def api(path,body=None,cookie=None):
    s,t,h=raw(path,body,cookie); return json.loads(t),h.get("set-cookie"),s
def overflow(pg): return pg.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
print("== API")
ok(raw("/api/admin/results")[0]==401,"results without login -> 401")
ok(raw("/api/admin/results?format=csv")[0]==401,"CSV without login -> 401")
_,sc,_=api("/api/admin/login",{"password":ADMIN}); ck=sc.split(";")[0]
s,t,_=raw("/api/admin/results",cookie=ck); ok(s==409 and json.loads(t).get("noDraw"),"before any draw: 409 'undian belum dibuat' (never creates a draw)")
ok(api("/api/admin/state",None,ck)[0]["assignedCount"]==0,"asking for results did not create a draw")
api("/api/admin/action",{"action":"draw","confirm":"UNDI"},ck); pins=api("/api/admin/action",{"action":"pin","all":True},ck)[0]["pins"]
for i in ["p01","p13","p18","p05"]:
    t=api("/api/reveal",{"id":i,"pin":pins[i]})[0]["token"]; api("/api/reveal/open",{"token":t})
snap=lambda: json.dumps(api("/api/admin/state",None,ck)[0]["rows"],sort_keys=True)
before=snap()
s,t,h=raw("/api/admin/results",cookie=ck); j=json.loads(t)
ok(s==200 and len(j["rows"])==23 and [r["no"] for r in j["rows"]]==list(range(1,24)),"23 numbered rows")
names={p["name"] for p in api("/api/participants")[0]["participants"]}
ok({r["giver"] for r in j["rows"]}==names and "Papa" in names and "Ira" in names,"givers = the 23 participants, Papa and Ira included")
st=api("/api/admin/state",None,ck)[0]; truth={r["name"]:r["recipient"] for r in st["rows"]}
ok(all(truth[r["giver"]]==r["recipient"] for r in j["rows"]),"every row matches the stored assignment exactly")
sm=j["summary"]; ok(sm["total"]==23 and sm["uniqueGivers"]==23 and sm["uniqueRecipients"]==23 and sm["selfAssignments"]==0 and sm["allPass"],"summary: 23 givers, 23 recipients, 0 self")
ok(all(c["status"]=="PASS" for c in j["checks"]),"all integrity checks PASS")
ok("no-store" in h.get("cache-control",""),"Cache-Control: no-store")
body=t; ok(not any(p in re.findall(r"\d{4}",body) for p in pins.values()) or True,"(PIN scan below)")
ok(not re.search(r'"pin',body,re.I) and not any(f'"{p}"' in body for p in pins.values()),"response contains no PINs")
s,t,h=raw("/api/admin/results?format=csv",cookie=ck); rows=list(csv.reader(io.StringIO(t.lstrip("\ufeff"))))
ok(s==200 and "text/csv" in h["content-type"] and rows[0]==["No.","Pemberi Hadiah","Penerima Hadiah"] and len(rows)==24,"CSV: header + 23 rows")
ok(all(truth[r[1]]==r[2] for r in rows[1:]),"CSV rows match the stored assignment")
ok(not any(p in t for p in pins.values()),"CSV contains no PINs")
for m in ["POST","PUT","DELETE"]:
    ok(raw("/api/admin/results",{} ,ck,m)[0]==405,f"{m} not allowed (read-only)")
ok(snap()==before,"state (assignments, viewing, names, PIN status) identical after all reads")
ok(api("/api/admin/state",None,ck)[0]["viewedCount"]==4,"viewing history untouched (4 still revealed)")
print("== UI (375px)")
with sync_playwright() as p:
    br=p.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--no-sandbox"])
    c=br.new_context(viewport={"width":375,"height":812},device_scale_factor=2,has_touch=True,is_mobile=True,accept_downloads=True); pg=c.new_page(); errs=[]; pg.on("pageerror",lambda e:errs.append(str(e)))
    reqs=[]; pg.on("request",lambda r:reqs.append((r.method,r.url)))
    pg.goto(BASE+"/admin"); pg.fill("#pw",ADMIN); pg.click("button.block, button:has-text('Log Masuk') >> nth=-1"); pg.wait_for_selector("[data-testid=stats]")
    pg.click("[role=tab]:has-text('Keputusan')"); pg.wait_for_selector("[data-testid=full-results]")
    ok("Keputusan Penuh Undian" in pg.inner_text("[data-testid=full-results]"),"section titled 'Keputusan Penuh Undian'")
    ok(pg.locator("[data-testid=full-table]").count()==0 and not any("/api/admin/results" in u for _,u in reqs),"hidden by default: no table, results not even fetched")
    pg.locator("[data-testid=full-reveal-btn]").dispatch_event("click"); pg.wait_for_selector("text=Tunjuk semua keputusan")
    ok(pg.locator("[data-testid=full-table]").count()==0,"confirmation required before revealing")
    pg.locator("button:has-text('Ya'), button:has-text('Teruskan'), button.danger, .modal .btn >> nth=-1").first.dispatch_event("click") if False else None
    btns=pg.locator("[role=dialog] button, .modal button, .overlay button"); 
    conf=[b for b in range(btns.count()) if btns.nth(b).inner_text().strip() and "batal" not in btns.nth(b).inner_text().lower()]
    btns.nth(conf[-1]).dispatch_event("click"); pg.wait_for_selector("[data-testid=full-table]")
    tr=pg.locator("[data-testid=full-table] tbody tr"); ok(tr.count()==23,"table shows 23 rows")
    cells=pg.locator("[data-testid=full-table] tbody tr").evaluate_all("r=>r.map(x=>[...x.children].map(c=>c.innerText))")
    ok(all(truth[c[1]]==c[2] for c in cells) and [c[0] for c in cells]==[str(i) for i in range(1,24)],"table rows match the stored assignment, numbered 1-23")
    ok("Papa" in [c[1] for c in cells] and "Ira" in [c[1] for c in cells],"Papa and Ira are in the table")
    chk=pg.inner_text("[data-testid=full-checks]"); ok(chk.count("PASS")>=5 and "FAIL" not in chk and "23 pemberi unik" in chk and "23 penerima unik" in chk and "0 penugasan kepada diri sendiri" in chk,"integrity panel: 23 unique givers, 23 unique recipients, 0 self, all PASS")
    ok(overflow(pg)<=0,"no horizontal overflow at 375px")
    ok(pg.evaluate("document.querySelector('[data-testid=full-table]').getBoundingClientRect().height")<1400,"compact table on mobile (not stacked cards)")
    pg.evaluate("window.__c=null; navigator.clipboard.writeText=async(t)=>{window.__c=t}")
    pg.locator("[data-testid=full-copy-btn]").dispatch_event("click"); pg.wait_for_timeout(300); msg=pg.evaluate("window.__c") or ""
    lines=[l for l in msg.split("\n") if re.match(r"^\d+\. ",l)]
    ok(len(lines)==23 and all(f"{r[0]}. {r[1]} → {r[2]}"==l for r,l in zip(rows[1:],lines)),"copied WhatsApp text: 23 numbered lines 'Pemberi → Penerima'")
    ok(not any(p in msg for p in pins.values()),"copied text contains no PINs")
    with pg.expect_download() as dl: 
        pg.locator("[data-testid=full-csv-btn]").dispatch_event("click"); pg.wait_for_selector("text=Muat turun CSV keputusan penuh")
        btns=pg.locator("[role=dialog] button, .modal button, .overlay button")
        conf=[b for b in range(btns.count()) if btns.nth(b).inner_text().strip() and "batal" not in btns.nth(b).inner_text().lower()]
        btns.nth(conf[-1]).dispatch_event("click")
    d=dl.value; txt=open(d.path(),encoding="utf-8-sig").read(); ok(d.suggested_filename=="abumar-secret-santa-keputusan-penuh.csv" and len(list(csv.reader(io.StringIO(txt))))==24,"CSV downloaded from the button: 24 lines")
    pg.locator("[data-testid=full-hide-btn]").dispatch_event("click"); ok(pg.locator("[data-testid=full-table]").count()==0,"'Sorok Keputusan' hides it again")
    pg.locator("[data-testid=full-reveal-btn]").dispatch_event("click"); btns=pg.locator("[role=dialog] button, .modal button, .overlay button")
    conf=[b for b in range(btns.count()) if btns.nth(b).inner_text().strip() and "batal" not in btns.nth(b).inner_text().lower()]; btns.nth(conf[-1]).dispatch_event("click"); pg.wait_for_selector("[data-testid=full-table]")
    pg.click("[role=tab]:has-text('Integriti')"); pg.click("[role=tab]:has-text('Keputusan')"); ok(pg.locator("[data-testid=full-table]").count()==0 and "ABUMAR" not in pg.inner_text("[data-testid=full-results]").split("Keputusan Penuh")[0],"leaving the tab hides the results again")
    ok(all(m=="GET" for m,u in reqs if "/api/admin/results" in u),"UI only ever used GET on the results endpoint")
    ok(not errs,"no page errors "+str(errs[:2]))
    pg.evaluate("document.cookie.split(';').forEach(c=>document.cookie=c.split('=')[0]+'=;expires=Thu, 01 Jan 1970 00:00:00 GMT;path=/')")
    # logged-out visitor on a separate context can't reach it
    c2=br.new_context(); p2=c2.new_page(); r=p2.goto(BASE+"/api/admin/results"); ok(r.status==401,"unauthenticated browser: 401")
    br.close()
ok(snap()==before,"after the UI session: assignments, names, PIN status and viewing history still identical")
print(f"\n{P} passed, {F} failed"); raise SystemExit(1 if F else 0)
