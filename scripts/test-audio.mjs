import { MELODY, eventsAt, LOOP_STEPS, STEPS_PER_PASS, EIGHTH, BPM, midiToHz } from "../lib/music.js";
let p=0,f=0; const ok=(c,m)=>{c?p++:f++;console.log(c?"  PASS":"  FAIL",m)};
const NAME={60:"C",62:"D",64:"E",65:"F",67:"G"};
const seq=MELODY.map(n=>NAME[n.note]).join(" ");
ok(seq==="E E E E E E E G C D E F F F F F E E E E E D D E D G","melody is the public-domain Jingle Bells chorus: "+seq);
ok(MELODY.reduce((a,n)=>a+n.dur,0)===STEPS_PER_PASS,"melody fills exactly 8 bars (64 eighth notes)");
ok(MELODY.every((n,i)=>i===0||n.step===MELODY[i-1].step+MELODY[i-1].dur),"no gaps or overlaps between melody notes");
ok(LOOP_STEPS===128&&Math.abs(LOOP_STEPS*EIGHTH-30.48)<0.5,`loop is ${(LOOP_STEPS*EIGHTH).toFixed(1)} s at ${BPM} BPM, then repeats seamlessly`);
let bells=0,bass=0,stabs=0,mel0=0,mel1=0,spark0=0,spark1=0;
for(let s=0;s<LOOP_STEPS;s++){const e=eventsAt(s); if(e.bell)bells++; if(e.bass!=null)bass++; if(e.stab)stabs++; if(e.melody){e.pass?mel1++:mel0++} if(e.sparkle){e.pass?spark1++:spark0++}}
ok(bells===LOOP_STEPS,"sleigh bells on every eighth note of the loop");
ok(bass===32,"oom-pah bass twice per bar (32 in the loop)");
ok(stabs===16&&mel0===26&&mel1===26,"second pass adds chord stabs ("+stabs+") while the melody plays both passes");
ok(spark0===0&&spark1>0,"sparkle bells only added in the second pass ("+spark1+")");
ok(eventsAt(0).bell.accent===1&&eventsAt(1).bell.accent<1,"bell accent on beats, lighter on off-beats");
ok(eventsAt(LOOP_STEPS).pass===0&&eventsAt(-1).pass===1,"step wraps around the loop");
const hz=MELODY.map(n=>midiToHz(n.note)); ok(Math.abs(hz[0]-329.63)<0.1,"E4 = 329.63 Hz");
console.log(`\n${p} passed, ${f} failed`); process.exit(f?1:0);
