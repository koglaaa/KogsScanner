// Cook on the phone: list, recipe, plan, cooking mode, completion, prepared portions, photo sheet.
// NODE_PATH=/opt/node-tools/node_modules node nutrition/tests/cook.e2e.js [folder for screenshots]
'use strict';
const assert=require('assert'),{world,until}=require('./devices.js');
(async()=>{
  const w=await world({shots:process.argv[2]});let code=0;
  const ok=t=>console.log('ok   '+t);
  const clean=async(p,what)=>{assert.deepEqual(await p.faults(),[],what+' faults');assert.deepEqual(p.errors,[],what+' errors')};
  const st=(p,f,a)=>p.evaluate(f,a);
  const png=p=>p.evaluate(()=>{const c=document.createElement('canvas');c.width=1600;c.height=1200;const x=c.getContext('2d');x.fillStyle='#c96';x.fillRect(0,0,1600,1200);x.fillStyle='#384';x.beginPath();x.arc(800,600,380,0,7);x.fill();return c.toDataURL('image/png').split(',')[1]});
  const give=async(p,click,b64)=>{const [ch]=await Promise.all([p.waitForEvent('filechooser'),p.click(click)]);await ch.setFiles({name:'dish.png',mimeType:'image/png',buffer:Buffer.from(b64,'base64')})};
  try{
    const p=await w.device('cook',{width:393,height:670,example:true,hash:'#cook'});
    await p.waitForSelector('.ck-card');await p.shot('list');await clean(p,'list');
    const n=await p.$$eval('.ck-card',l=>l.length);assert.equal(n,30);
    await p.click('[data-k=ck-filters]');await p.click('[data-k=ft-quick]');await p.click('[data-k=ft-protein]');await p.shot('filters');await clean(p,'filters');
    await p.click('[data-k=ft-show]');const m=await p.$$eval('.ck-card',l=>l.length);assert.ok(m<n);
    await p.shot('filtered');await p.evaluate(()=>scrollTo(0,200));const y=await st(p,()=>scrollY);
    await p.evaluate(()=>document.querySelector('.ck-card:nth-child(3) a,.ck-card a').click());await p.waitForSelector('.ck-name');
    await p.click('[data-k=ck-back]');await p.waitForSelector('.ck-chip');assert.equal(await st(p,()=>scrollY),y);assert.equal(await p.$$eval('.ck-card',l=>l.length),m);
    await p.click('[data-k=x-quick]');await p.click('[data-k=x-protein]');ok('list, filters, chips, scroll kept');
    // a recipe with something missing
    const rid=await st(p,()=>Object.values(Store.state.recipes).find(r=>r.steps.some(s=>/\d+ min/.test(s))&&P.lack(r,r.serves).todo.length)?.id||Object.values(Store.state.recipes).find(r=>r.steps.some(s=>/\d+ min/.test(s))).id);
    await p.go('#cook/'+rid);await p.waitForSelector('.ck-name');await p.shot('recipe');await clean(p,'recipe');
    await p.evaluate(()=>scrollTo(0,500));await p.waitForSelector('.ck-mini.on');await p.shot('recipe-scrolled');
    if(await p.$('[data-k=ck-add]')){await p.click('[data-k=ck-add]');await p.waitForSelector('[data-k=ck-add]',{state:'detached'});ok('missing added once, shown as on the list');await p.shot('recipe-listed')}
    await p.click('[data-k=ck-plan]');await p.shot('assign');await clean(p,'assign');await p.click('[data-k=pd-go]');
    assert.ok(await st(p,id=>Plan.list().some(x=>x.d===App.today()&&x.recipeId===id),rid));ok('assigned to the plan');
    // photo from the sheet: shown at once, adjusted, removed with undo
    const img=await png(p);
    await p.click('[data-k=ck-photo]');await p.shot('photosheet');await clean(p,'photo sheet');
    await give(p,'[data-k=ph-file]',img);await until(()=>st(p,id=>!!Photos.card('cover:'+id),rid),'cover');
    await p.waitForSelector('.sheet',{state:'detached'});
    await p.click('[data-k=ck-photo]');await p.click('[data-k=ph-adjust]');await p.waitForSelector('[data-k=ph-done]:not([disabled])');
    await p.focus('.ph-frame');await p.keyboard.press('+');await p.keyboard.press('+');await p.keyboard.press('ArrowLeft');await p.shot('adjust');await clean(p,'adjust');
    await p.click('[data-k=ph-done]');await until(()=>st(p,id=>Store.state.media['cover:'+id].crop?.[2]>1,rid),'crop');
    await p.click('[data-k=ck-photo]');await p.click('[data-k=ph-remove]');assert.ok(!await st(p,id=>Store.state.media['cover:'+id],rid));
    await p.click('.toast button');await until(()=>st(p,id=>!!Photos.card('cover:'+id),rid),'undo of remove');ok('photo added, cropped, removed and brought back');
    // cooking: steps, timer, reload
    const q=await w.device('kitchen',{width:375,height:667,sync:false,sheet:false,hash:'#cook'});
    await q.evaluate(()=>{App.run({t:'lot.add',foodId:'usda:'+KN.genericFoods()[0].id.split(':')[1],q:500,u:KN.genericFoods()[0].per,loc:'pantry',date:{kind:'unknown',d:null}});
      const f=KN.genericFoods()[0];App.run({t:'recipe.save',recipe:{id:'r1',name:'Lentil soup with carrots and a very long name',serves:4,active:10,total:30,keeps:3,ing:[{n:f.name,q:200,u:f.per,foodId:f.id},{n:'Carrots',q:2,u:'pc'},{n:'Salt'}],steps:['Chop the carrots and fry them for 5 min.','Add '+f.name+' and water, simmer 20 minutes.','Season with salt.']}})});
    await q.go('#cook/r1');await q.click('[data-k=ck-go]');await q.waitForSelector('.cm');await q.shot('step1');await clean(q,'step');
    assert.match(await q.textContent('.cm-ing'),/Carrots/);
    await q.click('.cm-timer');await q.click('[data-k=cm-next]');await q.shot('step2');
    await q.reload();await q.waitForSelector('.cm');assert.match(await q.textContent('.cm-head h2'),/Step 2 of 3/);assert.match(await q.textContent('.cm-timers'),/left \(step 1\)/);
    await q.click('[aria-label="Leave cooking mode"]');await q.go('#cook');await q.waitForSelector('.ck-resume');await q.shot('resume');await q.click('[data-k=ck-resume]');ok('cooking survives a reload, timer runs on, offered again');
    await q.click('[data-k=cm-next]');await q.click('[data-k=cm-next]');await q.waitForSelector('[data-k=ck-save]');await q.shot('done');await clean(q,'done');
    await give(q,'[data-k=ck-camera]',await png(q));await q.waitForSelector('.ck-done-photo .ph-shot');
    await q.$eval('.sbody',e=>e.scrollTop=e.scrollHeight);await q.click('.ck-used summary');await q.$eval('.sbody',e=>e.scrollTop=e.scrollHeight);await q.shot('done-photo');
    await q.evaluate(()=>{const b=document.querySelector('[data-k=ck-save]');b.click();b.click()});
    await q.waitForSelector('.sheet',{state:'detached'});
    const s=await q.state(),lots=Object.values(s.lots).filter(l=>l.kind==='batch');
    assert.equal(lots.length,1);assert.equal(Object.keys(s.diary).length,1);assert.ok(s.media['cover:r1']);assert.equal(Object.values(s.media).filter(x=>x.kind==='meal').length,1);
    assert.equal(await st(q,id=>KN.lotQty(Store.state,id),lots[0].id),3);assert.equal(await q.$('.cm'),null);assert.equal(await st(q,()=>App.saved('cooking')),null);
    // the same operation from a second tap or device changes nothing
    assert.ok(await st(q,id=>App.run({id:id.slice(0,-2),t:'recipe.cook',recipeId:'r1',portions:4,uses:[],loc:'fridge',date:{kind:'unknown',d:null}}).repeat,lots[0].id));ok('finished once: one dish, one diary entry, pantry down, photo kept');
    // prepared
    await q.go('#cook');await q.click('.ck-list .tabs label:nth-child(2)');await q.waitForSelector('.ck-prep');await q.shot('prepared');await clean(q,'prepared');
    await q.click('.ck-prep-main');await q.shot('prepared-actions');await clean(q,'actions');await q.click('[data-k=a-freeze]');
    for(let i=0;i<3;i++)await q.click('[aria-label="Less: portions to move"]');await q.shot('move');await q.click('[data-k=move-go]');
    await until(()=>q.$$eval('.ck-prep',l=>l.length===2),'two places');
    await q.click('.ck-prep [data-k^=e-]');await q.shot('eat');await q.click('[data-k=eat-go]');assert.equal(Object.keys((await q.state()).diary).length,2);
    await q.click('.ck-prep [data-k^=m-]');await q.click('[data-k=a-plan]');await q.click('[data-k=pd-go]');assert.ok(await st(q,()=>Plan.list().some(x=>x.kind==='left'&&Store.state.lots[x.batch])));
    await q.click('.ck-prep [data-k^=m-]');await q.click('[data-k=a-discard]');await until(()=>q.$$eval('.ck-prep',l=>l.length===1),'discarded');await q.click('.toast button');await until(()=>q.$$eval('.ck-prep',l=>l.length===2),'undo');
    await q.shot('prepared-two');ok('prepared: freeze a part, eat, assign, discard with undo');
    // empty and dark
    const e=await w.device('empty',{width:390,height:844,sync:false,sheet:false,hash:'#cook'});await e.shot('empty');await clean(e,'empty');
    const d=await w.device('dark',{width:430,height:932,example:true,hash:'#cook',dark:true});await d.shot('list');await clean(d,'dark');
    await d.go('#cook/'+rid);await d.waitForSelector('.ck-name');await d.shot('recipe');
    await d.evaluate(()=>scrollTo(0,9999));await d.shot('recipe-end');await d.go('#cook/'+rid+'/go');await d.waitForSelector('.cm');await d.shot('cooking');
    const desk=await w.device('desk',{width:1280,height:800,example:true,hash:'#cook'});await desk.click('.rhead summary');await desk.shot('menu');
    await desk.click('.mopts button:has-text("photo")');await desk.shot('photosheet');assert.ok(await desk.$('.sheet [data-k=ph-file]'));assert.equal(await desk.$('.sheet [data-k=ph-camera]'),null);
    await desk.click('.sheet [aria-label=Close]');await desk.evaluate(()=>{const r=Object.values(Store.state.recipes).find(r=>r.steps.length);location.hash='#cook/'+r.id+'/go'});
    await desk.waitForSelector('.full');while(!await desk.$('.ffoot button:has-text("Finish cooking")'))await desk.click('.ffoot button:has-text("Next step")');
    await desk.click('.ffoot button:has-text("Finish cooking")');await desk.waitForSelector('.sheet .ing');await desk.shot('finish');await desk.click('.sheet button:has-text("Save this meal")');await desk.waitForSelector('.full',{state:'detached'});
    assert.deepEqual(desk.errors,[]);ok('desktop: the same sheet without the camera; cooking and finishing as before');
  }catch(e){code=1;console.log('FAIL',e)}
  await w.close();process.exit(code);
})();
