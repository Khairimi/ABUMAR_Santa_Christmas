// V5.3: session semantics. Run against a TEST server started with PSESSION_TTL_S=4 (override ignored in production). Synthetic accounts only.
const BASE=process.env.BASE||"http://localhost:4600"; let P=0,F=0; const ok=(c,m)=>{c?P++:F++;console.log((c?"  PASS ":"  FAIL ")+m)};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function call(path,{method="GET",body,cookie,token}={}){const h={"content-type":"application/json",origin:BASE,"x-forwarded-for":"7.7.7."+(Math.floor(Math.random()*200)+1)};if(cookie)h.cookie=cookie;if(token)h.authorization="Bearer "+token;
  const r=await fetch(BASE+path,{method,headers:h,body:body?JSON.stringify(body):undefined});const j=await r.json().catch(()=>({}));return{status:r.status,j,sc:r.headers.get("set-cookie")||""}}
const al=await call("/api/admin/login",{method:"POST",body:{password:"testadmin-pass-123"}}); const ac=al.sc.split(";")[0];
await call("/api/admin/action",{method:"POST",cookie:ac,body:{action:"draw",confirm:"UNDI"}});
const pins=(await call("/api/admin/action",{method:"POST",cookie:ac,body:{action:"pin",all:true}})).j.pins;
const pinOf=id=>Array.isArray(pins)?(pins.find(x=>x.id===id)||{}).pin:pins[id];
const dec=c=>JSON.parse(Buffer.from(c.split("=")[1].split(".")[0],"base64url").toString());
const lg=await call("/api/profile/session",{method:"POST",body:{action:"login",pid:"p01",pin:pinOf("p01")}}); let ck=lg.sc.split(";")[0];
ok(lg.j.ok===true,"login ok"); const c0=dec(ck); ok(typeof c0.iat==="number"&&c0.exp-c0.iat<=4500,"cookie carries iat and a short test TTL");
console.log("== sliding refresh keeps an active session alive");
await sleep(2500); const g1=await call("/api/profile/session",{cookie:ck}); ok(g1.j.pid==="p01","still signed in at 2.5 s"); ok(!!g1.sc,"server re-issued the cookie"); ck=g1.sc.split(";")[0]; const c1=dec(ck);
ok(c1.iat===c0.iat,"login time (iat) is never moved by a refresh"); ok(c1.exp>c0.exp,"expiry moved forward");
await sleep(2500); const g2=await call("/api/profile/session",{cookie:ck}); ok(g2.j.pid==="p01","alive at ~5 s (past the original 4 s) because activity extended it"); ck=g2.sc.split(";")[0];
console.log("== forged / absent cookies are never refreshed");
const bad=await call("/api/profile/session",{cookie:"ss_prof="+ck.split("=")[1].split(".")[0]+".deadbeef"}); ok(!bad.j.pid&&!bad.sc,"forged signature: no identity, no new cookie");
ok(!(await call("/api/profile/session")).sc,"no cookie: no Set-Cookie");
console.log("== expiry during a live room");
const cr=await call("/api/rooms",{method:"POST",cookie:ck,body:{action:"create",game:"dice",pid:"p01"}}); ok(cr.j.ok&&cr.j.token,"ranked room created while signed in");
const code=cr.j.code, tok=cr.j.token;
await sleep(4800); // idle past TTL: no refresh
const ex=await call("/api/profile/session",{cookie:ck}); ok(!ex.j.pid,"idle session expired after the TTL");
const poll=await call("/api/rooms/"+code,{token:tok}); ok(poll.status===200&&poll.j.room&&poll.j.room.code===code,"expired login does NOT eject a player: the room token still polls the live room");
const again=await call("/api/rooms",{method:"POST",body:{action:"join",code,pid:"p01",token:tok}}); 
const nr=await call("/api/rooms",{method:"POST",cookie:ck,body:{action:"create",game:"dice",pid:"p01"}}); ok(nr.status===401&&nr.j.needLogin===true,"starting a NEW ranked room after expiry asks for login again (no bypass)");
const jn=await call("/api/rooms",{method:"POST",body:{action:"join",code,pid:"p02"}}); ok(jn.status!==500,"join path without session answers cleanly ("+jn.status+")");
console.log(`\n${P} passed, ${F} failed`); process.exit(F?1:0);
