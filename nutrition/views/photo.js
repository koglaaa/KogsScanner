// The one place to add, change and remove a photograph, on the phone and on a computer. Nothing here goes to an AI.
//   PhotoSheet.open({kind, ref, title, d, meal, slot, has, ondone})   the sheet with what can be done now
//     has: the id of the picture that is there, or true. A cover or product is found by kind and ref.
//   PhotoSheet.pick('camera'|'library'|'file'|'receipt') → Promise<File|null>   call it inside the tap, or iOS refuses
//   PhotoSheet.keep(file, {kind, ref, …, id}) → Promise<id|null>      adds or replaces, with words and Undo
//   PhotoSheet.drop(element, file=>…)                                  a computer: the element takes a dropped picture
(function(){'use strict';
const {h,icon,sheet,toast}=App;
const fine=()=>matchMedia('(pointer:fine)').matches;
const NAMES={cover:'Recipe photo',meal:'Meal photo',product:'Product photo',receipt:'Receipt'};
const pictureFile=(f,pdf)=>!!f&&(/^image\//.test(f.type)||/\.(heic|heif|jpe?g|png|webp)$/i.test(f.name||'')||!!pdf&&f.type==='application/pdf');

function pick(source){
  return new Promise(done=>{
    const i=h('input',{type:'file',class:'vh ph-input',tabindex:'-1','aria-hidden':'true',
      accept:source==='receipt'?'image/*,application/pdf':'image/*',capture:source==='camera'?'environment':null});
    const end=f=>{i.remove();done(f)};
    i.addEventListener('change',()=>end(i.files[0]||null));i.addEventListener('cancel',()=>end(null));
    for(const old of document.querySelectorAll('.ph-input'))old.remove(); // one that was closed without a word
    document.body.append(i);i.click();
  });
}

const idOf=o=>['cover','product'].includes(o.kind)?`${o.kind}:${o.ref}`
  :typeof o.has==='string'?o.has
  :o.has?Photos.list(o.kind,m=>o.ref?m.ref===o.ref&&(!o.d||m.d===o.d):m.d===o.d&&m.meal===o.meal)[0]?.id||null:null;

// adds or replaces; the words say which, and Undo brings back what was before
async function add(file,o){
  const was=!!(o.id?Photos.row(o.id):['cover','product'].includes(o.kind)&&Photos.row(`${o.kind}:${o.ref}`));
  const {kind,ref,title,d,meal,slot,id,crop}=o;
  const made=await Photos.add({kind,ref,file,title,...(d&&{d}),...(meal&&{meal}),...(slot&&{slot}),...(id&&{id}),...(crop&&{crop})});
  toast(was?'Photo replaced':kind==='receipt'?'Receipt kept':'Photo added',{undo:true});
  return made;
}
async function keep(file,o){
  try{return await add(file,o)}catch(e){if(!e.code)console.error(e);toast(Photos.why(e),{ms:7000});return null}
}
function remove(id){
  Photos.remove(id);
  toast('Photo removed',{undo:()=>{if(Store.undo()){toast('Undone');Photos.pump();App.redraw()}else toast('Something changed since, so this can no longer be undone')}});
}

function drop(el,use,pdf){
  if(!fine())return;
  const has=e=>[...e.dataTransfer?.types||[]].includes('Files');
  el.addEventListener('dragover',e=>{if(!has(e))return;e.preventDefault();el.classList.add('ph-over')});
  el.addEventListener('dragleave',e=>{if(!el.contains(e.relatedTarget))el.classList.remove('ph-over')});
  el.addEventListener('drop',e=>{if(!has(e))return;e.preventDefault();e.stopPropagation();el.classList.remove('ph-over');
    const f=[...e.dataTransfer.files].find(x=>pictureFile(x,pdf));if(f)use(f);else toast('Drop a picture here.')});
}

function open(o){
  let id=idOf(o),busy=false,url=null;
  const m=id&&Photos.row(id),pdf=o.kind==='receipt';
  const picture=()=>(id&&Photos.card(id))||(o.kind==='cover'?Photos.cover(o.ref):null);
  const shown=h('div',{class:'ph-shot'});
  const drawn=o.kind==='cover'&&Store.state.recipes[o.ref]; // without a photo the drawing that the pages show
  const paint=src=>{shown.replaceChildren(!src&&drawn?P.dish(drawn):src?h('img',{src,alt:o.title?'Photo of '+o.title:'Your photo'})
    :m?.type==='application/pdf'?h('span',null,icon('receipt'),'PDF file'):h('span',null,icon('camera'),'No photo yet'))};
  paint(picture());
  let off=null;
  const s=sheet({title:o.title||NAMES[o.kind],sub:o.title?NAMES[o.kind]:'',onclose:()=>{off?.();if(url)URL.revokeObjectURL(url);url=null}});
  async function use(file){
    if(!file||busy)return;
    if(!pictureFile(file,pdf))return s.open?s.error(Photos.why({code:'unreadable'})):toast(Photos.why({code:'unreadable'}));
    busy=true;s.error('');s.box.classList.add('ph-busy');
    if(url)URL.revokeObjectURL(url);url=null;
    if(file.type!=='application/pdf'){url=URL.createObjectURL(file);paint(url)} // at once, before anything is worked on
    try{id=await add(file,{...o,id:id&&Photos.row(id)?id:undefined});s.close();o.ondone?.(id)}
    catch(e){if(!e.code)console.error(e);paint(picture());if(s.open)s.error(Photos.why(e));else toast(Photos.why(e),{ms:7000})}
    busy=false;s.box.classList.remove('ph-busy');
  }
  const from=source=>()=>{pick(source).then(use)}; // the picker opens inside the tap itself
  const act=(ic,text,run,key,red)=>h('button',{type:'button',class:'act'+(red?' red':''),key,onclick:run},icon(ic),h('span',null,h('b',null,text)));
  const there=!!picture()||!!m,pc=fine();
  s.body(shown,pc&&h('p',{class:'note ph-hint'},pdf?'You can also drop a file here or paste a picture.':'You can also drop a picture here or paste one.'),
    h('div',{class:'acts'},
      !pc&&act('camera','Take photo',from('camera'),'ph-camera'),
      !pc&&act('plus','Choose from library',from('library'),'ph-library'),
      act('copy',pdf?'Upload file or PDF':'Upload file',from(pdf?'receipt':'file'),'ph-file'),
      m&&m.type!=='application/pdf'&&act('search','Adjust photo',()=>{s.close();adjust(id,o)},'ph-adjust'),
      m&&act('close','Remove photo',()=>{s.close();remove(id);o.ondone?.(null)},'ph-remove',true)));
  if(pc){
    drop(s.back,use,pdf);
    const paste=e=>{if(App.topSheet()!==s)return;const f=[...e.clipboardData?.items||[]].map(i=>i.kind==='file'?i.getAsFile():null).find(x=>pictureFile(x,pdf));if(f){e.preventDefault();use(f)}};
    document.addEventListener('paste',paste);off=()=>document.removeEventListener('paste',paste);
  }
  return s;
}

// ---- the part of the picture that cards and pages show: drag, pinch, wheel, slider or keys ----
async function adjust(id,o){
  const m=Photos.row(id);if(!m)return;
  let [cx,cy,z]=m.crop||[.5,.5,1],img=null;
  const view=h('img',{alt:'',draggable:'false'}),frame=h('div',{class:'ph-frame',tabindex:'0',role:'application','aria-label':'Position of the picture. Arrow keys move it, plus and minus zoom.'},view);
  const zoom=h('input',{type:'range',min:'1',max:'4',step:'0.01',value:String(z),class:'ph-zoom','aria-label':'Zoom',oninput:()=>{z=+zoom.value;paint()}});
  const s=sheet({title:'Adjust photo',sub:o.title});
  const done=App.h('button',{type:'button',class:'btn main wide',key:'ph-done',disabled:true,onclick:async()=>{
    done.disabled=true;
    try{await Photos.crop(id,[+cx.toFixed(4),+cy.toFixed(4),+z.toFixed(3)]);s.close();toast('Photo adjusted',{undo:true});o.ondone?.(id)}
    catch(e){if(!e.code)console.error(e);s.error(e.code==='offline'?'The full picture is not on this device yet. Try again with a connection.':Photos.why(e));done.disabled=false}
  }},'Use this crop');
  s.body(frame,h('label',{class:'ph-zoomrow'},h('span',null,'Zoom'),zoom));s.foot(done);
  const box=()=>Photos.part(img,[4,3],[cx,cy,z]);
  function paint(){
    if(!img)return;
    const W=img.naturalWidth,H=img.naturalHeight,[x,y,w,hh]=box();
    cx=(x+w/2)/W;cy=(y+hh/2)/H; // never further than the edge, so dragging back answers at once
    view.style.width=100*W/w+'%';view.style.left=-100*x/w+'%';view.style.top=-100*y/hh+'%';
  }
  const move=(dx,dy)=>{if(!img)return;const [,, w]=box(),k=w/(frame.clientWidth||1);cx-=dx*k/img.naturalWidth;cy-=dy*k/img.naturalHeight;paint()};
  const setZoom=v=>{z=Math.min(4,Math.max(1,v));zoom.value=String(z);paint()};
  const points=new Map();
  const apart=()=>{const [a,b]=[...points.values()];return Math.hypot(a.x-b.x,a.y-b.y)};
  frame.addEventListener('pointerdown',e=>{e.preventDefault();try{frame.setPointerCapture(e.pointerId)}catch{}points.set(e.pointerId,{x:e.clientX,y:e.clientY})});
  frame.addEventListener('pointermove',e=>{
    const p=points.get(e.pointerId);if(!p)return;
    const before=points.size===2?apart():0,dx=e.clientX-p.x,dy=e.clientY-p.y;p.x=e.clientX;p.y=e.clientY;
    if(points.size===1)move(dx,dy);else if(points.size===2){if(before>0)setZoom(z*apart()/before);move(dx/2,dy/2)}
  });
  for(const t of ['pointerup','pointercancel','lostpointercapture'])frame.addEventListener(t,e=>points.delete(e.pointerId));
  frame.addEventListener('wheel',e=>{e.preventDefault();setZoom(z*Math.exp(-e.deltaY/400))},{passive:false});
  frame.addEventListener('keydown',e=>{
    const step={ArrowLeft:[1,0],ArrowRight:[-1,0],ArrowUp:[0,1],ArrowDown:[0,-1]}[e.key];
    if(step){e.preventDefault();move(step[0]*16,step[1]*16)}
    else if(e.key==='+'||e.key==='='){e.preventDefault();setZoom(z+.1)}else if(e.key==='-'){e.preventDefault();setZoom(z-.1)}
  });
  try{
    const data=await Photos.full(id);if(!data)throw Object.assign(new Error('offline'),{code:'offline'});
    view.src=data;await view.decode();img=view;paint();done.disabled=false;
  }catch(e){s.error(e.code==='offline'||e.code==='app'?'The full picture is not on this device yet. Try again with a connection.':Photos.why({code:e.code||'unreadable'}))}
}

window.PhotoSheet={open,pick,keep,drop};
})();
