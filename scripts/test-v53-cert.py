# V5.3: certificates come ONLY from recorded ranked podium results; practice never; landscape A4 single-page PDF. Test server with GAME_AUTH_OPTIONAL=1; synthetic.
import os, json, subprocess, urllib.request, re
from playwright.sync_api import sync_playwright
BASE=os.environ.get("BASE","http://localhost:4600"); P=F=0
def ok(c,m):
    global P,F
    if c: P+=1; print("  PASS",m)
    else: F+=1; print("  FAIL",m)
def post(path,body,ck=None):
    h={"content-type":"application/json","origin":BASE,"x-forwarded-for":"8.8.8.8"}
    if ck: h["cookie"]=ck
    return urllib.request.urlopen(urllib.request.Request(BASE+path,data=json.dumps(body).encode(),headers=h,method="POST"))
def get(path,ck=None): return json.loads(urllib.request.urlopen(urllib.request.Request(BASE+path,headers={"cookie":ck} if ck else {})).read())
ac=post("/api/admin/login",{"password":"testadmin-pass-123"}).headers["set-cookie"].split(";")[0]
post("/api/admin/action",{"action":"draw","confirm":"UNDI"},ac)
pins=json.loads(post("/api/admin/action",{"action":"pin","all":True},ac).read())["pins"]
pin=lambda i:(pins.get(i) if isinstance(pins,dict) else [x for x in pins if x["id"]==i][0]["pin"])
def login(i): return post("/api/profile/session",{"action":"login","pid":i,"pin":pin(i)}).headers["set-cookie"].split(";")[0]
def play(mode,a,b):
    o=subprocess.run(["node","scripts/tv-play.mjs",mode,a,b,"10"],capture_output=True,text=True,env={**os.environ,"BASE":BASE}).stdout.strip().splitlines(); return json.loads(o[-1])
c1=login("p01"); c2=login("p02"); c3=login("p03")
ok(get("/api/certificate",c1)["items"]==[],"before any match: no certificates (nothing invented)")
pr=play("practice","p01","p02"); ok(pr.get("finished"),"practice match finished")
ok(get("/api/certificate",c1)["items"]==[] and get("/api/certificate",c2)["items"]==[],"practice result creates NO certificate")
rk=play("ranked","p01","p02"); ok(rk.get("finished"),"ranked match finished")
a=get("/api/certificate",c1); b=get("/api/certificate",c2)
ok(len(a["items"])+len(b["items"])>=1 and all(i["rank"]<=3 for x in(a,b) for i in x["items"]),"only recorded podium finishes produce certificates")
ok(sum(1 for x in(a,b) for i in x["items"] if i["rank"]==1)==1,"exactly one rank-1 certificate for the match winner")
ok(all(i["ref"].startswith("M-") and i["gameName"] and i["at"]>0 and i["players"]==2 for x in(a,b) for i in x["items"]),"each carries reference, game name, date and player count from the server record")
ok(get("/api/certificate",c3)["items"]==[],"a participant who did not play gets none")
w_ck,w=(c1,a) if any(i["rank"]==1 for i in a["items"]) else (c2,b)
with sync_playwright() as p:
    br=p.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--no-sandbox"])
    for (vw,vh,tag) in [(375,667,"mobile"),(1280,800,"desktop")]:
        ctx=br.new_context(viewport={"width":vw,"height":vh}); ctx.add_cookies([{"name":w_ck.split("=")[0],"value":w_ck.split("=",1)[1],"url":BASE}]); pg=ctx.new_page()
        pg.goto(BASE+"/sijil"); pg.wait_for_selector("[data-testid=cert-pick]",timeout=15000); pg.click("[data-testid=cert-pick]"); pg.wait_for_selector("[data-testid=certificate]")
        txt=pg.inner_text("[data-testid=certificate]")
        ok(w["name"] in txt and w["items"][0]["gameName"] in txt and w["items"][0]["ref"] in txt and "memenangi" in txt,f"{tag}: certificate shows server name, game, rank wording and reference")
        ok(re.search(r"20\d\d",pg.inner_text("[data-testid=cert-date]")) is not None,f"{tag}: date shown ({pg.inner_text('[data-testid=cert-date]')})")
        ok(pg.evaluate("document.documentElement.scrollWidth<=innerWidth+1"),f"{tag}: no horizontal overflow")
        if tag=="desktop":
            pg.emulate_media(media="print"); pdf=pg.pdf(prefer_css_page_size=True,print_background=True); open("/tmp/cert.pdf","wb").write(pdf)
            n=len(re.findall(rb"/Type\s*/Page[^s]",pdf)); ok(n==1,f"print/PDF is exactly one page (found {n})")
            m=re.search(rb"/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)",pdf); ok(m and float(m.group(1))>float(m.group(2)) and abs(float(m.group(1))-841.9)<3,"page is landscape A4")
    br.close()
# profile link
print(f"\n{P} passed, {F} failed"); raise SystemExit(1 if F else 0)
