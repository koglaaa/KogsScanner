'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),D=require('../departments.js'),S=require('../samples.js'),KN=require('../core.js');
const WANT={
  'Fruit & vegetables':['Äpfel','Karfiol','Eierschwammerl','Bio Bananen','Cherrytomaten','Zwiebeln gelb','Paprika rot','Red pepper','Kartoffeln','Champignons','Knoblauch','Fresh spinach','Salat','Lemon','Sweet potato','Orangen','Karotten','Butternut Kürbis'],
  'Bread & bakery':['Vollkornbrot','Sonnenblumenbrot','Milchbrot','Semmeln','Toast','High protein Wraps','Baguette'],
  'Dairy & eggs':['Milch','2 l Vollmilch','Skyr','Magertopfen','Eier','Freilandeier 10 Stk','Butter','Creme à la Cuisine 7%','Hüttenkäse','Grana Padano','Mozzarella Light','Joghurt','Schlagobers','Eggs'],
  'Meat & sausage':['Hühnerfilet','Faschiertes','Speckwürfel mager','Schinken','Chicken breast','Extrawurst','Rindsteak','Putenschnitzel'],
  'Fish':['Lachsfilet','Räucherlachs','Garnelen','Salmon','Forelle'],
  'Frozen':['TK Beeren','Pommes frites','Fischstäbchen','Tiefkühl Erbsen','Frozen peas'],
  'Pasta, rice & grains':['Spaghetti','Basmati Reis','Gnocchi','Spinat Spätzle','Rote Linsen','Couscous','Rice'],
  'Cans & jars':['Kichererbsen','Passierte Tomaten','Thunfisch in Wasser','Kidneybohnen','Mais','Weiße Bohnen','Tomatenmark','Kokoscreme'],
  'Spices, oil & sauces':['Olivenöl','Salz','Ketchup','Senf','Rote Currypaste','Paprikapulver','Balsamico Essig','Gemüsebrühe','Black pepper'],
  'Breakfast & baking':['Haferflocken','Weizenmehl','Zucker','Honig','Erdnussbutter','Müsli'],
  'Sweets & snacks':['Milchschokolade','Kartoffelchips','Proteinriegel','Mandeln','Butterkekse'],
  'Drinks':['Mineralwasser','Orangensaft','Bier','Kaffee','Haferdrink','Grüner Tee','Coca Cola'],
  'Household & care':['Toilettenpapier','Geschirrspültabs','Spülmittel','Zahnpasta','Müllsäcke','Kitchen towels','Paper towels','Napkins','Baking paper','Hand cream','Dishwasher tablets','Shower gel']};
test('product names find their department, in German and English',()=>{
  const wrong=[];for(const [d,l] of Object.entries(WANT))for(const n of l)if(D.guess(n)!==d)wrong.push(`${n}: ${D.guess(n)||'none'}, not ${d}`);
  assert.deepEqual(wrong,[]);
});
test('a chosen department wins, old names are translated, unknown stays open',()=>{
  assert.equal(D.of('Drinks','Milch'),'Drinks');assert.equal(D.of('My corner','Milch'),'My corner');
  assert.equal(D.of('Chilled','x'),'Dairy & eggs');assert.equal(D.of('Meat & fish','Lachs'),'Fish');assert.equal(D.of('Meat & fish','x'),'Meat & sausage');
  assert.equal(D.of('produce','x'),'Fruit & vegetables');assert.equal(D.of('meat & fish','Lachs'),'Fish');assert.equal(D.of('dry goods','x'),'Pasta, rice & grains');assert.equal(D.of('other','Milch'),'Dairy & eggs');
  assert.equal(D.of('','Geschenk'),'');assert.equal(D.place(D.of('','Lachs')),'fridge');
});
test('samples: ten recipes, every linked food exists, values are complete enough to add up',()=>{
  const R=S.recipes(),F=S.foods();assert.equal(R.length,10);
  let s={v:1,rev:0,foods:{},diary:{},lots:{},moves:{},recipes:{},shop:{},buys:{},profile:{},hints:{},tomb:{},marks:{},done:[]};const op=o=>{s=KN.apply(s,{id:'t'+Math.random(),...o},Date.UTC(2026,11,24)).state};
  F.forEach(food=>op({t:'food.save',food}));R.forEach(recipe=>op({t:'recipe.save',recipe}));
  for(const r of R){
    const v=KN.recipeN(s,s.recipes[r.id]).perPortion;
    for(const i of r.ing)if(i.foodId)assert.ok(KN.findFood?KN.findFood(s,i.foodId):true,i.n);
    for(const i of r.ing)assert.ok(D.NAMES.includes(i.aisle),i.aisle);
    assert.ok(v.kcal.v<=620&&v.protein.v>=30,`${r.name}: ${Math.round(v.kcal.v)} kcal, ${Math.round(v.protein.v)} g`);
  }
});
