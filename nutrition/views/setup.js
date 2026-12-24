// Questionnaire: one question per screen. A click answers and moves on. Only what the app really uses is asked.
(function(){'use strict';
const {h,run,Views,go,toast}=App;
const {btn,txt,input}=P;
const KEY='kogsnutrition-setup';
const Q=[
  {k:'uses',q:'What should the app help with?',why:'Decides which section opens first and which notes you see.',multi:true,o:[['diary','What I eat'],['pantry','What is at home and until when'],['cook','What to cook'],['shop','Shopping']]},
  {k:'cookPerWeek',q:'How often do you want to cook at home in a week?',why:'The week shows how often you did.',o:[[2,'2 times'],[3,'3 times'],[4,'4 times'],[5,'5 times']],num:'times'},
  {k:'batch',q:'How many portions do you usually cook at once?',why:'New recipes start with this number.',o:[[1,'1 portion'],[2,'2 portions'],[4,'4 portions'],[6,'6 portions']],num:'portions'},
  {k:'maxMin',q:'How long may cooking take on a normal day?',why:'Cook shows recipes up to this time first.',o:[[20,'20 minutes'],[40,'40 minutes'],[60,'1 hour'],[0,'Time does not matter']]},
  {k:'household',q:'How many people eat at your table?',why:'Used when you store what is left after cooking.',o:[[1,'Just me'],[2,'2 people'],[3,'3 people'],[4,'4 people']],num:'people'},
  {k:'trips',q:'How many shopping trips a week are enough?',why:'The week shows how many there were.',o:[[1,'1 trip'],[2,'2 trips'],[3,'3 trips']],num:'trips'},
  {k:'stores',q:'Where do you shop?',why:'These appear as buttons when you record a purchase.',multi:true,o:['Spar','Billa','Hofer','Lidl','Penny','MPreis','Unimarkt','dm'].map(x=>[x,x])},
  {k:'budget',q:'Is there a weekly budget for food?',why:'Shown next to what was spent. Nothing else happens.',o:[[50,'€ 50'],[80,'€ 80'],[120,'€ 120'],[0,'No budget']],num:'€'},
  {k:'track',q:'Which values do you want to see for your meals?',why:'You can change this at any time.',o:[['none','None','Only what was eaten'],['macros','Energy, protein, carbs, fat','The four main values'],['all','Everything on the label','Also sugar, saturates, fibre and salt']]},
  {k:'avoid',q:'Is there anything you avoid?',why:'Recipes that contain it are not suggested. Always check the pack yourself, data can be wrong.',multi:true,o:[['Milch','Milk'],['Gluten','Gluten'],['Eier','Eggs'],['Nüsse','Nuts'],['Erdnüsse','Peanuts'],['Soja','Soya'],['Fisch','Fish'],['Fleisch','Meat']],words:true},
];
let draft=null,custom=false;
const load=()=>{if(draft)return draft;try{const x=JSON.parse(localStorage.getItem(KEY));if(x&&Number.isInteger(x.i)&&x.a&&typeof x.a==='object')draft=x}catch{}return draft||={i:typeof P.prof().setup==='number'?Q.length:-1,a:{}}};
const keep=()=>{try{localStorage.setItem(KEY,JSON.stringify(draft))}catch{}};
const cur=q=>q.k in draft.a?draft.a[q.k]:P.prof()[q.k];
const step=n=>{custom=false;draft.i=Math.max(-1,Math.min(Q.length,n));keep();App.redraw();scrollTo(0,0);document.querySelector('.q')?.focus({preventScroll:true})};
const answer=(q,v)=>{draft.a[q.k]=v;const one=draft.one;draft.one=false;step(one?Q.length:draft.i+1)};
const clean=a=>{const p={setup:Date.now(),...a};for(const k of ['uses','stores','avoid'])if(k in p&&!Array.isArray(p[k]))p[k]=k==='avoid'?[]:'skip';return p};
function done(){
  if(!run({t:'profile.save',profile:clean(draft.a)},{say:'Saved',undo:false}))return;
  const first=draft.a.uses;draft=null;try{localStorage.removeItem(KEY)}catch{}
  go(Array.isArray(first)&&first.length&&!first.includes('diary')?{pantry:'#pantry',cook:'#cook',shop:'#shopping'}[first[0]]:'#today');
}
const says=q=>{const v=cur(q);if(v==null)return 'Not answered';if(v==='skip')return 'Skipped';if(Array.isArray(v))return v.length?v.map(x=>q.o.find(o=>o[0]===x)?.[1]||x).join(', '):'None';return q.o.find(o=>o[0]===v)?.[1]||(q.k==='budget'?`€ ${v}`:`${v} ${q.num||''}`)};

Views.setup={
  render(){
    load();const i=draft.i;
    if(i<0){
      const again=P.prof().setup;
      return{title:again?'Questions':'Welcome',body:h('div',{class:'setup'},h('h2',{class:'q',tabindex:'-1'},'Scan it, store it, cook it, log it.'),
        h('p',{class:'lead'},`${Q.length} short questions fit the app to your kitchen. Every one can be skipped and changed later. All answers stay on this device.`),
        h('div',{class:'btns'},btn('Answer the questions',()=>step(0),'main'),btn(again?'Close':'Skip all questions',()=>{if(!again)run({t:'profile.save',profile:{setup:'skip'}},{undo:false});go(again?'#more':'#today')})),
        !again&&h('p',{class:'note'},'Did you use the app before on another device? Bring your data over under ',h('a',{href:'#more/backup'},'Backup'),'.'))};
    }
    if(i>=Q.length)return{title:'Your answers',body:h('div',{class:'setup'},h('section',{class:'panel'},h('div',{class:'rows'},Q.map((q,j)=>P.row({title:q.q,sub:says(q),onclick:()=>{draft.one=true;step(j)}})))),
      h('div',{class:'btns'},btn(P.prof().setup?'Close':'Back',()=>{if(P.prof().setup){draft=null;try{localStorage.removeItem(KEY)}catch{}go('#more')}else step(i-1)}),btn('Save answers',done,'main')))};
    const q=Q[i],v=cur(q),sel=new Set(Array.isArray(v)?v:[]);
    const own=q.words?[...sel].filter(x=>!q.o.some(o=>o[0]===x)):[];
    const words=q.words&&input({value:own.join(', '),placeholder:'Sellerie, Koriander','aria-label':'Something else'});
    const collect=()=>[...sel].filter(x=>q.o.some(o=>o[0]===x)).concat(words?words.value.split(',').map(x=>x.trim()).filter(Boolean):[]);
    const press=(o,b)=>{if(!q.multi)return answer(q,o[0]);sel.has(o[0])?sel.delete(o[0]):sel.add(o[0]);b.setAttribute('aria-pressed',sel.has(o[0]));draft.a[q.k]=collect();keep()};
    const list=h('div',{class:'answers'+(q.o.length>5?' twocol':'')},q.o.map((o,j)=>{const b=h('button',{type:'button',class:'ans','aria-pressed':String(q.multi?sel.has(o[0]):v===o[0]),onclick:()=>press(o,b)},h('kbd',{'aria-hidden':'true'},j+1),h('span',null,o[1],o[2]&&h('small',null,o[2])));return b}));
    const isOwn=q.num&&P.num(v)!==null&&!q.o.some(o=>o[0]===v);
    let numRow=null;
    if(q.num){const x=P.numIn(isOwn?v:null,q.num,{});
      numRow=h('form',{class:'line',onsubmit:e=>{e.preventDefault();const n=KN.parseNum(x.input.value);if(n>0)answer(q,q.k==='budget'?Math.round(n*100)/100:Math.round(n));else{x.input.setAttribute('aria-invalid','true');x.input.focus()}}},h('label',{class:'field ownnum'},h('span',null,'Another number'),x),h('button',{type:'submit',class:'btn'},'Use this'))}
    return{title:`Question ${i+1} of ${Q.length}`,body:h('div',{class:'setup'},h('div',{class:'prog'},progress(i)),h('h2',{class:'q',tabindex:'-1'},q.q),h('p',{class:'soft'},q.why),list,numRow,words&&P.field('Something else',words,'separate with commas'),
      h('div',{class:'btns'},btn('Back',()=>{const one=draft.one;draft.one=false;step(one?Q.length:i-1)}),btn('Skip',()=>answer(q,'skip')),q.multi&&btn('Next',()=>answer(q,collect()),'main')))};
  },
  update(){}
};
function progress(i){const e=h('i');e.style.width=100*(i+1)/Q.length+'%';return e}
document.addEventListener('keydown',e=>{
  if(!document.querySelector('.setup .answers')||App.sheets||e.ctrlKey||e.metaKey||e.altKey||/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName))return;
  if(/^[1-9]$/.test(e.key))document.querySelectorAll('.setup .ans')[e.key-1]?.click();
});
window.Setup={summary:()=>{load();return Q.map(q=>[q.q,says(q)])},Q};
})();
