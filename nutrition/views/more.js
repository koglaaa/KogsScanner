// More: answers, own foods, backup, recipes exchange, own values, sources, delete everything.
(function(){'use strict';
const {h,icon,sheet,run,toast,Views,go}=App;
const {btn,txt,ib,row,panel,field,input}=P;
let query=''; // of the saved foods
const count=(n,one,many)=>`${n} ${P.plural(n,one,many)}`;
const size=()=>{const s=P.st();return{foods:Object.keys(s.foods).length,entries:Object.keys(s.diary).length,lots:KN.stock(s,App.today()).length,recipes:Object.keys(s.recipes).length}};
const last=()=>{const b=P.prof().backupAt;return b?`Last backup file ${P.dnear(KN.ymd(b))}`:'No backup file saved yet'};

const PAGES={
  foods:['Saved foods',()=>count(size().foods,'food'),foods],
  values:['Own daily values',()=>{const t=P.prof().targets||{};return Object.keys(t).length?Object.entries(t).map(([k,v])=>`${P.NUT[k][0]} ${P.nval(k,v)} ${P.NUT[k][1]}`).join(', '):'None'},values],
  sync:['Sync',()=>Syncing.line(),()=>Syncing.page()],
  backup:['Backup',last,backup],
  recipes:['Recipes from and to Morrow Plan',()=>count(size().recipes,'recipe'),recipes],
  reader:['Receipt reader link',()=>ReceiptUI.readerLink()?'Set on this device':'Not set',reader],
  example:['Example data',()=>Store.isExample?'On':'Off',example],
  about:['Sources and storage',()=>'Where data comes from and where it stays',about],
  delete:['Delete all data',()=>'On this device',wipe],
};
// inside Morrow: the reader is built in, and everything is deleted on the device where it was started
if(window.HOST){delete PAGES.example;delete PAGES.reader;delete PAGES.delete
  PAGES.samples=['Sample recipes',()=>sampled().length?`${sampled().length} in your recipes`:'30 recipes to keep',samples]}
Views.more={
  render(page){
    const menu=on=>panel(null,
      row({title:'Questions about your kitchen',sub:P.prof().setup&&P.prof().setup!=='skip'?'Change your answers':'Not answered yet',href:'#setup'}),
      row({title:'Week',sub:'Logged, cooked, spent, thrown away',href:'#week'}),
      Object.entries(PAGES).map(([k,[t,s]])=>{const r=row({title:t,sub:s(),href:'#more/'+k,key:'m-'+k});if(on===k)r.querySelector('a').setAttribute('aria-current','page');return r}));
    const p=PAGES[page];
    if(!p)return{title:'More',body:h('div',{class:'cols c12'},menu(matchMedia('(min-width:1000px)').matches&&'backup'),h('div',{class:'stack onlywide'},backup()))};
    return{title:p[0],head:[h('a',{class:'ib onlyphone',href:'#more','aria-label':'Back to More'},icon('left')),h('h1',null,p[0])],
      body:h('div',{class:'cols c12'},h('div',{class:'onlywide'},menu(page)),h('div',{class:'stack'},p[2]()))};
  },
  leave(next){if(next!=='more')query=''}};

function foods(){
  const own=Object.values(P.st().foods).sort((a,b)=>a.name.localeCompare(b.name));
  const src={product:'Product',own:'Own food',generic:'Basic food'};
  const box=h('div'),q=input({type:'search',placeholder:'Search your saved foods','aria-label':'Search your saved foods',value:query,key:'q',oninput:()=>{query=q.value.trim();draw()}});
  function draw(){const find=query?KN.matcher(query):null,hit=find?own.filter(f=>find.test(f.name,f.brand,f.de,f.code)):own;
    box.replaceChildren(panel(null,!hit.length&&find?P.empty(`No saved food matches “${query}”.`,btn(`Enter “${query}” as a new food`,()=>Food.openForm({preset:query}),'main')):list(hit,find)))}
  const list=(own,find)=>own.length?own.map(f=>row({title:P.mark(f.name,find),sub:[f.brand&&[P.mark(f.brand,find),', '],find&&f.de&&[P.mark(f.de,find),', '],[src[f.kind],f.edited?'corrected':null].filter(Boolean).join(', ')],fig:f.n.kcal!==null?P.fig(P.nval('kcal',f.n.kcal),'kcal/100 '+f.per):null,onclick:()=>Food.openFood(f),key:'fd-'+f.id})):h('div',{class:'pbody'},h('p',{class:'soft'},'Products you confirm and foods you enter are kept here.'));
  draw();return [h('div',{class:'btns'},btn('Enter a new food',()=>Food.openForm({}),'main')),own.length>0&&P.search(q),box].filter(Boolean);
}
function values(){
  const t=P.prof().targets||{},err=h('p',{class:'bad',role:'alert'}),f={};
  for(const k of KN.NKEYS)f[k]=P.numIn(t[k],P.NUT[k][1]);
  const save=e=>{e.preventDefault();const out={};err.textContent='';
    for(const k of KN.NKEYS){const s=f[k].input.value.trim(),v=KN.parseNum(s);if(s&&!(v>0)){err.textContent=`${P.NUT[k][0]}: enter a number above 0, or leave it empty.`;f[k].input.focus();return}out[k]=s?v:null}
    run({t:'profile.save',profile:{targets:out}},{say:'Saved'})};
  return panel(null,h('form',{class:'pbody stack',onsubmit:save},h('p',null,'If you have your own daily values, for example from a doctor, type them here. They are shown next to your sums. The app suggests none.'),
    h('div',{class:'two'},KN.NKEYS.map(k=>field(P.NUT[k][0],f[k]))),err,h('div',{class:'btns'},h('button',{type:'submit',class:'btn main'},'Save daily values'))));
}
const pickFile=(text,onfile,cls='')=>{const i=h('input',{type:'file',accept:'application/json,.json',onchange:async()=>{const f=i.files[0];i.value='';if(f)onfile(await f.text())}});return h('label',{class:'btn '+cls},text,i)};
const pics=()=>{const n=Pictures.count();return n?`, ${count(n,'recipe picture')}`:''};
function backup(){
  const z=size();
  return [panel({title:'Save a backup'},h('div',{class:'pbody stack'},
      h('p',null,`One file with everything: ${count(z.foods,'food')}, ${count(z.entries,'diary entry','diary entries')}, ${count(z.lots,'pantry item')}, ${count(z.recipes,'recipe')}${pics()}. ${last()}.`),
      h('div',{class:'btns'},btn('Save backup file',async()=>{const d=App.today(),now=Date.now();
        if(await P.saveFile(`kogsnutrition-${d}.json`,JSON.stringify({...KN.exportData(P.st(),now),pictures:Pictures.state().pictures}))&&run({t:'profile.save',profile:{backupAt:now}},{undo:false}))toast('Backup saved')},'main')))),
    panel({title:'Restore from a backup'},h('div',{class:'pbody stack'},h('p',null,'A backup is merged into what is here: the newer version of each record stays. You see the counts first.'),h('div',{class:'btns'},pickFile('Choose a backup file',preview)))),
    storageNote()];
}
function preview(text){
  let r;try{r=KN.mergeData(P.st(),text)}catch{toast('This is not a Morrow Table backup, or it is damaged. Nothing was changed.',{ms:7000});return}
  const s=sheet({title:'Add this backup to your data?'}),shots=JSON.parse(text).pictures,fresh=Pictures.news(shots),none=!r.added&&!r.changed&&!r.removed&&!fresh;
  s.body(h('div',{class:'stack'},none?h('p',null,'Everything in this file is already here.'):h('div',{class:'rows'},row({title:'New',fig:P.fig(r.added)}),row({title:'Replaced by a newer version',fig:P.fig(r.changed)}),row({title:'Removed, because deleted elsewhere',fig:P.fig(r.removed)}),fresh>0&&row({title:'Recipe pictures, new or changed',fig:P.fig(fresh)}))));
  s.foot(none?btn('Close',()=>s.close(),'main'):h('div',{class:'btns'},btn('Cancel',()=>s.close()),btn('Add backup to my data',async()=>{
    try{const now=KN.mergeData(Store.state,text);Store.replace(now.state);s.close();
      const kept=await Pictures.take(shots).then(()=>true,()=>false);toast(kept?'Backup added':'Backup added, but this browser could not keep the pictures',{undo:true})}catch(e){s.error(e.code==='full'?'The storage of this browser is full, so nothing was saved.':'That did not work. Nothing was changed.')}},'main')));
}
function recipes(){
  const n=size().recipes;
  const lack=Samples.recipes().filter(r=>!P.st().recipes[r.id]).length;
  return [lack>0&&panel({title:'Sample recipes'},h('div',{class:'pbody stack'},h('p',null,'Ten high-protein recipes made with products from Hofer. Recipes that are already here stay as they are.'),h('div',{class:'btns'},btn(`Add ${lack} sample ${P.plural(lack,'recipe')}`,()=>{Views.cook.samples();go('#cook')},'main')))),
    panel({title:'From Morrow Plan'},h('div',{class:'pbody stack'},h('p',null,'Choose a JSON file with recipes. A recipe that is already here is replaced by the one from the file.'),h('div',{class:'btns'},pickFile('Choose a recipe file',text=>{
      let list;try{list=KN.recipesFromKalender(text)}catch{list=[]}
      if(!list.length)return toast('No recipes found in this file. Nothing was changed.',{ms:6000});
      const s=sheet({title:`Add ${count(list.length,'recipe')}?`}),have=P.st().recipes;
      s.body(h('div',{class:'rows'},list.map(r=>row({title:r.name,sub:r.id&&have[r.id]?'Replaces the one here':'New'}))));
      s.foot(h('div',{class:'btns'},btn('Cancel',()=>s.close()),btn(`Add ${count(list.length,'recipe')}`,()=>{if(run(list.map(recipe=>({t:'recipe.save',recipe})),{say:`${count(list.length,'recipe')} added`,sheet:s})){s.close();go('#cook')}},'main')));
    },'main')))),
    panel({title:'To Morrow Plan'},h('div',{class:'pbody stack'},h('p',null,`Saves ${count(n,'recipe')} with the same fields Morrow Plan uses. Morrow Plan does not open this file. ${window.HOST?'The button “Recipes” above takes your recipes over instead.':'With sync on, its Morrow Table page offers your recipes instead.'}`),h('div',{class:'btns'},btn('Save recipes as a file',()=>P.saveFile(`recipes-${App.today()}.json`,JSON.stringify(KN.recipesToKalender(P.st()),null,1)),'',{disabled:!n}))))];
}
// inside Morrow: the recipes of the example, with their photos, can become the person's own. Their ids start with "pv-",
// so a second tap adds nothing twice and they can be taken out again together.
const sampled=()=>Object.keys(Store.state.recipes).filter(id=>id.startsWith('pv-'));
let adding=false;
async function addSamples(){
  if(adding)return;adding=true;App.redraw();
  try{
    const got=await window.HOST.ask('samples'),fresh=got.recipes.filter(r=>!Store.state.recipes[r.id]&&!Store.state.tomb[r.id]);
    const back=got.recipes.filter(r=>Store.state.tomb[r.id]); // removed before: added again on this tap
    const list=[...fresh,...back];
    if(list.length&&!run(list.map(recipe=>({t:'recipe.save',recipe})),{say:`${count(list.length,'recipe')} added`}))return;
    let failed=0;
    for(const r of got.recipes){const photo=got.photos?.[r.name];
      if(photo&&Store.state.recipes[r.id]&&!Pictures.get(r.id))await Pictures.set(r.id,photo).catch(()=>failed++)}
    if(failed)toast(`${count(failed,'photo')} could not be added`);
    else if(!got.photos)toast('The recipes are added. Their photos could not be loaded.');
    else if(!list.length)toast('They are all there already');
  }catch{toast('The sample recipes could not be loaded')}
  finally{adding=false;App.redraw()}
}
function samples(){
  const n=sampled().length;
  return panel(null,h('div',{class:'pbody stack'},
    h('p',null,'30 recipes with photos, the ones the example shows. Added here, they are your own: they appear on your other devices and their photos go to your Drive. You can change or delete each one.'),
    h('div',{class:'btns'},btn(adding?'Adding…':'Add to my recipes',addSamples,'main',{disabled:adding}),
      n&&btn(`Remove all ${n}`,()=>{run(sampled().map(recipeId=>({t:'recipe.del',recipeId})),{say:`${count(n,'recipe')} removed`});App.redraw()}))));
}

// an invented kitchen to try things out; the page starts again, so nothing of it can mix with the person's own data
function example(){
  const on=Store.isExample,flip=()=>{try{on?localStorage.removeItem('kogsnutrition-example'):localStorage.setItem('kogsnutrition-example','on')}catch{return toast('This browser does not allow saving.')}location.hash='#today';location.reload()};
  return panel(null,h('div',{class:'pbody stack'},h('p',null,on?'You are looking at an invented kitchen with 30 recipes, a full pantry and a week of meals. What you change here is gone when you close or reload the app.':'Shows an invented kitchen with 30 recipes, a full pantry and a week of meals, to try things out.'),
    h('p',null,on?'Your own data waits unchanged. Nothing is sent to your other devices while the example is on.':'Your own data stays untouched and comes back when you switch the example off. The example is never saved or sent.'),h('div',{class:'btns'},btn(on?'Back to my own data':'Show the example',flip,'main'))));
}
function reader(){
  const now=ReceiptUI.readerLink(),err=h('p',{class:'bad',role:'alert'}),i=input({type:'url',inputmode:'url',value:now||'',placeholder:'https://claude.ai/…',autocapitalize:'off',spellcheck:'false'});
  const save=e=>{e.preventDefault();err.textContent='';const t=i.value.trim(),u=t?ReceiptUI.cleanLink(t):null;
    if(t&&!u){err.textContent='Only an address that starts with https://claude.ai/ is accepted.';i.setAttribute('aria-invalid','true');i.focus();return}
    if(!ReceiptUI.setReaderLink(u)){err.textContent='This browser does not allow saving.';return}
    toast(u?'Link saved on this device':'Link removed');if(u)go('#receipt');else App.redraw()};
  return panel(null,h('form',{class:'pbody stack',novalidate:true,onsubmit:save},
    h('p',null,'The receipt reader is your own private page in Claude. It reads a photo of a receipt or of your groceries and sends the list here for you to check.'),
    field('Link to your receipt reader',i),h('p',{class:'note'},'Open the receipt reader in Claude, copy its link and paste it here. It starts with https://claude.ai/.'),err,h('p',{class:'note'},'Kept on this device only. It is not part of the backup.'),h('div',{class:'btns'},h('button',{type:'submit',class:'btn main'},'Save link'))));
}
const storageNote=()=>panel({title:'Where your data is stored'},h('div',{class:'pbody prose'},window.HOST?h('p',null,Syncing.on()?'In Morrow on this device, and a copy in your own private Google Sheet, which joins your devices.':'In Morrow on this device only.'):[
  h('p',null,Syncing.on()?'In this browser, and a copy in your own private Google Sheet.':'Only in this browser on this device. There is no account and no copy anywhere else.'),
  h('p',null,'Safari can clear the data of a website that was not opened for a week. If the app is on the Home Screen, that does not happen.'),
  h('p',null,'The Home Screen app starts with its own empty storage. So add it first, or save a backup here and restore it there.'),
  h('p',null,'To add it on an iPhone: Share, then “Add to Home Screen”.')]));
function about(){
  const a=(t,u)=>h('a',{href:u,target:'_blank',rel:'noopener noreferrer'},t);
  return [panel({title:'Sources'},h('div',{class:'pbody prose'},
      h('p',null,'Products: ',a('Open Food Facts','https://world.openfoodfacts.org'),', open database under the ',a('ODbL','https://opendatacommons.org/licenses/odbl/1-0/'),'. People enter these values by hand, so compare them with the pack.'),
      h('p',null,'Basic foods: ',a('USDA SR28','https://fdc.nal.usda.gov/'),', public domain. Average values for raw food.'),
      h('p',null,'PDF receipts are read with ',a('pdf.js','https://mozilla.github.io/pdf.js/'),' by Mozilla, ',a('Apache License 2.0','https://www.apache.org/licenses/LICENSE-2.0'),'.'),
      h('p',null,'Solid icons: Phosphor Icons, MIT License.'))),
    panel({title:'What is sent from this device'},h('div',{class:'pbody prose'},h('p',null,'Only a barcode or a search word goes to Open Food Facts. What you eat, buy or own is never sent there.'),h('p',null,'If you switch on sync, all data also goes to your own Google Sheet, with the pictures of your recipes.'),h('p',null,'A picture of a recipe is made small on this device. The place and time a photo was taken are left out. Without sync it stays here.'),
      h('p',null,'A receipt as a PDF or as text is read on this device and stays here. A photo goes to Claude only if you choose it yourself'+(window.HOST?'.':' on your receipt reader page.')))),storageNote()];
}
function wipe(){
  if(Store.isExample)return panel(null,P.empty('The example is on. Go back to your own data first; the example disappears by itself.'));
  const i=input({autocapitalize:'off',oninput:()=>b.disabled=i.value.trim().toLowerCase()!=='delete'}),z=size();
  const b=btn('Delete all data',()=>{Syncing.disconnect();Store.wipe();Pictures.wipe();
    try{for(const k of Object.keys(localStorage))if(k.startsWith('kogsnutrition-')&&k!=='kogsnutrition-v1')localStorage.removeItem(k);sessionStorage.removeItem('kogsnutrition-recipe-draft')}catch{}
    toast('All data deleted');go('#more')},'red',{disabled:true});
  return panel(null,h('div',{class:'pbody stack'},h('p',null,`This removes ${count(z.foods,'food')}, ${count(z.entries,'diary entry','diary entries')}, ${count(z.lots,'pantry item')}, ${count(z.recipes,'recipe')}${pics()} and all answers from this device. It cannot be undone.${Syncing.on()?' Sync is switched off here first; your Google Sheet and your other devices keep their data.':''} Save a backup first if you may need them.`),
    field('Type “delete” to confirm',i),h('div',{class:'btns'},b)));
}
})();
