// Departments of a supermarket, in the order one walks through them, and a guess from a German or English product name.
(function(root){'use strict';
const LIST=[['Fruit & vegetables','fruit'],['Bread & bakery','bread'],['Dairy & eggs','dairy'],['Meat & sausage','meat'],['Fish','fish'],['Frozen','frozen'],
  ['Pasta, rice & grains','pasta'],['Cans & jars','cans'],['Spices, oil & sauces','spices'],['Breakfast & baking','baking'],['Sweets & snacks','sweets'],['Drinks','drinks'],['Household & care','house']];
const NAMES=LIST.map(x=>x[0]),KEY=Object.fromEntries(LIST);
// names used before 24.12.2026; the empty ones were too broad, so the product name decides
const OLD={'Fruit & veg':'Fruit & vegetables','Bread':'Bread & bakery','Chilled':'Dairy & eggs','Meat & fish':'','Dry goods':'','Sauces & spices':'Spices, oil & sauces','Household':'Household & care',
  // aisles of KogsKalender's recipes
  'produce':'Fruit & vegetables','bakery':'Bread & bakery','dairy':'Dairy & eggs','meat & fish':'','dry goods':'','frozen':'Frozen','drinks':'Drinks','household':'Household & care','other':''};

// The first rule that fits wins, so the narrow ones stand first. Text: lower case, ä ö ü ß written as a o u ss.
const RULES=[
  ['Household & care',/toilettenp|klopapier|kuchenrolle|taschent|serviette(?!n ?kn)|mullsack|mullbeutel|\bfolie|alufolie|frischhalte|backpapier|spulmittel|geschirr|waschmittel|weichspul|reiniger|schwamm(?!erl)|batterie|kerze|shampoo|duschgel|seife|zahn(past|cr|burst)|\bdeo|windel|rasier|\bwatte|sonnencreme|handcreme|toilet paper|kitchen roll|tissue|detergent|soap|toothpaste|cleaner|trash bag|bin bag|sponge|candle|katzenfutter|hundefutter|cat food|dog food|\btabs\b|(kitchen|paper|tea|dish|hand) ?(towel|cloth)|(toilet|loo) ?rolls?|napkin|handkerchief|(garbage|rubbish|freezer) bag|(aluminium|aluminum|tin|kitchen) foil|cling ?film|(baking|parchment) paper|washing (up|powder|liquid)|laundry|dishwasher|softener|bleach|shower gel|conditioner|deodorant|toothbrush|dental floss|razor|shaving|sunscreen|(hand|face|sun) cream|lotion|nappies|nappy|diaper|cotton (pad|bud|wool)|tampon|slipeinlage|light bulb|gluhbirne|\blighter|feuerzeug|\bputz(tuch|lappen|mittel)|kuchentuch/],
  ['Frozen',/tiefkuhl|\btk\b|gefroren|frozen|speiseeis|eiscreme|ice cream|eiswurfel|pommes|fischstabchen|fish fingers|rostinchen/],
  ['Bread & bakery',/\w(brot|semmel|weckerl|striezel)\b/], // Milchbrot, Buttersemmel, Sonnenblumenbrot
  ['Breakfast & baking',/erdnussbutter|peanut butter|mandelmus|marmelade|konfiture|\bjam\b|honig|\bhoney|nutella|haselnusscreme|musli|muesli|cornflakes|haferfl|oats|oatmeal|granola|porridge|cereal|mehl\b|\bflour|\bhefe|\bgerm\b|yeast|backpulver|baking|vanille?zucker|staubzucker|zucker$|zucker |^sugar|kakao(pulver)?\b|cocoa|puddingpulver|proteinpulver|protein powder|whey|gries+\b|chia|leinsamen|starke\b|ahornsirup|maple syrup/],
  ['Sweets & snacks',/schokol|chocolate|keks|cookie|biscuit|waffel|wafer|gummi|bonbon|candy|chips|crisps|popcorn|\bsoletti|salzstang|brezel|pretzel|cracker|riegel|\bbar\b|\bnusse|nuss?mix|cashew|mandeln|almonds|walnuss|walnuts|pistazien|erdnuss|peanuts|studentenfutter|lebkuchen|praline/],
  ['Spices, oil & sauces',/pesto|ketchup|\bsenf|mustard|mayo|sojaso|soy sauce|sosse|sauce|dressing|essig|vinegar|(?<!karfi)ol$|olivenol|rapsol|sonnenblumenol|kernol|\boil\b|gewurz|spice|\bsalz|\bsalt\b|pfeffer\b|^pepper$|ground pepper|black pepper|curry ?past|currypulver|curry powder|paprikapulver|paprika powder|zimt|cinnamon|kreuzkummel|cumin|kurkuma|oregano|thymian|thyme|muskat|nutmeg|lorbeer|bay leaf|bruhe|suppenwurfel|stock\b|broth|bouillon|tahini|sriracha|tabasco/],
  ['Cans & jars',/passiert|passata|tomatenmark|tomato paste|geschalte tom|gehackte tom|stuckige tom|polpa|pelati|chopped tom|\bdose|konserve|canned|\btin\b|kichererb|chickpea|kidney|(weisse|schwarze|rote|braune|baked|white|black|red) bo?(hn|ean)|\bbeans?\b|bohnen\b|\bmais\b|sweetcorn|\bcorn\b|thunf|\btuna|sardin|kokosmilch|kokoscreme|coconut (milk|cream)|essiggurk|gewurzgurk|gherkin|pickle|oliven\b|olives|sauerkraut|apfelmus|kapern|capers|\beintopf|gulaschsuppe/],
  ['Drinks',/mineralwasser|\bwasser|\bwater\b|saft\b|juice|limo|\bcola|eistee|ice tea|\bbier|\bbeer|radler|\bwein|\bwine|rotwein|weisswein|prosecco|\bsekt|\bgin\b|vodka|sirup|syrup|kaffee|coffee|espresso|\btee\b|tee$|\btea\b|energy|smoothie|hafer ?(milch|drink)|soja ?(milch|drink)|mandel ?(milch|drink)|oat (milk|drink)|almondmilk|soy milk/],
  ['Dairy & eggs',/milch|\bmilk|butter(?!nut)|margarine|joghurt|yogh?urt|skyr|topfen|quark|sahne|schlagobers|\bobers|rahm|\bcream|creme|cremefine|cuisine|frischk|kase|cheese|mozzarella|parmesan|grana|gouda|emmentaler|\bfeta|camembert|\bbrie\b|cheddar|bergbaron|quargel|ricotta|mascarpone|halloumi|kefir|pudding|\bei(er)?\b|\beggs?\b|freilandeier|bodenhaltung/],
  ['Fish',/lachs|salmon|forelle|trout|\bfisch|\bfish|kabeljau|\bcod\b|seelachs|garnele|shrimp|prawn|scampi|hering|herring|makrele|mackerel|saibling|zander|pangasius|sushi/],
  ['Meat & sausage',/huhn|huhner|hendl|chicken|\bpute|truthahn|turkey|\brind|\bbeef|schwein|\bpork|faschiert|hackfleisch|mince|steak|schnitzel|fleisch|\bmeat|speck|bacon|schinken|\bham\b|salami|wurst|wurstel|sausage|frankfurter|kabanos|leberkas|cevap|\blamm\b|\blamb\b|\bente\b|\bduck\b|filetstreifen|rohschinken|prosciutto|aufschnitt/],
  ['Pasta, rice & grains',/nudel|noodle|pasta|spaghetti|penne|fusilli|farfalle|tagliatelle|lasagne|makkaroni|spatzle|gnocchi|tortellini|ravioli|schupfnudel|knodel|\breis\b|reis$|\brice|basmati|risotto|couscous|bulgur|quinoa|linsen|lentil|polenta|hirse|buchweizen|dinkel$|dinkelreis/],
  ['Bread & bakery',/brot|\bbread|semmel|\brolls?\b|toast|baguette|ciabatta|weckerl|kornspitz|croissant|\bwraps?\b|tortilla|fladen|pita|\bbuns?\b|bagel|kipferl|striezel|\bzopf|kuchen|\bcake|strudel|krapfen/],
  ['Fruit & vegetables',/apfel|apple|birne|\bpear|banane|banana|orange|mandarin|clementin|zitrone|lemon|limette|\blime|traube|grape|beere|berr(y|ies)|kirsch|cherr(y|ies)|pfirsich|peach|marille|apricot|pflaume|zwetsch|plum|kiwi|mango|ananas|pineapple|melone|melon|avocado|granatapfel|tomate|tomato|gurke|cucumber|paprika|pepper|karotte|mohre|carrot|zwiebel|onion|knoblauch|garlic|ingwer|ginger|kartoffel|erdapfel|potato|salat|lettuce|rucola|rocket|spinat|spinach|brokkoli|broccoli|karfiol|blumenkohl|cauliflower|zucchini|courgette|melanzani|aubergine|eggplant|kurbis|pumpkin|kohl|cabbage|\bkraut|kale|lauch|porree|\bleek|sellerie|celery|champignon|\bpilz|mushroom|schwammerl|spargel|asparagus|radies|radish|rote rube|beetroot|fisole|erbse|\bpeas?\b|petersil|parsley|schnittlauch|chives|basilikum|basil\b|koriander|\bdill|\bobst|gemuse|fruit|vegetable/],
];
const clean=s=>String(s??'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/ß/g,'ss').replace(/[^a-z0-9%&]+/g,' ').trim();
// '' when nothing fits: a wrong department is worse than none
function guess(name){const t=clean(name);if(!t)return '';for(const [d,re] of RULES)if(re.test(t))return d;return ''}
// What a list shows: the department someone chose, else the guess. A name of one's own stays as it is.
function of(aisle,...names){
  if(aisle&&!Object.hasOwn(OLD,aisle))return aisle;
  if(aisle&&OLD[aisle])return OLD[aisle];
  for(const n of names){const d=guess(n);if(d)return d}
  return /^meat & fish$/i.test(aisle)?'Meat & sausage':/^dry goods$/i.test(aisle)?'Pasta, rice & grains':'';
}
// What one bought thing of this name is, when the receipt does not say: 'pc' for what is sold one by one (a cucumber, a roll),
// 'pack' for the rest (Speck, cheese, berries). Only a first guess; the core remembers what the user or a scan says.
const SINGLE=/gurke|avocado|zitrone|limette|mango\b|ananas|melone|kiwi|granatapfel|banane|apfel|birne|orange|pfirsich|nektarine|kopfsalat|eisberg|hauptel|karfiol|blumenkohl|brokkoli|broccoli|zucchini|melanzani|aubergine|kurbis|sellerieknolle|kohlrabi|krautkopf|\bkohl\b|\blauch|porree|paprika(?!pulver|chips| ?mix| ?tri)|knoblauch|ingwer|susskartoffel|fenchel|chinakohl|cucumber|lemon|\blime\b|pineapple|melon|apple|pear|cauliflower|cabbage/,
  LOAF=/semmel(?!brosel|wurfel|knodel)|weckerl|kornspitz|kipferl|croissant|krapfen|brot\b|baguette|ciabatta|striezel|\bzopf|langos|stangerl|brezel?\b|bagel|donut|muffin|leberkassemmel|riegel/,
  PACKED=/toast|knacke|zwieback|aufback|wraps?\b|tortilla|scheiben|geschn|\bnetz|sackerl|\bschale|\btk\b|getrocknet|mus\b|saft|chips|\bmix\b|gewurz|butter|kase|aufstrich|brosel|glas\b|dose|ol\b|joghurt|jogurt|(?<!kopf|blatt|eisberg)salat\b|filet|\d ?(er|stk)\b/;
function unit(name){
  const t=clean(name);if(!t)return 'pc';
  if(/sackerl|tasche|pfand(?!l)/.test(t))return 'pc';
  return !PACKED.test(t)&&(SINGLE.test(t)||LOAF.test(t))?'pc':'pack';
}
const place=d=>d==='Frozen'?'freezer':['Dairy & eggs','Meat & sausage','Fish'].includes(d)?'fridge':'pantry';
const Depts={NAMES,key:d=>KEY[d]||'other',guess,of,place,unit,
  order:(a,b)=>{const i=x=>{const n=NAMES.indexOf(x);return n<0?(x&&x!=='Other'?98:99):n};return i(a)-i(b)||a.localeCompare(b)}};
if(typeof module!=='undefined'&&module.exports)module.exports=Depts;else root.Depts=Depts;
})(typeof self!=='undefined'?self:this);
