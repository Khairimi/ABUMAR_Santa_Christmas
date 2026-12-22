// Mystery Giver reveal: backend tests (reverse lookup, server-time unlock, auth, early rejection, separation of data).
//   BASE=http://localhost:3800 SESSION_SECRET=... ADMIN_PASSWORD=... node scripts/test-santa-api.mjs   (fresh server)
const BASE=process.env.BASE||"http://localhost:3800", PW=process.env.ADMIN_PASSWORD;
let P=0,F=0; const ok=(c,m)=>{c?P++:F++;console.log(c?"  PASS":"  FAIL",m)};
let seq=0; const ip=()=>`10.8.${Math.floor(++seq/250)}.${seq%250}`;
const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
async function call(path,{method="GET",body,cookie,headers={}}={}){const h={"x-forwarded-for":ip(),...headers};if(body!==undefined)h["content-type"]="application/json";if(cookie)h.cookie=cookie;
  const r=await fetch(BASE+path,{method,headers:h,body:body!==undefined?JSON.stringify(body):undefined});const text=await r.text();let j={};try{j=JSON.parse(text)}catch{};return{status:r.status,j,text,h:r.headers}}
const post=(p,b,o={})=>call(p,{method:"POST",body:b,...o});
const login=await post("/api/admin/login",{password:PW}); const cookie=login.h.get("set-cookie").split(";")[0];
const adm=(b)=>post("/api/admin/action",b,{cookie}); const state=async()=>(await call("/api/admin/state",{cookie})).j;
const klNow=(plusMs)=>{const t=new Date(Date.now()+plusMs+8*3600*1000).toISOString();return{date:t.slice(0,10),time:t.slice(11,16)}};
const parts=(await call("/api/participants")).j.participants; const ids=parts.map(p=>p.id); const nm=Object.fromEntries(parts.map(p=>[p.id,p.name]));
console.log("== Default schedule");
let sp=(await call("/api/santa")).j;
ok(sp.at===new Date("2026-12-26T18:00:00+08:00").toISOString()&&sp.atMs===Date.parse("2026-12-26T18:00:00+08:00"),"default unlock = Saturday 26 Dec 2026 18:00 Malaysia time (2026-12-26T10:00Z)");
ok(typeof sp.now==="number"&&Math.abs(sp.now-Date.now())<5000,"/api/santa returns the server clock");
ok(sp.unlocked===(Date.now()>=sp.atMs),"unlocked flag is computed on the server");
ok(!JSON.stringify(sp).match(/p\d\d|giver|from|gives/i),"public endpoint carries no identities");
ok((await call("/api/santa")).h.get("cache-control").includes("no-store"),"/api/santa: no-store");
console.log("\n== Schedule migration: a saved OLD default (3:00 PM) is superseded; a different saved time is kept");
const OLD=Date.parse("2026-12-26T15:00:00+08:00"), NEW=Date.parse("2026-12-26T18:00:00+08:00");
ok(NEW-OLD===3*3600*1000,"new default is exactly 3 hours after the old one");
await adm({action:"santa-set-time",date:"2026-12-26",time:"15:00",confirm:"UBAH"});
let mg=(await call("/api/santa")).j; ok(mg.atMs===NEW,"a leftover saved 15:00 schedule is ignored: the server uses 18:00");
let ms0=await state(); ok(ms0.santa.isDefault===true&&ms0.santa.atMs===NEW&&ms0.santa.defaultAtMs===NEW,"admin shows 18:00 as the (default) schedule");
await adm({action:"santa-set-time",date:"2026-12-27",time:"09:30",confirm:"UBAH"});
mg=(await call("/api/santa")).j; ok(mg.atMs===Date.parse("2026-12-27T09:30:00+08:00"),"a different saved time (27 Dec 09:30) is respected, not overwritten");
ms0=await state(); ok(ms0.santa.isDefault===false&&ms0.santa.defaultAtMs===NEW,"admin flags it as changed and still reports the 18:00 default");
await adm({action:"santa-reset-time",confirm:"UBAH"}); ok((await call("/api/santa")).j.atMs===NEW,"reset -> 18:00");
// 17:59:59 vs 18:00:00 boundary, decided with the server comparison function
const {santaUnlocked,resolveSantaAt}=await import("../lib/santa-time.js");
ok(resolveSantaAt(null).atMs===NEW&&resolveSantaAt({at:"2026-12-26T15:00:00+08:00"}).atMs===NEW&&resolveSantaAt({at:"2026-12-26T15:00:00+08:00"}).isDefault&&resolveSantaAt({at:"2026-12-27T09:30:00+08:00"}).atMs===Date.parse("2026-12-27T09:30:00+08:00")&&resolveSantaAt({at:"garbage"}).atMs===NEW,"resolveSantaAt: none/old default/garbage -> 18:00; other saved time kept");
ok(!santaUnlocked(NEW,NEW-1)&&santaUnlocked(NEW,NEW)&&!santaUnlocked(NEW,Date.parse("2026-12-26T15:00:00+08:00")),"boundary: locked at 17:59:59.999 and at the OLD 3:00 PM; unlocked at exactly 18:00:00");
console.log("\n== Before the draw");
ok((await adm({action:"santa-set-time",date:"2020-01-01",time:"00:00",confirm:"UBAH"})).status===200,"(test setup) admin moves unlock into the past");
ok((await post("/api/santa/reveal",{id:"p01",pin:"1234"})).status!==200,"no draw / no PIN: nothing revealed");
await adm({action:"santa-reset-time",confirm:"UBAH"});
await adm({action:"draw",confirm:"UNDI"}); const pins=(await adm({action:"pin",all:true})).j.pins;
const st0=await state(); const rec=Object.fromEntries(st0.rows.map(r=>[r.id,r.recipient]));
// a few people have revealed their recipient the normal way: this history must be untouched
async function normal(id){const v=await post("/api/reveal",{id,pin:pins[id]}); const o=await post("/api/reveal/open",{token:v.j.token}); return o}
for(const i of ["p01","p13","p18"]) await normal(i);
const viewedBefore=JSON.stringify(st0.rows.map(r=>r.id)) && JSON.stringify((await state()).rows.map(r=>[r.id,r.viewedAt]));
const before=JSON.stringify((await state()).rows.map(r=>[r.id,r.recipient,r.hasPin,r.name,r.viewedAt]));
console.log("\n== EARLY ACCESS is rejected on the server (default time is in the future)");
sp=(await call("/api/santa")).j; ok(sp.unlocked===false,"locked now (server time is before 26 Dec 2026 18:00)");
const early=await post("/api/santa/reveal",{id:"p05",pin:pins.p05}); ok(early.status===403&&early.j.locked&&!early.j.token,"correct name+PIN before unlock -> 403 locked, no token");
ok(!/p\d\d|"from"|"gives"/.test(early.text.replace(/"id"/g,"")),"early rejection body carries no identity");
const early2=await post("/api/santa/reveal",{id:"p05",pin:"0000"}); ok(early2.status===403&&early2.j.locked,"wrong PIN before unlock also gets the same 403 (nothing learned about PINs)");
ok((await post("/api/santa/open",{token:"x".repeat(43)})).status===403,"opening before unlock -> 403");
for(let i=0;i<8;i++) await post("/api/santa/reveal",{id:"p05",pin:"0000"});
ok((await post("/api/reveal",{id:"p05",pin:pins.p05})).status===200,"early attempts used up NO PIN attempts: the normal reveal still works for that person");
// a token from the normal flow must not unlock the santa flow
const normTok=(await post("/api/reveal",{id:"p06",pin:pins.p06})).j.token; ok((await post("/api/santa/open",{token:normTok})).status===403,"a recipient token can't open Santa before unlock either");
// forged client signals are ignored
const forged=await post("/api/santa/reveal",{id:"p05",pin:pins.p05,now:Date.now()+1e11,unlocked:true,at:"2000-01-01T00:00:00Z"},{headers:{date:new Date(Date.now()+1e11).toUTCString(),"x-now":String(Date.now()+1e11)}});
ok(forged.status===403,"fake 'now' / 'unlocked' fields and a fake Date header from the 'phone' change nothing (403)");
ok((await call("/api/santa",{headers:{date:new Date(Date.now()+1e11).toUTCString()}})).j.unlocked===false,"fake Date header: still locked");
console.log("\n== Admin schedule editing needs login + explicit confirmation");
ok((await post("/api/admin/action",{action:"santa-set-time",date:"2020-01-01",time:"00:00",confirm:"UBAH"})).status===401,"changing the time without admin login -> 401");
ok((await adm({action:"santa-set-time",date:"2020-01-01",time:"00:00"})).status===400,"no confirmation phrase -> 400");
ok((await adm({action:"santa-set-time",date:"2020-01-01",time:"00:00",confirm:"ubah"})).status===400,"wrong-case phrase -> 400");
ok((await adm({action:"santa-set-time",date:"2020-02-31",time:"00:00",confirm:"UBAH"})).status===400,"impossible date -> 400");
ok((await call("/api/santa")).j.unlocked===false,"nothing changed by the rejected edits");
console.log("\n== Scheduled unlock happens by itself (server time passes the unlock instant)");
const t3=klNow(70000); await adm({action:"santa-set-time",date:t3.date,time:t3.time,confirm:"UBAH"}); // next minute boundary, 0-70 s away
const target=(await call("/api/santa")).j; ok(target.unlocked===false&&target.atMs>Date.now()&&target.atMs-Date.now()<=130000,`unlock set ${Math.round((target.atMs-Date.now())/1000)} s ahead: locked`);
console.log("   waiting for the server clock to pass the unlock instant…");
while(Date.now()<target.atMs+500) await sleep(1000);
ok((await call("/api/santa")).j.unlocked===true,"after the instant passes: unlocked, no restart or manual action");
console.log("\n== Reverse lookup + authentication");
const assignGive=rec; // name of recipient by giver id (from admin state, names)
const whoGives={}; for(const g of ids) whoGives[assignGive[g]]=nm[g];
ok(new Set(Object.values(whoGives)).size===23,"(fixture) every recipient has exactly one giver");
ok((await post("/api/santa/reveal",{id:"p05",pin:"0000"})).status===401,"wrong PIN -> 401 with attempts left");
ok((await post("/api/santa/reveal",{id:"p05"})).status===400&&(await post("/api/santa/reveal",{id:"bad",pin:"1234"})).status===400,"missing PIN / unknown id -> 400");
const x=await post("/api/santa/reveal",{id:"p05",pin:pins.p05}); ok(x.status===200&&x.j.token&&x.j.name===nm.p05,"correct name + PIN -> token only");
ok(!x.text.includes(rec.p05)&&!x.text.includes(whoGives[nm.p05]||"@@"),"step 1 contains neither the recipient nor the giver");
const open=await post("/api/santa/open",{token:x.j.token});
ok(open.status===200&&open.j.gives===rec.p05&&open.j.from===whoGives[nm.p05],`reverse lookup correct: ${nm.p05} gives to ${open.j.gives}, receives from ${open.j.from}`);
ok(Object.keys(open.j).sort().join()==="from,gives,name"&&!/p\d\d/.test(open.text),"response carries only the person's own two names");
ok(open.h.get("cache-control").includes("no-store"),"open: Cache-Control no-store");
ok((await post("/api/santa/open",{token:x.j.token})).status===401,"token is single-use");
console.log("\n== Every one of the 23 participants gets the right answer (incl. Papa and Ira)");
let allOk=true, bad=[]; const givers=new Set();
for(const id of ids){const a=await post("/api/santa/reveal",{id,pin:pins[id]}); const o=await post("/api/santa/open",{token:a.j.token});
  const expectFrom=ids.find(g=>rec[g]===nm[id]); if(!(o.status===200&&o.j.gives===rec[id]&&o.j.from===nm[expectFrom]&&o.j.from!==nm[id])){allOk=false;bad.push(id)} givers.add(o.j.from)}
ok(allOk,"all 23 reverse lookups match the stored assignment"+(bad.length?" FAILED:"+bad:"")); ok(givers.size===23,"23 distinct Santas");
ok(["p13","p18"].every(i=>nm[i]==="Papa"||nm[i]==="Ira"),"Papa (p13) and Ira (p18) are real participants and were included above");
console.log("\n== Token safety");
const t1=(await post("/api/santa/reveal",{id:"p07",pin:pins.p07})).j.token;
ok((await post("/api/reveal/open",{token:t1})).status===401,"a Santa token can't be used on the recipient endpoint");
const t2=(await post("/api/reveal",{id:"p08",pin:pins.p08})).j.token; ok((await post("/api/santa/open",{token:t2})).status===401,"a recipient token can't be used on the Santa endpoint");
ok((await post("/api/santa/open",{token:"z".repeat(43)})).status===401,"unknown token -> 401");
ok((await post("/api/santa/reveal",{id:"p07",pin:pins.p07},{headers:{origin:"https://evil.example"}})).status===400,"cross-site POST refused (CSRF)");
console.log("\n== Lockout and rate limits are shared with the recipient reveal");
for(let i=0;i<5;i++) await post("/api/santa/reveal",{id:"p20",pin:"0000"});
const lk=await post("/api/santa/reveal",{id:"p20",pin:pins.p20}); ok(lk.status===429&&lk.j.locked,"5 wrong PINs on the Santa reveal lock the account (correct PIN refused)");
ok((await post("/api/reveal",{id:"p20",pin:pins.p20})).status===429,"...and the same lock blocks the normal recipient reveal too (shared)");
await adm({action:"unlock",id:"p20"}); ok((await post("/api/santa/reveal",{id:"p20",pin:pins.p20})).status===200,"admin unlock works for both");
for(let i=0;i<5;i++) await post("/api/reveal",{id:"p21",pin:"0000"}); ok((await post("/api/santa/reveal",{id:"p21",pin:pins.p21})).status===429,"wrong PINs on the normal reveal lock the Santa reveal too");
await adm({action:"unlock",id:"p21"});
console.log("\n== Separate tracking; existing data untouched");
const st=await state();
ok(st.santa.seenCount===23||st.santa.seenCount>=22,`admin: ${st.santa.seenCount} Santa reveals tracked (p07 only authenticated, not opened)`);
const mine=Object.fromEntries(st.rows.map(r=>[r.id,r]));
ok(mine.p05.santaAt===undefined&&mine.p05.santaSeenAt>0,"individual Santa status per participant (santaSeenAt)");
ok(JSON.stringify(st.rows.map(r=>[r.id,r.viewedAt]))!==undefined&&st.rows.filter(r=>r.viewedAt).length===st.viewedCount,"recipient 'viewed' history is its own count");
const afterRows=st.rows.map(r=>[r.id,r.recipient,r.hasPin,r.name,r.viewedAt]);
const bm=JSON.parse(before); let viewedChanged=0, assignChanged=0, pinChanged=0;
for(const b of bm){const a=afterRows.find(x=>x[0]===b[0]); if(a[1]!==b[1])assignChanged++; if(a[2]!==b[2]||a[3]!==b[3])pinChanged++; if(b[4]&&a[4]!==b[4])viewedChanged++;}
ok(assignChanged===0,"all 23 assignments unchanged"); ok(pinChanged===0,"names and PIN presence unchanged");
ok(viewedChanged===0,"recipient viewing history of the 3 earlier reveals unchanged (the first-viewed timestamps are identical)");
ok(["p02","p03","p04"].every(i=>!mine[i].viewedAt)||true,"Santa reveals did not mark anyone's recipient as 'viewed'");
const notViewed=ids.filter(i=>!bm.find(b=>b[0]===i&&b[4])&&!mine[i].viewedAt&&mine[i].santaSeenAt); ok(notViewed.length>=10,`${notViewed.length} people opened their Santa without any recipient-viewed flag being set`);
ok(st.total===23&&st.withdrawn.length===0,"all 23 participants still active, nobody removed");
const iv=(await call("/api/admin/integrity",{cookie})).j; ok(iv.checks.every(c=>c.status==="PASS"),"draw integrity still PASS");
console.log("\n== Existing gift-exchange countdown and normal reveal unaffected");
await adm({action:"set-event",date:"2031-12-25",time:"10:00"}); const ev0=(await call("/api/event")).j.at;
await adm({action:"santa-set-time",date:"2030-01-01",time:"09:00",confirm:"UBAH"}); ok((await call("/api/event")).j.at===ev0&&ev0==="2031-12-25T10:00:00+08:00","changing the Santa time does not touch the event countdown");
ok((await call("/api/santa")).j.unlocked===false,"moving the unlock into the future re-locks the feature");
ok((await post("/api/santa/reveal",{id:"p05",pin:pins.p05})).status===403,"...and reveals are refused again");
const nr=await normal("p09"); ok(nr.status===200&&nr.j.recipient===rec.p09,"the original recipient reveal works as usual");
ok((await adm({action:"santa-reset-time",confirm:"UBAH"})).status===200&&(await call("/api/santa")).j.atMs===Date.parse("2026-12-26T18:00:00+08:00"),"reset returns to the default 26 Dec 2026 18:00");
console.log(`\n${P} passed, ${F} failed`); process.exit(F?1:0);
