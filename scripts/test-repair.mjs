import { planRemoval, hungarian, stateFingerprint } from "../lib/repair.js";
import { randomDerangement, validateAssignment } from "../lib/draw.js";
let p=0,f=0; const ok=(c,m)=>{c?p++:f++;console.log(c?"  PASS":"  FAIL",m)};
const ids23=Array.from({length:23},(_,i)=>"p"+String(i+1).padStart(2,"0"));
const PAPA="p13", IRA="p18";
console.log("== Hungarian solver");
ok(JSON.stringify(hungarian([[4,1,3],[2,0,5],[3,2,2]]))==="[1,0,2]","solves a known 3x3 assignment");
console.log("== Brute-force minimality (small groups)");
function perms(a){ if(a.length<=1) return [a]; const o=[]; a.forEach((x,i)=>perms([...a.slice(0,i),...a.slice(i+1)]).forEach(r=>o.push([x,...r]))); return o; }
let bruteOk=true, trials=0;
for(let t=0;t<300;t++){
  const n=6+Math.floor(Math.random()*2); const ids=Array.from({length:n},(_,i)=>"q"+i);
  const assign=randomDerangement(ids); const rm=[ids[Math.floor(Math.random()*n)]]; if(Math.random()<.5){const o=ids[Math.floor(Math.random()*n)]; if(!rm.includes(o))rm.push(o);}
  const viewed=new Set(ids.filter(()=>Math.random()<.4));
  const r=planRemoval({ids,removeIds:rm,assign,viewed}); if(r.error){ bruteOk=false; console.log("err",r.error); continue; }
  const active=r.active; const cost=(m)=>active.reduce((s,g)=>s+(m[g]===assign[g]?0:(viewed.has(g)?1000:1)),0);
  let best=Infinity; for(const pm of perms(active)){ if(pm.some((x,i)=>x===active[i])) continue; const m={}; active.forEach((g,i)=>m[g]=pm[i]); best=Math.min(best,cost(m)); }
  if(cost(r.newAssign)!==best){ bruteOk=false; console.log("not minimal",cost(r.newAssign),best); } trials++;
}
ok(bruteOk,`plan cost equals the brute-force optimum in ${trials} random small cases (every valid assignment tried)`);
console.log("== 23 participants, Papa and Ira withdraw (5,000 random draws, 8 revealed each)");
let allValid=true, keepOthers=true, maxChanges=0, withExtra=0, revealedChangedUnforced=0, forcedTotal=0, noOneSelf=true;
for(let t=0;t<5000;t++){
  const assign=randomDerangement(ids23); const viewed=new Set(); while(viewed.size<8) viewed.add(ids23[Math.floor(Math.random()*23)]);
  const r=planRemoval({ids:ids23,removeIds:[PAPA,IRA],assign,viewed});
  if(r.error||validateAssignment(r.active,r.newAssign)!==null||r.active.length!==21||new Set(Object.values(r.newAssign)).size!==21||Object.keys(r.newAssign).some(g=>g===PAPA||g===IRA)||Object.values(r.newAssign).some(x=>x===PAPA||x===IRA)) allValid=false;
  for(const g of r.active){ if(r.newAssign[g]===g) noOneSelf=false; }
  const changedSet=new Set(r.changes.map(c=>c.giver));
  for(const g of r.active){ const forced=[PAPA,IRA].includes(assign[g]); if(!forced&&!changedSet.has(g)&&r.newAssign[g]!==assign[g]) keepOthers=false; }
  maxChanges=Math.max(maxChanges,r.changes.length); if(r.extra>0)withExtra++; forcedTotal+=r.forced;
  revealedChangedUnforced+=r.changes.filter(c=>!c.forced&&c.wasRevealed).length;
  if(r.changes.length<r.forced) keepOthers=false;
}
ok(allValid,"every result: 21 active, 21 unique recipients, nobody gives to Papa/Ira, Papa/Ira give to nobody");
ok(noOneSelf,"zero self-assignments in all 5,000 results");
ok(keepOthers,"everyone whose recipient did not withdraw keeps it (except where a self-assignment forced an adjustment)");
console.log(`   max changed in any run: ${maxChanges}; runs needing an extra adjustment: ${withExtra}/5000; avg forced ${(forcedTotal/5000).toFixed(2)}`);
ok(maxChanges<=4,"never more than 4 changed assignments (2 forced + at most 2 adjustments)");
ok(revealedChangedUnforced<=withExtra*0.05+1,"a revealed person is almost never changed unless forced (unrevealed people absorb adjustments first): "+revealedChangedUnforced+" cases");
console.log("== Specific cases");
{ // Papa<->Ira swap: nobody else affected
  const assign={}; const others=ids23.filter(x=>x!==PAPA&&x!==IRA); const rot={}; others.forEach((g,i)=>rot[g]=others[(i+1)%others.length]);
  Object.assign(assign,rot,{[PAPA]:IRA,[IRA]:PAPA});
  const r=planRemoval({ids:ids23,removeIds:[PAPA,IRA],assign}); ok(r.changes.length===0&&r.forced===0,"Papa and Ira only gave to each other: zero changed assignments");
}
{ // forced giver whose only free recipient is themselves -> must adjust one more, prefer unrevealed
  const ids=["a","b","c","d","e"]; const assign={a:"b",b:"x1",c:"d",d:"e",e:"a"}; // placeholder invalid on purpose below
  const ids6=["a","b","c","d","e","f"]; const as={a:"b",b:"c",c:"d",d:"e",e:"f",f:"a"}; // f removed -> e needs new; a loses nothing... recipient 'a' of f is free; e->a ok
  const r=planRemoval({ids:ids6,removeIds:["f"],assign:as}); ok(r.changes.length===1&&r.changes[0].giver==="e"&&r.changes[0].to==="a","one withdrawal in a ring: exactly one changed assignment");
  // construct self conflict: f gives to a, e gives to f; remove f -> e must take a ... fine. Conflict: a gives to f, f gives to a: remove f -> a needs recipient, free recipient is a => self
  const as2={a:"f",f:"a",b:"c",c:"d",d:"e",e:"b"};
  const r2=planRemoval({ids:ids6,removeIds:["f"],assign:as2,viewed:new Set(["b","c"])}); ok(!r2.error&&r2.forced===1&&r2.extra>=1&&validateAssignment(r2.active,r2.newAssign)===null,"self-conflict case resolved with extra adjustment: "+r2.changes.map(c=>c.giver+(c.wasRevealed?"(revealed)":"")).join(","));
  ok(!r2.changes.some(c=>!c.forced&&c.wasRevealed),"...and the adjustment falls on an un-revealed person, not a revealed one");
}
ok(planRemoval({ids:ids23,removeIds:[],assign:null}).error!==undefined,"empty removal list refused");
ok(planRemoval({ids:ids23,removeIds:["zzz"],assign:null}).error!==undefined,"unknown participant refused");
ok(planRemoval({ids:ids23,removeIds:ids23.slice(0,21),assign:null}).error!==undefined,"cannot reduce below 3 participants");
ok(planRemoval({ids:ids23,removeIds:[PAPA,PAPA],assign:null}).error!==undefined,"duplicate ids refused");
ok(planRemoval({ids:ids23,removeIds:[PAPA],assign:{p01:"p01"}}).error!==undefined,"corrupt existing assignment refused (no repair on bad data)");
const nd=planRemoval({ids:ids23,removeIds:[PAPA,IRA],assign:null}); ok(nd.noDraw&&nd.active.length===21&&nd.changes.length===0,"before any draw: removal only, no assignment changes");
const A=randomDerangement(ids23);
const f1=stateFingerprint({assign:A,removed:[],epoch:0,drawnAt:1}),f2=stateFingerprint({assign:A,removed:[],epoch:0,drawnAt:1}),f3=stateFingerprint({assign:{...A,p01:A.p02},removed:[],epoch:0,drawnAt:1}),f4=stateFingerprint({assign:A,removed:[],epoch:1,drawnAt:1});
ok(f1===f2&&f1!==f3&&f1!==f4,"state fingerprint is stable, and changes if the assignment or epoch changes");
console.log(`\n${p} passed, ${f} failed`); process.exit(f?1:0);
