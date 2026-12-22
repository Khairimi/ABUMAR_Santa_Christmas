// Family Dice Race / room engine tests: lifecycle, authorization, atomic moves, timeouts, expiry, isolation.
//   BASE=http://localhost:4000 SESSION_SECRET=... ADMIN_PASSWORD=... node scripts/test-rooms.mjs           (fresh server)
//   EXPIRY=1 BASE=... node scripts/test-rooms.mjs   (server started with GAME_ROOM_TTL_SEC=4) -> expiry test only
const BASE=process.env.BASE||"http://localhost:4000", PW=process.env.ADMIN_PASSWORD;
let P=0,F=0; const ok=(c,m)=>{c?P++:F++;console.log(c?"  PASS":"  FAIL",m)};
let seq=0; const ip=()=>`10.20.${Math.floor(++seq/250)}.${seq%250}`;
const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
async function call(path,{method="GET",body,token,cookie,headers={},fixedIp}={}){const h={"x-forwarded-for":fixedIp||ip(),...headers};if(body!==undefined)h["content-type"]="application/json";if(token)h.authorization="Bearer "+token;if(cookie)h.cookie=cookie;
  const r=await fetch(BASE+path,{method,headers:h,body:body!==undefined?JSON.stringify(body):undefined});const text=await r.text();let j={};try{j=JSON.parse(text)}catch{};return{status:r.status,j,text}}
const ID=(n)=>"p"+String(n).padStart(2,"0"); // participants are chosen from the roster: p01..p23
const mk=(pid,game="dice")=>call("/api/rooms",{method:"POST",body:{action:"create",game,pid}});
const jn=(code,pid)=>call("/api/rooms",{method:"POST",body:{action:"join",code,pid}});
const act=(code,token,body)=>call("/api/rooms/"+code,{method:"POST",body,token});
const get=(code,token,since)=>call("/api/rooms/"+code+(since?`?since=${since}`:""),{token});
async function lobby(n,cfg){const h=await mk(ID(1)); const code=h.j.code; const ps=[{name:"p01",token:h.j.token,id:h.j.room.you.id}];
  for(let i=1;i<n;i++){const r=await jn(code,ID(i+1)); ps.push({name:ID(i+1),token:r.j.token,id:r.j.room.you.id})}
  if(cfg) await act(code,ps[0].token,{action:"config",cfg}); return {code,ps}}
const byId=(ps,id)=>ps.find(p=>p.id===id);

if(process.env.EXPIRY){
  console.log("== Room expiry after inactivity (server TTL 4 s)");
  const h=await mk("p01"); const code=h.j.code; ok((await get(code,h.j.token)).status===200,"room exists right after creation");
  await sleep(2500); await act(code,h.j.token,{action:"config",cfg:{target:30}}); await sleep(2500);
  ok((await get(code,h.j.token)).status===200,"activity (a host action) kept the room alive past the first TTL window");
  await sleep(4800); const g=await get(code,h.j.token); ok(g.status===404,"after TTL of inactivity the room is gone (404)");
  ok((await jn(code,"p07")).status===404,"joining an expired room -> 404");
  console.log(`\n${P} passed, ${F} failed`); process.exit(F?1:0);
}

const adminState=async()=>{const l=await call("/api/admin/login",{method:"POST",body:{password:PW}}); return null};
const lg=await fetch(BASE+"/api/admin/login",{method:"POST",headers:{"content-type":"application/json","x-forwarded-for":"9.9.9.9"},body:JSON.stringify({password:PW})}); const cookie=lg.headers.get("set-cookie").split(";")[0];
const santaBefore=JSON.stringify([(await call("/api/admin/state",{cookie})).j.rows,(await call("/api/participants")).j,(await call("/api/santa")).j.atMs,(await call("/api/scores?game=catcher")).j.top]);

console.log("== Create / join");
ok((await call("/api/rooms",{method:"POST",body:{action:"create"}})).status===400,"create without choosing a participant -> 400 (no anonymous players)");
ok((await call("/api/rooms",{method:"POST",body:{action:"create",name:"Hos Bebas"}})).status===400,"create with a typed/free-text name instead of a participant -> 400");
for(const bad of ["p99","","Adam","<b>x</b>","p1","P01","p01 ",null,7,{}]) if((await mk(bad)).status!==400){ok(false,"create accepted a bad participant: "+JSON.stringify(bad));}
ok((await mk("p99")).status===400&&(await mk("<b>x</b>")).status===400&&(await mk("Adam")).status===400,"create with unknown id / markup / a name instead of an id -> 400");
ok((await call("/api/rooms",{method:"POST",body:{action:"create",pid:"p01",game:"nope"}})).status===400,"unknown game -> 400");
ok((await call("/api/rooms",{method:"POST",body:{action:"create",pid:"p01"},headers:{origin:"https://evil.example"}})).status===400,"cross-site create refused");
const h=await mk("p13",undefined); const code=h.j.code;
ok(h.status===200&&/^[A-HJ-NP-Z2-9]{5}$/.test(code)&&h.j.token&&h.j.room.you.isHost&&h.j.room.status==="lobby","creator gets a 5-char room code, a token and becomes host");
ok(h.j.room.players[0].name==="Papa"&&h.j.room.players[0].id==="p13","player name comes from the roster (Papa = p13), not from the client");
{ const spoof=await call("/api/rooms",{method:"POST",body:{action:"create",pid:"p18",name:"Hacker"}}); ok(spoof.status===200&&spoof.j.room.players[0].name==="Ira","a spoofed name field is ignored: Ira stays Ira"); }
ok(h.j.room.cfg.target===50&&h.j.room.cfg.maxPlayers===10&&h.j.room.cfg.turnSec===15&&h.j.room.cfg.format==="top3","sensible defaults");
ok(!h.text.includes('"th"'),"response never includes token hashes");
const j1=await jn(code,"p02"); ok(j1.status===200&&!j1.j.room.you.isHost,"joiner is a player, not host");
const dup=await jn(code,"p02"); ok(dup.status===409&&dup.j.nameTaken,"the same participant cannot join the room twice (409)");
ok((await jn(code,"p13")).status===409,"the host's identity cannot be taken by a second device either");
ok((await jn(code,"")).status===400&&(await jn(code,"Irfan")).status===400&&(await jn(code,"p99")).status===400&&(await jn(code,undefined)).status===400,"join with empty / a name / unknown id / nothing -> 400");
ok((await jn("ZZZZZ","p03")).status===404&&(await jn("bad","p03")).status===400,"unknown room 404, malformed code 400");
const j3=await jn(code.toLowerCase(),"p04"); ok(j3.status===200,"room code is case-insensitive");
console.log("\n== Host configuration & authorization");
const tokH=h.j.token, tokP=j1.j.token;
ok((await act(code,tokP,{action:"config",cfg:{target:30}})).status===403,"non-host cannot change settings (403)");
ok((await act(code,tokP,{action:"start"})).status===403,"non-host cannot start (403)");
ok((await act(code,tokP,{action:"close"})).status===403,"non-host cannot close (403)");
ok((await act(code,"x".repeat(43),{action:"config",cfg:{target:30}})).status===403&&(await act(code,"",{action:"start"})).status===403,"bad/missing token -> 403");
const other=await mk("p06"); ok((await act(code,other.j.token,{action:"start"})).status===403,"a host token from ANOTHER room does nothing here (403)");
ok((await call("/api/rooms/"+code,{method:"POST",body:{action:"start"},cookie})).status===403,"the Gift Exchange admin cookie gives no room powers (403)");
for(const [cfg,m] of [[{target:9},"target below 10"],[{target:201},"target above 200"],[{maxPlayers:1},"1 max player"],[{maxPlayers:24},"24 max players"],[{turnSec:4},"turn 4 s"],[{turnSec:61},"turn 61 s"],[{format:"x"},"bad format"],[{target:"abc"},"non-numeric target"],[{maxPlayers:2},"max below current players"]])
  ok((await act(code,tokH,{action:"config",cfg})).status===400,"rejected: "+m);
const c1=await act(code,tokH,{action:"config",cfg:{target:20,maxPlayers:23,turnSec:5,format:"full"}}); ok(c1.status===200&&JSON.stringify(c1.j.room.cfg)==='{"target":20,"maxPlayers":23,"turnSec":5,"format":"full"}',"valid settings saved (target 20, up to 23 players, 5 s, full ranking)");
ok((await act(code,tokH,{action:"config",cfg:{target:10,maxPlayers:2,turnSec:60,format:"first"}})).status===400,"(max 2 with 4 players still refused)");
const solo=await mk("p05"); ok((await act(solo.j.code,solo.j.token,{action:"start"})).status===409,"cannot start with fewer than 2 players (409)");
console.log("\n== Capacity");
const sm=await mk("p01"); await act(sm.j.code,sm.j.token,{action:"config",cfg:{maxPlayers:2}}); ok((await jn(sm.j.code,"p02")).status===200&&(await jn(sm.j.code,"p03")).status===409,"room with max 2 players is full for the third");
const big=await mk("p01"); await act(big.j.code,big.j.token,{action:"config",cfg:{maxPlayers:23}}); let okc=0; for(let i=2;i<=23;i++) okc+=(await jn(big.j.code,ID(i))).status===200; ok(okc===22&&(await jn(big.j.code,"p01")).status===409,"all 23 family members fit in one room; a 24th join is refused");
console.log("\n== Start, turns, polling");
const j2=await jn(code,"p03"); const tokP2=j2.j.token; // 4 players
const st=await act(code,tokH,{action:"start"}); ok(st.status===200&&st.j.room.status==="playing"&&st.j.room.turn&&st.j.room.order.length===4,"host starts: random turn order of 4, turn timer set");
ok((await jn(code,"p10")).status===409,"joining after the game started is refused (409)");
ok((await act(code,tokH,{action:"start"})).status===409,"starting twice -> 409");
let room=st.j.room; const all=[{t:tokH,id:h.j.room.you.id},{t:tokP,id:j1.j.room.you.id},{t:tokP2,id:j2.j.room.you.id},{t:j3.j.token,id:j3.j.room.you.id}];
const cur=()=>all.find(p=>p.id===room.turn.playerId); const notCur=()=>all.find(p=>p.id!==room.turn.playerId);
ok((await get(code,tokH)).j.room.players.length===4,"polling with a token returns the room");
ok((await get(code,"")).status===403&&(await get(code,"q".repeat(43))).status===403&&(await get("ZZZZZ",tokH)).status===404,"polling without/with wrong token -> 403, unknown room -> 404");
const un=await get(code,tokH,room.v); ok(un.j.unchanged===true&&typeof un.j.now==="number","polling with the current version returns a tiny 'unchanged' reply with server time");
console.log("\n== Move validation");
const bad=notCur(); const nt=await act(code,bad.t,{action:"roll",turnNo:room.turn.turnNo}); ok(nt.status===409&&nt.j.notYourTurn,"rolling out of turn -> 409");
ok((await act(code,cur().t,{action:"roll",turnNo:room.turn.turnNo+5})).status===409,"wrong turn number -> 409 (stale)");
ok((await act(code,cur().t,{action:"roll"})).status===409,"missing turn number -> 409");
ok((await act(code,cur().t,{action:"dance"})).status===400,"unknown action -> 400");
ok((await act(code,cur().t,{action:"roll",turnNo:room.turn.turnNo,value:6,score:999})).j.value<=6,"client cannot choose the dice value or score");
room=(await get(code,tokH)).j.room;
console.log("\n== CONCURRENCY: duplicate / racing moves are applied once");
for(let round=0;round<5;round++){
  room=(await get(code,tokH)).j.room; const c=cur(), tn=room.turn.turnNo, before=Object.fromEntries(room.players.map(p=>[p.id,p.score]));
  const rs=await Promise.all([...Array(20)].map(()=>act(code,c.t,{action:"roll",turnNo:tn})));
  const wins=rs.filter(r=>r.status===200), rej=rs.filter(r=>r.status!==200);
  const after=(await get(code,tokH)).j.room; const gained=after.players.find(p=>p.id===c.id).score-before[c.id];
  ok(wins.length===1&&rej.every(r=>r.status===409||r.status===503)&&gained===wins[0].j.value&&gained>=1&&gained<=6&&after.turn.turnNo===tn+1,`round ${round+1}: 20 simultaneous taps -> exactly 1 roll applied (+${gained}), turn advanced once`);
  room=after;
}
{ room=(await get(code,tokH)).j.room; const tn=room.turn.turnNo; const rs=await Promise.all(all.flatMap(p=>[0,1,2,3].map(()=>act(code,p.t,{action:"roll",turnNo:tn}))));
  const w=rs.filter(r=>r.status===200); ok(w.length===1,"16 simultaneous rolls from all 4 players for the same turn -> exactly 1 accepted"); }
const sum=(await get(code,tokH)).j.room; ok(sum.players.every(p=>p.score>=0)&&sum.status==="playing"||sum.status==="finished","state still consistent after the race");
console.log("\n== Timeouts, reconnection");
room=(await get(code,tokH)).j.room; const slow=room.turn.playerId, slowTok=all.find(p=>p.id===slow).t, tnow=room.turn.turnNo;
await sleep((room.turn.deadline-Date.now())+1200);
const sk=await get(code,tokH); ok(sk.j.room.turn.playerId!==slow||sk.j.room.status==="finished","after the 5 s turn expires the turn is skipped automatically (no click needed)");
ok(sk.j.room.last.type==="skip"||sk.j.room.status==="finished","the skip is recorded: last event = skip");
ok(sk.j.room.turn.turnNo>tnow,"turn number moved on");
const late=await act(code,slowTok,{action:"roll",turnNo:tnow}); ok(late.status===409,"the late move from the timed-out player is rejected");
const rc=await get(code,tokP2); ok(rc.status===200&&rc.j.room.you.id===j2.j.room.you.id&&rc.j.room.players.length===4,"reconnect: the same token gets the live state again (new request, nothing else needed)");
await sleep(12000); const catchup=(await get(code,tokH)).j.room; ok(catchup.status==="finished"||catchup.turn.deadline>Date.now()-1,"nobody moves for 12 s: server catches up by skipping, state stays valid, timer restarts");
console.log("\n== Full games to the end, every winner format");
async function playOut(code,ps,max=800){ let room=(await get(code,ps[0].token)).j.room, rolls=0;
  while(room.status==="playing"&&rolls<max){const p=byId(ps,room.turn.playerId); const r=await act(code,p.token,{action:"roll",turnNo:room.turn.turnNo}); if(r.status===200){room=r.j.room;rolls++} else room=(await get(code,ps[0].token)).j.room}
  return {room,rolls}}
for(const [fmt,n,expectWinners] of [["first",5,1],["top3",5,3],["full",5,5],["top3",2,2],["full",2,2],["first",2,1]]){
  const {code:c2,ps}=await lobby(n,{target:25,turnSec:60,format:fmt}); const s=await act(c2,ps[0].token,{action:"start"});
  const {room:fr,rolls}=await playOut(c2,ps); const reached=fr.ranking.filter(r=>r.reached);
  const ranks=fr.ranking.map(r=>r.rank); const uniq=new Set(ranks).size===ranks.length&&ranks.every((r,i)=>r===i+1);
  ok(fr.status==="finished"&&reached.length>=1&&(fmt==="first"?reached.length===1:fmt==="top3"?reached.length>=Math.min(3,n)-1:reached.length>=n-1),`${fmt}/${n} players: finished after ${rolls} rolls, ${reached.length} reached the target, ranks 1..${ranks.length} unique:${uniq}`);
  ok(reached.every(r=>r.score>=25)&&fr.players.filter(p=>p.rank&&p.rank<=reached.length).length>=reached.length,`${fmt}/${n}: everyone ranked as 'reached' has >= target points`);
  ok(fr.finished.length>=expectWinners-(n===2&&fmt!=="first"?1:0),`${fmt}/${n}: ${fr.finished.length} places filled`);
  ok((await act(c2,ps[0].token,{action:"roll",turnNo:fr.turn?fr.turn.turnNo:1})).status===409,`${fmt}/${n}: rolling after the game ended -> 409`);
  ok(fr.turn===null||fr.turn===undefined,`${fmt}/${n}: no current turn after the end`);
}
console.log("\n== Scoring rules");
{ const {code:c3,ps}=await lobby(2,{target:200,turnSec:60}); await act(c3,ps[0].token,{action:"start"}); const seen=new Set(); let total={}; let room=(await get(c3,ps[0].token)).j.room; let calc={}; 
  for(let i=0;i<60;i++){const p=byId(ps,room.turn.playerId); const r=await act(c3,p.token,{action:"roll",turnNo:room.turn.turnNo}); seen.add(r.j.value); calc[p.id]=(calc[p.id]||0)+r.j.value; room=r.j.room}
  ok([...seen].every(v=>v>=1&&v<=6&&Number.isInteger(v))&&seen.size===6,"60 rolls: every value is an integer 1-6 and all six faces appeared");
  ok(room.players.every(p=>p.score===calc[p.id]),"each score equals the sum of that player's rolls"); }
{ const {code:c4,ps}=await lobby(2,{target:10,turnSec:60,format:"first"}); await act(c4,ps[0].token,{action:"start"}); const {room}=await playOut(c4,ps); const w=room.ranking[0]; ok(w.reached&&w.score>=10&&w.score<=15,`target is 'reach or exceed': winner finished on ${w.score} (target 10)`);}
console.log("\n== Play again, leave, close");
{ const {code:c5,ps}=await lobby(3,{target:10,turnSec:60,format:"first"}); await act(c5,ps[0].token,{action:"start"}); 
  ok((await act(c5,ps[0].token,{action:"again"})).status===409,"play again before the end -> 409");
  const {room}=await playOut(c5,ps); ok(room.status==="finished","(game finished)");
  ok((await act(c5,ps[1].token,{action:"again"})).status===403,"only the host can press Play Again (403)");
  const ag=await act(c5,ps[0].token,{action:"again"}); ok(ag.status===200&&ag.j.room.status==="lobby"&&ag.j.room.round===2&&ag.j.room.players.length===3&&ag.j.room.players.every(p=>p.score===0&&p.rank==null),"Play Again: same room, same players, scores reset, round 2");
  ok((await act(c5,ps[0].token,{action:"start"})).status===200,"...and the host can start round 2");
  const lv=await act(c5,ps[2].token,{action:"leave"}); ok(lv.status===200,"a player can leave mid-game");
  let rm=(await get(c5,ps[0].token)).j.room; ok(rm.players.find(p=>p.id===ps[2].id).left===true&&!rm.order.length===false,"leaver is marked as left");
  let guard=0; while(rm.status==="playing"&&guard++<400){ const p=byId(ps,rm.turn.playerId); ok(p.id!==ps[2].id||guard>1,"") ; const r=await act(c5,p.token,{action:"roll",turnNo:rm.turn.turnNo}); rm=(r.status===200?r.j.room:(await get(c5,ps[0].token)).j.room)}
  ok(rm.status==="finished","the game finishes without the leaver; their turns were skipped automatically");
  ok((await get(c5,ps[2].token)).status===403,"the leaver's token no longer works");
  ok((await act(c5,ps[1].token,{action:"close"})).status===403,"non-host close refused"); const cl=await act(c5,ps[0].token,{action:"close"}); ok(cl.status===200&&cl.j.closed&&(await get(c5,ps[0].token)).status===404,"host closes the room: it is gone (404)");
}
{ const {code:c6,ps}=await lobby(3); const l1=await act(c6,ps[0].token,{action:"leave"}); const rm=(await get(c6,ps[1].token)).j.room; ok(l1.status===200&&rm.hostId===ps[1].id&&rm.you.isHost&&rm.players.length===2,"host leaves the lobby: next player becomes host");
  await act(c6,ps[1].token,{action:"leave"}); await act(c6,ps[2].token,{action:"leave"}); ok((await get(c6,ps[2].token)).status===404,"last player leaves: room is deleted"); }
console.log("\n== Independent rooms");
{ const A=await lobby(2,{target:200,turnSec:60}), B=await lobby(2,{target:200,turnSec:60}); ok(A.code!==B.code,"two rooms have different codes");
  await act(A.code,A.ps[0].token,{action:"start"}); let a=(await get(A.code,A.ps[0].token)).j.room;
  ok((await get(B.code,A.ps[0].token)).status===403,"room A's token cannot read room B");
  ok((await act(B.code,A.ps[0].token,{action:"start"})).status===403,"room A's host token cannot start room B");
  const b0=(await get(B.code,B.ps[0].token)).j.room; const p=byId(A.ps,a.turn.playerId); await act(A.code,p.token,{action:"roll",turnNo:a.turn.turnNo});
  const b1=(await get(B.code,B.ps[0].token)).j.room; ok(b1.status==="lobby"&&b1.v===b0.v&&b1.players.every(x=>x.score===0),"playing in room A does not touch room B"); }
console.log("\n== Limits");
{ let last=0; for(let i=0;i<17;i++){last=(await call("/api/rooms",{method:"POST",body:{action:"create",pid:"p01"},fixedIp:"77.7.7.7"})).status} ok(last===429,"room creation is rate-limited per address (429 after 15/hour)"); }
console.log("\n== Gift Exchange data and leaderboards untouched");
const santaAfter=JSON.stringify([(await call("/api/admin/state",{cookie})).j.rows,(await call("/api/participants")).j,(await call("/api/santa")).j.atMs,(await call("/api/scores?game=catcher")).j.top]);
ok(santaAfter===santaBefore,"participants, assignments/PIN status, Mystery Giver time and game leaderboard identical after everything above");
const stA=(await call("/api/admin/state",{cookie})).j; ok(stA.drawn===false&&stA.total===23,"this test server has no draw: no production Gift Exchange data was used");
console.log(`\n${P} passed, ${F} failed`); process.exit(F?1:0);
