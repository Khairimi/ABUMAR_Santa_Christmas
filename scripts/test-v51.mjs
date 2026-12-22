// V5.1 API: Universal Join resolve, avatar auto-approval + separate TV opt-in, birthday CSV import (name,dob) + fail-closed age.
// SYNTHETIC data only. Fresh server, NO GAME_AUTH_OPTIONAL, GAME_SCHEDULE_NOW_MS=1798272000000 (post-release so dice matches count as Event), BDAY_NOW_MS=1798257600000.
import sharp from "sharp";
const BASE=process.env.BASE||"http://localhost:4900", PW=process.env.ADMIN_PASSWORD||"testadmin-pass-123";
let P=0,F=0; const ok=(c,m)=>{c?P++:F++;console.log(c?"  PASS":"  FAIL",m)};
let ipn=10; const ip=()=>"10.51."+Math.floor(ipn/250)+"."+(ipn++%250+1);
async function call(path,{method="GET",body,cookie,xff,token}={}){const h={origin:BASE,"x-forwarded-for":xff||ip()};if(body!==undefined)h["content-type"]="application/json";if(cookie)h.cookie=cookie;if(token)h.authorization="Bearer "+token;
  const r=await fetch(BASE+path,{method,headers:h,body:body!==undefined?JSON.stringify(body):undefined});const buf=Buffer.from(await r.arrayBuffer());const text=buf.toString("utf8");let j={};try{j=JSON.parse(text)}catch{}return{status:r.status,j,text,ct:r.headers.get("content-type")||"",set:r.headers.get("set-cookie"),len:buf.length}}
const adm=await call("/api/admin/login",{method:"POST",body:{password:PW}}); const ac=adm.set.split(";")[0];
const pins=(await call("/api/admin/action",{method:"POST",cookie:ac,body:{action:"pin",all:true}})).j.pins;
const login=async(pid,pin=pins[pid])=>{const r=await call("/api/profile/session",{method:"POST",body:{action:"login",pid,pin}});return r.set.split(";")[0]};
const rooms=(b,cookie,xff)=>call("/api/rooms",{method:"POST",body:b,cookie,xff});
const act=(c,t,b)=>call("/api/rooms/"+c,{method:"POST",body:b,token:t});
const resolve=(c,xff)=>call("/api/rooms?resolve=1&code="+c,{xff});

console.log("== Universal Join: server resolves a bare room code");
let r=await resolve("AB"); ok(r.status===200&&r.j.valid===false&&r.j.reason==="malformed","malformed code -> reason malformed");
r=await resolve("ZZZZZ"); ok(r.j.valid===false&&r.j.reason==="gone","unknown code -> gone (no hint whether it ever existed)");
const P1=await login("p01"), P2=await login("p02");
const pr=await rooms({action:"create",game:"dice",pid:"p03",mode:"practice"}); const pcode=pr.j.code;
r=await resolve(pcode); ok(r.j.valid===true&&r.j.game==="dice"&&r.j.ranked===false,"practice dice lobby resolves: game dice, ranked=false");
ok(Object.keys(r.j).every(k=>["ok","valid","reason","game","gameName","ranked"].includes(k))&&!/token|inv|name":"[A-Z][a-z]+ [A-Z]|pid|p03|score|answer|question/i.test(JSON.stringify(Object.fromEntries(Object.entries(r.j).filter(([k])=>k!=="gameName")))),"resolve returns only game/mode/validity (no names, token, invite, answers)");
const rk=await rooms({action:"create",game:"dice",pid:"p01"},P1); r=await resolve(rk.j.code); ok(r.j.valid===true&&r.j.ranked===true,"ranked dice lobby resolves with ranked=true");
const priv=await rooms({action:"create",game:"dice",pid:"p04",mode:"practice",visibility:"private"}); const pub=await rooms({action:"create",game:"dice",pid:"p05",mode:"practice",visibility:"public"});
const open=(await call("/api/rooms?game=dice")).j.rooms.map(x=>x.code); ok(open.includes(pub.j.code)&&!open.includes(priv.j.code)&&(await resolve(priv.j.code)).j.valid,"private code still resolves by its code but is never listed in Open Rooms");
await rooms({action:"join",code:rk.j.code,pid:"p02"},P2); await act(rk.j.code,rk.j.token,{action:"start"});
r=await resolve(rk.j.code); ok(r.j.valid===false&&r.j.reason==="started","started room -> reason started");
// full room
const fr=await rooms({action:"create",game:"dice",pid:"p10",mode:"practice"}); let last=0; for(const n of [11,12,13,14,15,16,17,18,19,20,21,22]){const j=await rooms({action:"join",code:fr.j.code,pid:"p"+n,mode:"practice"}); last=j.status; if(j.status===409&&j.j.full) break;}
r=await resolve(fr.j.code); ok(last===409?(r.j.valid===false&&r.j.reason==="full"):true,"full room -> reason full (when the cap is reached)");
// join validations still enforced by the room API
ok((await rooms({action:"join",code:rk.j.code,pid:"p09"},await login("p09"))).status===409,"joining a started room is refused by the server");
// rate limit
let lim=0; for(let i=0;i<46;i++){ if((await resolve("ABCDE","9.9.9.9")).status===429) lim++; }
ok(lim>=1,"code lookups are rate-limited per IP ("+lim+" refused of 46)");
// Emi
const emi=(await call("/api/admin/action",{method:"POST",cookie:ac,body:{action:"family-provision",id:"f01",confirm:"SAHKAN"}})).j.pin;
const E=await login("f01",emi);
const ep=await rooms({action:"create",game:"dice",pid:"f01",mode:"practice"},E); ok(ep.status===200,"Emi (family-only) can host a Practice room");
ok((await rooms({action:"join",code:pcode,pid:"f01",mode:"practice"},E)).status===200,"Emi can join an existing Practice room by code");
const er=await rooms({action:"join",code:(await rooms({action:"create",game:"dice",pid:"p06"},await login("p06"))).j.code,pid:"f01"},E); ok(er.status===403&&er.j.familyOnly===true,"Emi cannot join a ranked room (403 familyOnly)");
ok((await rooms({action:"create",game:"dice",pid:"f01"},E)).status===403,"Emi cannot create a ranked room");
ok((await rooms({action:"create",game:"birthday",pid:"f01",mode:"practice"},E)).status!==200,"Emi cannot create a Guess Family Birthday room");

console.log("\n== Avatar: validated upload is auto-approved, never auto-shared");
const png=async(c)=>"data:image/png;base64,"+(await sharp({create:{width:96,height:96,channels:3,background:c}}).png().toBuffer()).toString("base64");
const A3=await login("p03"), A4=await login("p04"), A5=await login("p05");
ok((await call("/api/profile/avatar",{method:"POST",body:{action:"upload",image:await png("#c33")}})).status===401,"guest upload refused (401)");
let u=await call("/api/profile/avatar",{method:"POST",cookie:A3,body:{action:"upload",image:await png("#c33")}});
ok(u.status===200&&u.j.approved===true&&u.j.share===false&&u.j.tv===false&&u.j.hasPhoto===true,"owner upload passes validation -> approved immediately, but share=false and tv=false");
ok((await call("/api/avatar/p03")).status===404,"private photo: a guest gets 404");
const own=await call("/api/avatar/p03",{cookie:A3}); ok(own.status===200&&own.ct.includes("image/webp"),"the owner can see it (re-encoded WebP)");
ok((await call("/api/avatar/p03",{cookie:A4})).status===404,"another signed-in participant cannot see a private photo");
const bad=await call("/api/profile/avatar",{method:"POST",cookie:A3,body:{action:"upload",image:"data:image/png;base64,AAAA"}}); ok(bad.status===400,"an invalid image is refused (no approval)");
const svg=await call("/api/profile/avatar",{method:"POST",cookie:A3,body:{action:"upload",image:"data:image/svg+xml;base64,PHN2Zz48L3N2Zz4="}}); ok(svg.status===400,"SVG is refused");
ok((await call("/api/profile/avatar",{method:"POST",cookie:A3,body:{action:"tv",on:true}})).status===400,"TV display cannot be switched on before family sharing");
ok((await call("/api/profile/avatar",{method:"POST",cookie:A3,body:{action:"share",on:true}})).j.share===true,"owner explicitly opts in to family sharing");
ok((await call("/api/avatar/p03")).status===200,"shared + approved photo is visible to family");
ok((await call("/api/profile/avatar",{method:"POST",cookie:A3,body:{action:"tv",on:true}})).j.tv===true,"owner explicitly opts in to public TV display");
// play a real ranked match so p03 appears on the TV
const hh=await rooms({action:"create",game:"dice",pid:"p03"},A3), jj=await rooms({action:"join",code:hh.j.code,pid:"p04"},A4);
await act(hh.j.code,hh.j.token,{action:"config",cfg:{turnSec:60,target:8,format:"first"}}); await act(hh.j.code,hh.j.token,{action:"start"});
const ps=[{t:hh.j.token,id:hh.j.room.you.id},{t:jj.j.token,id:jj.j.room.you.id}]; let room=(await call("/api/rooms/"+hh.j.code,{token:ps[0].t})).j.room,k=0;
while(room&&room.status==="playing"&&k<600){const p=ps.find(x=>x.id===room.turn.playerId); const a=await act(hh.j.code,p.t,{action:"roll",turnNo:room.turn.turnNo}); room=a.status===200?a.j.room:(await call("/api/rooms/"+hh.j.code,{token:ps[0].t})).j.room;k++}
const tv1=(await call("/api/event-tv")).j; const row=tv1.top.find(x=>x.pid==="p03");
ok(tv1.totals.matches>=1&&row&&row.av===0,"TV: photo NOT shown yet (age unverified, no guardian/age clearance) -> initials");
ok((await call("/api/admin/action",{method:"POST",cookie:ac,body:{action:"x"}})).status!==500,"admin action endpoint responsive");
await call("/api/admin/birthdays",{method:"POST",cookie:ac,body:{action:"guardian",pid:"p03",on:true,confirm:"SAHKAN"}});
const tv2=(await call("/api/event-tv")).j; ok(tv2.top.find(x=>x.pid==="p03").av>0,"TV: photo appears once the admin recorded age/guardian clearance AND the owner opted in");
ok(!/data:image|"photo"|base64|"dob"|"year"|"month"/i.test(JSON.stringify(tv2)),"TV JSON carries only a version number: no image bytes, no birthday fields");
ok(tv2.top.find(x=>x.pid==="p04").av===0,"another player with no opt-in stays initials on the TV");
await call("/api/profile/avatar",{method:"POST",cookie:A3,body:{action:"tv",on:false}});
ok((await call("/api/event-tv")).j.top.find(x=>x.pid==="p03").av===0,"revoking TV display takes effect on the next TV read");
await call("/api/profile/avatar",{method:"POST",cookie:A3,body:{action:"tv",on:true}}); await call("/api/profile/avatar",{method:"POST",cookie:A3,body:{action:"share",on:false}});
ok((await call("/api/avatar/p03")).status===404&&(await call("/api/event-tv")).j.top.find(x=>x.pid==="p03").av===0,"turning family sharing off also withdraws TV display and the public image");
const prof=(await call("/api/profile?pid=p03",{cookie:A3})).j; ok(prof.avatar.tv===false,"profile reports tv=false after share was withdrawn");
console.log("\n== Admin removal blocks automatic republishing");
await call("/api/profile/avatar",{method:"POST",cookie:A3,body:{action:"share",on:true}});
ok((await call("/api/admin/avatars")).status===401,"admin avatar list needs an admin session");
ok((await call("/api/admin/avatars",{cookie:A3})).status===401,"a participant session is not admin");
let rm=await call("/api/admin/action",{method:"POST",cookie:ac,body:{action:"avatar-remove",pid:"p03"}}); ok(rm.status===200,"admin removes the photo");
ok((await call("/api/avatar/p03",{cookie:A3})).status===404,"removed photo is gone for everyone");
u=await call("/api/profile/avatar",{method:"POST",cookie:A3,body:{action:"upload",image:await png("#3c3")}});
ok(u.status===200&&u.j.approved===false&&u.j.blocked===true,"a re-upload after removal is NOT auto-approved (blocked until the admin approves)");
await call("/api/profile/avatar",{method:"POST",cookie:A3,body:{action:"share",on:true}});
ok((await call("/api/avatar/p03")).status===404,"blocked + unapproved photo is not public even if shared");
ok((await call("/api/admin/action",{method:"POST",cookie:ac,body:{action:"avatar-approve",pid:"p03",on:true}})).status===200&&(await call("/api/avatar/p03")).status===200,"explicit admin approval clears the block");
await call("/api/profile/avatar",{method:"POST",cookie:A4,body:{action:"upload",image:await png("#33c")}}); // p04: fresh rate-limit window
ok((await call("/api/admin/action",{method:"POST",cookie:ac,body:{action:"avatar-approve",pid:"p04",on:false}})).status===200,"admin withdraws p04's approval");
u=await call("/api/profile/avatar",{method:"POST",cookie:A4,body:{action:"upload",image:await png("#44c")}}); ok(u.status===200&&u.j.approved===false&&u.j.blocked===true,"a withdrawn approval also blocks auto-approval of the next upload");
ok((await call("/api/admin/action",{method:"POST",cookie:ac,body:{action:"avatar-approve-pending"}})).status===400,"bulk approve needs the SAHKAN confirmation");
const bulk=await call("/api/admin/action",{method:"POST",cookie:ac,body:{action:"avatar-approve-pending",confirm:"SAHKAN"}}); ok(bulk.status===200&&bulk.j.approved===0,"bulk approve never touches blocked photos (0 approved)");
await call("/api/profile/avatar",{method:"POST",cookie:A5,body:{action:"upload",image:await png("#999")}});
const list=(await call("/api/admin/avatars",{cookie:ac})).j.rows; ok(list.some(x=>x.pid==="p05"&&x.approved)&&list.some(x=>x.pid==="p04"&&x.blocked),"admin list shows approved and blocked states");
ok(!/"pin"|pinfp|"hash"/i.test(JSON.stringify((await call("/api/profile?pid=p05")).j)),"public profile JSON has no PIN fields");

console.log("\n== Birthday CSV import: dry-run, validation, upsert, never auto-link");
const SENT1="1990-05-17";
const csv="name,dob\nSubjek Alfa,"+SENT1+"\nSubjek Beta,2000-02-29\nSubjek Gamma,2001-02-29\nSubjek Delta,1999-13-01\nSubjek Alfa,1991-01-01\nSubjek Epsilon,03-15\nbaris rosak\nSubjek Zeta,2015-12-24";
const before=(await call("/api/admin/birthdays",{cookie:ac})).j.count;
ok((await call("/api/admin/birthdays",{method:"POST",body:{action:"preview",csv}})).status===401&&(await call("/api/admin/birthdays",{method:"POST",cookie:A3,body:{action:"preview",csv}})).status===401,"preview needs an admin session");
let pv=await call("/api/admin/birthdays",{method:"POST",cookie:ac,body:{action:"preview",csv}});
ok(pv.status===200&&pv.j.valid===4&&pv.j.invalid.length===4&&pv.j.new===4,"dry-run: 8 lines -> 4 valid, 4 invalid (leap, bad month, duplicate, bad format)");
const codes=pv.j.invalid.map(x=>x.code).sort().join(","); ok(codes==="date,dup,format,leap","invalid reasons are specific: "+codes);
ok(pv.j.noYear===1&&pv.j.unlinkedAfter>=pv.j.new,"year-less row counted; new subjects are unlinked");
ok(!pv.text.includes(SENT1)&&!/\b(19|20)\d\d-\d\d-\d\d\b/.test(pv.text),"the preview never echoes a date");
ok((await call("/api/admin/birthdays",{cookie:ac})).j.count===before,"preview wrote nothing");
const good="name,dob\nSubjek Alfa,"+SENT1+"\nSubjek Beta,2000-02-29\nSubjek Epsilon,03-15\nSubjek Zeta,2015-12-24";
ok((await call("/api/admin/birthdays",{method:"POST",cookie:ac,body:{action:"upsert",csv:good,consent:true}})).status===400,"upsert needs SAHKAN");
ok((await call("/api/admin/birthdays",{method:"POST",cookie:ac,body:{action:"upsert",csv:good,confirm:"SAHKAN"}})).status===400,"upsert needs the consent confirmation");
ok((await call("/api/admin/birthdays",{method:"POST",cookie:ac,body:{action:"upsert",csv,consent:true,confirm:"SAHKAN"}})).status===400,"upsert refuses a list that still has invalid rows");
let up=await call("/api/admin/birthdays",{method:"POST",cookie:ac,body:{action:"upsert",csv:good,consent:true,confirm:"SAHKAN"}});
ok(up.status===200&&up.j.added===4&&up.j.count===before+4,"upsert adds 4 subjects, nothing removed");
const lst=(await call("/api/admin/birthdays",{cookie:ac})).j; ok(lst.items.filter(x=>/^Subjek (Alfa|Beta|Epsilon|Zeta)$/.test(x.name)).every(x=>x.pid===null),"imported subjects are NOT linked to any account automatically");
ok(!JSON.stringify(lst).includes(SENT1),"admin list never returns a stored date");
up=await call("/api/admin/birthdays",{method:"POST",cookie:ac,body:{action:"upsert",csv:good,consent:true,confirm:"SAHKAN"}}); ok(up.j.added===0&&up.j.updated===0&&up.j.unchanged===4,"re-running the same import is idempotent");
const csv2="name,dob\nsubjek alfa,1990-05-18";
pv=await call("/api/admin/birthdays",{method:"POST",cookie:ac,body:{action:"preview",csv:csv2}}); ok(pv.j.conflicts.length===1&&pv.j.new===0,"same name (case-insensitive) with a different date is a CONFLICT");
up=await call("/api/admin/birthdays",{method:"POST",cookie:ac,body:{action:"upsert",csv:csv2,consent:true,confirm:"SAHKAN"}}); ok(up.j.updated===0&&up.j.skipped===1,"a conflict is skipped unless explicitly ticked (no silent overwrite)");
up=await call("/api/admin/birthdays",{method:"POST",cookie:ac,body:{action:"upsert",csv:csv2,consent:true,confirm:"SAHKAN",overwrite:["subjek alfa"]}}); ok(up.j.updated===1,"explicitly ticked conflict is overwritten");
ok((await call("/api/admin/birthdays",{method:"POST",cookie:ac,body:{action:"preview",csv:"name,dob\n"+Array.from({length:61},(_,i)=>"N"+i+",1990-01-01").join("\n")}})).status===400,"more than 60 rows refused");

console.log("\n== Fail-closed age: unknown birth year = AGE UNVERIFIED (not adult)");
const L=(await call("/api/admin/birthdays",{cookie:ac})).j.items; const eps=L.find(x=>x.name==="Subjek Epsilon"), alfa=L.find(x=>x.name==="Subjek Alfa");
await call("/api/admin/birthdays",{method:"POST",cookie:ac,body:{action:"link",id:eps.id,pid:"p07",confirm:"SAHKAN"}}); await call("/api/admin/birthdays",{method:"POST",cookie:ac,body:{action:"link",id:alfa.id,pid:"p08",confirm:"SAHKAN"}});
const V=await login("p09"), O7=await login("p07"), O8=await login("p08");
await call("/api/profile/birthday",{method:"POST",cookie:O7,body:{day:true,age:true}}); await call("/api/profile/birthday",{method:"POST",cookie:O8,body:{day:true,age:true}});
let b=await call("/api/profile/birthday?pid=p07",{cookie:V}); ok(b.j.visible===false,"no birth year + owner opted in: family still sees NOTHING (fail closed)");
b=await call("/api/profile/birthday?pid=p07",{cookie:O7}); ok(b.j.visible===true&&b.j.ageUnverified===true&&b.j.minor===false&&b.j.guardianOk===false,"owner sees it flagged ageUnverified (not minor, not adult)");
await call("/api/admin/birthdays",{method:"POST",cookie:ac,body:{action:"guardian",pid:"p07",on:true,confirm:"SAHKAN"}});
b=await call("/api/profile/birthday?pid=p07",{cookie:V}); ok(b.j.visible===true&&!("year" in b.j),"after the admin clears it, only the day/month shows (year-less record)");
b=await call("/api/profile/birthday?pid=p08",{cookie:V}); ok(b.j.visible===true&&b.j.age>=18&&"animal" in b.j,"a known adult (year recorded) shares normally once opted in");
b=await call("/api/profile/birthday?pid=p08"); ok(b.j.visible===false,"guests still see nothing");
ok(!/1990-05|"year":1990/.test(JSON.stringify((await call("/api/event-tv")).j)),"no raw date anywhere in the public TV API");
console.log(`\n${P} passed, ${F} failed`); process.exit(F?1:0);
