// Writes ../example.js: the example day of Morrow (kogskalender, src/js/preview-*.js) as this app keeps it, so that the phone and
// the computer show the same kitchen. Everything in it is made up.   node nutrition/tests/make-example.js <folder of KogsKalender>
'use strict';
const fs=require('fs'),path=require('path'),vm=require('vm');
const src=path.join(process.argv[2],'src/js'),read=f=>fs.readFileSync(path.join(src,f),'utf8');
let kept=null;
const box=vm.createContext({console,structuredClone,window:{},localStorage:{getItem:()=>null,setItem:(k,v)=>{kept=JSON.parse(v)}},matchMedia:()=>({matches:true}),document:{addEventListener(){}},Date:class extends Date{constructor(...a){a.length?super(...a):super('2026-12-25T14:35:00')}static now(){return+new Date('2026-12-25T14:35:00')}}});
for(const f of ['life-core.js','life-meal-core.js','ws-food-core.js','preview-data.js','preview-food.js'])vm.runInContext(read(f),box,{filename:f});
const today=/lfToday *= *.*$/m.exec(read('life-store.js'));vm.runInContext('var lfToday=()=>"2026-12-25";',box);
const units=/const LMV_UNITS[\s\S]*?;\n/.exec(read('life-meals-shop.js'));vm.runInContext(units[0],box);
vm.runInContext(`var docs=new Map();pvFood(docs,pvMs("2026-12-25","09:00"));var out=JSON.stringify({weeks:[...docs].filter(([k])=>k.startsWith("_mw_")),recipes:PV_RECIPES.map(r=>[r[0],r[1],r[4]]),water:PV_WATER.map(([t,ml])=>[pvMs("2026-12-25",t),ml])})`,box);
const x=JSON.parse(box.out),state=kept,at=+new Date('2026-12-25T09:00:00');
const name=Object.fromEntries(x.recipes.map(([id,n])=>['kn-pv-'+id,n])),plan={};
const T={breakfast:'08:00',lunch:'12:30',snack:'16:00',dinner:'19:00'},seen=new Map();
for(const [,w] of x.weeks)for(const [slot,s] of Object.entries(w.slots)){
  const [d,meal]=slot.split('.'),b=x.weeks.map(([,w])=>w.batches[s.batch]).find(Boolean),id='slot~'+slot;
  plan[id]={id,d,meal,slot,kind:s.kind==='none'?'none':s.kind,name:b?name[b.recipe]:s.note||'',recipeId:b?b.recipe.slice(3):null,portions:s.n||(b?1:null),batch:s.batch||null,cook:b?b.d:null,t:s.t||T[meal],...(b?.done&&{done:true}),...(s.ok&&{ok:true}),at,up:at};
}
for(const r of Object.values(plan)){const day=plan['day~'+r.d]||={id:'day~'+r.d,d:r.d,kind:'day',cover:[],cal:[],at,up:at};void day}
for(const day of Object.values(plan).filter(r=>r.kind==='day'))day.cover=['breakfast','lunch','dinner'].map(m=>{const s=plan[`slot~${day.d}.${m}`];return!s?'open':s.ok?'eaten':s.kind==='none'?'skip':['out','takeaway'].includes(s.kind)?'out':'planned'});
for(const d of ['2026-12-30','2026-12-31','2027-01-01','2027-01-02'])if(plan['day~'+d])plan['day~'+d].cal=[{t:'',name:'Lake Blue holiday'}];
const water=Object.fromEntries(x.water.map(([at,ml],i)=>['pv-w-'+i,{id:'pv-w-'+i,d:'2026-12-25',ml,at,up:at}]));
const out={v:1,rev:1,foods:{},diary:{},lots:{},moves:{},recipes:{},shop:{},buys:{},hints:{},tomb:{},marks:{},media:{},done:[],...state,plan,water,profile:{...state.profile,waterTarget:2000,setup:'skip'}};
fs.writeFileSync(path.join(__dirname,'../example.js'),`// Made by tests/make-example.js. An invented kitchen, set on 25 December 2026 and moved to today when it is opened.\nwindow.EXAMPLE=${JSON.stringify(out)};\n`);
const open=Object.values(out.shop).filter(i=>!i.bought);
console.log({recipes:Object.keys(out.recipes).length,lots:Object.keys(out.lots).length,shop:open.length,ticked:open.filter(i=>i.checked).length,plan:Object.keys(plan).length,water:x.water.reduce((s,w)=>s+w[1],0)});
