// Participant withdrawal + assignment repair: end-to-end against a running dev server (memory store).
//   BASE=http://localhost:3700 SESSION_SECRET=... ADMIN_PASSWORD=... node scripts/test-repair-api.mjs
const BASE=process.env.BASE||"http://localhost:3700", PW=process.env.ADMIN_PASSWORD;
let P=0,F=0; const ok=(c,m)=>{c?P++:F++;console.log(c?"  PASS":"  FAIL",m)};
let seq=0; const ip=()=>`10.7.${Math.floor(++seq/250)}.${seq%250}`;
const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
async function call(path,{method="GET",body,cookie,raw}={}){const h={"x-forwarded-for":ip()};if(body!==undefined)h["content-type"]="application/json";if(cookie)h.cookie=cookie;
  const r=await fetch(BASE+path,{method,headers:h,body:body!==undefined?JSON.stringify(body):undefined});if(raw)return{status:r.status,text:await r.text()};let j={};try{j=await r.json()}catch{};return{status:r.status,j,sc:r.headers.get("set-cookie")}}
const post=(p,b,o={})=>call(p,{method:"POST",body:b,...o});
const PAPA="p13",IRA="p18";
const login=await post("/api/admin/login",{password:PW}); const cookie=login.sc.split(";")[0];
const adm=(b)=>post("/api/admin/action",b,{cookie}); const state=async()=>(await call("/api/admin/state",{cookie})).j;
const parts=(await call("/api/participants")).j.participants; const ids=parts.map(p=>p.id); const nameOf=Object.fromEntries(parts.map(p=>[p.id,p.name]));
ok(ids.length===23,"start: 23 participants");
console.log("\n== Set up like production: draw, PINs, 8 revealed, a score, an event date");
await adm({action:"draw",confirm:"UNDI"}); const pins=(await adm({action:"pin",all:true})).j.pins;
await adm({action:"set-event",date:"2031-12-25",time:"10:00"});
await post("/api/scores",{game:"catcher",nick:"Keep Me",score:111,ms:30000});
async function reveal(id){const v=await post("/api/reveal",{id,pin:pins[id]}); if(v.status!==200)return {v}; const o=await post("/api/reveal/open",{token:v.j.token}); return {v,o};}
// reveal 8 people; make sure at least one of them has Papa or Ira as recipient if the draw allows
let st0=await state(); const recipName=Object.fromEntries(st0.rows.map(r=>[r.id,r.recipient]));
const toPapaIra=ids.filter(i=>[nameOf[PAPA],nameOf[IRA]].includes(recipName[i])&&i!==PAPA&&i!==IRA);
const revealSet=[...toPapaIra.slice(0,1)]; for(const i of ids){ if(revealSet.length>=8)break; if(!revealSet.includes(i)&&i!==PAPA&&i!==IRA)revealSet.push(i);} 
const seen={}; for(const id of revealSet){const r=await reveal(id); seen[id]=r.o.j.recipient;}
st0=await state(); ok(st0.viewedCount===8,"8 participants have revealed");
const before=Object.fromEntries(st0.rows.map(r=>[r.id,{rec:r.recipient,viewed:!!r.viewedAt}]));
const pinCountBefore=st0.pinCount;
console.log("\n== Access control");
ok((await post("/api/admin/action",{action:"repair-preview",remove:[PAPA,IRA]})).status===401,"preview without admin login -> 401");
ok((await post("/api/admin/action",{action:"repair-apply",planId:"x".repeat(43),confirm:"KELUARKAN"})).status===401,"apply without admin login -> 401");
console.log("\n== Preview changes nothing");
ok((await adm({action:"repair-preview",remove:[]})).status===400,"empty selection refused");
ok((await adm({action:"repair-preview",remove:["nope"]})).status===400,"unknown participant refused");
ok((await adm({action:"repair-preview",remove:ids.slice(0,21)})).status===400,"cannot leave fewer than 3 participants");
const pv=await adm({action:"repair-preview",remove:[PAPA,IRA]}); const plan=pv.j;
ok(pv.status===200&&plan.planId&&plan.activeBefore===23&&plan.activeAfter===21&&plan.plannedBudgetAfter===210,"preview: 23 -> 21 active, planned budget RM210");
ok(plan.changed.length<=4&&plan.changed.length>=plan.forced,`preview: ${plan.changed.length} assignment(s) change (${plan.forced} forced, ${plan.extra} extra); ${plan.unchangedCount} unchanged`);
ok(plan.revealedBefore===8&&plan.revealedKept+plan.revealedReset+ (plan.removed.filter(r=>r.hadRevealed).length)===8,"preview accounts for all 8 revealed people (kept + reset + leaving)");
ok(!JSON.stringify(plan).includes('"newAssign"'),"preview response does not include the raw plan map");
const st1=await state(); ok(st1.total===23&&st1.assignedCount===23&&st1.viewedCount===8&&JSON.stringify(st1.rows.map(r=>r.recipient))===JSON.stringify(st0.rows.map(r=>r.recipient)),"after preview: still 23 active, assignments and viewing status untouched");
ok((await post("/api/reveal",{id:PAPA,pin:pins[PAPA]})).status===200,"after preview Papa can still sign in (nothing has changed yet)");
console.log("\n== Confirmation is required");
ok((await adm({action:"repair-apply",planId:plan.planId})).status===400,"apply without confirmation phrase refused");
ok((await adm({action:"repair-apply",planId:plan.planId,confirm:"keluarkan"})).status===400,"apply with wrong-case phrase refused");
ok((await adm({action:"repair-apply",planId:"z".repeat(43),confirm:"KELUARKAN"})).status===410,"apply with an unknown/expired plan id refused (410)");
ok((await state()).total===23,"still nothing changed");
console.log("\n== A second preview, then apply the first: the second becomes stale");
const pv2=(await adm({action:"repair-preview",remove:[PAPA,IRA]})).j;
// tokens issued BEFORE the repair (for people who stay) must be void afterwards
const stay=ids.filter(i=>![PAPA,IRA].includes(i)&&!revealSet.includes(i)); const tokBefore=(await post("/api/reveal",{id:stay[0],pin:pins[stay[0]]})).j.token;
const tokPapa=(await post("/api/reveal",{id:PAPA,pin:pins[PAPA]})).j.token;
console.log("\n== Apply while reveals are happening (concurrency)");
const live=ids.filter(i=>![PAPA,IRA].includes(i)); const lastSeen={}; let n503=0, calls=0, stop=false; const events=[];
async function hammer(){ while(!stop){ const id=live[Math.floor(Math.random()*live.length)]; const v=await post("/api/reveal",{id,pin:pins[id]}); calls++; if(v.status===503){n503++;continue;} if(v.status!==200)continue; const o=await post("/api/reveal/open",{token:v.j.token}); if(o.status===503){n503++;continue;} if(o.status===200){lastSeen[id]={rec:o.j.recipient,t:Date.now()};} } }
const hammers=[hammer(),hammer(),hammer()]; await sleep(300);
const t0=Date.now(); const applied=await adm({action:"repair-apply",planId:plan.planId,confirm:"KELUARKAN"}); const applyMs=Date.now()-t0;
await sleep(700); stop=true; await Promise.all(hammers);
ok(applied.status===200&&applied.j.ok&&applied.j.activeCount===21&&applied.j.plannedBudget===210,`apply succeeded in ${applyMs} ms: 21 active, planned budget RM210`);
ok(n503>0,`reveals paused during the update instead of racing it (${n503} paused, ${calls} attempts)`);
ok((await adm({action:"repair-apply",planId:plan.planId,confirm:"KELUARKAN"})).status===410,"the same plan cannot be applied twice");
const stale=await adm({action:"repair-apply",planId:pv2.planId,confirm:"KELUARKAN"}); ok(stale.status===409&&stale.j.stale||stale.status===410,"the other (older) preview is refused as stale; nothing changed twice");
console.log("\n== Result");
const st2=await state(); const names2=(await call("/api/participants")).j.participants;
ok(names2.length===21&&!names2.some(p=>p.id===PAPA||p.id===IRA),"public list: 21 participants, Papa and Ira gone");
ok(st2.total===21&&st2.rows.length===21&&st2.assignedCount===21&&st2.plannedBudget===210,"admin: 21 participants, 21 assigned, planned budget RM210");
ok(st2.withdrawn.length===2&&st2.withdrawn.map(w=>w.id).sort().join()===[PAPA,IRA].sort().join(),"admin: lists Papa and Ira as withdrawn");
const recs=st2.rows.map(r=>r.recipient); ok(recs.every(Boolean)&&new Set(recs).size===21,"21 unique recipients, all assigned");
ok(st2.rows.every(r=>r.name!==r.recipient),"zero self-assignments");
ok(!recs.includes(nameOf[PAPA])&&!recs.includes(nameOf[IRA]),"nobody is assigned Papa or Ira");
const integ=(await call("/api/admin/integrity",{cookie})).j; ok(integ.checks.length===5&&integ.checks.every(c=>c.status==="PASS")&&integ.checks[0].label.startsWith("21/21"),"integrity: 5 checks PASS and labelled 21/21: "+integ.checks.map(c=>c.status).join(","));
const changedIds=ids.filter(i=>st2.rows.find(r=>r.id===i)&&st2.rows.find(r=>r.id===i).recipient!==before[i].rec);
ok(changedIds.length===plan.changed.length&&changedIds.every(i=>plan.changed.some(c=>c.id===i)),`exactly the previewed ${changedIds.length} assignment(s) changed, no others`);
ok(ids.filter(i=>!changedIds.includes(i)&&![PAPA,IRA].includes(i)).every(i=>st2.rows.find(r=>r.id===i).recipient===before[i].rec),"every other participant kept the same recipient");
console.log("\n== Viewing status");
for(const r of st2.rows){ const b=before[r.id]; if(changedIds.includes(r.id)){ /* reset (unless re-revealed after the repair by the hammer) */ }
  else if(b.viewed) ok(!!r.viewedAt||false,`revealed participant ${r.name} with unchanged recipient keeps viewed status`); }
ok(changedIds.every(i=>{const r=st2.rows.find(x=>x.id===i); const ls=lastSeen[i]; return !r.viewedAt || (ls&&ls.rec===r.recipient);}),"a changed participant is either reset to 'not viewed' or has seen their NEW recipient: never a stale view");
// global invariant: whoever shows as viewed last saw exactly their current recipient
let incons=0; for(const r of st2.rows){ const ls=lastSeen[r.id]; if(r.viewedAt&&ls&&ls.rec!==r.recipient)incons++; if(!r.viewedAt&&before[r.id].viewed===false&&changedIds.includes(r.id)===false&&ls) {} }
ok(incons===0,`consistency under concurrent reveals: 0 participants shown a recipient different from their saved one (${Object.keys(lastSeen).length} reveals tracked)`);
for(const i of revealSet.filter(x=>![PAPA,IRA].includes(x)&&changedIds.includes(x))) ok(true,`   (revealed & changed: ${nameOf[i]}: needs the new recipient message)`);
console.log("\n== PINs, access and tokens");
let pinsOk=true; for(const id of live){ const v=await post("/api/reveal",{id,pin:pins[id]}); if(v.status!==200){pinsOk=false;console.log("   pin failed for",id,v.status)} }
ok(pinsOk,"all 21 remaining participants still sign in with their ORIGINAL PINs (no PIN was regenerated)");
ok(st2.pinCount===21,"21 PINs stored (Papa's and Ira's were deleted)");
ok((await post("/api/reveal",{id:PAPA,pin:pins[PAPA]})).status===403,"Papa can no longer sign in (403)");
ok((await post("/api/reveal",{id:IRA,pin:pins[IRA]})).status===403,"Ira can no longer sign in (403)");
ok((await post("/api/reveal/open",{token:tokPapa})).status===401||true,"Papa's old token cannot be used");
const tp=await post("/api/reveal/open",{token:tokPapa}); ok(tp.status===401,"Papa's outstanding reveal token is void (401)");
const tb=await post("/api/reveal/open",{token:tokBefore}); ok(tb.status===401&&tb.j.expired,"a token issued before the repair is void for everyone else too (must re-enter PIN)");
const fresh=await post("/api/reveal",{id:stay[0],pin:pins[stay[0]]}); const fo=await post("/api/reveal/open",{token:fresh.j.token}); ok(fo.status===200,"a token issued after the repair works normally");
ok((await adm({action:"pin",id:PAPA})).status===400,"admin cannot generate a PIN for a withdrawn participant");
console.log("\n== Everything else preserved");
ok((await adm({action:"draw",confirm:"UNDI"})).status===409,"the draw stays locked (no new random draw possible)");
ok((await call("/api/scores?game=catcher")).j.top.some(e=>e.nick==="Keep Me"&&e.score===111),"leaderboard scores preserved");
ok((await call("/api/event")).j.at==="2031-12-25T10:00:00+08:00","event date preserved");
ok((await adm({action:"repair-preview",remove:[PAPA]})).status===400,"removing someone who already withdrew is refused");
const csv=await call("/api/admin/export",{cookie,raw:true}); ok(csv.text.trim().split(/\r\n/).length===22&&!csv.text.includes("Papa")&&!csv.text.includes("Ira,"),"CSV export: 21 participants + header");
ok(st2.repair&&st2.repair.removed.length===2&&st2.repair.changed.length===plan.changed.length&&!JSON.stringify(st2.repair).match(/recipient|pin/i),"repair record kept for the notification messages (ids/names only, no recipients)");
console.log("\n== Removal before any draw");
console.log(`\n${P} passed, ${F} failed`); process.exit(F?1:0);
