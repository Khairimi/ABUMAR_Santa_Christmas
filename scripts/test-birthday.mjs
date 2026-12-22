// Guess Family Birthday (V4 P2). SYNTHETIC data only: names like "Subjek 07" and made-up dates. No real birthday ever appears in this repo.
// Run on a fresh server WITHOUT GAME_AUTH_OPTIONAL, with GAME_SCHEDULE_NOW_MS=1798272000000 (release) and, for PRE=1, 1798271999999 (15:59:59.999).
const BASE=process.env.BASE||"http://localhost:4700", PW=process.env.ADMIN_PASSWORD||"testadmin-pass-123", PRE=!!process.env.PRE;
let P=0,F=0; const ok=(c,m)=>{c?P++:F++;console.log(c?"  PASS":"  FAIL",m)};
let ipn=10; const ip=()=>"10.7."+Math.floor(ipn/250)+"."+(ipn++%250+1);
const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
async function call(path,{method="GET",body,cookie,token}={}){const h={origin:BASE,"x-forwarded-for":ip()};if(body!==undefined)h["content-type"]="application/json";if(cookie)h.cookie=cookie;if(token)h.authorization="Bearer "+token;
  const r=await fetch(BASE+path,{method,headers:h,body:body!==undefined?JSON.stringify(body):undefined});const text=await r.text();let j={};try{j=JSON.parse(text)}catch{}return{status:r.status,j,text,set:r.headers.get("set-cookie")||""}}
const ID=(n)=>"p"+String(n).padStart(2,"0");
const adm=await call("/api/admin/login",{method:"POST",body:{password:PW}}); const ac=adm.set.split(";")[0];
const pins=(await call("/api/admin/action",{method:"POST",cookie:ac,body:{action:"pin",all:true}})).j.pins;
const ck={}; const login=async(pid)=>{const r=await call("/api/profile/session",{method:"POST",body:{action:"login",pid,pin:pins[pid]}});return ck[pid]=r.set.split(";")[0]};
const MON=["Januari","Februari","Mac","April","Mei","Jun","Julai","Ogos","September","Oktober","November","Disember"];
const rows=[]; for(let i=1;i<=26;i++) rows.push({name:i<=23?`Subjek ${String(i).padStart(2,"0")}`:`Tamu ${i}`,month:(i%12)+1,day:((i*3)%28)+1,year:1950+i,pid:i<=23?ID(i):undefined,consent:true});
const truth=Object.fromEntries(rows.map(r=>[r.name,r]));

console.log("== Schedule: locked until exactly 16:00 MYT");
await login("p01");
if(PRE){
  const r=await call("/api/rooms",{method:"POST",cookie:ck.p01,body:{action:"create",game:"birthday",pid:"p01"}});
  ok(r.status===403&&r.j.locked,"15:59:59.999 -> creating a Birthday room is refused (locked)");
  const s=(await call("/api/rooms?schedule=1")).j; ok(s.locked&&s.locked.birthday===true,"public schedule reports birthday locked");
  console.log(`\n${P} passed, ${F} failed`); process.exit(F?1:0);
}
const s=(await call("/api/rooms?schedule=1")).j; ok(s.locked&&s.locked.birthday===false,"16:00:00.000 -> birthday unlocked (same instant as Quiz and Emoji)");

console.log("\n== Admin-only, consented dataset import");
ok((await call("/api/admin/birthdays")).status===401,"GET dataset without admin -> 401");
ok((await call("/api/admin/birthdays",{method:"POST",body:{action:"import",rows,consent:true}})).status===401,"import without admin -> 401");
ok((await call("/api/admin/birthdays",{method:"POST",cookie:ck.p01,body:{action:"import",rows,consent:true}})).status===401,"a participant session is not admin -> 401");
ok((await call("/api/admin/birthdays",{method:"POST",cookie:ac,body:{action:"import",rows}})).status===400,"import without the consent confirmation -> 400");
ok((await call("/api/admin/birthdays",{method:"POST",cookie:ac,body:{action:"import",consent:true,rows:[{...rows[0],consent:false}]}})).status===400,"a row without its own consent is refused");
ok((await call("/api/admin/birthdays",{method:"POST",cookie:ac,body:{action:"import",consent:true,rows:[{...rows[0],month:13}]}})).status===400,"invalid month refused");
ok((await call("/api/admin/birthdays",{method:"POST",cookie:ac,body:{action:"import",consent:true,rows:[{...rows[0],month:2,day:30}]}})).status===400,"30 February refused");
const noData=await call("/api/rooms",{method:"POST",cookie:ck.p01,body:{action:"create",game:"birthday",pid:"p01"}});
const nd=await call("/api/rooms/"+noData.j.code,{method:"POST",token:noData.j.token,body:{action:"start"}}); ok(nd.status===409,"with no dataset the match cannot start (clear reason)");
const imp=await call("/api/admin/birthdays",{method:"POST",cookie:ac,body:{action:"import",consent:true,rows}}); ok(imp.status===200&&imp.j.count===26,"admin imports 26 consented synthetic subjects");
const gl=await call("/api/admin/birthdays",{cookie:ac}); ok(gl.status===200&&gl.j.count===26&&!/month|day|"y"|1951|"m"/.test(gl.text.replace(/"hasYear"/g,"")),"admin list shows names only: no stored date is ever returned");

console.log("\n== Official only: guests, practice, public, spoofing");
const g=await call("/api/rooms",{method:"POST",body:{action:"create",game:"birthday",pid:"p01"}}); ok(g.status===401,"a guest cannot create a Birthday room");
const pr=await call("/api/rooms",{method:"POST",body:{action:"create",game:"birthday",pid:"p01",mode:"practice"}}); ok(pr.status===401||pr.status===403,"practice mode is not available for Birthday");
const sp=await call("/api/rooms",{method:"POST",cookie:ck.p01,body:{action:"create",game:"birthday",pid:"p02"}}); ok(sp.status===401,"a signed-in player cannot create a room as someone else");
const host=await call("/api/rooms",{method:"POST",cookie:ck.p01,body:{action:"create",game:"birthday",pid:"p01",visibility:"public"}}); ok(host.status===200&&host.j.room.ranked===true&&host.j.room.visibility==="private","host creates a RANKED room that is forced private even if public is requested");
ok(!JSON.stringify((await call("/api/rooms?game=birthday")).j).includes(host.j.code),"the room is never listed in Open Rooms");
const code=host.j.code; const toks={p01:host.j.token};
ok((await call("/api/rooms",{method:"POST",body:{action:"join",code,pid:"p02"}})).status===401,"a guest cannot join");
const cfg=await call("/api/rooms/"+code,{method:"POST",token:toks.p01,body:{action:"config",cfg:{difficulty:"mixed",rounds:6,answerSec:8,maxPlayers:23,format:"full"}}}); ok(cfg.status===200,"host sets 6 mixed rounds, 8 s");

console.log("\n== 23 players join concurrently");
await Promise.all(Array.from({length:23},(_,i)=>login(ID(i+1))));
const joins=await Promise.all(Array.from({length:22},(_,i)=>call("/api/rooms",{method:"POST",cookie:ck[ID(i+2)],body:{action:"join",code,pid:ID(i+2)}})));
joins.forEach((r,i)=>{if(r.status===200)toks[ID(i+2)]=r.j.token}); ok(Object.keys(toks).length===23,"all 23 participants joined their private ranked room (signed in as themselves)");
const lob=(await call("/api/rooms/"+code,{token:toks.p05})).j.room; ok(lob.bdCount===26&&!/Subjek|month/i.test(JSON.stringify(lob)),"lobby shows only the number of subjects, no names or dates");
const st=await call("/api/rooms/"+code,{method:"POST",token:toks.p01,body:{action:"start"}}); ok(st.status===200&&st.j.room.status==="playing","host starts the match");
await sleep(300);

console.log("\n== Per-player, fair questions");
const tier=(txt)=>/Bulan apakah/.test(txt)?"e":/Tarikh \(hari/.test(txt)?"m":"h";
const nameOf=(txt)=>(txt.match(/(Subjek \d\d|Tamu \d\d)/)||[])[1];
const correctIdx=(subj,t,opts)=>{const r=truth[subj]; const want=t==="e"?MON[r.month-1]:t==="m"?`${r.day} ${MON[r.month-1]}`:String(r.year); return opts.findIndex(o=>o.ms===want)};
const expected={}; ID(1); for(let i=1;i<=23;i++) expected[ID(i)]=0;
const seen={}; for(let i=1;i<=23;i++) seen[ID(i)]=new Set();
let selfAsked=0,dupRound=0,dupPlayer=0,tierMix=0,leak=0,okRounds=0; const PTS={e:100,m:200,h:300};
for(let r=1;r<=6;r++){
  const views=await Promise.all(Object.keys(toks).map(async(p)=>[p,(await call("/api/rooms/"+code,{token:toks[p]})).j.room]));
  const inRound=new Set(), tiers=new Set(); let allQ=true;
  for(const [p,room] of views){ if(!room.q||room.qNo!==r){allQ=false;continue}
    const txt=room.q.text.ms, nm=nameOf(txt), t=tier(txt); tiers.add(t);
    if(truth[nm].pid===p) selfAsked++; if(inRound.has(nm)) dupRound++; inRound.add(nm); if(seen[p].has(nm)) dupPlayer++; seen[p].add(nm);
    if(room.q.opts.length!==4||new Set(room.q.opts.map(o=>o.ms)).size!==4) leak++;
    const ci=correctIdx(nm,t,room.q.opts); if(ci<0) leak++;
    const wantRight=Number(p.slice(1))%2===0; const pick=wantRight?ci:(ci+1)%4; if(wantRight) expected[p]+=PTS[t];
    const a=await call("/api/rooms/"+code,{method:"POST",token:toks[p],body:{action:"answer",q:room.qNo-1,choice:pick}});
    if(a.status!==200||(a.j.room&&a.j.room.phase==="answer"&&(a.j.room.reveal||/"ans"/.test(a.text)))){leak++; if(leak<3)console.log("   debug",a.status,a.text.slice(0,200))}
  }
  if(tiers.size>1) tierMix++; if(allQ) okRounds++;
  await sleep(r<6?5200:6000);
}
ok(okRounds===6,"every player had a question in every one of the 6 rounds");
ok(selfAsked===0,"nobody was ever asked about themselves");
ok(dupRound===0,"no two players share a subject within the same round");
ok(dupPlayer===0,"no player gets the same subject twice");
ok(tierMix===0,"every player gets the same difficulty tier in a round (fair points)");
ok(leak===0,"4 distinct options each, correct option present, and answers never echo the result");
await sleep(1500);
const fin=(await call("/api/rooms/"+code,{token:toks.p01})).j.room; ok(fin.status==="finished","match finishes after the last reveal");
const rk=fin.ranking||[]; const bad=rk.filter(x=>x.score!==expected[x.id]); ok(rk.length===23&&bad.length===0,"scores are exactly 100/200/300 per correct answer; speed gave no bonus"+(bad.length?" (mismatch "+bad.slice(0,2).map(b=>b.id+":"+b.score+"/"+expected[b.id])+")":""));
const byScore={}; rk.forEach(x=>{(byScore[x.score]||=new Set()).add(x.rank)}); ok(Object.values(byScore).every(s=>s.size===1),"equal scores share the same rank");
ok(!/Subjek|Tamu|"opts"/.test(JSON.stringify(fin)),"after the match no question text, name or option remains in the room view");
const m=(await call("/api/scores?game=birthday&season=all")).j; ok(m.ok!==false,"birthday leaderboard endpoint answers");
const clr=await call("/api/admin/birthdays",{method:"POST",cookie:ac,body:{action:"clear",confirm:"PADAM"}}); ok(clr.status===200&&(await call("/api/admin/birthdays",{cookie:ac})).j.count===0,"admin can clear the dataset");
console.log(`\n${P} passed, ${F} failed`); process.exit(F?1:0);
