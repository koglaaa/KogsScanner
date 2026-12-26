// What every page rests on: the first questions, backup, damaged and full storage, a second tab, start without a connection,
// small screens and large text. NODE_PATH=/opt/node-tools/node_modules node nutrition/tests/basics.e2e.js [folder for screenshots]
'use strict';
const assert=require('assert'),{world,until}=require('./devices.js');
(async()=>{
  const w=await world({shots:process.argv[2]});let code=0;
  const step=async(name,f)=>{try{await f();console.log('ok   '+name)}catch(e){code=1;console.log('FAIL '+name,e)}};
  const b=(p,name)=>p.getByRole('button',{name,exact:true}),toast=(p,t)=>p.locator('.toast',{hasText:t}).waitFor();
  const saved=p=>p.evaluate(()=>JSON.parse(localStorage.getItem('kogsnutrition-v1')));
  await Promise.all([
    step('first questions: keys, back, skip, a reload keeps the answers',async()=>{
      const p=await w.device('setup',{sync:false,sheet:false,profile:null,hash:''});await p.getByText('Scan it, store it').waitFor();await p.shot('start');
      await b(p,'Answer the questions').click();await p.getByText('What should the app help with?').waitFor();
      for(const k of ['1','2','3','4'])await p.keyboard.press(k);await b(p,'Next').click();await p.keyboard.press('2');
      await p.getByText('How many portions').waitFor();await b(p,'Back').click();await p.getByRole('button',{name:/3 times/,pressed:true}).waitFor();await p.getByLabel(/Another number/).fill('3');await b(p,'Use this').click();
      await p.reload();await p.getByText('How many portions').waitFor();for(const k of ['3','4','2','2'])await p.keyboard.press(k);
      await p.getByText('Where do you shop?').waitFor();await p.keyboard.press('2');await p.keyboard.press('3');await b(p,'Next').click();await p.keyboard.press('2');
      await p.getByText('Which values').waitFor();await p.keyboard.press('2');await p.getByText('anything you avoid').waitFor();await b(p,'Skip').click();await b(p,'Save answers').click();
      await p.locator('.pt-meal').first().waitFor();const a=(await saved(p)).profile;assert.equal(a.cookPerWeek,3);assert.equal(a.batch,4);assert.deepEqual(a.stores,['Billa','Hofer']);assert.equal(a.track,'macros');assert.deepEqual(p.errors,[])}),
    step('backup with a photo, delete everything, restore; twice changes nothing; damaged data is kept aside; a second tab follows',async()=>{
      const p=await w.device('backup',{sync:false,sheet:false,hash:'#more/backup'});
      await p.evaluate(async()=>{App.run({t:'recipe.save',recipe:{id:'r',name:'Eintopf',serves:2,ing:[{n:'Reis',q:100,u:'g'}],steps:['Kochen.']}});App.run({t:'shop.add',items:[{name:'Milch',q:1,u:'l'}]});App.run({t:'water.add',d:App.today(),ml:250});
        const c=document.createElement('canvas');c.width=c.height=600;c.getContext('2d').fillRect(0,0,600,600);await Photos.add({kind:'cover',ref:'r',file:c.toDataURL('image/jpeg'),title:'Eintopf'})});
      const [d]=await Promise.all([p.waitForEvent('download'),b(p,'Save backup file').click()]),file=await d.path();await toast(p,'Backup saved');const before=await saved(p);
      await p.go('#more/delete');assert.ok(await b(p,'Delete all data').isDisabled());await p.getByLabel(/Type “delete”/).fill('delete');await b(p,'Delete all data').click();await toast(p,'deleted');
      assert.equal(Object.keys((await saved(p)).recipes).length,0);
      await p.go('#more/backup');const input=p.locator('input[type=file]');await input.setInputFiles(file);await b(p,'Add backup to my data').click();await toast(p,'Backup added');
      const after=await saved(p);for(const k of ['recipes','shop','water'])assert.deepEqual(after[k],before[k],k);await until(()=>p.evaluate(()=>!!Pictures.get('r')),'the photo is back');
      await input.setInputFiles(file);await p.getByText('already here').waitFor();await b(p,'Close').last().click();
      await input.setInputFiles({name:'x.json',mimeType:'application/json',buffer:Buffer.from('{"a":1}')});await toast(p,'not a Morrow Table backup');
      const two=await p.context().newPage();await two.goto(w.url+'#shopping');await p.go('#shopping');await p.fill('.ps-add input','Honig');await p.press('.ps-add input','Enter');await two.getByText('Honig',{exact:true}).waitFor();await two.close();
      await p.evaluate(()=>localStorage.setItem('kogsnutrition-v1','{broken'));await p.reload();await p.getByText('damaged text was kept').waitFor();
      assert.ok(await p.evaluate(()=>Object.keys(localStorage).some(k=>k.startsWith('kogsnutrition-v1-broken-')&&localStorage[k]==='{broken')))}),
    step('receipts as PDF: read on the device; a picture, a damaged file and the same receipt twice are said plainly',async()=>{
      const p=await w.device('pdf',{sync:false,sheet:false,hash:'#scan'}),maker=await (await p.context().browser().newContext()).newPage();
      const pdf=async html=>{await maker.setContent(html);return maker.pdf({width:'80mm',height:'200mm'})},today=await p.evaluate(()=>App.today().split('-').reverse().join('.'));
      const line=(n,x)=>n.padEnd(26)+x.padStart(8),slip=await pdf('<pre style="font:12px monospace">'+['BILLA','Testgasse 1','',line('KICHERERB. 400G 2 x 0,89','1,78 A'),line('SAUERRAHM 250G','1,19 A'),line('TRAGETASCHE','0,25 B'),line('SUMME EUR','3,22'),'Datum: '+today+'  Zeit: 17:42'].join('\n')+'</pre>');
      const picture=await pdf('<div style="width:80px;height:80px;background:#888"></div>'),give=(...f)=>p.locator('input[type=file][accept*=pdf]').first().setInputFiles(f.map(([name,buffer])=>({name,mimeType:'application/pdf',buffer})));
      await p.getByRole('radio',{name:'Receipt'}).check();await give(['billa.pdf',slip]);await b(p,'Move 2 to Pantry').click({timeout:20000});
      await until(async()=>Object.values((await saved(p)).lots).length===2,'two lots');let s=await saved(p);assert.equal(Object.values(s.buys).reduce((a,x)=>a+x.cents,0),322);const n=Object.keys(s.buys).length;
      await p.go('#receipt');await give(['billa.pdf',slip]);await p.getByText('already in the app').waitFor({timeout:20000});await p.shot('pdf-again');await b(p,'Discard').first().click();
      await p.go('#receipt');await give(['kaputt.pdf',Buffer.from('%PDF-1.7 nothing here')],['bild.pdf',picture]);await p.getByText('This PDF is damaged').waitFor({timeout:20000});await p.getByText('only a picture').waitFor();
      assert.equal(Object.keys((await saved(p)).buys).length,n);await maker.context().close();assert.deepEqual(p.errors,[])}),
    step('starts and works without a connection, sends later; nothing foreign in the cache',async()=>{
      const p=await w.device('offline',{sw:true,hash:'#shopping'});await until(()=>p.evaluate(()=>Syncing.state().s==='ok'),'synced');
      await p.evaluate(()=>App.run({t:'shop.add',items:[{name:'Honig',q:1,u:'pc'}]}));await p.evaluate(()=>navigator.serviceWorker.ready);await p.reload();
      await p.offline(true);await p.reload();await p.getByText('Honig',{exact:true}).waitFor();
      await p.fill('.ps-add input','2l Milch');await p.press('.ps-add input','Enter');await p.evaluate(()=>App.run([{t:'water.add',d:App.today(),ml:500}]));
      await p.reload();await p.getByText('Milch',{exact:true}).waitFor();for(const h of ['#today','#pantry','#cook','#scan']){await p.go(h);await p.waitForTimeout(60)}
      await p.offline(false);await p.evaluate(()=>dispatchEvent(new Event('online')));await until(()=>[...w.live.data.values()].some(v=>/Milch/.test(v.j))&&[...w.live.data.keys()].some(k=>/^water/.test(decodeURIComponent(k))),'sent after two starts',15000);
      const cached=await p.evaluate(async()=>{const o=[];for(const k of await caches.keys())for(const r of await(await caches.open(k)).keys())o.push(r.url);return o});assert.ok(cached.length>10&&cached.every(u=>u.startsWith(w.url)||u.startsWith(new URL(w.url).origin)))}),
    step('a full storage says so and keeps what was there',async()=>{
      const p=await w.device('full',{sync:false,sheet:false,hash:'#shopping'});await p.evaluate(()=>App.run({t:'shop.add',items:[{name:'Honig',q:1,u:'pc'}]}));
      await p.evaluate(()=>{const s=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k==='kogsnutrition-v1')throw new DOMException('full','QuotaExceededError');return s.call(this,k,v)}});
      await p.evaluate(()=>App.run({t:'shop.add',items:[{name:'Milch',q:1,u:'l'}]}));await p.locator('.toast').waitFor();assert.match(await p.locator('.toast').innerText(),/full|space|storage/i);
      await p.reload();await p.getByText('Honig',{exact:true}).waitFor()}),
    step('320 px and text at twice the size: nothing runs out of the screen',async()=>{
      const p=await w.device('small',{width:320,height:568,example:true}),id=await p.evaluate(()=>Object.keys(Store.state.recipes)[0]);
      const routes=['today','pantry','scan','cook','cook/'+id,'cook/'+id+'/edit','shopping','week','plan','more','more/foods','more/values','more/backup','more/sync','more/recipes','more/about','more/reader','receipt'];
      const out=()=>p.evaluate(()=>[...document.querySelectorAll('#main *')].filter(e=>{const r=e.getBoundingClientRect();return r.width>2&&r.height>2&&r.right>innerWidth+1&&!e.closest('.vh,.stage,.chips,.pchips,.tabs,.cats,[data-side]')}).slice(0,3).map(e=>e.tagName+'.'+e.className+' '+e.textContent.slice(0,30)));
      for(const r of routes){await p.go('#'+r);await p.waitForTimeout(60);assert.deepEqual(await out(),[],r+' at 320')}
      await p.setViewportSize({width:390,height:844});await p.evaluate(()=>{document.documentElement.style.fontSize='200%'});
      for(const r of ['today','pantry','cook/'+id,'shopping','week','more/values']){await p.go('#'+r);await p.waitForTimeout(60);await p.shot('big-'+r.replace(id,'recipe').replace('/','-'));assert.deepEqual(await out(),[],r+' at 200 %')}
      assert.deepEqual(p.errors,[])}),
  ]);
  await w.close();process.exit(code);
})();
