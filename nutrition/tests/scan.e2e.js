// The phone's Scan and receipt pages. NODE_PATH=/opt/node-tools/node_modules node nutrition/tests/scan.e2e.js [folder for screenshots]
'use strict';
const fs=require('fs'),path=require('path'),os=require('os'),assert=require('assert'),{world,until}=require('./devices.js');
const CODE='4006381333931';
// a still video of one barcode, for Chrome's fake camera (as in e2e.js)
function cameraFile(code){
  const L=['0001101','0011001','0010011','0111101','0100011','0110001','0101111','0111011','0110111','0001011'],PAR=['LLLLLL','LLGLGG','LLGGLG','LLGGGL','LGLLGG','LGGLLG','LGGGLL','LGLGLG','LGLGGL','LGGLGL'];
  const inv=s=>s.replace(/./g,c=>c==='1'?'0':'1'),enc=(d,k)=>k==='L'?L[d]:k==='R'?inv(L[d]):[...inv(L[d])].reverse().join('');
  let m='101';for(let i=0;i<6;i++)m+=enc(code[i+1],PAR[code[0]][i]);m+='01010';for(let i=7;i<13;i++)m+=enc(code[i],'R');m+='101';
  const W=1280,H=720,u=5,x0=(W-95*u)>>1,Y=Buffer.alloc(W*H,235);
  for(let y=230;y<490;y++)for(let i=0;i<95;i++)if(m[i]==='1')Y.fill(16,y*W+x0+i*u,y*W+x0+(i+1)*u);
  const file=path.join(fs.mkdtempSync(path.join(os.tmpdir(),'kn-')),'cam.y4m'),frame=Buffer.concat([Buffer.from('FRAME\n'),Y,Buffer.alloc(W*H/2,128)]);
  fs.writeFileSync(file,Buffer.concat([Buffer.from(`YUV4MPEG2 W${W} H${H} F10:1 Ip A1:1 C420\n`),frame,frame]));return file;
}
const MILK={status:'success',code:CODE,product:{code:CODE,product_name_de:'Ja! Natürlich Bio Vollmilch 3,6 %',brands:'Ja! Natürlich',quantity:'1 l',product_quantity:1000,product_quantity_unit:'ml',serving_size:'200 ml',nutriments:{'energy-kcal_100g':66,'fat_100g':3.6,'carbohydrates_100g':4.8,'proteins_100g':3.3,'salt_100g':0.13}}};
const SIZES=[[393,670],[375,667],[390,844],[430,932]];
(async()=>{
  const w=await world({shots:process.argv[2],args:['--use-file-for-fake-video-capture='+cameraFile(CODE)]});let code=0;
  const ready=async p=>{await p.addStyleTag({url:w.url+'phone-scan.css'});await p.evaluate(()=>App.redraw())};
  const open=async(name,o={})=>{const p=await w.device(name,{width:393,height:670,sync:false,sheet:false,...o});
    await p.route(/openfoodfacts\.org\/api/,r=>r.request().url().includes(CODE)?r.fulfill({contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify(MILK)}):r.fallback());await ready(p);return p};
  const b=(p,name)=>p.getByRole('button',{name,exact:true});
  const state=p=>p.evaluate(()=>Store.state),vals=(p,t)=>p.evaluate(t=>Object.values(Store.state[t]),t);
  const camBox=p=>p.locator('.scn-cam').evaluate(e=>{const r=e.getBoundingClientRect();return[Math.round(r.top),Math.round(r.height)]});
  const still=async(p,what)=>assert.ok(await p.evaluate(()=>document.documentElement.scrollHeight<=innerHeight+1),what+': the page does not scroll');
  const sound=async(p,what)=>{assert.deepEqual(await p.faults(),[],what);assert.deepEqual(p.errors,[],what)};
  const step=async(name,f)=>{if(process.env.ONLY&&!name.includes(process.env.ONLY))return;await f();console.log('ok   '+name)};
  try{
    await step('collect: one scan joins once, the camera stays, the list survives a reload, Move and Undo',async()=>{
      const p=await open('a',{hash:'#scan'});
      await p.getByText('Ja! Natürlich Bio Vollmilch 3,6 %').waitFor({timeout:30000});
      const at=await camBox(p);await p.waitForTimeout(2500);
      assert.equal(await p.locator('.scn-count output').innerText(),'1','the same code in view counts once');
      await b(p,'One more').click();assert.equal(await p.locator('.scn-count output').innerText(),'2');
      assert.deepEqual(await camBox(p),at);await still(p,'scan');await sound(p,'scan');await p.shot('card');
      await p.reload();await p.waitForFunction(()=>window.PhoneScan&&document.querySelector('.scn'));await ready(p);
      await b(p,'1 scanned, review').click();await p.getByText('new, check the values').waitFor();await p.shot('review');
      assert.equal(await p.locator('.sheet .scn-count output').innerText(),'2');
      await b(p,'Move 1 to Pantry').click();await p.locator('.toast',{hasText:'1 moved to Pantry'}).waitFor();
      assert.equal((await vals(p,'lots')).length,1);assert.equal((await vals(p,'foods')).length,1);
      await p.locator('.toast button',{hasText:'Undo'}).click();await until(async()=>(await p.evaluate(()=>KN.stock(Store.state,App.today()).length))===0,'undone');
      await b(p,'1 scanned, review').waitFor();
      // once the pack is known, one tap logs it
      await b(p,'1 scanned, review').click();await b(p,'Move 1 to Pantry').click();
      await p.evaluate(()=>{App.save('scan-items',null)});await p.reload();await p.waitForFunction(()=>document.querySelector('.scn'));await ready(p);
      await b(p,'Add to list').click();await until(async()=>(await vals(p,'shop')).length===1,'on the list');
      await sound(p,'quick')});
    await step('an unknown product waits and is named in the review; tick on the list',async()=>{
      const p=await open('b',{hash:'#scan'});await p.getByText('Ja! Natürlich Bio Vollmilch 3,6 %').waitFor({timeout:30000});
      await p.evaluate(()=>App.run({t:'shop.add',items:[{name:'Vollmilch',q:1,u:'l'}]}));
      await b(p,'Type number or name').click();await p.getByLabel('Search for a food').fill('5901234123457');await p.keyboard.press('Enter');
      await p.getByText('Not in Open Food Facts').waitFor();await p.shot('unknown');
      await b(p,'2 scanned, review').click();await p.getByText('1 unknown product (5901234123457) stays here').waitFor();await p.shot('review-unknown');
      await b(p,'Tick on the list').click();await until(async()=>(await vals(p,'shop'))[0].checked,'ticked');
      await b(p,'1 scanned, review').waitFor();await sound(p,'tick')});
    await step('a purpose wins over the last mode and is not remembered',async()=>{
      const p=await open('c',{hash:'#scan'});
      await p.getByRole('radio',{name:'Receipt'}).check();await p.getByText('Take photo of receipt').waitFor();await still(p,'receipt mode');await p.shot('mode-receipt');await sound(p,'receipt mode');
      const at=await camBox(p);await p.getByRole('radio',{name:'Food'}).check();await b(p,'Log food by name').waitFor();assert.deepEqual(await camBox(p),at,'the camera keeps its size');await p.shot('mode-food');await sound(p,'food mode');
      await p.evaluate(()=>{App.scanFor={meal:'dinner',d:App.today(),label:'Adding to dinner',back:'#today'};App.go('#scan')});
      await p.getByText('Adding to dinner').waitFor();await p.getByText('Hold the barcode inside the frame.').waitFor();await p.shot('for-dinner');
      await p.getByRole('button',{name:'Values are right'}).click({timeout:30000});await p.getByRole('button',{name:'Log as eaten'}).waitFor();
      await p.getByRole('button',{name:'Close'}).click();await p.evaluate(()=>App.go('#today'));await p.evaluate(()=>App.go('#scan'));
      await p.getByRole('button',{name:'Log food by name'}).waitFor();await sound(p,'purpose')});
    await step('receipt: matching, joined with what was moved by hand, one button, picture kept, Undo',async()=>{
      const p=await open('d',{hash:'#shopping'});
      await p.evaluate(()=>{App.run({t:'shop.add',items:[{name:'Milch',q:1,u:'l'},{name:'Butter',q:250,u:'g'},{name:'Bananen',q:4,u:'pc'},{name:'Reis',q:500,u:'g'}]});
        const s=Object.values(Store.state.shop),id=n=>s.find(i=>i.name===n);App.run(Buying.buyOp(id('Milch')));App.run({t:'shop.check',itemId:id('Butter').id,checked:true})});
      await p.go('#receipt');await p.getByText('Take photo').first().waitFor();await p.shot('receipt-empty');await sound(p,'receipt empty');
      const png=await p.evaluate(()=>{const c=document.createElement('canvas');c.width=600;c.height=1200;const x=c.getContext('2d');x.fillStyle='#eee';x.fillRect(0,0,600,1200);x.fillStyle='#222';for(let y=60;y<1100;y+=60)x.fillRect(60,y,480,16);return c.toDataURL('image/jpeg')});
      await p.getByLabel('Take photo').setInputFiles({name:'r.jpg',mimeType:'image/jpeg',buffer:Buffer.from(png.split(',')[1],'base64')});
      await p.getByText('Photo kept for this receipt').waitFor();await p.shot('receipt-held');
      assert.equal((await vals(p,'media')).length,0,'nothing stored before confirming');
      const today=await p.evaluate(()=>App.today().split('-').reverse().join('.'));
      await p.getByLabel('Text of the receipt').fill(['BILLA AG','BIO MILCH 1L   1,29 B','BUTTER 250G   2,79 B','SCHOKOLADE   1,99 B','PFAND EINWEG   0,25 A','SUMME   6,32','Datum: '+today+' 12:00'].join('\n'));
      await b(p,'Read this text').click();
      await p.getByText('2 matching, 1 additional, 2 still missing, €\u202f6.32 total').waitFor();await p.getByText('moved to Pantry by hand today, only the price is added').waitFor();
      await p.shot('receipt-check');await sound(p,'receipt check');
      await p.getByRole('button',{name:'Change BIO MILCH 1L'}).click();await p.getByText('Same purchase').waitFor();await p.shot('receipt-line');await p.getByRole('button',{name:'Close'}).click();
      const lots=(await vals(p,'lots')).length;
      await b(p,'Move 2 to Pantry').scrollIntoViewIfNeeded();await p.shot('receipt-bottom');
      await b(p,'Move 2 to Pantry').click();await p.locator('.toast',{hasText:'spent'}).waitFor();
      let st=await state(p);
      const buys=Object.values(st.buys),milk=buys.filter(x=>/milch/i.test(x.name));
      assert.equal(milk.length,1,'the milk is one purchase');assert.equal(milk[0].cents,129);
      assert.equal(await p.evaluate(()=>KN.stock(Store.state,App.today()).filter(s=>/milch/i.test(s.lot.name)).length),1,'and one stock');
      assert.ok(Object.values(st.shop).find(i=>i.name==='Butter').bought);
      await until(async()=>(await vals(p,'media')).length===1,'the picture is kept');assert.equal((await vals(p,'media'))[0].kind,'receipt');
      await p.shot('receipt-done');
      await p.locator('.toast button',{hasText:'Undo'}).click();await until(async()=>(await vals(p,'media')).length===0,'picture gone with Undo');
      st=await state(p);assert.ok(!Object.values(st.shop).find(i=>i.name==='Butter').bought);assert.equal(Object.values(st.buys)[0].cents,null);
      await sound(p,'receipt done');
    });
    await step('a meal in a photo: only on the button, amounts to correct, logged as an estimate',async()=>{
      const p=await open('e',{hash:'#scan'});
      await p.evaluate(()=>{window.asked=0;window.HOST={photos:true,ask:async()=>{window.asked++;return 'KN1 '+JSON.stringify({kind:'haul',store:null,d:null,time:null,total:null,items:[{name:'Apfel',count:2},{name:'Reis',count:1,q:200,u:'g'},{name:'Mystery stew',count:1}]})}};App.redraw()});
      await p.getByRole('radio',{name:'Food'}).check();
      const png=await p.evaluate(()=>{const c=document.createElement('canvas');c.width=800;c.height=600;const x=c.getContext('2d');x.fillStyle='#a63';x.fillRect(0,0,800,600);return c.toDataURL('image/jpeg')});
      await p.getByLabel('Take photo of the meal').setInputFiles({name:'m.jpg',mimeType:'image/jpeg',buffer:Buffer.from(png.split(',')[1],'base64')});
      await b(p,'Let Claude look at this photo').waitFor();assert.equal(await p.evaluate(()=>window.asked),0);await p.shot('food-photo');
      await b(p,'Let Claude look at this photo').click();await b(p,'Log 3 as eaten').waitFor();await p.shot('food-estimate');await sound(p,'estimate');
      assert.equal((await vals(p,'diary')).length,0);await b(p,'Log 3 as eaten').click();await until(async()=>(await vals(p,'diary')).length===3,'logged')});
    await step('every size, filled and dark: one screen, nothing cut',async()=>{
      for(const [width,height] of SIZES){
        const p=await open(`s${width}x${height}`,{width,height,hash:'#scan',example:true,dark:height===844});
        await p.getByRole('button',{name:/scanned, review/}).waitFor({timeout:30000});await still(p,'filled '+width);await p.shot('filled');await sound(p,'filled '+width);
        await p.getByRole('radio',{name:'Receipt'}).check();await still(p,'receipt '+width);await p.shot('receipt-mode');
        const nav=await p.locator('#nav').evaluate(e=>e.getBoundingClientRect().top),dock=await p.locator('.scn-dock').evaluate(e=>e.lastElementChild.getBoundingClientRect().bottom);assert.ok(dock<=nav-8,'the dock is above the bar '+width);
        if(width===393){await p.go('#receipt');const today=await p.evaluate(()=>App.today().split('-').reverse().join('.'));
          await p.getByLabel('Text of the receipt').fill(['BILLA','BIO MILCH 1L  1,29 B','BANANEN  1,59 B','SPINAT 200G  1,99 B','TRAGETASCHE  0,30 A','SUMME  5,17','Datum: '+today].join('\n'));await b(p,'Read this text').click();
          await p.locator('.rcp-line').waitFor();await p.shot('example-check');await sound(p,'example check')}
      }});
  }catch(e){code=1;console.log('FAIL',e)}
  await w.close();process.exit(code);
})();
