'use strict';
const {test}=require('node:test'),assert=require('assert');
const KN=require('../core.js'),M=require('../mealplan.js');
const r=(id,name,tags,total,o={})=>({id,name,tags,total,serves:2,steps:[],ing:[{n:o.i||name,q:1,u:'pc',foodId:null}],keeps:3,...o});
const by=Object.fromEntries([r('a','Chicken curry',['dinner'],30,{i:'Chicken breast'}),r('b','Beef stew',['dinner'],90,{i:'Beef'}),r('c','Tomato soup',['lunch','dinner'],20,{i:'Tomatoes'}),
  r('d','Salmon with rice',['dinner'],25,{i:'Salmon'}),r('o','Overnight oats',['breakfast'],5),r('y','Skyr bowl',['breakfast','snack'],5)].map(x=>[x.id,x]));
const info=o=>({today:'2026-12-27',by,recent:new Set(),cal:{},list:Object.values(by).map(recipe=>({recipe,missing:[],all:false,soon:0})),...o});
const days=['2026-12-28','2026-12-29','2026-12-30'];
const draft=(sel,o={})=>({week:days[0],sel,ask:{...M.ASK},meals:{},seed:1,...o});
const dinners=days.map(d=>d+'.dinner'),lunches=days.map(d=>d+'.lunch');

test('every chosen meal gets something that fits it, and only the chosen ones',()=>{
  const d=M.fill(draft([...dinners,...days.map(x=>x+'.breakfast'),days[0]+'.snack']),info());
  assert.equal(Object.keys(d.meals).length,7);
  for(const [k,m] of Object.entries(d.meals))assert.ok(M.fits(by[m.recipeId],M.mealOf(k)),k+m.name);
  assert.equal(new Set(dinners.map(k=>d.meals[k].recipeId)).size,3);
});
test('dinner makes the next lunch, and the portions follow',()=>{
  const d=M.fill(draft([...dinners,...lunches].sort(M.order)),info());
  assert.equal(d.meals[lunches[0]].kind,'cook');assert.deepEqual([d.meals[lunches[1]].kind,d.meals[lunches[1]].from],['left',dinners[0]]);
  assert.equal(M.portions(d,dinners[0],2),4);
  const none=M.fill(draft([...dinners,...lunches],{ask:{ahead:'no'}}),info());assert.ok(!Object.values(none.meals).some(m=>m.kind==='left'));
});
test('leftovers follow their dish; without it the meal is open',()=>{
  const d=M.fill(draft([...dinners,lunches[1]]),info()),{[dinners[0]]:gone,...meals}=d.meals;
  assert.equal(M.tidy({...d,meals},info()).meals[lunches[1]],undefined);
  assert.equal(M.tidy({...d,meals:{...d.meals,[dinners[0]]:{kind:'cook',recipeId:'b',name:'Beef stew'}}},info()).meals[lunches[1]].name,'Beef stew');
});
test('a short evening gets a quick dish, what must be used up comes first, what is set stays',()=>{
  const cal={[days[0]]:[{t:'18:30',name:'Course'}]};
  for(let seed=1;seed<9;seed++)assert.ok(by[M.fill(draft([dinners[0]],{seed}),info({cal})).meals[dinners[0]].recipeId].total<=25);
  assert.equal(M.fill(draft([dinners[0]],{ask:{use:['Beef']}}),info()).meals[dinners[0]].recipeId,'b');
  const set={kind:'out',name:'Eating out'};assert.equal(M.fill(draft(dinners,{meals:{[dinners[1]]:set}}),info()).meals[dinners[1]],set);
});
test('the plan takes it over: dishes first, one batch for both meals',()=>{
  const d=M.fill(draft([...dinners,lunches[1]]),info()),list=M.ops(d,1,'x1');
  assert.equal(list.at(-1).kind,'left');
  let s={v:1,rev:1,done:[]};for(const k of ['foods','diary','lots','moves','shop','buys','profile','hints','tomb','marks','water','plan','media'])s[k]={};
  s.recipes=Object.fromEntries(Object.values(by).map(x=>[x.id,{...x,at:1,up:1}]));
  list.forEach((o,i)=>{s=KN.apply(s,{id:'op'+i,...o},Date.parse('2026-12-27T10:00:00Z')).state});
  const a=s.plan['slot~'+dinners[0]],b=s.plan['slot~'+lunches[1]];
  assert.equal(a.batch,b.batch);assert.equal(a.portions,2);assert.equal(b.cook,days[0]);assert.ok(a.want&&b.want);
});
