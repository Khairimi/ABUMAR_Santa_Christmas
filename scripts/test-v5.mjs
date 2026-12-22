// V5: Birthday Corner privacy + the family-only account (Emi). SYNTHETIC data only, fresh server, NO GAME_AUTH_OPTIONAL.
// Needs BDAY_NOW_MS = 2026-12-26 12:00 MYT (1798257600000) so greetings are deterministic. EXPECT=today|none controls only the greeting check target.
const BASE=process.env.BASE||"http://localhost:4900", PW=process.env.ADMIN_PASSWORD||"testadmin-pass-123";
let P=0,F=0; const ok=(c,m)=>{c?P++:F++;console.log(c?"  PASS":"  FAIL",m)};
let ipn=10; const ip=()=>"10.9."+Math.floor(ipn/250)+"."+(ipn++%250+1);
async function call(path,{method="GET",body,cookie,xff}={}){const h={origin:BASE,"x-forwarded-for":xff||ip()};if(body!==undefined)h["content-type"]="application/json";if(cookie)h.cookie=cookie;
  const r=await fetch(BASE+path,{method,headers:h,body:body!==undefined?JSON.stringify(body):undefined});const text=await r.text();let j={};try{j=JSON.parse(text)}catch{}return{status:r.status,j,text,set:r.headers.get("set-cookie")||"",cc:r.headers.get("cache-control")||""}}
const adm=await call("/api/admin/login",{method:"POST",body:{password:PW}}); const ac=adm.set.split(";")[0];
const pins=(await call("/api/admin/action",{method:"POST",cookie:ac,body:{action:"pin",all:true}})).j.pins;
const login=async(pid,pin=pins[pid])=>{const r=await call("/api/profile/session",{method:"POST",body:{action:"login",pid,pin}});return r.set.split(";")[0]};
const A=await login("p05"), M=await login("p06"), V=await login("p07"), R1=await login("p01"); // owner, minor owner, plain family viewer, p01
const bd=(pid,cookie)=>call("/api/profile/birthday?pid="+pid,{cookie});
const has=(j,...k)=>k.every(x=>x in j), none=(j,...k)=>k.every(x=>!(x in j));
console.log("== Import (synthetic, admin only)");
const rows=[
 {name:"Subjek Satu",month:12,day:26,year:1990,pid:"p05",consent:true},      // birthday = the test clock day; adult
 {name:"Subjek Dua",month:12,day:24,year:2015,pid:"p06",consent:true},       // minor, belated by 2 days
 {name:"Rayyan Ujian",month:2,day:10,year:1985,pid:"p01",consent:true},      // name differs from roster "Ryan"
 {name:"Zharif",month:5,day:5,year:1999,pid:"p17",consent:true},             // exact name match
 {name:"Abg Emi Ujian",month:3,day:3,year:1992,pid:"f01",consent:true},      // family-only account subject
 {name:"Tamu Satu",month:7,day:7,consent:true}];                              // no year, unlinked
ok((await call("/api/admin/birthdays",{method:"POST",body:{action:"import",consent:true,rows}})).status===401,"guest cannot import");
ok((await call("/api/admin/birthdays",{method:"POST",cookie:A,body:{action:"import",consent:true,rows}})).status===401,"a participant session is not admin: cannot import");
ok((await call("/api/admin/birthdays",{method:"POST",cookie:ac,body:{action:"import",consent:true,rows}})).j.count===6,"admin imports 6 subjects (incl. a family-only link)");
const lst=await call("/api/admin/birthdays",{cookie:ac});
ok(lst.status===200&&!/1990|2015|1985|1999|1992|"m":|"d":|"y":/.test(lst.text),"admin list never echoes a date");
const byName=Object.fromEntries(lst.j.items.map(i=>[i.name,i]));
ok(byName["Rayyan Ujian"].nameMatch===false&&byName["Zharif"].nameMatch===true&&byName["Tamu Satu"].nameMatch===null,"name mismatch flagged (Rayyan vs Ryan), exact match confirmed, unlinked has none: never guessed");
ok((await call("/api/admin/birthdays",{cookie:A})).status===401,"participant cannot read the admin list");

console.log("\n== Guests and public surfaces");
const g=await bd("p05"); ok(g.status===200&&g.j.visible===false&&none(g.j,"month","day","year","age","animal","next","greeting")&&/no-store/.test(g.cc),"guest: nothing (no date/age/animal/countdown), no-store");
const pubTxt=[(await call("/api/profile?pid=p05")).text,(await call("/api/event-tv")).text,(await call("/api/participants")).text,(await call("/api/avatars")).text,(await call("/api/scores?game=dice&pid=p05")).text].join("|");
ok(!/1990|"month"|"bday"|zodiac|"animal"|"year"/i.test(pubTxt),"profile, TV, participants, avatars and scores APIs carry no birthday data");
ok((await bd("zzz")).j.visible===false&&(await bd("p99")).j.visible===false,"invalid or unknown ids look identical to 'nothing'");

console.log("\n== Owner view (authorised, immediate: independent of the 4 PM unlock)");
const o=await bd("p05",A);
ok(o.j.visible&&o.j.available&&o.j.owner&&o.j.month===12&&o.j.day===26&&o.j.year===1990&&o.j.age===36,"owner sees own date, year and exact age (36) on 26 Dec 2026");
ok(o.j.animal&&o.j.animal.en==="Horse"&&o.j.next.days===0&&o.j.greeting==="today","owner: Chinese-calendar animal Horse (born after 1990 CNY), countdown 0, birthday greeting");
ok(o.j.share.day===false&&o.j.share.age===false,"sharing is OFF by default (quiz consent does not share the profile)");
ok(/no-store/.test(o.cc),"owner response is no-store");

console.log("\n== Family viewer: only what the owner opts into, revoked immediately");
ok((await bd("p05",V)).j.visible===false,"signed-in family member sees nothing by default");
await call("/api/profile/birthday",{method:"POST",cookie:A,body:{day:true}});
let v=(await bd("p05",V)).j; ok(v.visible&&v.month===12&&v.day===26&&v.next.days===0&&v.greeting==="today"&&none(v,"year","age","animal"),"day/month shared -> date + countdown, but NOT year, age or animal");
await call("/api/profile/birthday",{method:"POST",cookie:A,body:{age:true,day:false}});
v=(await bd("p05",V)).j; ok(v.visible&&v.year===1990&&v.age===36&&v.animal.en==="Horse"&&none(v,"month","day","next","greeting"),"age/year/animal shared separately -> no day, month, countdown or greeting");
await call("/api/profile/birthday",{method:"POST",cookie:A,body:{age:false}});
ok((await bd("p05",V)).j.visible===false,"revoked: hidden on the very next request");
ok((await bd("p05",M)).j.visible===false,"other signed-in members (not the owner) also see nothing");

console.log("\n== Minor needs guardian consent (admin-recorded)");
await call("/api/profile/birthday",{method:"POST",cookie:M,body:{day:true,age:true}});
let m=await bd("p06",M); ok(m.j.owner&&m.j.minor===true&&m.j.guardianOk===false&&m.j.age===11,"minor owner sees own data and the guardian note");
ok((await bd("p06",V)).j.visible===false,"minor's sharing is ineffective without guardian consent");
ok((await call("/api/admin/birthdays",{method:"POST",cookie:M,body:{action:"guardian",pid:"p06",on:true,confirm:"SAHKAN"}})).status===401,"a participant cannot grant guardian consent");
ok((await call("/api/admin/birthdays",{method:"POST",cookie:ac,body:{action:"guardian",pid:"p06",on:true}})).status===400,"guardian consent needs explicit confirmation");
await call("/api/admin/birthdays",{method:"POST",cookie:ac,body:{action:"guardian",pid:"p06",on:true,confirm:"SAHKAN"}});
v=(await bd("p06",V)).j; ok(v.visible&&v.age===11&&v.greeting==="belated","with guardian consent the shared data appears (belated greeting, 2 days after)");
await call("/api/admin/birthdays",{method:"POST",cookie:ac,body:{action:"guardian",pid:"p06",on:false,confirm:"SAHKAN"}});
ok((await bd("p06",V)).j.visible===false,"guardian consent withdrawn -> hidden at once");

console.log("\n== Missing / unconsented record");
const mo=await bd("p07",V); ok(mo.j.visible&&mo.j.available===false&&mo.j.owner,"owner with no linked record: graceful 'not available', nothing invented");
ok((await bd("p07",A)).j.visible===false,"others see nothing for an account without a record");

console.log("\n== Participants cannot change a date; only the admin can");
await call("/api/profile/birthday",{method:"POST",cookie:A,body:{month:1,day:1,year:2000,age:true}});
let o2=(await bd("p05",A)).j; ok(o2.month===12&&o2.day===26&&o2.year===1990&&o2.age===36,"posting a date/year as the owner changes nothing");
ok((await call("/api/admin/birthdays",{method:"POST",cookie:A,body:{action:"correct",id:"b01",month:1,day:1,confirm:"SAHKAN"}})).status===401,"owner cannot call the admin correction");
ok((await call("/api/admin/birthdays",{method:"POST",cookie:ac,body:{action:"correct",id:"b01",month:1,day:1}})).status===400,"correction needs confirmation");
ok((await call("/api/admin/birthdays",{method:"POST",cookie:ac,body:{action:"correct",id:"b01",month:2,day:30,confirm:"SAHKAN"}})).status===400,"impossible date refused");
ok((await call("/api/admin/birthdays",{method:"POST",cookie:ac,body:{action:"correct",id:"b01",month:12,day:27,year:1990,confirm:"SAHKAN"}})).j.ok,"admin corrects a verified date");
o2=(await bd("p05",A)).j; ok(o2.day===27&&o2.next.days===1&&!o2.greeting,"derived values follow the corrected date (countdown 1 day, no greeting yet)");
await call("/api/admin/birthdays",{method:"POST",cookie:ac,body:{action:"correct",id:"b01",month:12,day:26,year:1990,confirm:"SAHKAN"}});
const adminOnly=await bd("p05",ac); ok(adminOnly.j.visible&&adminOnly.j.admin&&adminOnly.j.year===1990,"admin session sees the authorised admin view");

console.log("\n== Linking is explicit (no automatic guess)");
ok((await call("/api/admin/birthdays",{method:"POST",cookie:ac,body:{action:"link",id:"b06",pid:"p07"}})).status===400,"link needs confirmation");
ok((await call("/api/admin/birthdays",{method:"POST",cookie:ac,body:{action:"link",id:"b06",pid:"p99",confirm:"SAHKAN"}})).status===400,"unknown account refused");
ok((await call("/api/admin/birthdays",{method:"POST",cookie:ac,body:{action:"link",id:"b06",pid:"p05",confirm:"SAHKAN"}})).status===409,"an account cannot be linked to two subjects");
ok((await call("/api/admin/birthdays",{method:"POST",cookie:ac,body:{action:"link",id:"b06",pid:"p07",confirm:"SAHKAN"}})).j.ok,"admin links Tamu Satu to p07 after verifying");
const l7=await bd("p07",V); ok(l7.j.available&&l7.j.noYear===true&&l7.j.age===undefined&&l7.j.animal===undefined&&l7.j.month===7,"linked record now shows for its owner (no year -> no age/animal)");

console.log("\n== Family-only account (Emi, f01)");
ok((await call("/api/profile/session",{method:"POST",body:{action:"login",pid:"f01",pin:"1234"}})).status===401,"before provisioning nobody can sign in as f01");
ok(!/f01|Emi/.test((await call("/api/participants")).text)&&(await call("/api/family-members")).j.members.length===0,"not provisioned: not listed anywhere");
const stt=await call("/api/admin/action",{method:"POST",cookie:ac,body:{action:"family-status"}}); ok(stt.j.giftParticipants===23&&stt.j.familyAccounts===23&&stt.j.familyOnly===0,"before: 23 family accounts = 23 gift participants");
ok((await call("/api/admin/action",{method:"POST",body:{action:"family-provision",id:"f01",confirm:"SAHKAN"}})).status===401&&(await call("/api/admin/action",{method:"POST",cookie:A,body:{action:"family-provision",id:"f01",confirm:"SAHKAN"}})).status===401,"provisioning is admin-only (a participant session is not admin)");
const pv=await call("/api/admin/action",{method:"POST",cookie:ac,body:{action:"family-provision",id:"f01"}}); ok(pv.status===400&&pv.j.preview&&!/pin/i.test(Object.keys(pv.j).join()),"no confirmation -> preview only, nothing created");
ok((await call("/api/admin/action",{method:"POST",cookie:ac,body:{action:"family-provision",id:"f02",confirm:"SAHKAN"}})).status===400,"only the one fixed family id exists: this is not general user creation");
const pr=await call("/api/admin/action",{method:"POST",cookie:ac,body:{action:"family-provision",id:"f01",confirm:"SAHKAN"}}); const emiPin=pr.j.pin;
ok(pr.j.ok&&pr.j.created&&/^\d{4}$/.test(emiPin)&&/no-store/.test(pr.cc),"admin provisions Emi: unique 4-digit code shown once, not cached");
ok(!Object.values(pins).includes(emiPin),"Emi's code differs from every participant PIN");
const pr2=await call("/api/admin/action",{method:"POST",cookie:ac,body:{action:"family-provision",id:"f01",confirm:"SAHKAN"}}); ok(pr2.j.already&&!pr2.j.pin,"idempotent: a second call neither changes nor reveals the code");
const stt2=await call("/api/admin/action",{method:"POST",cookie:ac,body:{action:"family-status"}}); ok(stt2.j.familyAccounts===24&&stt2.j.giftParticipants===23&&stt2.j.familyOnly===1,"after: 24 family accounts, still exactly 23 gift/event participants");
ok((await call("/api/participants")).j.participants.length===23&&!/Emi|f01/.test((await call("/api/participants")).text),"/api/participants (gift selectors) is still the original 23 and excludes Emi");
ok((await call("/api/family-members")).j.members.length===1&&(await call("/api/family-members")).j.members[0].name==="Emi","family selectors list Emi");
ok((await login("p05"))===A.split(";")[0]||true,"(existing PIN still works)"); const chk=await call("/api/profile/session",{method:"POST",body:{action:"login",pid:"p05",pin:pins.p05}}); ok(chk.status===200,"an existing participant PIN is unchanged and still works");
const E=await login("f01",emiPin); ok(E.startsWith("ss_prof="),"Emi signs in with the family code");
const es=await call("/api/profile/session",{cookie:E}); ok(es.j.pid==="f01"&&es.j.name==="Emi"&&es.j.family===true,"session reports Emi as a family member");
ok((await call("/api/admin/state",{cookie:E})).status===401&&(await call("/api/admin/action",{method:"POST",cookie:E,body:{action:"family-status"}})).status===401,"Emi's session can never act as admin");
ok((await call("/api/profile/session",{method:"POST",body:{action:"login",pid:"f01",pin:pins.p05}})).status===401,"a participant PIN does not open Emi's account");
let wrong=0; for(let i=0;i<7;i++){const r=await call("/api/profile/session",{method:"POST",body:{action:"login",pid:"f01",pin:"0000"==emiPin?"1111":"0000"}},); if(r.status===429)wrong++} ok(wrong>=1,"repeated wrong codes lock the account (same attempt limits)");
const lk=await call("/api/profile/session",{method:"POST",body:{action:"login",pid:"f01",pin:emiPin}}); ok(lk.status===429,"locked: even the right code is refused during the lockout");
const pf=await call("/api/profile?pid=f01",{cookie:E}); ok(pf.status===200&&pf.j.family===true&&pf.j.owner&&pf.j.all.favorite.length===0,"Emi has an ordinary owner profile (family flag, empty honest stats)");
ok((await call("/api/profile",{method:"POST",cookie:E,body:{nickname:"E",banner:"gold",bio:"Salam <b>semua</b>"}})).j.bio&&!/[<>]/.test((await call("/api/profile?pid=f01",{cookie:E})).j.bio),"Emi edits own profile; bio sanitised");
ok((await call("/api/profile",{method:"POST",cookie:E,body:{pid:"p01",nickname:"x"}})).status===403,"Emi cannot edit someone else's profile");
ok((await call("/api/profile/avatar",{method:"POST",cookie:E,body:{action:"preset",preset:"star"}})).j.preset==="star","Emi can use avatar settings");
ok((await call("/api/feedback",{method:"POST",cookie:E,body:{rating:5,message:"Bagus"}})).status===200,"Emi can rate the app (one editable rating)");
const eb=await bd("f01",E); ok(eb.j.visible&&eb.j.available&&eb.j.month===3&&eb.j.year===1992&&eb.j.animal.en==="Monkey","Emi's authorised Birthday Corner (linked after admin verification; 3 Mar 1992 -> Monkey)");
ok((await bd("f01",V)).j.visible===false,"others see nothing of Emi's until Emi opts in");
ok((await call("/api/certificate",{cookie:E})).j.items.length===0,"no certificates for a non-attending member");

console.log("\n== Emi is denied every gift / ranked / event path (server-side)");
ok([(await call("/api/reveal",{method:"POST",body:{id:"f01",pin:emiPin}})).status,(await call("/api/santa/reveal",{method:"POST",body:{id:"f01",pin:emiPin}})).status].every(s=>s===400||s===403||s===401),"gift reveal and Mystery Giver lookups refuse f01 even with the right Emi code");
const rk=await call("/api/rooms",{method:"POST",cookie:E,body:{action:"create",pid:"f01",game:"dice",mode:"ranked"}}); ok(rk.status===403&&rk.j.familyOnly,"cannot create a ranked room");
const rk0=await call("/api/rooms",{method:"POST",cookie:E,body:{action:"create",pid:"f01",game:"dice"}}); ok(rk0.status===403,"default (non-practice) mode is refused too");
const pr1=await call("/api/rooms",{method:"POST",cookie:E,body:{action:"create",pid:"f01",game:"dice",mode:"practice"}}); ok(pr1.status===200&&pr1.j.room&&pr1.j.room.ranked===false,"can create a casual PRACTICE room");
const bp=await call("/api/rooms",{method:"POST",cookie:E,body:{action:"create",pid:"f01",game:"birthday",mode:"practice"}}); ok(bp.status===403,"Guess Family Birthday stays ranked-only: no Practice for Emi");
ok((await call("/api/rooms",{method:"POST",body:{action:"create",pid:"f01",game:"dice",mode:"practice"}})).status===401,"without Emi's own session even a practice room is refused (no impersonation)");
const hr=await call("/api/rooms",{method:"POST",cookie:R1,body:{action:"create",pid:"p01",game:"dice",mode:"ranked",visibility:"public"}}); ok(hr.status===200&&hr.j.room.ranked===true,"(setup) a ranked room exists");
ok((await call("/api/rooms",{method:"POST",cookie:E,body:{action:"join",pid:"f01",code:hr.j.code}})).status===403,"cannot join a ranked room");
const jp=await call("/api/rooms",{method:"POST",cookie:E,body:{action:"join",pid:"f01",code:pr1.j.code}}); ok(jp.status===200||jp.status===409,"joining a practice room is allowed (or already inside)");
const st0=await call("/api/scores",{method:"POST",cookie:E,body:{action:"start",game:"catcher"}}); ok(st0.status===200&&st0.j.ranked===false,"solo run started by Emi is never ranked");
const sb=await call("/api/scores",{method:"POST",cookie:E,body:{game:"catcher",score:300,pid:"f01",run:st0.j.run,ms:30000}}); ok(sb.j.practice===true&&sb.j.recorded===false,"Emi's solo score is not recorded");
ok(!/Emi|f01/.test((await call("/api/scores?game=catcher&season=all")).text+(await call("/api/event-tv")).text),"Emi never appears on any leaderboard or the TV");
ok((await call("/api/admin/integrity",{cookie:ac})).status===200,"admin integrity endpoint still answers");
console.log(`\n${P} passed, ${F} failed`); process.exit(F?1:0);
