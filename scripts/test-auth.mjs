// V4: optional sign-in. Ranked needs a verified participant session; practice/guest play writes nothing official.
// Run on a disposable server WITHOUT GAME_AUTH_OPTIONAL. Uses throwaway PINs generated through the test admin account.
const BASE=process.env.BASE||"http://localhost:4600", PW=process.env.ADMIN_PASSWORD||"testadmin-pass-123";
let P=0,F=0; const ok=(c,m)=>{c?P++:F++;console.log(c?"  PASS":"  FAIL",m)};
let ipn=10; const ip=()=>"10.9.9."+(ipn++%250+1);
async function call(path,{method="GET",body,cookie,token}={}){const h={origin:BASE,"x-forwarded-for":ip()};if(body!==undefined)h["content-type"]="application/json";if(cookie)h.cookie=cookie;if(token)h.authorization="Bearer "+token;
  const r=await fetch(BASE+path,{method,headers:h,body:body!==undefined?JSON.stringify(body):undefined});let j={};try{j=await r.json()}catch{}return{status:r.status,j,set:r.headers.get("set-cookie")||""}}
const adm=await call("/api/admin/login",{method:"POST",body:{password:PW}}); const ac=adm.set.split(";")[0];
const pins=(await call("/api/admin/action",{method:"POST",cookie:ac,body:{action:"pin",all:true}})).j.pins;
const login=async(pid)=>{const r=await call("/api/profile/session",{method:"POST",body:{action:"login",pid,pin:pins[pid]}});return r.status===200?r.set.split(";")[0]:null};
const A=await login("p01"), B=await login("p02"); ok(!!A&&!!B,"two participants sign in with their own PIN (throwaway test PINs)");
const board=async(g)=>(await call("/api/scores?game="+g+"&season=all")).j;
console.log("\n== Single-player: guest vs ranked");
const gr=(await call("/api/scores",{method:"POST",body:{action:"start",game:"catcher"}})).j; ok(gr.ranked===false,"guest run starts as practice");
const gs=await call("/api/scores",{method:"POST",body:{game:"catcher",pid:"p05",score:50,ms:31000,run:gr.run}}); ok(gs.status===200&&gs.j.practice===true&&gs.j.recorded===false,"guest score is accepted as practice and NOT recorded");
ok(!(await board("catcher")).top.some(e=>e.pid==="p05"),"nothing was written to the leaderboard for the guest");
const ar=(await call("/api/scores",{method:"POST",cookie:A,body:{action:"start",game:"catcher"}})).j; ok(ar.ranked===true,"signed-in run starts as ranked");
const forged=await call("/api/scores",{method:"POST",cookie:A,body:{game:"catcher",pid:"p02",score:70,ms:31000,run:ar.run}}); ok(forged.status===403,"a signed-in player cannot submit a score under another participant's id (dropdown id is not trusted)");
const as=await call("/api/scores",{method:"POST",cookie:A,body:{game:"catcher",pid:"p01",score:70,ms:31000,run:ar.run}}); ok(as.status===200&&as.j.ok&&!as.j.practice,"signed-in score is recorded");
ok((await board("catcher")).top.some(e=>e.pid==="p01"&&e.score===70),"the ranked score appears on the board");
const bs=await call("/api/scores",{method:"POST",cookie:B,body:{game:"catcher",pid:"p02",score:80,ms:31000,run:ar.run}}); ok(bs.status!==200||bs.j.practice===true,"another player cannot reuse someone else's run id");
const guestOnRanked=await call("/api/scores",{method:"POST",body:{game:"catcher",pid:"p01",score:99,ms:31000,run:(await call("/api/scores",{method:"POST",cookie:A,body:{action:"start",game:"catcher"}})).j.run}}); ok(guestOnRanked.j.practice===true,"a guest cannot finish a ranked run that belongs to a signed-in player");
ok((await board("catcher")).top.find(e=>e.pid==="p01").score===70,"…and the player's record is unchanged");
const fake=await call("/api/scores",{method:"POST",cookie:"ss_prof=eyJwaWQiOiJwMDMiLCJleHAiOjk5OTk5OTk5OTk5OTl9.deadbeef",body:{game:"catcher",pid:"p03",score:90,ms:31000,run:ar.run}}); ok(fake.j.practice===true||fake.status>=400,"a forged session cookie counts as no session");
console.log("\n== Rooms: ranked vs practice");
const gc=await call("/api/rooms",{method:"POST",body:{action:"create",game:"dice",pid:"p03"}}); ok(gc.status===401&&gc.j.needLogin,"a guest cannot create a RANKED room");
const gcAs=await call("/api/rooms",{method:"POST",cookie:A,body:{action:"create",game:"dice",pid:"p03"}}); ok(gcAs.status===401,"signed in as p01 you cannot create a room as p03");
const rr=await call("/api/rooms",{method:"POST",cookie:A,body:{action:"create",game:"dice",pid:"p01"}}); ok(rr.status===200&&rr.j.room.ranked===true,"signed-in host creates a ranked room");
const gj=await call("/api/rooms",{method:"POST",body:{action:"join",code:rr.j.code,pid:"p04"}}); ok(gj.status===401&&gj.j.needLogin,"a guest cannot join a ranked room");
const bj=await call("/api/rooms",{method:"POST",cookie:B,body:{action:"join",code:rr.j.code,pid:"p02"}}); ok(bj.status===200,"a signed-in player joins the ranked room as themselves");
const bj2=await call("/api/rooms",{method:"POST",cookie:B,body:{action:"join",code:rr.j.code,pid:"p05"}}); ok(bj2.status===401,"…but not under someone else's name");
const pr=await call("/api/rooms",{method:"POST",body:{action:"create",game:"dice",pid:"p06",mode:"practice"}}); ok(pr.status===200&&pr.j.room.ranked===false,"a guest can create a PRACTICE room");
const pj=await call("/api/rooms",{method:"POST",body:{action:"join",code:pr.j.code,pid:"p07"}}); ok(pj.status===200,"a guest can join a practice room");
const total0=(await call("/api/scores?game=dice&season=all")).j.total;
async function playOut(code,toks){ // toks: [{id,token}] ; rolls until finished
  let room=(await call("/api/rooms/"+code,{token:toks[0].token})).j.room,n=0;
  while(room.status==="playing"&&n<900){const p=toks.find(x=>x.id===room.turn.playerId); const r=await call("/api/rooms/"+code,{method:"POST",token:p.token,body:{action:"roll",turnNo:room.turn.turnNo}}); room=r.status===200?r.j.room:(await call("/api/rooms/"+code,{token:toks[0].token})).j.room;n++}
  return room}
for(const [code,h,g,ids] of [[pr.j.code,pr.j.token,pj.j.token,["p06","p07"]],[rr.j.code,rr.j.token,bj.j.token,["p01","p02"]]]){
  await call("/api/rooms/"+code,{method:"POST",token:h,body:{action:"config",cfg:{target:20,turnSec:60,format:"first"}}});
  for(const t of [h,g]) await call("/api/rooms/"+code,{method:"POST",token:t,body:{action:"ready"}});
  await call("/api/rooms/"+code,{method:"POST",token:h,body:{action:"start"}}); await new Promise(r=>setTimeout(r,3400));
  const fin=await playOut(code,[{id:ids[0],token:h},{id:ids[1],token:g}]); console.log("   room",code,"ranked",fin.ranked,"status",fin.status);
}
const total1=(await call("/api/scores?game=dice&season=all")).j.total;
ok(total1===total0+1,"only the RANKED match was recorded; the practice match was not ("+total0+" → "+total1+")");
ok(!(await call("/api/scores?game=dice&season=all")).j.top.some(e=>e.pid==="p06"||e.pid==="p07"),"practice players have no official standing");
console.log(`\n${P} passed, ${F} failed`); process.exit(F?1:0);
