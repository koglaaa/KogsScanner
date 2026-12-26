// Main loop in a real browser, with Open Food Facts mocked. No real network.
// NODE_PATH=/opt/node-tools/node_modules node nutrition/tests/e2e.js [folder for screenshots]
'use strict';
const http=require('http'),fs=require('fs'),path=require('path'),os=require('os'),assert=require('assert');
const {chromium}=require('playwright');
const ROOT=path.resolve(__dirname,'../..'),SHOTS=process.argv[2];
const MIME={html:'text/html',js:'text/javascript',mjs:'text/javascript',css:'text/css',png:'image/png',woff2:'font/woff2',webmanifest:'application/manifest+json'};
const CHICK='4000521006419',CODE='9001234567896',CAMERA='4006381333931',UNKNOWN='5901234123457',DOWN='4000417025005';

const product=(code,x)=>({status:'success',code,product:{code,product_name_de:'Clever Haferflocken zart',brands:'Clever',quantity:'500 g',product_quantity:500,product_quantity_unit:'g',serving_size:'50 g',allergens_tags:['en:gluten'],
  nutriments:{'energy-kcal_100g':372,'fat_100g':7,'saturated-fat_100g':1.3,'carbohydrates_100g':58.7,'sugars_100g':0.7,'proteins_100g':13.5,'salt_100g':0},...x}});
const PRODUCTS={[CODE]:product(CODE),[CAMERA]:product(CAMERA,{product_name_de:'Ja! Natürlich Bio Vollmilch 3,6 %',brands:'Ja! Natürlich',quantity:'1 l',product_quantity:1000,product_quantity_unit:'ml',serving_size:'200 ml',allergens_tags:['en:milk'],
  nutriments:{'energy-kcal_100g':66,'fat_100g':3.6,'carbohydrates_100g':4.8,'sugars_100g':4.8,'proteins_100g':3.3,'salt_100g':0.13}})};

// a still video of one barcode, for Chrome's fake camera
function cameraFile(code){
  const L=['0001101','0011001','0010011','0111101','0100011','0110001','0101111','0111011','0110111','0001011'],PAR=['LLLLLL','LLGLGG','LLGGLG','LLGGGL','LGLLGG','LGGLLG','LGGGLL','LGLGLG','LGLGGL','LGGLGL'];
  const inv=s=>s.replace(/./g,c=>c==='1'?'0':'1'),enc=(d,k)=>k==='L'?L[d]:k==='R'?inv(L[d]):[...inv(L[d])].reverse().join('');
  let m='101';for(let i=0;i<6;i++)m+=enc(code[i+1],PAR[code[0]][i]);m+='01010';for(let i=7;i<13;i++)m+=enc(code[i],'R');m+='101';
  const W=1280,H=720,u=5,x0=(W-95*u)>>1,Y=Buffer.alloc(W*H,235);
  for(let y=230;y<490;y++)for(let i=0;i<95;i++)if(m[i]==='1')Y.fill(16,y*W+x0+i*u,y*W+x0+(i+1)*u);
  const file=path.join(fs.mkdtempSync(path.join(os.tmpdir(),'kn-')),'cam.y4m'),frame=Buffer.concat([Buffer.from('FRAME\n'),Y,Buffer.alloc(W*H/2,128)]);
  fs.writeFileSync(file,Buffer.concat([Buffer.from(`YUV4MPEG2 W${W} H${H} F10:1 Ip A1:1 C420\n`),frame,frame]));return file;
}

PRODUCTS[CHICK]=product(CHICK,{product_name_de:'Clever Kichererbsen',quantity:'400 g',product_quantity:400,serving_size:'',allergens_tags:[],nutriments:{'energy-kcal_100g':118,'fat_100g':2.1,'carbohydrates_100g':16,'proteins_100g':6.4,'salt_100g':0.4}});

const server=http.createServer((q,r)=>{
  const f=path.join(ROOT,decodeURIComponent(new URL(q.url,'http://x').pathname).replace(/\/$/,'/index.html'));
  if(!f.startsWith(ROOT)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end()}
  r.writeHead(200,{'content-type':MIME[path.extname(f).slice(1)]||'application/octet-stream'});fs.createReadStream(f).pipe(r);
});

(async()=>{
  await new Promise(ok=>server.listen(0,'localhost',ok));
  const URL0=`http://localhost:${server.address().port}/nutrition/`;
  const browser=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--use-file-for-fake-video-capture='+cameraFile(CAMERA)]});
  const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,reducedMotion:'reduce',hasTouch:true,deviceScaleFactor:2,permissions:['camera'],acceptDownloads:true,timezoneId:'Europe/Vienna'});
  const errors=[],asked=[];
  // context.route also sees requests made while a service worker is active
  await ctx.route(/openfoodfacts\.org/,route=>{
    const u=new URL(route.request().url());asked.push(u.href);
    const json=(status,body)=>route.fulfill({status,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify(body)});
    if(u.pathname==='/search')return json(200,{hits:[{code:'9100000000014',brands:['xx:clever'],quantity:'400 g',product_name_de:'Clever Passierte Tomaten',nutriments:{'energy-kcal_100g':28,'proteins_100g':1.4}}]});
    const code=u.pathname.split('/').pop();
    if(code===DOWN)return route.fulfill({status:503,contentType:'text/html',headers:{'access-control-allow-origin':'*'},body:'<h1>busy</h1>'});
    return PRODUCTS[code]?json(200,PRODUCTS[code]):json(404,{status:'failure',result:{id:'product_not_found'}});
  });
  const page=await ctx.newPage();page.setDefaultTimeout(8000);
  page.on('pageerror',e=>errors.push('page: '+e.message));
  page.on('console',m=>{if(m.type()==='error'&&!/status of (404|503)|ERR_INTERNET_DISCONNECTED|ERR_FAILED/.test(m.text()))errors.push('console: '+m.text())});
  const b=(name,o={})=>page.getByRole('button',{name,exact:true,...o});
  const top=()=>page.locator('.back').last();
  const pick=name=>top().getByRole('radio',{name,exact:true}).check();
  const state=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('kogsnutrition-v1')||'null'));
  const go=h=>page.evaluate(h=>{location.hash=h},h);
  const toast=t=>page.locator('.toast',{hasText:t}).waitFor();
  const shot=async n=>{if(SHOTS){await page.waitForTimeout(250);await page.screenshot({path:path.join(SHOTS,n+'.png')})}};
  const typeCode=async c=>{await go('#scan');await page.getByLabel('Search for a food').fill(c);await page.keyboard.press('Enter')};
  const noShift=async(act,sel)=>{const y=()=>page.locator(sel).first().evaluate(e=>e.getBoundingClientRect().top);const a=await y();await act();assert.equal(await y(),a,'layout moved: '+sel)};
  // ONLY='inside Morrow' runs the steps with that name alone (those that have a page of their own)
  const step=async(name,f)=>{if(process.env.ONLY&&!name.includes(process.env.ONLY))return;try{await f();console.log('ok   '+name)}catch(e){console.log('FAIL '+name);if(SHOTS)await page.screenshot({path:path.join(SHOTS,'FAIL.png')});throw e}};

  try{
    await step('setup: keys, skip, back, draft survives a reload',async()=>{
      await page.goto(URL0);await page.getByText('Scan it, store it').waitFor();await shot('setup-start');
      await b('Answer the questions').click();await page.getByText('What should the app help with?').waitFor();
      for(const k of ['1','2','3','4'])await page.keyboard.press(k);await shot('setup-many');await b('Next').click();
      await page.keyboard.press('2'); // 3 times
      await page.getByText('How many portions').waitFor();await b('Back').click();
      await page.getByRole('button',{name:/3 times/,pressed:true}).waitFor();await b('Skip').click();await b('Back').click();
      await page.getByLabel(/Another number/).fill('3');await b('Use this').click();
      await page.reload();await page.getByText('How many portions').waitFor();await shot('setup-question');
      await page.keyboard.press('3');await page.keyboard.press('4');await page.keyboard.press('2');await page.keyboard.press('2');
      await page.getByText('Where do you shop?').waitFor();await page.keyboard.press('2');await page.keyboard.press('3');await b('Next').click();
      await page.keyboard.press('2');await page.getByText('Which values').waitFor();await page.keyboard.press('2');
      await page.getByText('anything you avoid').waitFor();await b('Skip').click();await shot('setup-review');await b('Save answers').click();
      const p=(await state()).profile;assert.equal(p.cookPerWeek,3);assert.equal(p.batch,4);assert.deepEqual(p.stores,['Billa','Hofer']);assert.deepEqual(p.avoid,[]);assert.equal(p.track,'macros');
      await page.getByText('Nothing logged').first().waitFor();
      await go('#pantry');await page.getByRole('link',{name:'Add a receipt'}).waitFor();await shot('pantry-empty');
    });
    await step('typed barcode, confirm, pantry, eat, undo',async()=>{
      // the fake camera would otherwise read its own barcode in the middle of this step
      await page.evaluate(()=>{navigator.mediaDevices.getUserMedia=()=>Promise.reject(new DOMException('off','NotFoundError'))});
      await typeCode(CODE);await page.getByText('First time here').waitFor();
      assert.match(await top().innerText(),/Fibre\s+No value/);await shot('product-new');
      await b('Values are right').click();await pick('To pantry');
      await top().getByText('500 g').first().waitFor();await shot('product-pantry');
      await b('Put in the pantry').click();await toast('Added to pantry');
      await page.locator('.finder').getByRole('button',{name:/Haferflocken/}).click(); // the known product: one tap, amount ready
      await top().getByText('1 serving (50 g): 186 kcal, 6.8 g protein').waitFor();
      const amount=top().getByLabel('Amount');
      await noShift(()=>amount.fill('1,5'),'.sheet .amount');await top().getByText('279 kcal').waitFor();
      await amount.fill('1');await shot('product-eat');await b('Log as eaten').click();await toast('Added to');
      let s=await state();const sum=()=>Object.values(s.moves).reduce((a,m)=>a+m.q,0);
      assert.equal(sum(),450);assert.equal(Object.keys(s.diary).length,1);
      await b('Undo').click();await toast('Undone');s=await state();assert.equal(sum(),500);assert.equal(Object.keys(s.diary).length,0);
      await page.locator('.finder').getByRole('button',{name:/Haferflocken/}).click();await b('Log as eaten').click();await toast('Added to');
      s=await state();assert.equal(sum(),450);
      await page.evaluate(()=>{delete navigator.mediaDevices.getUserMedia});
    });
    await step('live camera reads a barcode by itself on #scan',async()=>{
      await go('#today');await go('#scan');await page.getByText('First time here').waitFor({timeout:20000});
      assert.match(await top().innerText(),/Vollmilch/);await b('Values are right').click();
      await pick('To pantry');await pick('Fridge');await pick('Use by');
      await top().getByLabel('Date',{exact:true}).fill(await page.evaluate(()=>KN.addDays(KN.ymd(new Date()),2)));
      await b('Put in the pantry').click();await toast('Added to pantry');await shot('scan');
      await page.waitForTimeout(1200);assert.equal(await page.locator('.back').count(),0,'the same pack must not count twice');
    });
    await step('unknown barcode: own label form keeps the number',async()=>{
      await typeCode(UNKNOWN);await page.getByText('not in Open Food Facts').waitFor();
      await top().getByLabel('Name').fill('Kürbiskernöl vom Hof');await top().getByLabel(/Pack size/).fill('0,5 l');
      await pick('100 ml');await top().getByLabel('Energy').fill('828');await top().getByLabel(/^Fat/).fill('92,0');
      await shot('label-form');await b('Save food').click();await top().getByRole('radio',{name:'Eat'}).waitFor();
      const f=Object.values((await state()).foods).find(f=>f.code===UNKNOWN);
      assert.equal(f.n.fat,92);assert.equal(f.n.protein,null);assert.deepEqual(f.pack,{q:500,u:'ml'});assert.equal(f.per,'ml');
      await page.keyboard.press('Escape');assert.equal(await page.locator('.back').count(),0);
    });
    await step('service down, wrong digit and shop code are said differently',async()=>{
      await typeCode(DOWN);await page.getByText('not reachable at the moment').waitFor();await page.keyboard.press('Escape');
      await typeCode('9001234567890');await toast('check digit');
      await typeCode('2012345678903'.slice(0,12)+await page.evaluate(()=>[...Array(10).keys()].find(d=>KN.checkCode('201234567890'+d).ok)));
      await page.getByText('shop’s own code').waitFor();await page.keyboard.press('Escape');
    });
    await step('search online only on submit',async()=>{
      const n=asked.length;await go('#scan');await page.getByLabel('Search for a food').fill('passierte');await page.waitForTimeout(300);assert.equal(asked.length,n);
      await page.keyboard.press('Enter');await page.getByRole('button',{name:/Passierte Tomaten/}).click();await b('Values are right').click();await page.keyboard.press('Escape');
    });
    await step('Today: basic food, quick entry, partial sums, copy, edit',async()=>{
      await go('#today');await b('Add to breakfast').click();await top().getByLabel('Search for a food').fill('apfel');
      await top().getByRole('button',{name:/^Apple/}).click();await top().getByLabel('Amount').fill('150');await top().getByText('150 g: 78 kcal').waitFor();
      await pick('Breakfast');await b('Log as eaten').click();
      await b('Add to lunch').click();await shot('add-to-meal');await b('Type in calories').click();await top().getByLabel('Name').fill('Leberkäsesemmel');await top().getByLabel(/Energy/).fill('520');await top().getByRole('button',{name:'Add to lunch',exact:true}).click();
      await page.getByText('without a value for').first().waitFor();await page.locator('.hero dd',{hasText:'≥'}).first().waitFor();await shot('today');
      await page.getByRole('button',{name:/^Apple/}).click();await top().getByLabel('How much').or(top().getByLabel('Amount')).first().fill('300');await b('Save changes').click();
      const e=Object.values((await state()).diary).find(e=>e.name==='Apple');assert.equal(e.q,300);assert.equal(e.n.kcal,156);
      await b('Day after').click();await b('Add to breakfast').click();await b('Copy a past meal').click();await top().getByRole('button',{name:/Apple/}).click();await toast('Copied');
      await b('Undo').click();await b('Day before').click();
    });
    await step('recipe, cook, portions stored and eaten',async()=>{
      await go('#cook/new');await page.getByLabel('Name').fill('Haferbrei mit Milch');await page.getByLabel('Total time').fill('15');
      await b('Search foods').click();await top().getByRole('button',{name:/Haferflocken/}).click();await page.getByLabel(/^Amount of Clever/).fill('200');
      await b('Search foods').click();await top().getByLabel('Search for a food').fill('vollmilch');await top().getByRole('button',{name:/Bio Vollmilch/}).click();await page.getByLabel(/^Amount of Ja/).fill('1200');
      await b('Type a name').click();await page.getByLabel('Ingredient 3',{exact:true}).fill('Salz');
      await page.getByLabel(/^Steps/).fill('Milch aufkochen.\nFlocken einrühren und 5 min köcheln lassen.\nVom Herd nehmen, 1 min ziehen lassen.');await shot('recipe-edit');
      await b('Save recipe').click();await page.getByText('200 ml missing').waitFor();await shot('recipe');
      await page.getByRole('button',{name:/missing items? on the shopping list/}).click();await toast('on the shopping list');
      await b('Less: portions').click();await page.getByText('Ingredients for 3').waitFor();
      await page.getByRole('link',{name:'Start cooking'}).click();await page.getByText('Get ready').waitFor();
      await b('Next step').click();await b('Next step').click();await page.getByRole('button',{name:'Start 5 min'}).click();await page.getByText('4:5').waitFor();await shot('cook-step');
      await b('Next step').click();await b('Finish cooking').click();await page.getByText('What did you use?').waitFor();
      await page.getByText('Not counted, because').waitFor();await shot('cook-finish');
      await top().getByText('left to store').waitFor();await b('Save this meal').click();await toast('Cooked');
      const s=await state(),l=Object.values(s.lots).find(l=>l.kind==='batch');assert.ok(Math.abs(l.n.kcal-384)<.01,'kcal per portion '+l.n.kcal);assert.equal(l.n.fibre,null);
      const left=id=>Object.values(s.moves).filter(m=>m.lotId===id).reduce((a,m)=>a+m.q,0);assert.equal(left(l.id),1); // 3 made, 1 me, 1 other
      assert.equal(left(Object.values(s.lots).find(x=>/Hafer/.test(x.name)&&x.kind==='food').id),300);
      await go('#today');await b('Add to snack').click();await top().getByRole('button',{name:/Haferbrei/}).click();await b('Log as eaten').click();await toast('Added to snack');
    });
    await step('diary: one portion of a recipe or a pantry item, nothing deducted twice',async()=>{
      const total=(x,re,k='food')=>Object.values(x.moves).filter(m=>x.lots[m.lotId]?.kind===k&&re.test(x.lots[m.lotId].name)).reduce((a,m)=>a+m.q,0);
      const before=await state(),oats=total(before,/Hafer/);
      await go('#today');await b('Add to lunch').click();await pick('Recipes');await shot('add-recipes');
      await top().getByRole('button',{name:/^Haferbrei/}).click();await top().getByText('No cooked portions at home').waitFor();assert.equal(await top().getByLabel('Amount').inputValue(),'1');await shot('add-recipe-portion');
      await b('Log as eaten').click();await toast('Added to lunch');
      let s=await state();const e=Object.values(s.diary).find(e=>e.recipeId);assert.equal(e.q,1);assert.equal(e.meal,'lunch');assert.equal(e.n.fibre,null);assert.ok(e.n.kcal>0);
      assert.equal(Object.keys(s.moves).length,Object.keys(before.moves).length);
      await b('Add to lunch').click();await pick('Pantry');await shot('add-pantry');
      await top().getByRole('button',{name:/Haferflocken/}).click();const q=+await top().getByLabel('Amount').inputValue();await top().getByText(/^Leaves .* in the/).waitFor();await shot('add-pantry-portion');
      await b('Log as eaten').click();await toast('Added to lunch');s=await state();assert.ok(q>0&&total(s,/Hafer/)<oats,'oats taken once');const now=total(s,/Hafer/);
      await page.getByRole('button',{name:/Haferflocken/}).first().click();await b('Delete entry').click();await toast('stock put back');assert.equal(total(await state(),/Hafer/),oats);assert.ok(now<oats);
      await b('Add to dinner').click();await top().getByLabel('Search for a food').fill('haferbrei');await top().getByRole('button',{name:/^Haferbrei/}).click();await b('I just cooked it').click();
      await page.getByText('What did you use?').waitFor();await b('Save this meal').click();await toast('Cooked');assert.match(page.url(),/#today$/);
      s=await state();const taken=oats-total(s,/Hafer/),d=Object.values(s.diary).filter(e=>!before.diary[e.id]&&e.meal==='dinner');assert.equal(d.length,1);assert.equal(d[0].moveIds.length,1);assert.ok(taken>0);
      const rest=total(s,/Haferbrei/,'batch');assert.ok(rest>0);
      await b('Add to snack').click();await pick('Recipes');await top().getByRole('button',{name:/^Haferbrei/}).click();await top().getByLabel('Take it from').waitFor();await shot('add-cooked-portion');
      await b('Log as eaten').click();await toast('Added to snack');s=await state();assert.equal(total(s,/Haferbrei/,'batch'),rest-1);assert.equal(oats-total(s,/Hafer/),taken);
      await page.evaluate(x=>localStorage.setItem('kogsnutrition-v1',x),JSON.stringify(before));await page.reload(); // the next steps count on the earlier stock
    });
    await step('shopping, tick, bought, pantry',async()=>{
      await go('#shopping');const q=page.getByLabel('Add to the list');
      for(const x of ['3 Zitronen','Topfen 250 g','Schwarzbrot']){await q.fill(x);await page.keyboard.press('Enter')}
      await page.getByRole('button',{name:'Change Topfen'}).waitFor();
      await noShift(()=>page.getByLabel('Topfen',{exact:true}).check(),'.row:has([aria-label="Change Schwarzbrot"])');await shot('shopping');
      assert.deepEqual((await page.locator('.phead h2').allTextContents()).slice(0,3),['Fruit & vegetables','Bread & bakery','Dairy & eggs']);
      assert.equal(Object.keys((await state()).buys).length,0);
      await b('Mark ticked as bought').click();await top().getByLabel('Price').fill('1,49');await pick('Hofer');await pick('Fridge');await shot('bought');await b('Save purchase').click();await toast('added to pantry');
      const s=await state(),buy=Object.values(s.buys)[0];assert.equal(buy.cents,149);assert.equal(buy.store,'Hofer');assert.ok(Object.values(s.lots).some(l=>l.name==='Topfen'&&l.loc==='fridge'));
    });
    await step('pantry: split to the freezer, throw away, dates',async()=>{
      await go('#pantry');await page.getByText('Best before').or(page.getByText('No date')).first().waitFor();await shot('pantry');
      await page.getByRole('button',{name:/Haferflocken/}).click();await shot('pantry-item');await b('Move: Place').click();
      await top().getByLabel('How much').fill('100');await b('Move').last().click();await toast('Moved 100 g to freezer');
      await b('Throw away').click();await top().getByLabel('How much').fill('50');await b('Throw away').last().click();await toast('Threw away 50 g');await page.keyboard.press('Escape');
      assert.equal(await page.getByRole('button',{name:/Haferflocken/}).count(),2);
    });
    await step('scan into a recipe and into a meal; read a photo',async()=>{
      await go('#cook/new');await page.getByLabel('Name').fill('Kakao');await b('Scan barcode').click();
      await b('Add to the recipe').waitFor({timeout:20000});await top().getByLabel('Amount').fill('250');await b('Add to the recipe').click();
      await page.waitForURL(/#cook\/new$/);assert.equal(await page.getByLabel(/^Amount of Ja/).inputValue(),'250');assert.equal(await page.getByLabel('Name').inputValue(),'Kakao');
      await b('Leave without saving').click();
      await go('#today');await b('Add to dinner').click();await b('Scan barcode').click();await page.getByText('Adding to dinner').waitFor();
      await top().getByRole('radio',{name:'Dinner',checked:true}).waitFor({timeout:20000});
      await b('Log as eaten').click();await toast('Added to dinner');await page.waitForURL(/#today$/);await b('Undo').click();
      await go('#scan');await page.locator('.back').waitFor({timeout:20000});await page.keyboard.press('Escape');await b('Stop').click();
      const png=await page.evaluate(async()=>{const c=document.createElement('canvas');c.width=1200;c.height=600;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,1200,600);x.fillStyle='#000';
        // EAN-8 40123455
        const L=['0001101','0011001','0010011','0111101','0100011','0110001','0101111','0111011','0110111','0001011'],d='40123455',inv=s=>s.replace(/./g,q=>q==='1'?'0':'1');
        const m='101'+[...d.slice(0,4)].map(q=>L[q]).join('')+'01010'+[...d.slice(4)].map(q=>inv(L[q])).join('')+'101';[...m].forEach((q,i)=>{if(q==='1')x.fillRect(200+i*11,120,11,360)});return c.toDataURL().split(',')[1]});
      await page.locator('.stage input[type=file]').setInputFiles({name:'p.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});await page.getByText('Barcode 40123455').waitFor();await page.keyboard.press('Escape');
    });
    // ---- receipts: invented shop data only ----
    const maker=await (await browser.newContext()).newPage();
    const pdf=async(lines,x={})=>{await maker.setContent('<pre style="font:12px monospace">'+lines.join('\n')+'</pre>');return maker.pdf({width:'80mm',height:'200mm',...x})};
    const line=(n,p)=>n.padEnd(26)+p.padStart(8);
    const slip=(day,...items)=>['BILLA','Testgasse 1','',...items.map(([n,p])=>/^\d/.test(p)?line(n,p):n),line('SUMME EUR',(items.reduce((a,[,p])=>a+Math.round(parseFloat(p.replace(',','.'))*100||0),0)/100).toFixed(2).replace('.',',')),line('BANKOMAT','99,99'),`Datum: ${day}  Zeit: 17:42`];
    const day=n=>page.evaluate(n=>{const [y,m,d]=KN.addDays(KN.ymd(new Date()),n).split('-');return `${d}.${m}.${y}`},n);
    const give=(...f)=>page.locator('.ways input[type=file]').setInputFiles(f.map(([name,buffer])=>({name,mimeType:'application/pdf',buffer})));
    const stockOf=(s,re)=>Object.values(s.lots).filter(l=>re.test(l.name)).map(l=>[Object.values(s.moves).filter(m=>m.lotId===l.id).reduce((a,m)=>a+m.q,0),l.unit,!!l.foodId,l.loc]).filter(x=>x[0]>.001); // undone stock stays as a record at zero
    let first;
    await step('PDF receipt: review, correct, pantry and spending, one undo',async()=>{
      first=await pdf(slip(await day(-1),['KICHERERB. 400G 2 x 0,89','1,78 A'],['SAUERRAHM 250G','1,19 A'],['TK ERBSEN 450G','1,99 A'],['TRAGETASCHE','0,25 B'],['BANANEN','1,60 A']));
      await go('#pantry');await page.getByRole('link',{name:'Add a receipt'}).click();await page.getByText('Receipt as a PDF').waitFor();await shot('receipt-ways');
      const n0=await state();await give(['billa.pdf',first]);await page.getByText('Adds up to the total').waitFor({timeout:20000});await shot('receipt-review');
      await b('Add 4 items to the pantry').waitFor();assert.ok(!await page.getByLabel('TRAGETASCHE into the pantry').isChecked());
      await noShift(()=>page.getByLabel('BANANEN into the pantry').uncheck(),'.row:has([aria-label="Change BANANEN"])');await b('Add 3 items to the pantry').waitFor();await page.getByLabel('BANANEN into the pantry').check();
      await page.getByRole('button',{name:'Change SAUERRAHM 250G'}).click();await shot('receipt-item');await top().getByLabel('Price in euros').fill('1,69');await b('Save changes').click();
      await page.getByText(/0\.50 too much, please check/).waitFor();
      await page.getByRole('button',{name:'Change SAUERRAHM 250G'}).click();await top().getByLabel('Price in euros').fill('1,19');await b('Save changes').click();await page.getByText('Adds up to the total').waitFor();
      await b('Add 4 items to the pantry').click();await toast('4 items in the pantry');await page.waitForURL(/#pantry$/);await shot('pantry-after-receipt');
      let s=await state();assert.deepEqual(stockOf(s,/KICHERERB/),[[800,'g',false,'pantry']]);assert.equal(stockOf(s,/SAUERRAHM/)[0][3],'fridge');assert.equal(stockOf(s,/ERBSEN/)[0][3],'freezer');assert.equal(stockOf(s,/TRAGE/).length,0);
      const cents=s=>Object.values(s.buys).filter(b=>b.rid).reduce((a,b)=>a+b.cents,0);assert.equal(cents(s),681);assert.ok(Object.values(s.buys).filter(b=>b.rid).every(b=>b.store==='Billa'));
      await b('Undo').click();await toast('Undone');s=await state();assert.equal(cents(s),0);const full=s=>{const m={};for(const x of Object.values(s.moves))m[x.lotId]=(m[x.lotId]||0)+x.q;return Object.keys(m).filter(k=>m[k]>.001).sort()};assert.deepEqual(full(s),full(n0));
      await go('#receipt');await give(['billa.pdf',first]);await b('Add 4 items to the pantry').click();await toast('in the pantry');
    });
    await step('the same receipt twice; protected, empty and wrong files are said plainly',async()=>{
      const n=Object.keys((await state()).buys).length;
      await go('#receipt');await give(['billa.pdf',first]);await page.getByText('already in the app').waitFor();await b('Add it a second time').waitFor();await shot('receipt-again');await b('Discard').click();
      await give(['a.pdf',first],['b.pdf',first]);await page.getByText('1 of 2').waitFor();await b('Skip receipt').click();await page.getByText('2 of 2').waitFor();await b('Discard').click();
      await maker.setContent('<div style="width:80px;height:80px;background:#888"></div>');const picture=await maker.pdf();
      await give(['bild.pdf',picture]);await page.getByText('only a picture').waitFor();await shot('receipt-picture');
      await give(['kaputt.pdf',Buffer.from('%PDF-1.7 nothing here')],['bild.pdf',picture]);await page.getByText('kaputt.pdf: This PDF is damaged').waitFor();await page.getByText('bild.pdf: This PDF is only').waitFor();
      assert.equal(Object.keys((await state()).buys).length,n);
    });
    await step('reader link: only claude.ai, kept on the device; pasted photo result fills the pantry without spending',async()=>{
      await page.getByRole('link',{name:/Take a photo of a receipt/}).click();const link=page.getByLabel('Link to your receipt reader');
      await link.fill('https://claude.ai.example.org/x');await b('Save link').click();await page.getByText('Only an address').waitFor();await shot('reader-link');
      await link.fill('https://claude.ai/public/artifacts/0000');await b('Save link').click();await page.waitForURL(/#receipt$/);
      assert.equal(await page.getByRole('link',{name:/Take a photo of a receipt/}).getAttribute('href'),'https://claude.ai/public/artifacts/0000');assert.ok(!JSON.stringify(await state()).includes('claude.ai'));
      const n=Object.keys((await state()).buys).length,haul='KN1 '+JSON.stringify({kind:'haul',store:null,d:null,time:null,total:null,items:[{name:'Paprika rot',count:3,q:null,u:null,price:null},{name:'Naturjoghurt <b>',count:1,q:500,u:'g',price:null}]});
      await ctx.grantPermissions(['clipboard-read','clipboard-write','camera']);await page.evaluate(t=>navigator.clipboard.writeText(t),haul);
      await b('Paste copied list').click();await page.getByText('Groceries in the photo').waitFor();await shot('haul-review');await b('Add 2 items to the pantry').click();await toast('2 items in the pantry');
      const s=await state();assert.equal(Object.keys(s.buys).length,n);assert.deepEqual(stockOf(s,/Paprika/),[[3,'pc',false,'pantry']]);assert.equal(stockOf(s,/Naturjoghurt <b>/)[0][3],'fridge');
      // the reader hands the list over in the address: checked first, nothing saved, gone from the address
      const before=JSON.stringify(await state());await go('#receipt/'+encodeURIComponent(haul));await page.getByText('Groceries in the photo').waitFor();
      assert.equal(await page.evaluate(()=>location.hash),'#receipt');assert.equal(JSON.stringify(await state()),before);
      await go('#receipt/'+encodeURIComponent(haul));await toast('Finish this receipt first');await page.getByRole('button',{name:'Discard'}).click();
      await go('#receipt');await page.getByLabel('Text of the receipt').fill(haul.slice(0,60));await b('Read this text').click();await page.getByText('not complete').waitFor();
    });
    await step('second purchase makes a standard item; a scan links it; the next receipt knows the values',async()=>{
      assert.equal(await page.evaluate(()=>KN.standards(Store.state).length),0);
      await go('#receipt');await page.getByLabel('Text of the receipt').fill(slip(await day(0),['KICHERERB. 400G','0,89 A'],['SAUERRAHM 250G','1,19 A'],['UNKLAR 1,?9','x']).join('\n'));await b('Read this text').click();
      await page.getByText('Lines that could not be read').waitFor();await shot('receipt-unreadable');await page.getByRole('button',{name:/^Add as an item/}).click();await b('Close').click();
      await b('Add 2 items to the pantry').click();await toast('in the pantry');assert.equal(await page.evaluate(()=>KN.standards(Store.state).length),2);
      await go('#shopping');const chip=page.getByRole('button',{name:'KICHERERB. 400G',exact:true});await shot('shopping-standard');
      await noShift(()=>chip.click(),'.chips');await toast('added');assert.equal(await chip.getAttribute('aria-pressed'),'true');await chip.click();await toast('removed');
      await typeCode(CHICK);await b('Values are right').click();await page.getByText('Is this your “KICHERERB. 400G”?').waitFor();await shot('standard-ask');await b('Yes, link it').click();await toast('stored for good');
      await page.keyboard.press('Escape');let s=await state();const f=Object.values(s.foods).find(f=>f.code===CHICK);
      assert.deepEqual(stockOf(s,/KICHERERB|Kichererbsen/).map(x=>x.slice(0,3)),[[800,'g',true],[400,'g',true]]);assert.ok(Object.values(s.buys).filter(b=>/KICHERERB/.test(b.name)).every(b=>b.foodId===f.id));
      await typeCode(CHICK);await top().getByRole('radio',{name:'Eat'}).waitFor();await page.keyboard.press('Escape'); // asked only once
      await go('#receipt');await page.getByLabel('Text of the receipt').fill(slip(await day(0),['KICHERERB. 400G','0,95 A']).join('\n'));await b('Read this text').click();
      await page.getByText('Clever Kichererbsen, 118 kcal/100 g').waitFor();await page.getByText('standard item').waitFor();await shot('receipt-known');await b('Discard').click();
    });
    await step('pack or piece: guessed, marked as a guess, corrected with a size and remembered',async()=>{
      await go('#receipt');const read=async()=>{await page.getByLabel('Text of the receipt').fill(slip(await day(0),['SPECK','2,49 A'],['GURKE','0,79 A']).join('\n'));await b('Read this text').click()};
      await read();await page.getByText('1 pack (guess)').waitFor();await page.getByText('1 piece (guess)').waitFor();await page.getByRole('button',{name:'Change SPECK'}).click();await top().getByText('Guessed “pack”').waitFor();await shot('unit-review');await b('Close').click();
      await b('Add 2 items to the pantry').click();await toast('in the pantry');
      await page.getByRole('button',{name:/^SPECK/}).click();await page.getByText('Guess, size not known').waitFor();await shot('unit-lot');await b('Change: Counted in').click();await top().getByText('SPECK (').waitFor();await shot('unit-sheet');
      await top().getByLabel('One holds').fill('150 g');await b('Save and remember').click();await toast('Saved and remembered');assert.deepEqual(stockOf(await state(),/^SPECK/).map(x=>x.slice(0,2)),[[150,'g']]);await page.keyboard.press('Escape');
      await go('#today');await b('Add to snack').click();await pick('Pantry');await top().getByRole('button',{name:/^GURKE/}).click();await top().getByText('Uses up the last of it').waitFor();await page.keyboard.press('Escape');await page.keyboard.press('Escape');
      await go('#receipt');await page.getByLabel('Text of the receipt').fill(slip(await day(-1),['SPECK','2,59 A']).join('\n'));await b('Read this text').click();await page.getByText('150 g').first().waitFor();await b('Discard').click();
    });
    await step('pantry item without a food: link it for its values',async()=>{
      await go('#pantry');await page.getByRole('button',{name:/^BANANEN/}).click();await b('Add nutrition values').click();await top().getByLabel('Search for a food').fill('banane');await top().getByRole('button',{name:/^Banana/}).first().click();await toast('stored for good');
      assert.ok(Object.values((await state()).lots).find(l=>/banan/i.test(l.name)).foodId);await page.keyboard.press('Escape');
    });
    await step('cooking: scan takes the stock, asks the amount, and never lists it twice',async()=>{
      await go('#cook/new');await page.getByLabel('Name').fill('Kichererbsen-Curry');
      await b('Type a name').click();await page.getByLabel('Ingredient 1',{exact:true}).fill('Kichererbsen');await page.getByLabel(/^Amount of/).fill('400');
      await b('Save recipe').click();await page.getByRole('link',{name:'Start cooking'}).click();
      const scan=async()=>{await top().getByLabel('Search for a food').fill(CHICK);await page.keyboard.press('Enter')};
      await b('Scan item').click();await shot('cook-scan');
      await b('Add to this dish').waitFor({timeout:20000});assert.match(await top().innerText(),/Vollmilch/);await b('Close').last().click();assert.equal(await page.locator('.back').count(),0); // the camera by itself
      await page.evaluate(()=>{const m=navigator.mediaDevices;m.real=m.getUserMedia;m.getUserMedia=()=>Promise.reject(new DOMException('','NotFoundError'))}); // from here on typed numbers
      await b('Scan item').click();await scan();await b('Add to this dish').waitFor();await shot('cook-amount');
      assert.equal(await top().getByLabel('Used for').inputValue(),'0');await top().getByLabel('How much',{exact:true}).fill('350');await b('Add to this dish').click();await page.getByText('Taken: 350 g').waitFor();await shot('cook-taken');
      await b('Finish cooking').click();await page.getByText('What did you use?').waitFor();const amounts=top().getByLabel(/^Amount of/);
      assert.equal(await amounts.count(),1);assert.equal(await amounts.inputValue(),'350');
      await b('Scan another food').click();await scan();assert.equal(await top().getByLabel('How much',{exact:true}).inputValue(),'350');await top().getByLabel('How much',{exact:true}).fill('300');await b('Add to this dish').click();
      assert.equal(await amounts.count(),1);assert.equal(await amounts.inputValue(),'300');await shot('cook-finish-scan');await b('Save this meal').click();await toast('Cooked');
      const s=await state();assert.equal(stockOf(s,/KICHERERB|Clever Kichererbsen/).reduce((a,x)=>a+x[0],0),900);
      const l=Object.values(s.lots).find(l=>l.kind==='batch'&&/Curry/.test(l.name));assert.ok(l.n.kcal>0);await page.evaluate(()=>{const m=navigator.mediaDevices;m.getUserMedia=m.real});
    });
    await step('week: a purchase is corrected and deleted',async()=>{
      await go('#week');await page.evaluate(()=>0);if(!await page.getByRole('button',{name:/^Billa/}).count())await b('Week before').click();
      const n=Object.keys((await state()).buys).length;await page.getByRole('button',{name:/^Billa/}).click();await shot('week-buys');
      await top().getByRole('button',{name:/^SAUERRAHM/}).first().click();await top().getByLabel('Price in euros').fill('2,19');await shot('week-buy');await b('Save changes').click();await toast('Saved');
      assert.ok(Object.values((await state()).buys).some(b=>b.cents===219));await top().getByRole('button',{name:/^SAUERRAHM/}).first().click();await b('Delete this purchase').click();await toast('deleted from the spending');
      assert.equal(Object.keys((await state()).buys).length,n-1);await page.keyboard.press('Escape');
    });
    await step('a long receipt at every width',async()=>{
      const items=[...Array(30)].map((_,i)=>[['BIO HAFERDRINK UNGESUESST','FASCHIERTES GEMISCHT','GOUDA IN SCHEIBEN','TK SPINAT','SPAGHETTI'][i%5]+' '+(i+1)+' '+(i%2?'500G':'1L'),`${i%7+1},${10+i} A`]);
      for(const [w,hh,n] of [[320,640,'320'],[390,844,'390'],[1280,800,'wide']]){
        await page.setViewportSize({width:w,height:hh});await go('#receipt');if(await b('Discard').count())await b('Discard').click();
        for(const k of ['ways','review']){
          if(k==='review'){await page.getByLabel('Text of the receipt').fill(slip(await day(0),...items).join('\n'));await b('Read this text').click();await b('Add 30 items to the pantry').waitFor()}
          assert.deepEqual(await page.evaluate(()=>[...document.querySelectorAll('#shell *')].filter(e=>e.getBoundingClientRect().right>innerWidth+1&&!e.closest('.vh')).map(e=>e.className)),[]);await shot(n+'-receipt-'+k);
        }
      }
      if(SHOTS){await page.setViewportSize({width:390,height:844});await page.emulateMedia({colorScheme:'dark'});await shot('dark-receipt-review');await page.emulateMedia({colorScheme:'light'})}
      await page.setViewportSize({width:390,height:844});await b('Discard').click();
    });
    await step('sample recipes: added in one step, values shown, one undo',async()=>{
      const n=Object.keys((await state()).recipes).length;await go('#more/recipes');await b('Add 10 sample recipes').click();await toast('10 recipes added');await go('#cook');await page.locator('.card').first().waitFor();
      assert.equal(await page.locator('.card').count(),n+10);await shot('cook-samples');await page.getByRole('link',{name:/Gnocchi bowl with salmon/}).click();await page.getByText('Per portion').first().waitFor();
      await page.getByRole('button',{name:/missing items? on the shopping list/}).click();await toast('on the shopping list');await b('Undo').click();
    });
    await step('recipe picture: take, shrink, turn, change, remove, undo, reload; new recipe',async()=>{
      // a photo as a phone makes it: large, lying on its side with a note to turn it, and with more data than the app may keep
      const photo=await page.evaluate(async()=>{const c=document.createElement('canvas');c.width=2400;c.height=1600;const x=c.getContext('2d'),g=x.createLinearGradient(0,0,2400,1600);g.addColorStop(0,'#d9542b');g.addColorStop(1,'#37963f');x.fillStyle=g;x.fillRect(0,0,2400,1600);
        for(let i=0;i<9000;i++){x.fillStyle=`hsl(${i*47%360} 70% ${30+i%50}%)`;x.beginPath();x.arc(i*733%2400,i*379%1600,8+i%30,0,7);x.fill()}return c.toDataURL('image/jpeg',.95).split(',')[1]});
      const raw=Buffer.from(photo,'base64'),exif=Buffer.from('ffe1002245786966000049492a00080000000100120103000100000006000000000000'.padEnd(72,'0'),'hex');
      const file=f=>({name:'IMG_1.jpg',mimeType:'image/jpeg',buffer:f}),turned=Buffer.concat([raw.subarray(0,2),exif,raw.subarray(2)]);assert.equal(exif.length,36);
      const pic=id=>page.evaluate(async id=>{const d=Pictures.get(id);if(!d)return null;const i=new Image();i.src=d;await i.decode();return{len:d.length,w:i.naturalWidth,h:i.naturalHeight,exif:atob(d.split(',')[1]).includes('Exif')}},id);
      await go('#cook');const card=page.getByRole('link',{name:/Gnocchi bowl with salmon/});await card.click();const id=decodeURIComponent((await page.evaluate(()=>location.hash)).split('/')[1]);
      await page.getByText('Take or choose a picture').waitFor();await shot('picture-none');
      const put=(f,t)=>page.locator('.photo input[type=file]').last().setInputFiles(f);
      await noShift(async()=>{await put(file(turned));await toast('Picture saved on this device')},'.per');
      const a=await pic(id);assert.ok(a.len<=90000&&a.h<=720&&a.h>=480&&a.h===a.w*1.5&&!a.exif,JSON.stringify(a));await shot('picture');
      assert.ok(!JSON.stringify(await state()).includes('data:image')); // never in the saved document
      await page.getByRole('button',{name:'Show the whole picture'}).click();await top().getByAltText(/Picture of Gnocchi/).waitFor();await shot('picture-whole');await page.keyboard.press('Escape');
      await put({name:'x.jpg',mimeType:'image/jpeg',buffer:Buffer.from('no picture')});await toast('could not be read');assert.equal((await pic(id)).len,a.len);
      await noShift(async()=>{await b('Remove picture').click();await toast('Picture removed')},'.per');assert.equal(await pic(id),null);
      await b('Undo').click();await toast('Undone');assert.equal((await pic(id)).len,a.len);
      await put(file(raw));await toast('Picture saved');{const x=await pic(id);assert.ok(x.w>x.h)}
      await page.reload();await page.getByRole('button',{name:'Show the whole picture'}).waitFor();
      await go('#cook');assert.equal(await page.locator('.card .pic img').count(),1);await shot('picture-list');
      // a new recipe: the picture waits in the draft and is saved with it; leaving throws it away
      await go('#cook/new');await put(file(turned));await b('Remove picture').waitFor();await b('Leave without saving').click();assert.equal(await page.evaluate(()=>Pictures.count()),1);
      await go('#cook/new');await page.getByLabel('Name').fill('Bildtest');await put(file(turned));await b('Remove picture').waitFor();await shot('picture-edit');await b('Save recipe').click();await page.getByRole('button',{name:'Show the whole picture'}).waitFor();
      const nid=(await page.evaluate(()=>location.hash)).split('/')[1];{const x=await pic(nid);assert.ok(x.h>x.w)}
      // deleting: Undo finds the picture again; after the next start it is gone
      const del=async()=>{await go(`#cook/${nid}/edit`);await b('Delete this recipe').click();await toast('deleted')};
      await del();await b('Undo').click();await go('#cook/'+nid);await page.getByRole('button',{name:'Show the whole picture'}).waitFor();
      await del();await page.reload();await page.waitForFunction(()=>Pictures.count()===1);
    });
    await step('week',async()=>{await go('#week');await page.getByText('Thrown away').waitFor();await page.getByText('of',{exact:false}).first().waitFor();await shot('week')});
    let file;
    await step('sync: refuses other addresses, sends, receives, undo stays undone, off again',async()=>{
      const K='k'.repeat(64),U='https://script.google.com/macros/s/TEST/exec';let rev=0,data=null,down=false,bad=0;
      let pics={rev:0,data:null},noPics=false,picGets=0;
      const google=r=>{const q=JSON.parse(r.request().postData());if(down)return r.abort();
        if(q.app==='recipe-pictures'&&q.key===K){if(noPics)return r.abort();if(q.op==='get'&&q.rev!==pics.rev)picGets++;
          const o=q.op==='get'?(q.rev===pics.rev?{ok:true,rev:pics.rev,same:true}:{ok:true,...pics}):q.base!==pics.rev?{ok:false,code:'conflict',...pics}:{ok:true,rev:(pics={rev:pics.rev+1,data:q.data}).rev};
          return r.fulfill({contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify(o)})}
        const out=q.key!==K?(bad++,{ok:false,code:'key'}):q.op==='get'?(q.rev===rev?{ok:true,rev,same:true}:{ok:true,rev,data}):q.base!==rev?{ok:false,code:'conflict',rev,data}:(data=q.data,{ok:true,rev:++rev});
        return r.fulfill({contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify(out)})};
      await ctx.route('https://script.google.com/**',google);
      const on=async(u,k)=>{await page.getByLabel('Web app address').fill(u);await page.getByLabel('Key').fill(k);await b('Turn on sync').click()};
      await go('#today');await page.getByText('not connected to your other devices').waitFor();await shot('today-alone');
      await go('#more/sync');await on('https://example.com/exec',K);await page.getByText('The address starts with').waitFor();
      await on(U,'x'.repeat(40));await page.locator('.syncline',{hasText:'The key is not right'}).waitFor();assert.ok(bad);await b('Turn off sync here').click();
      await on(U,K);await page.locator('.syncline',{hasText:/^Synced \d/}).waitFor();await shot('sync');assert.ok(!data.includes(K));
      // what was bought before is in the sheet, and the page says how much this copy holds
      {const s=JSON.parse(data).state,here=await state();for(const t of ['buys','lots','marks'])assert.deepEqual(Object.keys(s[t]).sort(),Object.keys(here[t]).sort());await page.getByText(/In this copy of the app: \d+ pantry items?, \d+ receipts?/).waitFor()}
      await go('#today');assert.equal(await page.getByText('not connected to your other devices').count(),0);await go('#more/sync');
      const names=()=>Object.values(JSON.parse(data).state.shop).map(i=>i.name),until=async f=>{for(let i=0;i<40&&!f();i++)await page.waitForTimeout(100);assert.ok(f())};
      await go('#shopping');const q=page.getByLabel('Add to the list');await q.fill('Kapern');await page.keyboard.press('Enter');await until(()=>names().includes('Kapern'));
      await b('Undo').click();await until(()=>!names().includes('Kapern'));
      const f=JSON.parse(data),at=Date.now();f.state.shop.other={id:'other',name:'Vom Laptop',foodId:null,q:null,u:'pc',aisle:'',need:[],src:'me',checked:false,bought:false,at,up:at};data=JSON.stringify(f);rev++;
      await q.fill('halb getippt');await page.evaluate(()=>dispatchEvent(new Event('online')));await page.waitForFunction(()=>Store.state.shop.other);assert.equal(await q.inputValue(),'halb getippt');
      await q.fill('');await q.blur();await page.getByText('Vom Laptop').waitFor();assert.ok(!names().includes('Kapern'));
      down=true;await page.evaluate(()=>dispatchEvent(new Event('online')));await go('#more');await page.getByText('Not sent: Google could not be reached').first().waitFor();down=false;
      // pictures go into a tab of their own; if that fails the food data still goes through
      const has=()=>pics.data?Object.values(JSON.parse(pics.data).state.pictures).filter(p=>p.data).length:0,sync=async()=>{await go('#more/sync');await b('Sync now').click()};
      await sync();await until(()=>has()===1);await page.locator('.picline',{hasText:'1 recipe picture synced'}).waitFor();assert.ok(!data.includes('data:image'));await shot('sync-pictures');
      noPics=true;await go('#more');await go('#shopping');await q.fill('Senf');await page.keyboard.press('Enter');await until(()=>names().includes('Senf'));await sync();await page.getByText('Recipe pictures not sent').waitFor();await page.locator('.syncline',{hasText:/^Synced/}).waitFor();noPics=false;
      const c2=await browser.newContext({viewport:{width:390,height:844}});await c2.route('https://script.google.com/**',google);const two=await c2.newPage();two.setDefaultTimeout(8000);two.on('pageerror',e=>errors.push('second: '+e.message));
      await two.goto(URL0+'#more/sync');await two.getByLabel('Web app address').fill(U);await two.getByLabel('Key').fill(K);await two.getByRole('button',{name:'Turn on sync'}).click();await two.waitForFunction(()=>Pictures.count()===1);
      await two.evaluate(()=>{location.hash='#cook'});await two.locator('.card .pic img').waitFor();await two.locator('.card:has(.pic)').click();
      await two.reload();await two.getByRole('button',{name:'Show the whole picture'}).waitFor();await two.waitForTimeout(400);{const n=picGets;await two.reload();await two.getByRole('button',{name:'Show the whole picture'}).waitFor();await two.waitForTimeout(400);assert.equal(picGets,n,'a start with nothing new must not load the pictures again')}
      await two.getByRole('button',{name:'Remove picture'}).click();await until(()=>has()===0);await sync();await page.waitForFunction(()=>Pictures.count()===0);
      await two.getByRole('button',{name:'Undo'}).click();await until(()=>has()===1);await sync();await page.waitForFunction(()=>Pictures.count()===1);await c2.close();
      await go('#more/sync');await b('Turn off sync here').click();assert.equal(await page.evaluate(()=>localStorage.getItem('kogsnutrition-sync')),null);
    });
    await step('backup, wipe, import; the same file again changes nothing',async()=>{
      await go('#more');await shot('more');await go('#more/backup');await shot('backup');
      const [d]=await Promise.all([page.waitForEvent('download'),b('Save backup file').click()]);file=await d.path();await toast('Backup saved');
      const before=await state();
      await go('#more/delete');assert.ok(await b('Delete all data').isDisabled());await page.getByLabel(/Type “delete”/).fill('delete');await b('Delete all data').click();await toast('deleted');
      assert.equal(Object.keys((await state()).foods).length,0);assert.equal(await page.evaluate(()=>Pictures.count()),0);
      await go('#more/backup');await page.locator('input[type=file]').setInputFiles(file);await page.getByText('Add this backup to your data?').waitFor();await page.getByText('Recipe pictures, new or changed').waitFor();await shot('import');await b('Add backup to my data').click();await toast('Backup added');assert.equal(await page.evaluate(()=>Pictures.count()),1);
      const after=await state();for(const k of ['foods','diary','lots','moves','recipes','shop','buys','marks'])assert.deepEqual(after[k],before[k],k);
      await page.locator('input[type=file]').setInputFiles(file);await page.getByText('already here').waitFor();await b('Close').last().click();
      await page.locator('input[type=file]').setInputFiles({name:'x.json',mimeType:'application/json',buffer:Buffer.from('{"a":1}')});await toast('not a Morrow Table backup');
    });
    await step('reload keeps all; another tab refreshes',async()=>{
      const a=JSON.stringify(await state());await page.reload();assert.equal(JSON.stringify(await state()),a);
      const two=await ctx.newPage();await two.goto(URL0+'#shopping');await page.goto(URL0+'#shopping');
      await page.getByLabel('Add to the list').fill('Honig');await page.keyboard.press('Enter');await two.getByText('Honig',{exact:true}).waitFor();await two.close();
    });
    await step('damaged data is kept aside and said',async()=>{
      const good=await page.evaluate(()=>localStorage.getItem('kogsnutrition-v1'));
      await page.evaluate(()=>localStorage.setItem('kogsnutrition-v1','{broken'));await page.reload();await page.getByText('damaged text was kept').waitFor();
      assert.ok(await page.evaluate(()=>Object.keys(localStorage).some(k=>k.startsWith('kogsnutrition-v1-broken-')&&localStorage[k]==='{broken')));
      await page.evaluate(g=>localStorage.setItem('kogsnutrition-v1',g),good);await page.reload();
    });
    await step('offline start; offline is said differently',async()=>{
      await page.evaluate(()=>navigator.serviceWorker.ready);await page.reload();
      await ctx.setOffline(true);await page.goto(URL0+'#shopping');await page.reload();await page.getByText('Honig',{exact:true}).waitFor();
      await typeCode('9002490100070');await page.getByText('There is no connection').waitFor();await page.keyboard.press('Escape');await ctx.setOffline(false);
      assert.ok(!(await page.evaluate(async()=>{const o=[];for(const k of await caches.keys())for(const r of await(await caches.open(k)).keys())o.push(r.url);return o})).some(u=>u.includes('openfoodfacts')));
    });
    await step('review 25.12.: search, list, samples, storage full, late sync, a deleted food',async()=>{
      const c2=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce',timezoneId:'Europe/Vienna',serviceWorkers:'block'}),p=await c2.newPage();p.setDefaultTimeout(8000);
      p.on('pageerror',e=>errors.push('page: '+e.message));await c2.route(/script\.google\.com/,r=>r.abort());
      const st=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('kogsnutrition-v1'))),open=h=>p.evaluate(h=>App.go(h),h),bt=n=>p.getByRole('button',{name:n,exact:true}),said=t=>p.locator('#toast').getByText(t).waitFor();
      await p.goto(URL0+'#today');
      await p.evaluate(()=>{const f=(id,name)=>({t:'food.save',food:{id,name,per:'g',n:{kcal:100},pack:{q:500,u:'g'}}}),d=App.today();
        App.run([{t:'profile.save',profile:{setup:'skip'}},f('a','Bergkäse würzig'),f('b','Süßkartoffel'),{t:'lot.add',foodId:'a',q:1,u:'pack',loc:'fridge',date:{kind:'use_by',d:KN.addDays(d,1)}},{t:'lot.add',foodId:'b',q:1,u:'pack',loc:'pantry'},
          {t:'recipe.save',recipe:{id:'r',name:'Eintopf',serves:2,ing:[{n:'Kürbis',q:300,u:'g'},{n:'Reis',q:100,u:'g',foodId:'b'}],steps:['Kochen.']}}])});
      await p.getByRole('heading',{name:'Use up soon'}).waitFor();assert.ok(await p.evaluate(()=>document.querySelector('.mealcol').getBoundingClientRect().top<[...document.querySelectorAll('.sumcol>.panel')].find(x=>x.getClientRects().length).getBoundingClientRect().top));
      // pantry
      await open('#pantry');const q=p.getByLabel('Search the pantry');
      await q.fill('wuerzig kaese');assert.deepEqual(await p.locator('#main mark').allTextContents(),['käse','würzig']);
      await p.getByRole('radio',{name:'Cupboard'}).click();await bt('Show 1 in the whole pantry').click();assert.equal(await p.locator('#main mark').count(),2);
      await q.fill('Zimt');await bt('Put “Zimt” on the shopping list').click();await said('Zimt is on the shopping list');
      // recipes: found by an ingredient, and the list keeps its place
      await open('#cook');await p.getByLabel('Search recipes and ingredients').fill('kuerbis');assert.deepEqual(await p.locator('.card mark').allTextContents(),['Kürbis']);
      await p.getByLabel('Search recipes and ingredients').fill('nix');await bt('Clear the search').click();await p.locator('.card').first().waitFor();
      await p.evaluate(()=>App.Views.cook.samples());await p.evaluate(()=>scrollTo(0,300));await p.evaluate(()=>document.querySelector('.card').click());await p.getByRole('link',{name:'Back to the recipes'}).click();
      await p.waitForFunction(()=>Math.abs(scrollY-300)<2);
      // a changed sample stays, and a second tap adds nothing twice
      await p.evaluate(()=>{const r=Object.values(Store.state.recipes).filter(r=>r.id!=='r');App.run([{t:'recipe.save',recipe:{...r[0],name:'Mine'}},{t:'recipe.del',recipeId:r[1].id}]);App.Views.cook.samples()});await said('1 recipe added');
      assert.ok(Object.values((await st()).recipes).some(r=>r.name==='Mine'));
      await open('#cook/r');await bt('Put 1 missing item on the shopping list').click();assert.ok(await bt('Missing item on the shopping list').isDisabled());
      await bt('More: portions').click();await bt('Put 1 missing item on the shopping list').click();assert.equal(Object.values((await st()).shop).find(i=>i.name==='Kürbis').q,450);
      // quick add
      await open('#shopping');const add=async t=>{await p.getByLabel('Add to the list').fill(t);await p.keyboard.press('Enter')};
      await add('3,5% Milch');await add('2 Packs Reis');await add('5-Korn-Brot');const have=Object.values((await st()).shop).map(i=>[i.name,i.q,i.u].join('|'));
      for(const x of ['3,5% Milch||','Reis|2|pack','5-Korn-Brot||'])assert.ok(have.includes(x),x+' in '+have);
      // storage full: said, nothing half saved, and what was typed is still there
      const before=await p.evaluate(()=>{Storage.prototype.setItem=()=>{throw new DOMException('','QuotaExceededError')};return localStorage.getItem('kogsnutrition-v1')});
      await add('Tofu');await said('The storage of this browser is full');assert.equal(await p.getByLabel('Add to the list').inputValue(),'Tofu');assert.equal(await p.evaluate(()=>localStorage.getItem('kogsnutrition-v1')),before);
      // the food of an ingredient is gone: the meal can still be saved
      await p.goto(URL0+'?2#today');await p.evaluate(()=>{const l=Object.values(Store.state.lots).find(l=>l.foodId==='b');App.run([{t:'lot.set',lotId:l.id,q:0},{t:'food.del',foodId:'b'}])});
      await open('#cook/r/go');await bt('Next step').click();await bt('Finish cooking').click();await bt('Save this meal').click();await said('Cooked');
      // sync that has not worked for days is said on the first page
      await p.evaluate(()=>localStorage.setItem('kogsnutrition-sync',JSON.stringify({url:'https://script.google.com/macros/s/abc/exec',key:'k'.repeat(40),rev:3,at:Date.now()-5*864e5})));
      await p.goto(URL0+'?3#today');await p.getByText('Not synced since').waitFor();await c2.close();
    });
    await step('inside Morrow, wide: meal states, order, double clicks, shopping and recipes stand still',async()=>{
      const c4=await browser.newContext({viewport:{width:1120,height:660},reducedMotion:'reduce',serviceWorkers:'block'}),p=await c4.newPage(),errs=[];p.on('pageerror',e=>errs.push(e.message));
      await c4.route('**/nutrition/?hosted',async r=>{const x=await r.fetch();r.fulfill({response:x,body:(await x.text()).replace('<script src="','<script src="morrow-test.js"></script><script src="host.js"></script><script src="')})});
      await c4.route('**/morrow-test.js',r=>r.fulfill({contentType:'text/javascript',body:`const d=new Date().toLocaleDateString('sv');window.MORROW={store:{},hash:'#today',tabs:true,plan:[
        {d,meal:'breakfast',slot:d+'.breakfast',kind:'cook',name:'Porridge',recipeId:'r1',ok:true,done:true},{d,meal:'dinner',slot:d+'.dinner',kind:'cook',name:'Curry',recipeId:'r2'},{d,meal:'snack',slot:d+'.snack',kind:'quick',name:'Protein shake',when:'16:30',ok:true}]}`}));
      await p.clock.setFixedTime(new Date().setHours(15,0,0,0));
      await p.goto(URL0+'?hosted');await p.getByText('Protein shake').waitFor();
      await p.evaluate(()=>{App.run([{t:'recipe.save',recipe:{id:'r1',name:'Porridge',serves:1,ing:[{n:'Oats',q:50,u:'g'}]}},{t:'recipe.save',recipe:{id:'r2',name:'Curry',serves:1,ing:[{n:'Chicken breast',q:200,u:'g'}]}}])});
      assert.deepEqual(await p.locator('.mrow .mw b').allTextContents(),['Breakfast','Lunch','Snack']);assert.match(await p.locator('.feat').innerText(),/Dinner[^]*Curry/i); // the next meal stands above, once
      const count=()=>p.evaluate(()=>Object.keys(Store.state.diary).length);
      await p.getByRole('button',{name:'Complete log: Porridge'}).dblclick();assert.equal(await count(),1);
      await p.getByRole('button',{name:'Add nutrition: Protein shake'}).click();await p.locator('.sheet').getByLabel(/Calories|Energy/).first().fill('200');await p.locator('.sfoot button').click();
      assert.equal(await count(),2);assert.equal(await p.getByRole('button',{name:/Protein shake/,exact:false}).filter({hasText:'Add nutrition'}).count(),0);
      // two ticked items: a double click on "Save, next item" records one purchase
      await p.evaluate(()=>{App.run({t:'shop.add',items:Array.from({length:60},(_,i)=>({name:'Thing '+i,q:1,u:i?'pc':'cup'}))});const ids=Object.keys(Store.state.shop);App.run(ids.slice(0,2).map(itemId=>({t:'shop.check',itemId,checked:true})));App.go('#shopping')});
      const top=()=>p.locator('.bbar').evaluate(e=>e.getBoundingClientRect().top),y=await top();
      await p.locator('.pane').evaluate(e=>{e.scrollTop=300});const at=await p.locator('.pane').evaluate(e=>e.scrollTop);
      await p.getByRole('checkbox',{name:'Thing 30 is in the basket'}).evaluate(e=>e.click());
      assert.equal(await p.locator('.pane').evaluate(e=>e.scrollTop),at);assert.equal(await top(),y);assert.equal(await p.evaluate(()=>scrollY),0);
      await p.getByRole('button',{name:'Add prices and dates by hand'}).click();await p.locator('.sheet').getByRole('button',{name:'Save, next item'}).dblclick();
      assert.equal(await p.evaluate(()=>Object.keys(Store.state.buys).length),1);await p.keyboard.press('Escape');
      // the list of recipes keeps its place, the recipe that is opened starts at its top
      await p.evaluate(()=>{App.run(Array.from({length:14},(_,i)=>({t:'recipe.save',recipe:{name:'Dish '+i,serves:1,ing:Array.from({length:12},(_,k)=>({n:'Part '+k,q:1,u:'g'}))}})));App.go('#cook')});
      const list=p.locator('[data-pane=recipes]'),detail=()=>p.locator('[data-pane^="recipe "]');
      await list.evaluate(e=>{e.scrollTop=200});await detail().evaluate(e=>{e.scrollTop=150});assert.equal(await list.evaluate(e=>e.scrollTop),200);
      await p.getByRole('link',{name:/Dish 7/}).evaluate(e=>e.click());await p.getByRole('heading',{name:'Dish 7'}).waitFor();
      assert.equal(await list.evaluate(e=>e.scrollTop),200);assert.equal(await detail().evaluate(e=>e.scrollTop),0);
      assert.deepEqual(errs,[]);await c4.close();
    });
    await step('a receipt goes on being read when its page is left, and waits to be checked',async()=>{
      const c2=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'}),p=await c2.newPage();
      let letGo;const held=new Promise(ok=>letGo=ok);
      await c2.route('**/pdfjs/pdf.min.mjs',async r=>{await held;r.continue()});
      await p.goto(URL0+'#receipt');await p.locator('.ways input[type=file]').setInputFiles({name:'a.pdf',mimeType:'application/pdf',buffer:first});await p.getByText('Reading…').waitFor();
      await p.evaluate(()=>App.go('#today'));letGo();await p.getByText('A receipt is waiting for your check').waitFor({timeout:20000});
      await p.getByRole('button',{name:'Check it'}).click();await p.getByRole('heading',{name:'Check the receipt'}).waitFor();
      await p.evaluate(()=>App.go('#pantry'));await p.evaluate(()=>App.go('#receipt'));await p.getByRole('heading',{name:'Check the receipt'}).waitFor();await c2.close();
    });
    await step('inside Morrow: heading, plan of the day, no sideways scrolling',async()=>{
      const c3=await browser.newContext({viewport:{width:1120,height:780},reducedMotion:'reduce',serviceWorkers:'block'}),p=await c3.newPage();
      await c3.route('**/nutrition/?hosted',async r=>{const x=await r.fetch();r.fulfill({response:x,body:(await x.text()).replace('<script src="','<script src="morrow-test.js"></script><script src="host.js"></script><script src="')})});
      await c3.route('**/morrow-test.js',r=>r.fulfill({contentType:'text/javascript',body:`window.MORROW={store:{},hash:'#today',tabs:true,plan:[{d:new Date().toLocaleDateString('sv'),meal:'dinner',name:'<b>Risotto</b>'},{d:'2020-01-01',meal:'lunch',name:'Old'},7]}`}));
      await p.goto(URL0+'?hosted');await p.locator('#page').getByText('<b>Risotto</b>').first().waitFor();await p.getByRole('button',{name:'Log as eaten: <b>Risotto</b>'}).waitFor();assert.equal(await p.getByText('Old',{exact:true}).count(),0);
      assert.ok(await p.evaluate(()=>parseFloat(getComputedStyle(document.querySelector('h1')).fontSize)<=24));
      await p.evaluate(()=>{App.run([{t:'food.save',food:{id:'a',name:'Milch',per:'g',n:{}}},{t:'food.save',food:{id:'b',name:'Brot',per:'g',n:{}}},{t:'lot.add',foodId:'a',q:1,u:'pack',loc:'fridge'},{t:'lot.add',foodId:'b',q:1,u:'pack',loc:'pantry'}])});
      for(const x of ['today','pantry','cook','shopping','week','more']){await p.evaluate(h=>App.go(h),'#'+x);const [a,w]=await p.evaluate(()=>[document.documentElement.scrollWidth,innerWidth]);assert.ok(a<=w,x+' '+a)}
      await c3.close();
    });
    await step('no sideways scrolling at 320 px, 390 px and on a laptop',async()=>{
      const id=Object.keys((await state()).recipes)[0];
      for(const [w,hh] of [[320,640],[390,844],[1280,800]]){
        await page.setViewportSize({width:w,height:hh});
        for(const r of ['today','pantry','scan','cook','cook/'+id,'cook/'+id+'/edit','shopping','week','more','more/foods','more/values','more/backup','more/sync','more/recipes','more/about','more/reader','receipt','setup']){
          await go('#'+r);await page.waitForTimeout(80);
          if(await page.locator('.back').count())await page.keyboard.press('Escape');
          const x=await page.evaluate(()=>[...document.querySelectorAll('#shell *')].filter(e=>{const b=e.getBoundingClientRect();return b.width>2&&b.height>2&&b.right>innerWidth+1&&!e.closest('.stage')&&!e.closest('.vh')&&!e.parentElement.closest('.cats,.chips,.tabs')}).map(e=>e.tagName+'.'+e.className).slice(0,3));
          assert.deepEqual(x,[],`${r} at ${w}`);
          if(w!==390)await shot((w===320?'320-':'wide-')+r.replace(id,'recipe').replace(/\//g,'-'));
        }
      }
      // text at twice the size
      await page.setViewportSize({width:390,height:844});await page.evaluate(()=>{document.documentElement.style.fontSize='200%'});
      for(const r of ['today','pantry','cook/'+id,'shopping','week','more/values','setup']){await go('#'+r);await page.waitForTimeout(80);
        assert.ok(await page.evaluate(()=>[...document.querySelectorAll('#main *')].every(e=>e.closest('.vh')||e.parentElement.closest('.cats,.chips,.tabs')||e.getBoundingClientRect().right<=innerWidth+1)),r+' at 200 % text');await shot('big-'+r.replace(id,'recipe').replace('/','-'))}
      await page.evaluate(()=>{document.documentElement.style.fontSize=''});
      if(SHOTS){await page.setViewportSize({width:390,height:844});await page.emulateMedia({colorScheme:'dark'});for(const r of ['today','pantry','scan','cook/'+id,'shopping','week']){await go('#'+r);await page.waitForTimeout(80);if(await page.locator('.back').count()){await shot('dark-sheet');await page.keyboard.press('Escape')}await shot('dark-'+r.replace(id,'recipe').replace('/','-'))}}
    });
    assert.deepEqual(errors,[]);
    assert.ok(asked.every(u=>/^https:\/\/(world|search)\.openfoodfacts\.org\//.test(u)));
    console.log('all steps passed');
  }catch(e){console.error(e.message.split('\n').slice(0,14).join('\n'));if(errors.length)console.error('browser errors:',errors);process.exitCode=1}
  finally{await browser.close();server.close()}
})();
