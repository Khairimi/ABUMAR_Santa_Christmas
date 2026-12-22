# Shared helper for UI tests: sign a browser context in as a participant using throwaway PINs generated on the DISPOSABLE test server.
import os, json, urllib.request
BASE=os.environ.get("BASE","http://localhost:4600"); _pins={}; _roster=None
def _admin_pins():
    global _pins
    if _pins: return _pins
    def post(path,body,cookie=None):
        h={"content-type":"application/json","origin":BASE,"x-forwarded-for":"7.7.7.7"}
        if cookie: h["cookie"]=cookie
        r=urllib.request.urlopen(urllib.request.Request(BASE+path,data=json.dumps(body).encode(),headers=h,method="POST")); return r
    r=post("/api/admin/login",{"password":os.environ.get("ADMIN_PASSWORD","testadmin-pass-123")}); ck=r.headers["set-cookie"].split(";")[0]
    _pins=json.loads(post("/api/admin/action",{"action":"pin","all":True},ck).read())["pins"]; return _pins
def pid_of(name):
    global _roster
    if _roster is None: _roster=json.loads(urllib.request.urlopen(BASE+"/api/participants").read())["participants"]
    return next(p["id"] for p in _roster if p["name"]==name)
def choose(pg,label=None,pid=None):
    """Sign this page's browser context in as the participant (ranked play); the name dropdown then disappears."""
    pid=pid or pid_of(label); pin=_admin_pins()[pid]
    r=pg.request.post(BASE+"/api/profile/session",data={"action":"login","pid":pid,"pin":pin},headers={"origin":BASE,"x-forwarded-for":"6.6.6."+str(int(pid[1:]))})
    assert r.status==200, "test sign-in failed"
    pg.evaluate("window.dispatchEvent(new Event('focus'))"); pg.wait_for_function("!document.querySelector('#r-pid')")
