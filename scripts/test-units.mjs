import * as C from "../lib/countdown.js";
import { checkDraw } from "../lib/integrity.js";
import * as CT from "../lib/catcher.js";
import * as M from "../lib/memory.js";
import { validateSubmission, CATCHER_MAX } from "../lib/scores.js";
import { randomDerangement, validateAssignment } from "../lib/draw.js";
let p=0,f=0; const ok=(c,m)=>{c?p++:f++;console.log(c?"  PASS":"  FAIL",m)};
console.log("== countdown");
const iso=C.klToIso("2026-12-25","10:00"); ok(iso==="2026-12-25T10:00:00+08:00"&&Date.parse(iso)===Date.UTC(2026,11,25,2,0,0),"KL time is UTC+8");
ok(C.klToIso("2026-02-30","10:00")===null||C.klToIso("2026-02-30","10:00")===false||!C.klToIso("2026-02-30","10:00"),"impossible date rejected");
const t=Date.parse(iso); const a=C.parts(t, t-(2*86400+3*3600+4*60+5)*1000);
ok(a.days===2&&a.hours===3&&a.minutes===4&&a.seconds===5,"2d 3h 4m 5s computed exactly: "+JSON.stringify(a));
const z=C.parts(t,t+5000); ok(z.days===0&&z.hours===0&&z.minutes===0&&z.seconds===0,"past date clamps to zero");
console.log("== integrity");
const ids=Array.from({length:23},(_,i)=>"p"+i); const good={}; ids.forEach((id,i)=>good[id]=ids[(i+1)%23]);
const st=(r)=>r.map?r.map(c=>c.status).join():JSON.stringify(r);
ok(checkDraw(ids,good,1).every(c=>c.status==="PASS"),"good draw: all PASS");
const self={...good,p0:"p0"}; ok(checkDraw(ids,self,1).some(c=>c.status==="FAIL"),"self-assignment -> FAIL");
const dup={...good,p0:"p5"}; ok(checkDraw(ids,dup,1).filter(c=>c.status==="FAIL").length>=1,"duplicate recipient -> FAIL");
const part={...good}; delete part.p3; ok(checkDraw(ids,part,1).some(c=>c.status==="FAIL"),"missing assignment -> FAIL");
ok(checkDraw(ids,null,null).every(c=>c.status==="NOT RUN"),"no draw -> NOT RUN");
console.log("== draw");
let bad=0; for(let i=0;i<5000;i++){const d=randomDerangement(ids); if(validateAssignment(ids,d)!==null)bad++;} ok(bad===0,"5000 derangements valid");
console.log("== catcher");
function run(seed,policy,dtMs=16){const s=CT.createState(CT.mulberry32(seed));let t=0;while(!s.over&&t<40){const target=policy(s);CT.step(s,dtMs/1000,{dir:0,targetX:target});t+=dtMs/1000}return {s,t}}
const chase=(s)=>{const g=s.gifts.filter(x=>x.y<CT.SANTA_Y).sort((a,b)=>b.y-a.y)[0];return g?g.x:CT.W/2};
const best=run(1,chase); ok(best.s.over&&best.t>=29.9&&best.t<=31,"game ends at 30 s (t="+best.t.toFixed(2)+")"); ok(best.s.score>0&&best.s.score<=CATCHER_MAX,"perfect-chase bot score "+best.s.score+" <= cap "+CATCHER_MAX);
const idle=run(2,()=>5); ok(idle.s.over&&idle.t>=29.9,"idle player: misses do not end game early"); ok(idle.s.score<best.s.score,"idle scores lower than chasing");
ok(CT.difficulty(29).speed>CT.difficulty(0).speed&&CT.difficulty(29).interval<CT.difficulty(0).interval,"difficulty ramps up");
let mx=0; for(let sd=1;sd<=8;sd++) mx=Math.max(mx,run(sd,chase).s.score); ok(mx<=CATCHER_MAX,"max over 8 seeds "+mx+" within cap");
console.log("== memory");
for(const [mode,n] of [["mudah",4],["biasa",8]]){const g=M.newGame(mode,Math.random); ok(g.cards.length===n*2,mode+": "+n+" pairs");
 const by={}; g.cards.forEach((c,i)=>(by[c.type]??=[]).push(i)); ok(Object.values(by).every(v=>v.length===2),mode+": every card has exactly one pair");}
const sig=(g)=>g.cards.map(c=>c.type).join(); const set=new Set(Array.from({length:20},()=>sig(M.newGame("biasa",Math.random)))); ok(set.size>15,"shuffled differently each game ("+set.size+"/20 unique)");
{let g=M.newGame("mudah",Math.random); const by={}; g.cards.forEach((c,i)=>(by[c.type]??=[]).push(i)); let now=1000;
 const pairs=Object.values(by); const wrong=[pairs[0][0],pairs[1][0]];
 g=M.flip(g,wrong[0],now); g=M.flip(g,wrong[1],now+500); ok(g.locked&&g.moves===1,"mismatch locks the board and counts a move");
 g=M.flip(g,pairs[2][0],now+600); ok(g.open.length===2,"taps while locked are ignored"); g=M.resolveMismatch(g); ok(!g.locked&&g.cards.every(c=>!c.up),"mismatch flips back");
 for(const v of pairs){now+=1000;g=M.flip(g,v[0],now);g=M.flip(g,v[1],now+300);}
 ok(g.cards.every(c=>c.done)&&g.matched===4&&!!g.endMs,"perfect play matches all 4 pairs and ends"); const sc=M.score(g); ok(sc>=10&&sc<=400,"score in range: "+sc+" (moves "+g.moves+", "+M.seconds(g)+"s)");}
console.log("== score validation");
ok(validateSubmission({game:"catcher",nick:"Adam",score:100,ms:30000}).game==="catcher","valid accepted");
ok(!!validateSubmission({game:"catcher",nick:"Adam",score:5000,ms:30000}).error,"over-cap rejected");
ok(!!validateSubmission({game:"memory",nick:"Adam",score:100,ms:20000}).error,"memory without mode rejected");
console.log(`\n${p} passed, ${f} failed`); process.exit(f?1:0);
