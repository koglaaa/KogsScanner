// Shared pieces of the phone pages (below 1000 px). Wide pages do not use them.
(function(){'use strict';
const {h,icon,sheet}=App;
// the top of a page: title, the sync mark, then what the page itself offers. The round "More" button follows by itself.
const head=(title,...actions)=>[h('h1',null,title),Syncing.mark(),...actions.filter(Boolean)];
// A list of things to do with one thing. items: {icon, text, sub, run, red}; falsy ones are left out. The sheet closes, then run() goes.
function actions(title,sub,items,top){
  const s=sheet({title,sub});
  s.body(top,h('div',{class:'acts'},items.filter(Boolean).map(i=>h('button',{type:'button',class:'act'+(i.red?' red':''),key:i.key,onclick:()=>{s.close();i.run()}},icon(i.icon),h('span',null,h('b',null,i.text),i.sub&&h('small',null,i.sub))))));
  return s;
}
// one row of filters that scrolls sideways when it must. options: [[value, text, count?]]
const chips=(label,options,value,onchange,key)=>h('div',{class:'pchips',role:'group','aria-label':label,'data-side':''},options.map(([v,t,n])=>h('button',{type:'button','aria-pressed':String(v===value),key:`${key}-${v}`,onclick:()=>onchange(v)},t,n!=null&&h('small',null,' '+n))));
// The screen stays on while f says so (cooking, shopping mode); a phone lets go of it when the app is left, so it is asked for again.
let lock=null,want=false;
const ask=async()=>{if(!want||lock||document.hidden)return;try{lock=await navigator.wakeLock?.request('screen');lock?.addEventListener('release',()=>{lock=null});if(!want)lock?.release()}catch{lock=null}};
document.addEventListener('visibilitychange',ask);
const awake=on=>{want=on;if(on)ask();else{lock?.release().catch(()=>{});lock=null}};
window.Phone={head,actions,chips,awake};
})();
