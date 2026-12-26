// Illustrations for recipes without a photo: a flat-lay drawn from parts (table, vessel, food, props) as one SVG string.
// Dishes.svg(recipe) → SVG, Dishes.url(recipe) → data URL. The recipe is only matched; none of its text enters the picture.
// The same recipe always gives the same picture. The subject lies in the middle 280×280.
(function(root){'use strict';
// Short names: ln line, gl light, pt path, ci circle, dt dots, fl flecks, bd shaded body, wv woven strokes, tm repeat,
// u one piece, bs basil, hb herbs, fr frilled leaf, B bases, di disc, sd shadow, np napkin, sp spoon, dl dollop, dz drizzle,
// pl places apart from each other, st pieces put on places, ts pieces tossed over the round. K soft shadow, RG/CG/LG/HG gradients.
// == pen
let tone,D,P,R; // definitions of the picture being drawn, prefix of its ids, random numbers
const seeded=a=>()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const hash=s=>{let h=2166136261;for(let i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619);return h>>>0};
const F=n=>Math.round(n*10)/10,I=Math.round,{cos,sin,sqrt,PI}=Math,TAU=PI*2;
const rr=(a,b)=>a+(b-a)*R(),ri=(a,b)=>I(rr(a,b)),pick=a=>a[R()*a.length|0],tm=(n,f)=>Array.from({length:n},(_,i)=>f(i)).join('');
const rgb=c=>[1,2,3].map(i=>parseInt(c.length<5?c[i]+c[i]:c.slice(i*2-1,i*2+1),16)),mix=(a,b,t)=>{const p=rgb(a),q=rgb(b);return'#'+p.map((v,i)=>I(v*(1-t)+q[i]*t).toString(16).padStart(2,'0')).join('')};
const dk=(c,t)=>mix(c,'#3b1a0c',t),lt=(c,t)=>mix(c,'#fff8e4',t);
const def=(k,make)=>{let e=D.get(k);if(!e){D.set(k,e={id:P+D.size.toString(36),s:''});e.s=make(e.id)}return e.id};
const stops=a=>a.map((s,i)=>{const [c,o=i/(a.length-1),q]=Array.isArray(s)?s:[s];return`<stop offset="${F(o*100)/100}" stop-color="${c}"${q===undefined?'':` stop-opacity="${q}"`}/>`}).join('');
const grad=(k,tag,attr='')=>(...a)=>`url(#${def(k+JSON.stringify(a),id=>`<${tag}Gradient id="${id}"${attr}>${stops(a)}</${tag}Gradient>`)})`;
const RG=grad('r','radial',' cx=".38" cy=".32" r=".74"'),CG=grad('c','radial'),LG=grad('l','linear',' x1=".25" y1="0" x2=".7" y2="1"'),HG=grad('h','linear');
const inside=(d,s)=>`<g clip-path="url(#${def('q'+d,id=>`<clipPath id="${id}"><path d="${d}"/></clipPath>`)})">${s}</g>`;
const at=(x,y,r=0,s=1)=>`transform="translate(${I(x)} ${I(y)})${r?`rotate(${I(r)})`:''}${s!==1?`scale(${Array.isArray(s)?s.map(v=>I(v*100)/100).join(' '):I(s*100)/100})`:''}"`;
const g=(s,x,y,r,k)=>`<g ${at(x,y,r,k)}>${s}</g>`;
const V={},u=(k,x,y,r,s)=>`<use href="#${V[k]?sym(k,V[k]):k}" ${at(x,y,r,s)}/>`;
const sym=(k,make)=>def('s'+k,id=>`<g id="${id}">${make()}</g>`);
// a colour or gradient alone means fill; K is a soft shadow, moved by t
const A=a=>{const [c,o]=a.split('@');return/^(#|url)/.test(a)?'fill="'+c+'"'+(o?` opacity="${o}"`:''):a},K=(o,t)=>`fill="#210" opacity="${o}"${t?` transform="translate(${t})"`:''}`;
const pt=(d,a)=>`<path d="${d}" ${A(a)}/>`,ci=(x,y,r,a)=>`<circle cx="${F(x)}" cy="${F(y)}" r="${F(r)}" ${A(a)}/>`,oval=(x,y,rx,ry,a)=>`<ellipse cx="${F(x)}" cy="${F(y)}" rx="${F(rx)}" ry="${F(ry)}" ${A(a)}/>`;
const box=(x,y,w,h,r,f,e='')=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" ${A(f)} ${e}/>`;
let lays=0;const fresh=()=>P+'_'+(lays++).toString(36);
// one outline painted several times: contact shadow, dark edge, bd, light
const lay=(d,...a)=>{const id=fresh();return`<g ${A(a[0])}><path id="${id}" d="${d}"/></g>`+a.slice(1).map(x=>`<use href="#${id}" ${A(x)}/>`).join('')};
const SH='fill="#310" opacity=".2" transform="translate(3 5)scale(1.03)"';
// T (round) and N (from above) shade one colour; a body without fill shades itself from its colour
const up=(f,k=.95,x=-1)=>`fill="${f}" transform="translate(${x} ${x&&-2})scale(${k})"`;
const T=c=>RG(lt(c,.42),c,dk(c,.2)),N=c=>LG(lt(c,.42),c,dk(c,.2));
const bd=(d,edge,fill,k=.94)=>lay(d,SH,fill?edge:dk(edge,.45),`fill="${fill||T(edge)}" transform="translate(-1.2 -1.8)scale(${k})"`);
const ln=(d,c,w,o)=>`<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}"${o?` opacity="${o}"`:''}/>`;
function blob(rx,ry,n=9,j=.1,x=0,y=0){
  const p=[],o=rr(0,1);for(let i=0;i<n;i++){const a=(i+o)/n*TAU,k=1+rr(-j,j);p.push([x+cos(a)*rx*k*1.04,y+sin(a)*ry*k*1.04])}
  const f=rx>28?I:F,m=(a,b)=>f((a[0]+b[0])/2)+' '+f((a[1]+b[1])/2);
  return'M'+m(p[n-1],p[0])+p.map((q,i)=>'Q'+f(q[0])+' '+f(q[1])+' '+m(q,p[(i+1)%n])).join('')+'Z';
}
const spot=(x,y,rx,ry=rx)=>{const a=R()*TAU,k=sqrt(R());return[I(x+cos(a)*rx*k),I(y+sin(a)*ry*k)]};
// many short strokes, woven in layers so that they overlap like real grains or strands
const wv=(layers,n,mark,...strokes)=>'<g fill="none">'+tm(layers,()=>lay(tm(n,mark),...strokes.map(([c,w,t])=>`stroke="${c}" stroke-width="${w}"${t?` transform="translate(${t})"`:''}`)))+'</g>';
const dt=(n,x,y,rx,ry,c,w,o)=>ln(tm(n,()=>{const p=spot(x,y,rx,ry);return`M${p[0]} ${p[1]}h1`}),c,w,o);
const fl=(n,x,y,rx,ry,c,w=3,len=5,o)=>ln(tm(n,()=>{const p=spot(x,y,rx,ry);return`M${p[0]} ${p[1]}l${ri(-len,len)} ${ri(-len,len)}`}),c,w,o);
// the same marks once more, turned by half: twice the density for no extra length
const twin=(x,y,s)=>{const id=fresh();return`<g id="${id}">${s}</g><use href="#${id}" transform="rotate(180 ${x} ${y})"/>`};
// places that keep a distance from each other
function pl(n,x,y,rx,ry,gap,inner=0){
  const out=[];
  for(let t=0;t<n*40&&out.length<n;t++){const a=R()*TAU,k=sqrt(inner*inner+(1-inner*inner)*R()),p=[x+cos(a)*rx*k,y+sin(a)*ry*k];if(out.every(q=>Math.hypot(q[0]-p[0],q[1]-p[1])>gap))out.push(p)}
  return out.sort((a,b)=>a[1]-b[1]);
}
const ring=(n,r,gap)=>pl(n,240,150,r,r,gap);
const st=(ids,ps,turn=180,s=1.15,wob=.12)=>ps.map((p,i)=>u(Array.isArray(ids)?ids[i%ids.length]:ids,p[0],p[1],rr(-turn,turn),s*rr(1-wob,1+wob))).join('');
const ts=(id,n,r,gap,s=1.15)=>st(id,ring(n,r,gap),180,s);
const dome=(x,y,rx,ry,o=.32)=>oval(x,y,rx,ry,RG(['#fff6da',0,.22],['#fff6da',.4,0],['#421',.62,0],['#421',1,o]));
const gl=(d,w=3,o=.6)=>ln(d,'#fff',w,o);
// == table
const TINT={sage:'#d3e0cd',sand:'#efdfc6',blush:'#f3d6c8',sky:'#cfe0ea',stone:'#e2ddd3',lilac:'#ddd6e8',butter:'#f5e6bd',mint:'#c8e3d8',oak:'#dbb88a',walnut:'#8d6544',forest:'#4b6d5a',ink:'#3d4c5c',clay:'#d6967a'};
function ground(t){
  const c=TINT[t],wood=t==='oak'||t==='walnut',cloth=['sand','sky','butter','lilac','ink','blush'].includes(t);
  let s=`<rect width="480" height="300" fill="${RG(lt(c,.35),c,mix(c,'#543',.14))}"/>`;
  if(wood)s+=ln('M0 62H480M0 146H480M0 232H480',dk(c,.45),1.6,.5)+ln('M0 64H480M0 148H480M0 234H480',lt(c,.5),1,.4)+ln(tm(13,i=>{const y=I(i*23+rr(4,20));return`M${ri(-60,260)} ${y}q${ri(60,120)} ${ri(-7,7)} ${ri(170,260)} ${ri(-3,3)}`}),dk(c,.3),1.3,.28);
  else if(cloth)s+=`<rect width="480" height="300" fill="url(#${def('linen',id=>`<pattern id="${id}" width="7" height="7" patternUnits="userSpaceOnUse"><path d="M0 2H7M2 0V7" stroke="#fff" stroke-width="1" opacity=".11"/><path d="M0 5H7M5 0V7" stroke="#322" stroke-width=".8" opacity=".04"/></pattern>`)})"/>`;
  else s+=dt(20,240,150,235,145,dk(c,.35),2,.16)+dt(14,240,150,235,145,'#fff',2.4,.4);
  return s+pt('M-20 120L150-10H215L-20 200ZM-20 236L262-10H296L-20 276Z','#fff@.13');
}
// table seen from the front, for glasses, jars, burgers and stacks
function counter(t,y=222){
  const c=TINT[t];
  return`<rect width="480" height="300" fill="${RG(lt(c,.55),lt(c,.15),c)}"/><path d="M-10 0H96L250 ${y}H60ZM130 0H168L322 ${y}H284Z" fill="#fff" opacity=".17"/><rect y="${y}" width="480" height="${300-y}" fill="${LG(mix(c,'#643',.16),mix(c,'#542',.3))}"/><path d="M0 ${y}H480" stroke="#fff" stroke-width="1.6" opacity=".45"/>`;
}
const sd=(x,y,rx,ry,o=.42)=>oval(x,y,rx,ry,CG(['#211',0,o],['#211',.74,o],['#211',.88,o*.38],['#211',1,0]));
// == vessels
const plate=(c='#fbf8f1')=>sd(249,163,148,146)+ci(240,150,135,LG(lt(c,.7),c,mix(c,'#544',.24)))+ci(240,150,132,LG(c,lt(c,.4)))
  +ci(240,150,104,LG(mix(c,'#433',.2),lt(c,.5)))+ci(241,151,102,RG(lt(c,.55),c,mix(c,'#544',.08)))+gl('M124 118A120 120 0 0 1 213 33',4,.75);
// `food` is painted into the round and darkened at the upper wall
const round=r=>`M${240-r} 150a${r} ${r} 0 1 0 ${2*r} 0a${r} ${r} 0 1 0 ${-2*r} 0`,wall=([r,a,b])=>ci(245,157,r,CG(['#310',.8,0],['#310',.93,a],['#310',1,b]));
const bowl=(c,food)=>(c=tone||c,sd(250,165,147,145,.46)+ci(240,150,134,LG(lt(c,.55),c,dk(c,.3)))+ci(240,150,128,LG(dk(c,.36),lt(c,.25)))+inside(round(119),food+wall([127,.24,.5]))+gl('M126 91A128 128 0 0 1 200 28',3.4,.7));
const di=(f,r=121)=>ci(240,150,r,f);
const pan=food=>sd(251,165,140,138,.5)+g(box(118,-9,150,29,13,'#111@.28')+box(118,-15,150,29,13,LG('#555','#333','#222'))+box(130,-10,112,4,2,'#fff@.2'),240,150,-24)
  +ci(240,150,126,N('#3a3836'))+ci(240,150,120,LG('#211','#444'))+inside(round(113),food+wall([121,.28,.55]))+gl('M132 96A122 122 0 0 1 202 34',2.6,.4);
const board=(c='#d8ae78')=>box(111,40,272,244,24,'#211@.16')+box(107,34,272,244,22,'#211@.25')+box(104,28,272,244,22,dk(c,.38))+box(104,27,272,240,21,LG(lt(c,.32),c,dk(c,.1)))
  +ln(tm(9,i=>`M120 ${42+i*27}q68 ${ri(-9,9)} 130 ${ri(-3,3)}t109 ${ri(-4,4)}`),dk(c,.35),1.4,.3)+gl('M126 31H352',2,.45);
// == fruit, vegetables, herbs
const coin=(r,edge,face,k=.9)=>ci(1.6,3,r+.6,K(.22))+ci(0,0,r,edge)+ci(-.4,-.6,r*k,face);
const hoop=(x,y,rx,ry,c,w)=>oval(x,y,rx,ry,`fill="none" stroke="${c}" stroke-width="${w}"`);
const leaf=(c='#583',k='basil')=>sym('lf'+k+c,()=>pt('M1 17C-14 9-14-9 1-18 15-9 14 9 1 17Z','fill="#221" opacity=".22" transform="translate(1.5 2.5)"')+pt('M0 16C-13 9-13-9 0-18 13-9 13 9 0 16Z',LG(lt(c,.32),c,dk(c,.25)))+pt('M0 16C13 9 13-9 0-18Q3 0 0 16Z',`fill="${dk(c,.3)}" opacity=".45"`)+ln('M0 18V-13M0 8L-6 3M0 8L6 3M0 0L-6-5M0 0L6-5',lt(c,.55),1.1,.75));
const bs=(x,y,s=1,r=0)=>g(u(leaf(),-9,4,-58)+u(leaf(),9,5,62)+u(leaf('#594'),0,-6,4,.92),x,y,r,s);
V.spinach=()=>bd('M0 26C-6 16-22 14-20-2-19-18-8-24 0-30 9-23 20-16 20-1 21 14 6 17 0 26Z','#242',LG('#694','#373','#253'))+ln('M0 30C1 12-1 0 0-22M0 12L-11 4M0 10L11 3M0-1L-10-9M0-2L10-10','#bc8',1.5,.8);
V.plf=()=>pt('M0 1C-3-1-8-2-7-6-5-6-5-8-6-10-3-10-2-12 0-15 2-12 3-10 6-10 5-8 5-6 7-6 8-2 3-1 0 1Z',LG('#8b5','#483'))+ln('M0 0V-9','#cea',.8,.7);
V.pars=()=>ln('M0 13V-2M0 4L-7-1M0 4L7-1','#473',2)+tm(3,i=>u('plf',i*6-6,i%2*-2,i*55-55,.9));
V.rose=()=>ln('M0 46C3 20-3-10 2-44','#764',2.6)+ln(tm(17,i=>{const y=40-i*5;return`M0 ${y}l${-13+(i>12?4:0)} -8M0 ${y-2}l${13-(i>12?4:0)} -8`}),'#353',3.2)+ln(tm(17,i=>{const y=39-i*5;return`M-2 ${y}l-9-6M2 ${y-2}l9-6`}),'#7a7',1.2);
V.tseg=()=>pt('M-5-10Q0-12.5 5-10Q5.5-4 0-2.6Q-5.5-4-5-10Z','#b21')+ln('M-2-8v1.6M2.2-7.6v1.6M0-5.4v.8','#fd8',1.7);
V.tomato=()=>coin(14,'#b22',T('#e43'))+tm(3,i=>u('tseg',0,0,i*120))+gl('M-9-6Q-6-11-1-11.6',1.8,.6);
V.cherry=()=>ci(2,3.5,14,K(.22))+ci(0,0,13.4,T('#e42'))+pt('M0-2L-6-6-2-5-1-10 2-5 7-6 3-2 6 3 0 0-4 4Z','#583')+gl('M-8-4Q-7-8-4-9.5',2.4,.7);
V.cucumber=()=>coin(15,'#373',RG('#efd','#cda'),.85)+ci(0,0,7.5,'#eeb')+ln('M0-7v2M5-5l-1 1.6M6.8 1l-2 0M4 6l-1-1.6M-1 7.4v-2M-5.6 4.6l1.6-1M-7-1l2 .2M-4.6-5.6l1 1.4','#ac7',1.8);
V.zucchini=()=>coin(16,'#463',RG('#eeb','#dc8'))+ln('M-8-6L6-9M-10 1L10-3M-7 8L8 4','#a73',2.6,.6);
V.carrot=()=>coin(11.6,'#c61',RG('#fb5','#e83'))+ci(0,0,4.6,'#fb7@.85')+ln('M0-8V-5.5M7-3L5-2M5 6L3.6 4.4M-5 6L-3.6 4.4M-7-3L-5-2','#c72',1.2,.8);
const strip=c=>sym('str'+c,()=>ln('M-20 6Q0-14 20 5','#310',9,.18)+ln('M-21 4Q0-17 20 3',dk(c,.28),9.4)+ln('M-21 3Q0-18 20 2',c,7)+gl('M-18 0Q-4-11 8-7',1.8,.55));
V.broccoli=()=>pt('M-8 4L-11 25Q0 32 11 25L8 4Z',HG('#cd9','#9b6','#7a5'))+ln(tm(8,i=>{const p=[[-17,-1],[-11,-13],[1,-18],[13,-12],[18,1],[7,3],[-6,4],[1,-7]][i];return`M${p[0]+1} ${p[1]+3}h1`}),'#242',21)+ln('M-17-2h.1M-11-14h.1M1-19h.1M13-13h.1M18 0h.1M7 1h.1M-6 2h.1M1-8h.1','#473',18)+ln('M-18-5h.1M-12-17h.1M0-22h.1M12-16h.1M16-3h.1M5-2h.1M-7-2h.1','#594',10)+dt(24,0,-9,22,15,'#8c6',2.8)+dt(16,3,-5,22,14,'#262',2.4,.8);
V.scal=()=>ci(0,0,5,'fill="none" stroke="#583" stroke-width="3"')+ci(-.4,-.5,4.6,'fill="#dea" stroke="#9c6" stroke-width="1.4"')+ci(0,0,1.6,'#7a4');
const onionRing=(c='#a47')=>sym('oni'+c,()=>oval(1,2,15,11,'fill="none" stroke="#310" stroke-width="4" opacity=".18"')+hoop(0,0,15,11,c,4.4)+hoop(0,-.4,14,10,mix(c,'#fff',.72),2.4)+hoop(0,0,8.5,6,mix(c,'#fff',.5),2));
V.olive=()=>ci(1,2.4,8.6,K(.25))+ci(0,0,8.2,T('#434'))+ci(.6,.6,3.1,'#d84')+gl('M-5-3Q-3.6-5.6-1-6',1.6,.6);
V.mushroom=()=>bd('M-7 20L-5 3C-18 6-22-2-18-10-13-19 13-19 18-10 22-2 18 6 5 3L7 20Q0 24-7 20Z','#863',N('#eed4bb'))+pt('M-13-3Q0-9 13-3Q9 2 4 1L3 4H-3L-4 1Q-9 2-13-3Z','#864@.7');
V.kidney=()=>bd('M-12-2C-10-10 9-10 12-1 13 7 6 9 2 5 0 3-2 4-4 6-9 9-14 5-12-2Z','#511',LG('#a44','#822','#621'))+ln('M-7-4Q-1-7 5-5','#fdc',1.8,.75);
V.corn=()=>pt('M-5-4Q0-8 5-4L4 5Q0 7-4 5Z','#c81')+pt('M-4.6-4.4Q0-7.6 4.4-4.4L3 3.6Q0 5-3.4 3.6Z',LG('#fe8','#fb3'));
V.pea=()=>ci(.8,1.6,6.6,'#231@.3')+ci(0,0,6.2,RG('#cd8','#7b4','#482'));
V.chickpea=()=>bd('M-9 0C-9-8-2-10 3-8 9-8 11-1 8 4 5 10-9 10-9 0Z','#eb7')+ln('M-1-7Q1-3 5-3','#a73',1.3,.7);
V.avo=()=>lay('M-13-33C16-30 20 24-10 34 6 16 6-14-13-33Z',K(.2,'3 4'),`fill="${HG('#eea','#dd7','#8b4')}" stroke="#573" stroke-width="1.4"`)+gl('M1-20C10-8 11 10 1 22',1.8,.4);
V.avoh=()=>bd('M0-40C13-38 14-20 22-4 32 18 20 40 0 40-20 40-32 18-22-4-14-20-13-38 0-40Z','#342',RG('#feb','#dd8','#9b5'),.9)+ci(1,14,14,'#421')+ci(0,12.6,13,RG('#c85','#852','#531'))+gl('M-7 8Q-4 3 1 3',2.4,.55);
V.lseg=()=>pt('M0-3L-6.4-15.5Q0-20.5 6.4-15.5Z','#fd4')+ln('M-1.6-8L-2.6-14','#fea',1.2,.8);
V.lemo=()=>coin(23,'#eb2','#fec')+tm(8,i=>u('lseg',0,0,i*45));
V.lemw=()=>bd('M-30-8Q0-20 30-8 24 22 0 24-24 22-30-8Z','#d91',LG('#fe8','#fc3'))+pt('M-28-9Q0-20 28-9 20 8 0 9-20 8-28-9Z','#fec')+pt('M-22-8Q-8-14-2-14L-1 5Q-15 4-22-8ZM2-14Q12-14 22-8 15 4 1 5Z','#fc4')+ln('M-15-8L-5 0M14-8L5 0','#fea',1.6,.8);
V.roma=()=>u(fr('#84b84a'),0,0,0,[1.05,2])+pt('M-3.5 50C-2 10-1.6-10 0-40 1.6-10 3 10 5 50Z','#efc')+ln('M0 28L-17 14M0 28L18 12M0 8L-18-8M0 8L18-10M0-12L-14-26M0-12L14-27','#dea',2,.8);
const fr=(c='#7b4')=>sym('fril'+c,()=>{let s='';for(let i=0;i<13;i++){const a=i/12*TAU,b=a-.26,k=i%3?39:34;s+=(i?'Q'+I(cos(b)*k)+' '+I(sin(b)*k*.9)+' ':'M')+I(cos(a)*27)+' '+I(sin(a)*24)}return bd(s+'Z',dk(c,.35),LG(lt(c,.45),c),.94)+ln('M-20 8Q-4 4 18-10M-6 5L-10-12M2 1L2-16M-2 4L8 14',lt(c,.7),2,.8)});
V.apple=()=>pt('M-34-4C-24-24 24-24 34-4 24 14-24 14-34-4Z',K(.2,'2 5'))+pt('M-34-4C-24-26 24-26 34-4 24 13-24 13-34-4Z',LG('#e64','#b22'))+pt('M-33-3C-22-17 22-17 33-3 22 12-22 12-33-3Z',N('#f6ecc8'))+pt('M-10 4Q0-5 10 4 0 10-10 4Z','#dc8');
V.banana=()=>coin(16,'#da4',T('#feb'),.93)+tm(3,i=>g(pt('M0-8Q3-5 0-1.6Q-3-5 0-8Z','#db7')+ln('M-.9 -5v1M1 -4.6v1','#753',1.3),0,0,i*120))+gl('M-10-6Q-7-10.5-2-11.6',1.8,.8);
V.blue=()=>ci(1.6,3.2,11.4,'#212@.28')+ci(0,0,11,RG('#abe','#57b','#336'))+pt('M1-6L3-2.4 7-2 4.4 1 5.4 5 1.4 3.2-2.4 5-1.6 1-4-2-.6-2.6Z','#225')+ci(1.4,.6,1.8,'#459')+gl('M-7.4-3.6Q-6-7-3-8',2,.6);
V.rasp=()=>pt('M0-13C12-13 15-3 11 6 8 13 4 16 0 16-4 16-8 13-11 6-15-3-12-13 0-13Z','#612')+tm(4,j=>tm([3,4,3,2][j],i=>ci((i-([3,4,3,2][j]-1)/2)*7,j*6.6-8.4,4.2,T('#d35'))));
V.straw=()=>bd('M0 24C-9 20-21 4-19-7-17-17-6-17 0-13 6-17 17-17 19-7 21 4 9 20 0 24Z','#e33')+ln('M-10-5v2M-3-4v2M5-5v2M12-5v2M-8 4v2M0 5v2M8 4v2M-4 13v2M4 12v2','#fd8',1.9)+pt('M0-12L-13-16-7-19-9-25 0-20 8-26 7-19 14-16Z',LG('#8b5','#483'));
V.strh=()=>bd('M0 22C-9 18-19 4-17-7-15-16-6-17 0-14 6-17 15-16 17-7 19 4 9 18 0 22Z','#b22',RG('#f98','#e44'),.92)+pt('M0 13C-6 8-9 0-7-6-5-10-2-9 0-6 2-9 5-10 7-6 9 0 6 8 0 13Z','#fdc');
V.almond=()=>bd('M0-13C8-8 9 4 0 13-9 4-8-8 0-13Z','#642',LG('#d95','#a63'))+ln('M0-8V7M-3-5V4M3-5V4','#742',1,.6);
V.walnut=()=>bd('M0-12C10-16 18-8 16 1 15 11 6 16 0 12-6 16-15 11-16 1-18-8-10-16 0-12Z','#d6a263')+ln('M0-10V10M-4-7q-8-2-7 4M-4 1q-8-1-6 6M4-7q8-2 7 4M4 1q8-1 6 6','#8a5a2c',1.8,.75);
V.chilli=()=>ln('M-26 8Q0 16 26-8','#310',9,.18)+pt('M-26 0C-10 12 12 8 28-14 22 12-6 24-28 9Z',LG('#f64','#c21'))+ln('M-27 5Q-34 3-38-3','#583',4)+gl('M-18 6Q2 12 18-3',1.8,.55);
const hb=(n,x,y,rx,ry=rx)=>fl(n,x,y,rx,ry,'#473',3.2,4)+fl(I(n*.7),x,y,rx,ry,'#8b5',2.2,4);
const sesame=(n,x,y,rx,ry=rx)=>fl(n,x,y,rx,ry,'#a74',3.8,2)+fl(n,x,y,rx,ry,'#fec',3.2,2);
// == grains, pasta, potatoes: each fills an ellipse
const area=(rx,ry)=>rx*ry/3600; // 1 = a heap of 60×60
const heap=(x,y,rx,ry,c)=>lay(blob(rx,ry,13,.05,x,y),K(.2,'4 7'),c),size=(n,rx,ry,k)=>I(n*Math.min(area(rx,ry),k));
const fill=(x,y,rx,ry,c,s)=>heap(x,y,rx,ry,c)+twin(x,y,s)+dome(x,y,rx,ry,.15);
const full=(x,y,rx,ry,c,id,n,gap,s=1.12)=>fill(x,y,rx,ry,c,st(id,pl(size(n,rx,ry,3.4),x,y,rx-11,ry-9,gap),180,s));
const turn=(l,s=.7)=>{const a=R()*PI;return`${I(cos(a)*l)} ${I(sin(a)*l*s*2)/2}`};
const B={
  rice:(x,y,rx,ry,o={})=>fill(x,y,rx,ry,o.d||'#f3e8cc',wv(2,size(28,rx,ry,3.6),()=>`M${spot(x,y,rx,ry)}l${turn(6)}`,[o.e||'#dfcfa6',6.8],[o.c||'#fffdf6',5,'-.4 -.6'])),
  tomatorice:(x,y,rx,ry)=>B.rice(x,y,rx,ry,{c:'#ffb27a',d:'#ee8c4c',e:'#d9682e'}),
  couscous:(x,y,rx,ry,o={})=>fill(x,y,rx,ry,o.d||'#e2b45c',wv(2,size(40,rx,ry,3.4),()=>`M${spot(x,y,rx,ry)}h1`,[o.e||'#cf9a3c',7.4],[o.c||'#fee3a0',5.6,'-.5 -.9'])),
  quinoa:(x,y,rx,ry)=>B.couscous(x,y,rx,ry,{d:'#cdb080',e:'#a98650',c:'#f3e4c4'}),
  lentils:(x,y,rx,ry,o={})=>fill(x,y,rx,ry,'#431',wv(2,size(34,rx,ry,3.6),()=>`M${spot(x,y,rx,ry)}h1`,['#321',10],['#8f6538',8,'-.4 -.7'],['#c09a62',2.6,'-1.8 -2.2'])),
  spaghetti:(x,y,rx,ry,o={})=>{const c=o.c||'#fcd67c';return heap(x,y,rx,ry,dk(c,.34))+wv(6,I(5+3*Math.min(area(rx,ry),2.4)),()=>{const k=sqrt(rr(.02,1)),a=R()*TAU,b=a+rr(1,2.5),ox=x+rr(-6,6),oy=y+rr(-6,6),p=t=>I(ox+cos(t)*rx*k*.95)+' '+I(oy+sin(t)*ry*k*.95);return`M${p(a)}A${I(rx*k)} ${I(ry*k)} 0 0 1 ${p(b)}`},[dk(c,.36),7],[c,5.2,'-.3 -.5'],[lt(c,.6),1.5,'-1 -1.3'])+dome(x,y,rx,ry,.26)},
  noodles:(x,y,rx,ry)=>B.spaghetti(x,y,rx,ry,{c:'#f3cd90'}),
  spatzle:(x,y,rx,ry,o={})=>{const c=o.c||'#fdd862';return fill(x,y,rx,ry,dk(c,.22),wv(3,size(12,rx,ry,3.2),()=>{const p=spot(x,y,rx-6,ry-6),a=R()*TAU,u=cos(a)*9,v=sin(a)*8;return`M${p}q${I(u-v*.7)} ${I(v+u*.7)} ${I(u*1.5)} ${I(v*1.5)}t${I(u*.8)} ${I(v*.8)}`},[dk(c,.32),11],[c,8.6,'-.5 -.8'],[lt(c,.65),2.4,'-1.8 -2.2']))},
  penne:(x,y,rx,ry,o={})=>{const c=o.c||'#fbd78c',id=sym('pen'+c,()=>pt('M-24-10H18Q28-6 25 10H-18Q-26 6-24-10Z',K(.3,'2 3'))+pt('M-24-10H18Q27-4 25 10H-18Q-26 4-24-10Z',`fill="${LG(lt(c,.7),lt(c,.12),c,dk(c,.32))}" stroke="${dk(c,.42)}" stroke-width="1.3"`)+ln('M-19-3H20M-17 3H22',dk(c,.3),1.2,.6)+gl('M-18-7H12',2.2,.6)+oval(21.5,0,4.5,9,`fill="${dk(c,.6)}" transform="rotate(-18 21 0)"`));return full(x,y,rx,ry,dk(c,.2),id,7,24,o.s||1.12)},
  fusilli:(x,y,rx,ry,o={})=>{const c=o.c||'#ab5',id=sym('fus'+c,()=>ln('M-19 2H19','#310',16,.16)+tm(5,i=>pt('M-5-9Q3-11 6-5Q6 4 1 9Q-6 10-7 5Q-2 0-5-9Z',`fill="${LG(lt(c,.5),c,dk(c,.38))}" stroke="${dk(c,.45)}" stroke-width="1" transform="translate(${i*9-18} 0)"`)));return heap(x,y,rx,ry,dk(c,.2))+twin(x,y,st(id,pl(size(9,rx,ry,3.4),x,y,rx-10,ry-8,19)))+dome(x,y,rx,ry,.15)},
  gnocchi:(x,y,rx,ry,o={})=>{const id=sym('gno',()=>bd('M-17 0C-17-13-8-13 0-12.5 9-13 17-12 17 0 17 12 9 13 0 12.5-9 13-17 12-17 0Z','#b83',RG('#fec','#ed9','#da5'))+ln('M-9-8Q-6 0-9 8M-2-9Q1 0-2 9M5-9Q8 0 5 9','#b84',1.8,.65)+gl('M-13-5Q-11-9-7-9.5',2,.7));return heap(x,y,rx,ry,o.d||'#e9c583')+twin(x,y,st(id,pl(size(7,rx,ry,3.6),x,y,rx-12,ry-10,24)))+dome(x,y,rx,ry,.18)},
  potatoes:(x,y,rx,ry)=>st('pot',pl(size(6.5,rx,ry,3),x,y,rx-12,ry-10,27),180,1.05)+fl(12,x,y,rx,ry,'#463',2,5),
  wedges:(x,y,rx,ry)=>{const id=sym('wed',()=>bd('M-34 5C-22-15 20-17 34 3 24 14-22 16-34 5Z','#851',LG('#eb4','#c72'))+pt('M-31 3C-18-9 18-11 30 2 18 5-18 7-31 3Z',N('#f6dd88'))+gl('M-16-1Q0-6 14-3',1.8,.5)+fl(6,0,2,20,5,'#952',2.2,3,.65));return st(id,pl(size(7,rx,ry,3),x,y,rx-18,ry-8,19),70,1)+fl(10,x,y,rx,ry,'#573',2.2,4)},
  mash:(x,y,rx,ry)=>heap(x,y,rx,ry,N('#ed8'))+ln(tm(4,i=>`M${I(x-rx*.7)} ${I(y-ry*.5+i*ry*.32)}q${I(rx*.35)} -10 ${I(rx*.7)} 0t${I(rx*.62)} -2`),'#c94',2.6,.5)+dome(x,y,rx,ry,.18),
  beans:(x,y,rx,ry)=>full(x,y,rx,ry,'#6e1f18','kidney',9,17)
};
V.pot=()=>bd('M-22 0C-23-15-9-18 2-17 15-17 24-9 22 3 20 15 8 17-3 16-15 16-22 11-22 0Z','#f0c558',0,.9)+gl('M-12-5Q-4-11 5-10',2.2,.55)+fl(6,0,3,14,9,'#a62',2.4,3,.6);
// == meat, fish, eggs, dairy
// a sliced piece: crust outside, flesh inside, optionally pink in the middle
function sliced(n,crust,flesh,core){
  const id=sym('sl'+crust+(core||''),()=>lay('M-9-30C-3-37 9-36 12-27 17-9 16 13 11 28 7 36-7 36-11 27-16 9-15-12-9-30Z',K(.25,'4 4'),LG(lt(crust,.25),crust,dk(crust,.35)),`fill="${core?LG(mix(flesh,'#732',.3),flesh):LG(lt(flesh,.5),flesh)}" transform="translate(${core?-2:-4} 0)scale(${core?'.8 .87':'.62 .88'})"`,...(core?[`fill="${CG([core,0,1],[core,.55,.95],[core,1,0])}" transform="translate(-2 0)scale(.72 .8)"`]:[]))+ln('M-7-16L3-12M-9-4L5 0M-8 9L4 13M-5 20L3 22',core?'#a34a40':dk(flesh,.25),1.2,.4));
  return tm(n,i=>{const k=n-1-i,t=k/(n-1);return u(id,(t-.5)*n*16,sin(t*3.1)*-5,-8+t*5,.74+.3*sin(.5+t*2.3))});
}
const hen=(n=6)=>sliced(n,'#dc9a3e','#fff0d2');
const rare=(n=6)=>sliced(n,'#5a3322','#c4705c','#f2a398');
V.breast=()=>bd('M-64 6C-64-22-34-38 0-35 34-34 66-16 64 6 60 28 28 36-6 34-40 34-63 28-64 6Z','#ea4',0,.95)+gl('M-40-14Q-10-26 24-22',3.4,.4)+ln('M-44 14L-22-22M-20 24L6-26M8 26L34-20M34 22L52-6','#741',5,.6)+fl(20,0,2,48,24,'#952',2.4,3,.6);
const chunk=(c='#f0b964')=>sym('chk'+c,()=>bd('M-17-7C-16-13-10-13-2-14 7-16 14-14 16-8 19-1 18 7 13 11 6 14-4 14-10 13-17 12-19 3-17-7Z',dk(c,.42),LG(lt(c,.72),lt(c,.3),c))+pt('M-15 0C-6 6 6 2 16-3 17 6 13 9 6 11-4 13-12 12-14 8Z',`fill="${dk(c,.3)}" opacity=".55"`)+ln('M-8 6L-5 10M0 5L3 10M8 2L11 7',dk(c,.55),2,.6)+gl('M-11-9Q-2-12 7-11',2.4,.7));
const strips=(c='#8f5233')=>sym('stp'+c,()=>bd('M-27-5C-20-13-8-10 2-12 14-14 27-8 27-1 28 8 17 9 8 9-2 9-8 14-18 12-28 10-31 1-27-5Z',dk(c,.5),LG(lt(c,.42),c,dk(c,.22)))+ln('M-19-5L-15 8M-10-7L-7 8M-1-8L2 6M8-9L11 5M17-7L19 5',dk(c,.4),1.8,.55)+gl('M-19-6Q-4-10 6-9M14-8L20-6',2,.6));
function salmon(glaze){
  return sym('salm'+(glaze||''),()=>{
    const d='M-76-2C-74-27-34-37 8-34 48-32 76-20 76 0 75 20 46 30 4 32-40 34-76 22-76-2Z';
    return pt(d,K(.24,'5 13'))+pt(d,'fill="#a42" transform="translate(1 7)"')+pt(d,N('#e86'))
      +inside(d,`${ln(tm(8,i=>`M${i*20-74} -40Q${i*20-52} -2 ${i*20-78} 40`),'#fdb',3.4,.85)}${ln(tm(8,i=>`M${i*20-70} -40Q${i*20-48} -2 ${i*20-74} 40`),'#d53',1.6,.45)}${glaze?pt(d,`fill="${glaze}" opacity=".3"`)+pt('M-80-40H80V-6Q50 8 30-4T-14 0-50-2-80 6Z',`fill="${glaze}" opacity=".45"`):''}`)
      +gl('M-60-13Q-34-27 4-26M18-25L30-24',4,.6);
  });
}
V.flake=()=>bd('M-23 4C-22-10-6-15 10-14 22-12 26-2 22 6 14 15-20 16-23 4Z','#b53',LG('#fb9','#e86','#e74'))+ln('M-12-9Q-5 1-12 11M0-12Q7 0 0 13M12-11Q18 0 12 9','#fdc',2.4,.9);
V.shrimp=()=>ln('M14-12C-8-20-20 2-4 13 4 17 12 13 14 7','#310',14,.16)+ln('M14-13C-8-21-20 1-4 12 4 16 12 12 14 6','#d63',12)+ln('M13-14C-8-21-20 0-4 11 3 15 11 11 13 6','#f97',9)+ln('M2-20L3-11M-9-13L-3-7M-14-2L-6-1M-9 10L-4 4M2 15L3 8','#fdc',2.4)+pt('M14 8L25 6 21 12 25 18 15 14Z','#e53');
V.tofu=()=>pt('M-15-13H15V17H-15Z',K(.2,'3 3'))+box(-16,-13,32,30,4,'#b83')+box(-16,-16,32,28,4,N('#f6dda2'))+ln('M-9-9L7 5M0-11L11-2','#b73',2.6,.5);
V.ball=()=>ci(3,5,21,K(.25))+ci(0,0,20,RG('#c85','#853','#531'))+dt(14,0,1,15,15,'#531',3,.6)+dt(9,-4,-5,12,10,'#da7',2.4,.8);
V.bacon=()=>[[2,'#310@',15],[0,'#832',15],[-2,'#eca',5],[-6,'#c54',3.6],[4,'#b43',4]].map(([y,c,w])=>ln(`M-32 ${y}q8-12 16 0t16 0 16 0 14-3`,c.slice(0,4),w,c[4]&&.18)).join('');
V.lardon=()=>box(-11,-7,26,17,4,'#310@.25')+box(-13,-9,26,17,4,'#832')+box(-12.5,-9,24,14,3.5,'#c64')+box(-12.5,-5,24,4.6,2,'#fdb');
V.ham=()=>bd('M-34 8C-40-14-14-28 8-26 32-24 42-8 36 8 30 24 8 20-6 26-20 30-32 22-34 8Z','#c77',N('#eaa'))+ln('M-24 6C-20-14 8-20 22-8 30 2 12 12 2 6-6 0 4-6 10-2','#fff1ea',4,.85)+ln('M-26 12C-10 24 14 12 28 10','#c78',2.4,.7);
V.yolk=()=>ci(0,0,18.5,'#d81')+ci(-1,-1.5,17,T('#fb3'))+gl('M-11-6Q-8-13-1-14.5',3.4,.85);
V.poached=()=>lay(blob(41,37,11,.09),SH,'#dcb',up(T('#fffdf6')))+u('yolk',3,3)+pt('M9 14Q14 24 24 27 33 30 30 38 24 44 18 36 10 30 3 18Z','#fa2')+fl(9,0,0,26,24,'#432',1.8,1.6,.7);
V.fegg=()=>lay(blob(46,40,10,.16),SH,'#cb8',up(T('#fffdf5')))+u('yolk',3,2);
V.hegg=()=>bd('M0-22C11-22 17-6 17 4 17 15 9 21 0 21-9 21-17 15-17 4-17-6-11-22 0-22Z','#cca','#fffdf7',.95)+ci(0,4,10,'#e92')+ci(-.6,3.2,9,RG('#fd6','#fa2'));
const curds=(x,y,rx,ry)=>fill(x,y,rx,ry,'#f4ecd9',wv(2,size(15,rx,ry,3.6),()=>`M${spot(x,y,rx-4,ry-4)}l${turn(3)}`,['#dccfb2',12.8],['#fffdf6',10.6,'-.6 -1']));
const scramble=(x,y,rx,ry)=>{const v=['a','b','c'].map(k=>sym('scr'+k,()=>bd(blob(24,18,8,.2),'#d92',T('#fd6'),.92)+ln(`M${ri(-14,-8)} -3q8 -9 18 -3M-4 6q8 -5 14 0`,'#d93',2.2,.6)+gl('M-11-8q6-5 12-4',2.4,.7)));return st(v,pl(size(9,rx,ry,3),x,y,rx-12,ry-10,17),180,1.05)};
const crumble=(x,y,rx,ry,c='#842')=>twin(x,y,wv(2,size(17,rx,ry,3.6),()=>`M${spot(x,y,rx-4,ry-4)}l${turn(6)}l${turn(4)}`,[dk(c,.5),10.5],[c,8,'-.5 -.8'],[lt(c,.35),2.4,'-1.6 -2']));
const meatSauce=(x,y,rx,ry)=>lay(blob(rx,ry,15,.09,x,y),K(.26,'3 6'),RG('#d42','#b32','#821'))+crumble(x,y,rx-5,ry-5,'#a42')+dt(10,x,y,rx-8,ry-8,'#e53',6,.9)+gl(`M${I(x-rx*.6)} ${I(y-ry*.35)}q${I(rx*.25)} ${I(-ry*.35)} ${I(rx*.6)} ${I(-ry*.4)}`,3.4,.45);
V.feta=()=>pt('M-9-7L9-9 12 10-7 12Z','#310@.18')+pt('M-10-9L7-11 10 7-8 10Z','#dcb')+pt('M-10-10L7-12 8.5 3-8 6Z','#fffef9');
V.shav=()=>lay('M-20 5Q-6-14 20-8 10-1 14 7-4 2-20 5Z',K(.18,'2 4'),`fill="${N('#f6ecbe')}" stroke="#db6" stroke-width="1"`);
V.crou=()=>box(-10,-8,24,23,4,'#310@.22')+box(-12,-12,24,24,4,'#a62')+box(-11.5,-12,22,20,4,N('#eebb66'))+dt(7,-1,-2,7,6,'#b73',2.8,.7);
const parm=(n,x,y,rx,ry=rx)=>fl(n,x,y,rx,ry,'#dc7',3.6,5)+fl(n,x,y,rx,ry,'#fff8dc',3,5);
const friedOnion=(n,x,y,rx,ry=rx)=>wv(2,n,()=>{const p=spot(x,y,rx,ry),a=R()*TAU,u=I(cos(a)*16),v=I(sin(a)*13);return`M${p}q${I(u*.2-v*.8)} ${I(v*.2+u*.8)} ${u} ${v}`},['#521',6.6],['#a62',4.4,'-.3 -.6'],['#eb6',1.5,'-1 -1.5']);
const dz=(x,y,w,h,c,k=5)=>{const n=5,d=`M${x-w} ${I(y-h*.7)}`+tm(n,i=>`Q${I(x+(i%2?-w:w)*1.15)} ${I(y-h*.7+(i+.2)*h*.3)} ${I(x+(i%2?-w:w)*.75)} ${I(y-h*.7+(i+1)*h*.3)}`);return ln(d,dk(c,.25),k+1.5,.5)+ln(d,c,k)};
V.dl=()=>lay(blob(28,24.6,9,.07),K(.2,'3 5'),RG('#fff','#fffdf6','#e2dccf'))+ln('M-14 3C-8-20 17-14 11 3S-6 11 0-1','#d9d2c3',3.4,.7);
const dl=(x,y,r)=>u('dl',x,y,0,r/28);
const schnitzel=()=>lay(blob(98,66,21,.1),K(.28,'5 8'),'#851',up(T('#ea4'),.965))+ln(tm(9,()=>`M${spot(-14,0,68,46)}q${ri(10,22)} ${ri(-14,-4)} ${ri(28,44)} ${ri(-4,6)}`),'#a62',4,.42)+dt(75,0,0,86,57,'#a62',3.2,.65)+dt(70,-2,-3,84,55,'#fd9',2.8,.85)+gl('M-70-20Q-49-49-10-51',4,.35);
const toast=(s,x,y,r)=>g(lay('M-52-36C-68-62-28-72 0-66 28-72 68-62 52-36 56 0 56 34 53 54 50 63-50 63-53 54-56 34-56 0-52-36Z',K(.26,'5 8'),'#952',up(T('#ec7'),.92))+dt(26,0,0,42,48,'#c84',3,.55)+dt(16,0,0,42,48,'#fec',3.4,.7)+s,x,y,r);
// == things beside the dish
const metal=()=>HG('#899','#f7f7f4','#bcc','#889');
const fork=(x,y,r=0)=>g(lay('M-13-72Q-11-74-9.5-72V-46H-5.5V-72Q-4-74-2.5-72V-46H2.5V-72Q4-74 5.5-72V-46H9.5V-72Q11-74 13-72V-40Q13-24 3.4-20L5.5 78Q0 86-5.5 78L-3.4-20Q-13-24-13-40Z',K(.22,'4 6'),metal()),x,y,r);
const knife=(x,y,r=0)=>g(lay('M-6-80Q9-66 8 0H-6Z',K(.2,'4 6'),HG('#ccc','#fafaf8','#aaa'))+box(-6,0,13,84,6,metal()),x,y,r);
const sp=(x,y,r=0)=>g(pt('M-3-22L-5 76Q0 84 5 76L3-22Z',metal())+oval(4,-41,17,27,K(.2))+oval(0,-47,17,27,metal())+oval(1,-46,12.5,21,LG('#999','#f4f4f1')),x,y,r);
const np=(x,y,c='#f6f1e6',e='#b64',r=0)=>g(lay('M-54-96Q0-88 56-98 48 0 58 98 0 88-56 100-48 0-54-96Z',K(.2,'5 8'),LG(lt(c,.6),c,dk(c,.12)))+ln('M-38-90Q-32 0-40 92M-31-90Q-25 0-33 92',e,3,.8)+ln('M8-88Q2 0 12 86',dk(c,.3),2,.35)+gl('M14-88Q8 0 18 86',3,.6),x,y,r);
const dish=(x,y,r,c,fill)=>sd(x+4,y+6,r+7,r+6,.38)+ci(x,y,r,LG(lt(c,.6),c,dk(c,.3)))+ci(x,y,r-4,dk(c,.35))+ci(x+.6,y+1,r-5.5,fill)+gl(`M${F(x-r*.55)} ${F(y-r*.2)}A${F(r*.6)} ${F(r*.6)} 0 0 1 ${F(x)} ${F(y-r*.58)}`,2.4,.5);
const lemH=(x,y,s=1)=>u('lemo',x,y,14,1.5*s);
// == pictures
const fruit=(o)=>{ // white bowl of yoghurt, skyr, porridge or cottage cheese with fruit
  let s=o.base==='curds'?di('#f4ecd9')+curds(240,150,122,122):o.base==='oats'?di(T('#f1d9ab'))+twin(240,150,wv(2,70,()=>`M${spot(240,150,117)}l${turn(5)}`,['#cda868',10],['#fbeccb',8,'-.5 -.8'])):di(T('#fffcf5'))+ln('M150 150C150 90 215 62 262 74 330 90 342 160 300 200 262 232 196 216 192 170 190 134 230 112 262 128 288 144 278 178 250 178','#ddc',9,.75)+gl('M146 146C148 88 212 58 262 70 330 86 340 156 298 196',5,.9);
  return s+o.top();
};
const berriesOn=(ps,s=1.25)=>ps.map((p,i)=>u(['strh','blue','rasp','blue','straw','blue'][i%6],p[0],p[1],rr(-40,40),s*(i%2?1.15:1))).join('');
const granola=(x,y,rx,ry)=>{const c=sym('grn',()=>bd(blob(15,12,8,.2),'#c84')+fl(8,0,-1,10,7,'#fd9',4,3)+fl(4,0,1,9,6,'#852',2.6,3));return heap(x,y,rx,ry,'#c38d4b')+st(c,pl(size(20,rx,ry,9),x,y,rx-2,ry-2,12))+fl(26,x,y,rx,ry,'#ffe9b8',4,3)+st('almond',pl(5,x,y,rx*.8,ry*.8,22))};
const bun=h=>`M-107 0C-113 ${-h*.72}-59 ${-h} 0 ${-h}S113 ${-h*.72} 107 0Q107 9 98 9H-98Q-107 9-107 0Z`;
const wavy=h=>'M-112 42'+tm(11,i=>`q10.2 ${i%2?-h*.5:h} 20.4 0`)+'L106 28H-106Z';
const wrapHalf=(o)=>{ // cylinder lying down, cut face towards the viewer
  const face=oval(3,3,33,46,K(.2))+oval(0,0,33,46,dk('#ec8',.25))+oval(0,0,31,44,'#fec')+oval(0,0,27,39.5,dk(o.bg,.3));
  return u(sym('wh'+o.bg,()=>lay('M-108-34C-116-20-116 24-108 38-98 52-20 50 0 46V-46C-30-48-98-50-108-34Z',K(.24,'6 11'),LG('#fec','#eda','#c95'))
    +pt('M-106-30Q-60-8 0-12V-6Q-62-2-110-18Z','#b84@.4')+(o.grill?ln('M-92-40Q-82 0-92 42M-70-44Q-60 0-70 46M-48-46Q-38 0-48 47','#851',6,.5):dt(13,-62,2,44,34,'#b83',7,.5)+dt(8,-62,2,44,34,'#a62',3.6,.55))
    +gl('M-98-30Q-60-42-22-40',5,.55)+face+o.fill()+gl('M-22-27Q-10-42 6-41',2.6,.6)),0,0);
};
const S={ // name: [tables, draw]
yoghurt:['sky sand lilac',()=>np(56,160,'#eef1ee','#57b',-6)+bowl('#ccd',fruit({top:()=>granola(286,112,64,56)+st('blue',pl(17,196,186,60,50,18),40,1.35)+bs(292,186,1,20)}))+sp(426,150,8)+st('blue',[[392,44],[412,62],[66,40]],40)],
curdberries:['mint blush stone',()=>bowl('#7a9',fruit({base:'curds',top:()=>berriesOn([[196,112],[240,98],[282,118],[172,154],[222,146],[262,152],[306,158],[198,192],[246,196],[286,196]],1.35)+bs(318,112,1,20)}))+sp(52,150,-6)+st(['straw','rasp','blue'],[[428,70],[446,112],[414,108]],40,1.25)],
skyr:['butter sage sand',()=>bowl('#b86',fruit({top:()=>tm(7,i=>{const a=2.8+i*.62;return u('apple',240+cos(a)*68,154+sin(a)*66,a*57.3+110,1.45)})+dz(252,176,40,60,'#d98a22',4)+st('walnut',[[204,210],[240,222],[274,206]],40)+dt(90,240,160,80,72,'#a5612a',2.4,.75)}))+cinn(430,150)+g(appleWhole(),46,84,-10)+sp(62,226,-40)],
porridge:['sand sage sky',()=>bowl('#8aa',fruit({base:'oats',top:()=>tm(6,i=>u('banana',168+i*22,112-sin(i/5*3.1)*16,i*30,1.3))+st('blue',pl(11,250,186,62,36,19),40,1.25)+st('almond',[[176,166],[186,188],[318,146]])}))+sp(428,150,8)],
oatjar:['mint lilac sand',()=>counter('mint')+sd(262,268,118,20,.4)+g(oatJar(),16,19,0,.93)+g(u('straw',0,0,-24,1.5)+u('blue',36,14,0,1.25)+u('blue',60,16,20,1.2),372,246)+g(banan(),70,238,4,.9)],
shake:['blush butter sky',o=>shakeScene(o)],
pancakes:['butter sky blush',()=>counter('sky',206)+pancakeStack()],
eggtoast:['sage stone blush',()=>board()+g([[178,140,-7],[300,160,6]].map(([x,y,r],i)=>toast(pt(blob(47,53,12,.06,0,1),T('#bc5'))+ln('M-28-18q22-14 50-4M-32 4q26-14 62-2M-26 26q22-10 48-2','#de9',5,.8)+ln('M-28-10q22-14 50-4M-32 12q26-14 62-2','#793',2.4,.6)+u('poached',i?-2:3,8,i?20:-30,.84)+dt(12,0,0,42,46,'#c32',2.8,.9),x,y,r)).join(''),-24,-15,0,1.1)+u('avoh',424,86,18,1.1)+st('cherry',[[52,212],[78,232],[50,244]],60)+hb(8,64,70,26,20)],
scrambled:['sky butter sage',()=>np(48,150,'#f7f2e8','#68a',5)+plate('#fbf8f1')+[[170,92,-24],[202,72,-8]].map(p=>g(toast('',0,0,0),p[0]+18,p[1]+22,p[2],.72)).join('')+st('ham',[[298,92],[316,124]],16,1.08)+scramble(214,190,72,52)+hb(16,214,186,58,36)+dish(312,192,36,'#e6ecec','#eee7d8')+curds(312,192,27,26)+fl(5,312,190,18,16,'#473',2.2,3)+st('tomato',[[262,236],[288,240]],40,1)+fork(424,150,6)],
burrito:['clay butter sage',()=>board('#ca6')+[[312,100],[272,200]].map(p=>g(wrapHalf({bg:'#a62',grill:1,fill:()=>pt(blob(26,38,10,.05),'#fd6')+st('eggBit',[[-8,-22],[12,-14],[-10,10],[10,18],[0,30]],180,.9)+st('kidney',[[2,-30],[-14,-6],[14,4],[-6,24]],180,.8)+st('tomBit',[[4,-4],[-16,16],[14,-26]],90,1)+dt(8,0,0,20,32,'#583',4)}),p[0],p[1],-22,1.12)).join('')+dish(414,232,38,'#576',RG('#e64','#c32'))+dt(9,414,232,22,22,'#fa8',4,.8)+hb(7,414,232,22)+g(u('avoh',0,0,-16),54,82)+u('chilli',62,232,20,1.1)],
wraps:['sage sky butter',()=>board()+[[262,100,-20],[270,204,-20]].map(p=>g(wrapHalf({bg:'#583',fill:()=>st(fr('#8c5'),[[-6,-22],[8,24],[-10,8]],180,.62)+u('avo',8,-4,8,.8)+u('avo',-2,-2,8,.8)+u(chunk('#eda'),-9,-18,70,.78)+u(chunk('#eda'),-10,16,95,.85)+u('tomBit',10,-26,30,1.1)+u('tomBit',8,22,0,1.2)}),p[0]+18,p[1],p[2],1.12)).join('')+u('avoh',50,86,-14,1.05)+st('cherry',[[420,54],[440,78]],50)+u(fr(),434,232,20,1.1)+u('lemw',58,226,-20,.95)],
burger:['oak sage stone',()=>counter('butter')+burger({})],
crispy:['ink clay sage',()=>counter('sage')+burger({chicken:1})],
raclette:['walnut ink oak',()=>raclettePan()],
teriyaki:['sky stone sage',()=>bowl('#456',di('#edc')+B.rice(240,150,120,120)+st('broccoli',[[162,196],[196,222],[146,158]],30)+st('carrot',[[318,96],[336,120],[306,122]],40,1.25)+g(u(salmon('#8c3410'),0,0),254,158,-16,1.18)+sesame(26,254,152,62,26)+st('scal',pl(10,256,162,70,30,17),90,1.15))+chopsticks()+dish(48,228,30,'#578',RG('#742','#421'))],
honeysalmon:['forest sand stone',()=>plate('#ece5d8')+tm(6,i=>g(spear(0,0,0),188+i*3,212+i*9-(i%2)*2,78-i*2,1.5))+[[226,100,-12],[252,164,-12]].map(p=>u(salmon('#d82'),p[0],p[1],p[2],1.12)).join('')+ln('M170 134Q226 146 300 116M196 200Q250 210 322 180','#d82',7,.75)+ln('M200 201Q250 207 314 182','#fd8',2,.8)+st('garlic',pl(8,240,132,72,50,26),90,1)+hb(14,240,132,72,54)+u('lemo',326,96,10,1.12)+u('lemo',156,162,30,1)+g(honey(),52,150)+fork(430,150,5)],
tomatopasta:['sage sand stone',()=>bowl('#f0e9dc',di('#c8431f')+B.penne(240,150,120,120,{c:'#ff9152',s:1.25})+ts('spinach',6,84,58,1)+ts('tomato',5,78,56)+parm(16,240,150,72)+bs(242,142,1.25))+np(48,150,'#f3ede0','#585',-5)+fork(432,150,5)],
pesto:['butter sky sage',()=>bowl('#575',di('#8c9c3c')+B.fusilli(240,150,120,120)+ts(chunk('#eb7'),9,84,44,1.25)+ts('almond',16,92,20,.55)+parm(14,240,150,80)+st('tomato',[[180,204],[316,118],[288,226]],60)+bs(244,132,1.35))+bs(52,72,1.7,-20)+dish(56,214,33,'#ece5d8',RG('#9b4','#672'))+fork(430,150,5)],
stirfry:['blush sky sand',()=>bowl('#344',di('#531')+B.rice(240,172,118,100)+pt(blob(108,84,12,.06,240,134),'#631')+st('broccoli',pl(8,240,134,94,66,46),40,1.15)+st(strips(),pl(9,240,138,84,56,38),180,1.3)+st(strip('#d43'),pl(5,240,140,84,60,48),180,.95)+sesame(24,240,138,92,66)+st('scal',pl(8,240,138,88,62,26),90,1))+chopsticks()],
airfryer:['stone sage clay',()=>plate('#566')+B.wedges(208,108,92,62)+g(hen(6),262,186,-10,1.35)+fl(26,262,180,60,24,'#731',2.6,3,.7)+dish(162,196,32,'#f2ede2',RG('#fffdf5','#eec'))+hb(7,162,196,18)+u('pars',330,132,20,1.3)+u('pars',316,122,-20,1.1)+fork(52,150,-6)+u('lemw',430,90,20,1.1)+u('rose',430,220,24)],
tuscan:['walnut forest oak',()=>pan(di(T('#ec8'))+ln('M150 120q40-30 90-10t90-6M150 200q50 24 100 6t80-4','#fec',5,.6)+ts('spinach',9,92,40,1)+u('breast',216,108,-18,1.12)+u('breast',268,190,-18,1.16)+ts('sund',9,92,36)+hb(16,240,150,86)+parm(8,240,150,70))+bs(50,84,1.5,-20)+st('garlic',[[40,204],[66,220]],90,1.6)],
bolognese:['sage stone sky',()=>plate()+B.spaghetti(240,152,100,92)+meatSauce(240,142,60,50)+parm(18,240,140,48,38)+bs(244,130,1.25)+np(48,158,'#f4efe4','#a42',-4)+fork(56,150,-4)+dish(430,96,34,'#ece5d8','#ec8')+parm(16,430,96,20)+st('cherry',[[418,204],[446,218],[424,234]],60)],
caesar:['butter mint stone',()=>bowl('#ede6d8',di('#684')+[[-10,150,96],[42,196,82],[80,262,80],[128,322,120],[165,330,188],[212,284,222],[262,206,222],[300,152,178]].map(p=>u('roma',p[1],p[2],p[0],1.18)).join('')+st('roma',[[226,130],[262,168]],60,1)+g(hen(6),244,146,-14,1.15)+st('crou',[[176,116],[300,98],[318,166],[186,196],[256,214],[226,84]],60)+dz(240,150,64,120,'#fff8e4',3.5)+st('shav',[[206,178],[290,200],[284,122],[180,150],[232,100]],80)+dt(20,240,150,90,90,'#432',2.2,.6))+lemH(430,82,.9)+sp(50,150,-8)],
curry:['sand forest sky',o=>curryScene(o)],
schnitzel:['sage sky butter',()=>plate('#fbf8f1')+potatoSalad(306,98)+g(schnitzel(),222,178,-12)+u('lemw',218,166,-14,1.2)+u('pars',262,150,30,1.25)+dish(162,84,28,'#f1ece1',RG('#c23','#812'))+dt(7,162,85,14,14,'#e67',4.5,.8)+np(44,150,'#f5efe3','#575',-3)+fork(46,150,-3)+knife(434,150,3)],
kasespatzle:['oak walnut sage',()=>pan(di('#c83')+B.spatzle(240,150,116,116)+cheeseMelt()+friedOnion(24,240,146,74,62)+fl(26,240,150,92,92,'#593',3.6,5))+wedge(54,92)+dish(56,222,30,'#efe8da',RG('#ac6','#694'))+fl(14,56,222,16,16,'#dea',3,4)],
steak:['ink stone walnut',()=>board('#b85')+B.potatoes(196,96,82,54)+g(rare(7),252,186,-14,1.42)+dt(14,252,184,78,30,'#fff',2.4,.8)+u('rose',318,104,38,1.15)+u('rose',296,92,14,.9)+dish(166,214,27,'#ece5d8',RG('#7a4','#572'))+u('cherry',336,150,0,1)+st('garlic',[[46,72],[70,88]],90,1.7)+dish(54,222,24,'#ece5d8','#fffefa')+knife(436,150,4)],
burritobowl:['blush sand mint',()=>bowl('#edc',di('#edc')+B.rice(182,96,72,62)+B.beans(158,186,58,54)+g(pile(),238,226)+cornHeap(304,206,58,50)+salsa(320,132,48,46)+g(hen(5),252,82,10,1.08)+[0,1,2].map(i=>u('avo',214+i*15,154-i*2,12+i*7,1.05)).join('')+dl(272,156,20))+u('lemw',430,80,-16,1.1)+u('chilli',56,110,64,1.2)+fork(56,216,-20)],
batatebowl:['sky lilac sage',()=>bowl('#577',di('#edc')+B.rice(240,92,84,58)+sweetCubes(166,168,62,66)+g(pile(),318,122)+crumbs(276,196,76,56)+[0,1,2].map(i=>u('avo',306+i*14,146+i*4,20+i*8,1)).join('')+dl(226,146,22)+hb(18,250,160,80,60)+st('scal',pl(6,276,190,50,34,20),90,1))+fork(428,150,6)+u('lemw',50,90,-18,1.05)],
chilli:['stone butter clay',()=>bowl('#355',di(RG('#b32','#821','#611'))+crumble(240,150,116,116,'#832')+ts('kidney',15,100,28,1.25)+ts('corn',15,100,22,1.3)+ts('tomBit',9,96,32,1.5)+dl(240,140,32)+st('pars',[[256,128],[226,150],[300,196],[180,100]])+ts('scal',8,90,30,1.05))+nachos()+u('chilli',430,84,-30,1.25)],
couscous:['clay sky butter',()=>bowl('#478',di('#e2b45c')+B.couscous(240,150,120,120)+ts('cucumber',7,96,44)+ts('tomato',7,94,44)+ts(chunk('#eb6'),8,76,40,1.25)+ts('olive',7,96,36,1.05)+ts('feta',8,92,34,1.25)+ts('pars',4,70,50))+lemH(430,84,.9)+sp(48,150,-6)],
omelette:['sage butter sky',()=>plate()+omelette()+st('cherry',[[172,86],[198,72]],50)+st(fr(),[[286,76],[316,98]],90,.95)+np(46,150,'#f5efe3','#c93',-4)+fork(48,150,-4)],
soup:['sage sand sky',o=>soupScene(o)],
bake:['sage sky stone',o=>bakeScene(o)],
pizza:['stone oak sage',()=>pizza()+bs(50,80,1.5,-20)+st('cherry',[[424,210],[446,232]],50)],
sandwich:['sky sage butter',o=>board()+toast('',196,142,-10)+sandwichTop(o)+st('cherry',[[424,60],[444,86]],50)],
stew:['sand sage stone',o=>stewScene(o)],
salad:['stone butter sky',o=>saladScene(o)],
bowlup:['sage sand sky stone blush butter mint',o=>bowlUp(o)],
plateup:['sage sand sky stone blush butter mint',o=>plateUp(o)]
};
// == pieces used by single pictures
V.eggBit=()=>bd(blob(13,10,7,.16),'#d92',T('#fd6'));
V.tomBit=()=>bd('M-7-5L6-7 8 5-5 7Z','#a21',LG('#f75','#d32'));
V.sund=()=>bd(blob(16,9,8,.14),'#711',RG('#e64','#c32','#921'))+ln('M-9-1Q0-5 9 0','#711',1.6,.7);
V.garlic=()=>bd('M-9 0C-9-8 2-10 8-4 12 2 6 9-2 8-7 8-9 5-9 0Z','#c95',N('#f6ecc9'));
const spear=(x,y,r)=>g(ln('M2 4V-54','#310',9,.15)+ln('M0 0V-56','#573',9)+ln('M-1 0V-56','#8b5',5.5)+pt('M-5.5-52Q-6-68 0-76 6-68 5.5-52Z','#574')+ln('M-4-20l4-5M4-34l-4-5M-3-58l3-5M3-64l-3-4','#362',2),x,y,r);
const cinn=(x,y)=>g(tm(2,i=>`<g transform="translate(${i*17-8} ${i*8})rotate(${i*9-6})">${box(-6,-50,16,104,7,'#310@.2')+box(-9,-54,16,104,7,HG('#a63','#d95','#842'))}${ln('M-1-50V46','#631',2,.8)}</g>`),x,y);
const appleWhole=()=>bd('M0-28C14-38 38-28 36 0 34 24 16 38 0 32-16 38-34 24-36 0-38-28-14-38 0-28Z','#e03c32')+ln('M0-22Q2-34 8-40','#532',4)+gl('M-24-8Q-20-20-10-22',5,.5);
const banan=()=>pt('M-62-18C-40 22 30 32 66-8 70-14 66-18 60-14 26 8-22 2-50-28Z',K(.2,'3 8'))+pt('M-64-20C-42 26 30 34 66-8 70-14 66-20 60-16 26 6-20 0-50-30Z',N('#fc3'))+ln('M-54-22C-26 14 26 16 60-10','#c82',2,.6)+ln('M-52-24L-62-40','#872',7)+ln('M64-13h3','#532',6);
const chopsticks=()=>tm(2,i=>g(lay('M-3-120H3L5 130H-5Z',K(.2,'4 6'),HG('#842','#c75','#742')),424+i*17,150,7-i*4));
const honey=()=>dish(0,0,36,'#e6ebe8',T('#ea2'))+ln('M4 4L42 44','#a63',8)+oval(2,2,13,11,N('#b74'))+ln('M-7-4L10-4M-9 1H12M-7 6H10','#742',1.8,.7);
const pile=()=>st(fr('#7dae4c'),[[-26,2],[30,6],[4,-4]]);
const cornHeap=(x,y,rx,ry)=>full(x,y,rx,ry,'#eda62a','corn',11,12,1.5);
const salsa=(x,y,rx,ry)=>full(x,y,rx,ry,'#a21','tomBit',9,16,1.65)+hb(6,x,y,rx-8,ry-8);
const crumbs=(x,y,rx,ry)=>heap(x,y,rx,ry,'#521')+crumble(x,y,rx,ry,'#953')+dome(x,y,rx,ry,.24);
V.cube=()=>pt('M-13-9L11-13 17 11-9 16Z',K(.25,'2 3'))+pt('M-14-10L10-14 16 10-10 15Z','#b51')+pt('M-14-11L10-15 14 5-10 10Z',LG('#fb6','#e82'))+gl('M-8-6L5-8',2,.45)+ln('M-6 4L8 1','#a41',2.6,.6);
const sweetCubes=(x,y,rx,ry)=>heap(x,y,rx,ry,'#a41')+st('cube',pl(size(12,rx,ry,9),x,y,rx-10,ry-10,19),40,1.05);
const potatoSalad=(x,y)=>{const id=sym('pslice',()=>oval(1.5,3,20,17,K(.22))+oval(0,0,20,17,'#c94')+oval(-.5,-1,18.5,15.5,T('#fd9'))+gl('M-10-5Q-5-11 3-11',2,.7));return st(id,pl(11,x,y,46,38,18),50,1.05)+st(onionRing(),[[x-14,y+8],[x+22,y-12]],90,.7)+fl(18,x,y,42,34,'#583',3.2,4)};
const wedge=(x,y)=>g(pt('M-44 22L30-34 46 10-34 48Z',K(.24,'4 9'))+pt('M-44 20L46 6V22L-40 44Z','#d92')+pt('M-44 20L30-34Q46-16 46 6Z',LG('#fe9','#fc5'))+pt('M30-34Q46-16 46 6V22Q48-10 33-32Z','#b72')+oval(6,0,7,5,'#da3')+oval(26,-8,5,4,'#da3')+oval(-8,12,5,3.5,'#da3')+oval(10,24,6,4,'#b72'),x,y);
const cheeseMelt=()=>ln('M160 116q24 30 50 6t54-14 60 22M158 186q30-20 62 0t70 6 40-26','#fea',10,.8)+ln('M170 126q24 22 44 2t50-14M178 194q24-12 46 2t58 6','#fffbe0',4,.8)+dt(9,240,150,92,92,'#c72',12,.35);
const nachos=()=>[[50,72,10],[66,108,70],[44,232,-20]].map(p=>g(bd('M-28 20Q0 28 30 18 12-4 2-30-14-6-28 20Z','#f6c466',N('#f6c466'))+dt(8,0,6,14,10,'#c82',3,.7),p[0],p[1],p[2],1.05)).join('');
function omelette(){
  return g(bd('M-104 12C-100-44-44-66 6-64 62-62 104-34 106 10 104 26 88 30 70 26 20 16-30 18-74 32-92 36-106 30-104 12Z','#fd5',0,.96)+pt('M-92 28C-40 8 40 6 96 24 92 34 80 32 68 28 20 18-30 20-72 34-84 38-92 36-92 28Z','#feb')+pt('M-60-18C-40-44 0-52 34-44 60-38 50-26 24-28-10-32-30-20-44-10-56-4-68-6-60-18Z','#c82@.45')+st('mushroom',[[-46,30],[4,24]],30,.8)+st('tomBit',[[-20,30],[28,24],[60,28],[-68,34]],60,1.5)+st('spinach',[[42,30],[-32,38]],120,.5)+hb(22,0,-20,72,28)+gl('M-82-10Q-60-46-14-54',5,.5),238,166,-10,1.08);
}
function pizza(){
  return sd(249,164,144,142,.44)+ci(240,150,134,T('#d94'))+ci(240,150,115,'#b32')+pt(blob(109,109,22,.05,240,150),T('#fd8'))
    +dt(18,240,150,104,104,'#c42',14,.55)+st(sym('moz',()=>pt(blob(18,15,8,.16),RG('#fffdf2','#fec'))),ring(9,88,44))+ts('tomato',9,86,48,1.45)+[[206,112,20],[284,140,130],[226,204,250]].map(p=>bs(p[0],p[1],1.05,p[2])).join('')+ln('M115 111L365 189M203 24L277 276M147 243L333 57','#841',2,.5)+dt(12,240,150,122,122,'#841',5,.3);
}
function pancakeStack(){
  const one=sym('pcake',()=>pt('M-104 0V12C-104 30-50 40 0 40S104 30 104 12V0Z','#d94')+pt('M-104 6C-90 28-40 34 0 34S90 28 104 6V12C96 30 50 40 0 40S-96 30-104 12Z','#b72')+ln('M-103 5C-88 26-40 31 0 31S88 26 103 5','#fda',7)+oval(0,0,104,27,RG('#ea5','#c83','#a62'))+oval(0,-1,95,23,'fill="none" stroke="#ec8" stroke-width="3" opacity=".7"'));
  return sd(246,254,154,34,.42)+oval(240,248,146,34,N('#e9e4da'))+oval(240,245,140,30,'#fbf8f1')+oval(240,243,114,22,'#dcb')
    +[[2,212],[-3,186],[3,160],[-1,134],[2,108]].map(p=>u(one,240+p[0],p[1])).join('')
    +pt('M160 100C190 84 290 84 322 102 330 112 322 118 324 136 325 150 312 152 310 138 308 126 296 126 292 136 288 158 292 178 282 182 270 184 272 160 268 142 262 128 240 128 232 134 224 142 228 170 218 172 206 172 212 146 206 134 198 122 178 126 176 142 174 156 162 156 162 142 164 126 150 110 160 100Z',`fill="${LG('#d82','#a51')}" opacity=".93"`)+ln('M176 98Q220 88 262 91M214 142v18M276 150v20M168 124v14','#fd9',3.4,.75)
    +[[196,98,1.25],[226,90,1.3],[258,88,1.3],[288,97,1.25],[212,76,1.25],[243,68,1.35],[272,76,1.25]].map(p=>u('banana',p[0],p[1],0,[p[2],p[2]*.78])).join('')+u('blue',228,54,0,1.25)+u('blue',254,48,20,1.25)+u('rasp',282,58,20,1.05)+u(leaf(),206,58,-60,.9)
    +u('blue',350,250,0,1.1)+u('blue',132,250,30,1.1)+u('straw',420,262,-70,1.3)+g(banan(),58,262,-4,.75);
}
function burger(o){
  const top=o.chicken?['#fc7','#d83','#a52']:['#fc8','#d94','#b62'];
  let s=sd(8,96,146,20,.45)+box(-146,82,292,17,8,'#853')+box(-146,79,292,15,7,N('#d4a26e'));
  s+=pt('M-100 44H100Q106 60 94 74 88 80 76 80H-76Q-88 80-94 74-106 60-100 44Z',LG(...top))+pt('M-100 44H100L101 52H-101Z','#feb');
  s+=pt(wavy(19),`fill="${dk('#694',.25)}" transform="translate(0 3)"`)+pt(wavy(17),LG('#bd7','#7a4'))+ln('M-98 38q50 8 98 0t96 0','#dea',2.4,.7);
  if(o.chicken){
    s+=pt('M-116 14C-118-6-104-18-84-14-70-24-44-16-30-20-10-26 14-14 30-20 52-26 72-14 88-16 108-14 120 2 114 18 118 34 98 42 82 36 66 46 46 34 28 40 8 46-12 36-32 40-52 46-70 36-86 38-106 40-118 30-116 14Z',`fill="${T('#d93')}" stroke="#841" stroke-width="2"`)+dt(70,0,11,104,22,'#a51',4.5,.6)+dt(64,-2,7,102,20,'#fd9',4,.85)+ln('M-92 6q14-12 30-4M-30 0q18-12 34 0M40 2q20-14 38 0','#841',2.6,.5);
    s+=pt('M-104-16Q-60-30 0-26T104-18Q112-6 96-4 84-2 82 8 74 14 70 2 40-8 20 0 14 14 6 6 0-6-40-4-48 12-56 4-60-8-90-2-106-4-104-16Z','#fff4d8')+wv(2,26,()=>`M${ri(-98,92)} ${ri(-34,-22)}q${ri(4,12)} ${ri(-8,8)} ${ri(10,20)} ${ri(-3,3)}`,['#626',6],['#a59',4,'0 -.6'],['#dbd',1.2,'0 -1.5'])+[-62,4,66].map(x=>oval(x,-33,25,6,'#673')+oval(x,-35,23,4.5,'#bc6')).join('');
  }else{
    s+=[-58,0,58].map(x=>box(x-34,20,68,15,7,'#b21')+box(x-33,20,65,9,4.5,'#e53')).join('');
    s+=pt('M-108 8C-112-10-96-14-80-13-30-18 40-17 82-13 100-13 112-8 108 8 110 18 96 21 82 20 30 23-40 23-84 20-100 21-110 18-108 8Z',LG('#9a5a38','#6a3820','#42200f'))+dt(38,0,4,98,12,'#321',5,.55)+dt(24,-4,-1,94,7,'#b85',3.6,.7)+pt('M-108-14H108L92-4 76-6 58 16 38-4-14-6-36 20-60-5-84-4Z',LG('#fd5','#fa2'))+ln('M-100-13H100','#fea',3,.8)+[-52,16,68].map(x=>oval(x,-19,31,5.5,'#836')+oval(x,-20.5,29,3.6,'#f3dbe8')).join('');
  }
  s+=g(pt(bun(o.chicken?72:82),LG(...top))+pt('M-104 1Q0 10 104 1 104 9 95 9H-95Q-104 9-104 1Z','#841@.5')+gl('M-82-32Q-62-60-20-67',7,.5)+(o.chicken?gl('M-60-26Q-20-46 40-44',3,.25):ln(tm(19,i=>{const a=(i%7)/6*2.2-1.1,k=[.92,.68,.4][i/7|0];return`M${I(sin(a)*82*k+rr(-4,4))} ${I(-14-cos(a)*52*k-rr(0,6))}l${ri(-3,3)} 4`}),'#fec',5.2)+ln(tm(8,i=>`M${ri(-66,66)} ${ri(-44,-18)}l3 3`),'#c83',1.6,.6)),0,-42);
  const side=o.chicken?u('pars',-196,82,-20,1.5)+u('cherry',190,78,0,1.35):g(fries(),196,38)+u('cherry',-196,78,0,1.35)+u('cherry',-166,86,20,1.1);
  return g(s,240,160,0,[1.04,1.12])+g(side,240,166);
}
const fries=()=>ln(tm(8,i=>`M${i*8-28} 30L${I(i*9-32+rr(-5,5))} ${ri(-46,-14)}`),'#b72',10)+ln(tm(8,i=>`M${i*8-29} 30L${i*9-33} ${ri(-40,-14)}`),'#fc6',7)+pt('M-36-4H36L28 58H-28Z',HG('#f7f2e6','#fffdf6','#dcb'))+ln('M-22 0L-17 54M-8 0L-6 54M8 0L6 54M22 0L17 54','#c54',5,.75);
function raclettePan(){
  const corni=sym('corni',()=>bd('M-23 7C-26-4-12-13 4-11 18-10 27-3 23 4 16 12-18 16-23 7Z','#452',LG('#bc5','#793','#572'))+dt(9,0,-1,16,6,'#cd8',2.6,.8));
  const inner=g(box(-74,-66,148,140,26,'#110','opacity=".36" transform="translate(8 13)"')+box(58,-15,128,30,14,'#110','opacity=".3" transform="translate(6 10)"')+box(60,-13,36,25,0,'#222')+box(88,-16,100,31,14,N('#a63'))+box(98,-11,76,4,2,'#fff@.3')+box(-78,-72,156,146,28,N('#333'))+box(-71,-65,142,132,23,LG('#211','#444'))
    +u('pot',-32,-28,20,1.5)+u('pot',28,-34,-30,1.5)+u('pot',-26,30,80,1.5)+u('pot',34,26,10,1.5)
    +g(pt('M-62-40C-50-58-20-46 0-54 26-62 58-56 62-32 66-10 58 6 63 28 64 54 40 60 18 56 0 52-10 62-32 58-58 56-66 36-60 14-56-4-70-22-62-40Z',`fill="${T('#fd5')}" opacity=".96"`)
    +ln('M-44-34Q-20-46 4-36M14-28Q36-40 48-26M-46 14Q-28 0-8 12M12 24Q30 8 48 20','#fffbd8',6,.8)+dt(12,0,0,48,42,'#d98a1c',9,.45)+dt(10,0,0,48,42,'#a5541a',3.6,.6)+dt(10,2,2,50,46,'#631',2.2,.7)+ln('M-48 40Q-30 50-8 46','#d92',3,.6),6,14,4,[.92,.8]),228,162,-20,1.15);
  return board('#777')+st(corni,[[132,62],[160,46],[142,86]],24,1.05)+st('pot',[[312,50],[352,78],[332,232]],50,1.2)+st(sym('perl',()=>ci(2,3,10,K(.25))+ci(0,0,9.5,T('#f6efdd'))),[[120,226],[142,244],[118,252]],40)+inner+g(wedge(0,0),46,120,0,1.2)+st('ham',[[432,206],[444,242]],20,.95);
}
const glassy=c=>HG([c,.04,.4],[c,.2,0],[c,.78,0],[c,.97,.4]);
function oatJar(){
  const jar='M160 66H320V84C334 92 338 102 338 118V238C338 256 328 266 310 266H170C152 266 142 256 142 238V118C142 102 146 92 160 84Z';
  const flakes=(y,h,n)=>fl(n,240,y,78,h,'#b95',4.6,3,.7)+fl(n,240,y,78,h,'#fed',3.2,3,.9),
    lid=tm(11,i=>u(['strh','blue','rasp','blue'][i%4],176+i*13,[66,58,46,40,32,30,34,40,46,56,66][i],rr(-30,30),1.45));
  return inside(jar,`${box(140,60,200,210,0,'#edb')}${flakes(236,30,40)}${pt('M140 206Q190 192 240 204T340 200V178H140Z','#825')}${pt('M140 194Q190 182 240 192T340 188V166Q290 176 240 168T140 172Z',LG('#c47','#825'))}${dt(16,240,182,92,8,'#513',7,.6)}${pt('M140 176Q190 164 240 174T340 170V128H140Z','#fffdf6')}${pt('M140 140Q190 128 240 138T340 134V56H140Z','#edb')}${flakes(104,26,34)}${dt(24,240,104,86,28,'#433',2.6,.7)}${box(140,60,200,210,0,glassy('#643'))}`)
    +ln(jar,'#fff',6,.7)+ln(jar,'#698',1.4,.7)
    +gl('M160 120V228',9,.65)+gl('M176 116V150',4,.5)+lid+bs(244,16,.95,0)+box(153,66,174,15,7,'#fff','opacity=".5" stroke="#899" stroke-width="1.2"')+gl('M166 71H270',3,.8);
}
function shakeScene(o){
  const C={choc:['#a64','#743','#522'],berry:['#eab','#d68','#a46'],green:['#bd8','#9b5','#683'],vanilla:['#fec','#eda','#db6'],mango:['#fc7','#fa3','#d72']}[o.c],foam=lt(C[0],.55),x=240;
  const ban=o.ban||o.c==='vanilla';
  return counter(o.t)+sd(x+16,268,96,17,.42)+ln('M262 64L300-30','#310',13,.1)
    +inside('M168 58H312L296 254Q294 266 282 266H198Q186 266 184 254Z',`${box(160,50,160,220,0,LG(...C))}${o.c==='choc'||o.ban?ln('M182 60Q196 120 184 168T206 250M300 64Q280 110 294 150T276 232M238 74Q250 110 236 140',o.c==='choc'?'#421':'#853',9,.55):''}${dt(20,x,170,60,86,lt(C[0],.4),4,.45)}<path d="M160 58H320V86Q300 98 280 88T240 92 200 88 160 90Z" fill="${foam}"/>${dt(18,x,76,66,10,'#fff',6,.7)}${box(160,50,160,220,0,glassy('#211'))}`)
    +oval(x,58,72,15,LG(lt(foam,.7),foam))+gl('M200 58Q214 48 240 50T282 58',4,.8)
    +gl('M250 60L282-16',14)+ln('M250 60L282-16',{choc:'#d64',berry:'#588',green:'#da3',vanilla:'#58a',mango:'#c54'}[o.c],12)+gl('M247 58L278-16',3,.5)
    +ln('M168 58L184 254Q186 268 198 268H282Q294 268 296 254L312 58','#fff',5,.75)+oval(x,58,73,15.5,'fill="none" stroke="#fff" stroke-width="4" opacity=".85"')+gl('M184 82L197 238',8,.6)+gl('M202 88L208 150',3.5,.45)
    +(o.c==='berry'?u('straw',182,48,20,1.5)+u('blue',216,52,0,1.2):o.c==='green'?bs(204,50,1.4,-20):'')
    +(ban?u('banana',176,50,0,1.65)+u('banana',206,54,0,[1.05,.7]):'')+(o.c==='choc'?fl(14,262,57,24,6,'#421',4.5,4):'')
    +(ban?g(banan(),72,246,-4,.98):o.c==='berry'?u('straw',66,250,-60,1.6)+u('straw',104,256,40,1.3):o.c==='green'?u('spinach',66,246,70,1.5)+u('spinach',104,254,-50,1.2):'')
    +(o.c==='choc'?g(chocBlock(),398,250):o.c==='berry'?u('blue',380,258,0,1.3)+u('rasp',410,254,10,1.4):g(u('almond',0,0,70,1.5)+u('almond',30,8,110,1.5),388,252));
}
const chocBlock=()=>sd(6,14,58,14,.4)+tm(2,j=>tm(3,i=>g(box(-15,-10,30,20,3,LG('#853','#522','#311'))+box(-10,-6,20,10,2,'#742'),i*31-30-j*6,j*19-12)));
function curryScene(o){
  const c={red:'#d63',yellow:'#ea3',green:'#8a4'}[o.c||'red'],p=PR[o.p]||PR.chicken;
  return bowl(o.c==='green'?'#edc':'#356',di(RG(lt(c,.28),c,dk(c,.28)))+ln('M140 128Q190 80 250 96T336 124M146 196Q204 236 262 216T340 176',lt(c,.62),9,.6)+ln('M160 146Q206 112 262 126T326 168',lt(c,.75),5,.65)+dt(26,240,150,108,108,dk(c,.4),5,.35)
    +st(p.a(),pl(8,226,158,84,80,44),180,1.35)+(o.v||['pepper','basil']).slice(0,3).map(v=>v==='basil'?'':(VEG[v]||VEG.pepper)(ring(6,92,48))).join('')+B.rice(312,86,54,44)+ln('M176 180Q210 206 262 186','#fffaf0',7,.85)+st(sym('cring',()=>ci(0,1,7.5,'#821')+ci(0,0,7,'#e43')+ci(0,0,3.6,'#fc9')),pl(6,220,164,80,70,38),90,1.15)+bs(216,140,1.35,-10))+u('chilli',52,92,40,1.25)+u('lemw',50,216,10,1)+sp(430,150,6);
}
function soupScene(o){
  const c={tomato:'#d42',pumpkin:'#e93',green:'#9b5',cream:'#eda',broth:'#da5'}[o.c],broth=o.c==='broth';
  return np(48,150,'#f6f1e6','#898',-5)+bowl({tomato:'#ece5d8',pumpkin:'#455',green:'#ece5d8',cream:'#788',broth:'#578'}[o.c],di(RG(lt(c,.3),c,dk(c,.16)))+gl('M146 116Q186 62 252 58',7,.3)
    +(broth?B.noodles(240,166,86,72)+st(chunk('#edb'),pl(5,240,150,76,70,44))+ts('carrot',8,92,38)+ts('pars',5,80,44,1.25)+dt(16,240,150,104,104,'#feb',7,.5)
      :ln('M182 168C172 116 226 96 268 112 314 132 304 190 256 196 218 198 204 166 230 150 250 140 268 156 258 168',lt(c,.85),10,.95)+gl('M182 168C172 116 226 96 268 112',4,.8)+st('crou',[[184,204],[212,216],[316,130]],60)+(o.c==='pumpkin'?st(sym('seed',()=>bd('M0-10C7-4 6 6 0 10-6 6-7-4 0-10Z','#452',LG('#ab6','#683'))),pl(9,250,150,50,46,20)):bs(246,142,1.5))+dt(18,240,150,90,90,'#432',2.4,.6)))
    +sp(430,150,6);
}
function bakeScene(o){
  const p=o.p?PR[o.p]:null;
  return sd(250,166,176,140,.4)+box(78,112,324,78,28,'#843')+box(104,42,272,218,44,LG('#d86','#b64','#832'))+box(113,50,254,200,37,'#621')+box(116,55,249,194,35,T('#fc5'))
    +ln('M130 90Q180 66 230 84T350 80M130 220Q190 236 250 222T350 214','#c42',8,.6)+(o.b?B.penne(240,152,106,78):'')
    +st(sym('mel',()=>pt(blob(24,18,9,.18),RG('#fffbdc','#fd8','#eb4'))),pl(o.b?8:14,240,152,92,64,30))+dt(22,240,152,104,78,'#c4711f',10,.4)+(p?st(p.a(),pl(6,240,152,88,62,50),180,1):'')+(o.v||['tomato']).slice(0,2).map(v=>(VEG[v]||VEG.tomato)(pl(6,240,152,94,68,50))).join('')+dt(14,240,152,104,78,'#841',4,.4)+hb(20,240,152,96,70)+gl('M128 92Q134 64 164 61',5,.5);
}
function sandwichTop(o){
  const p=PR[o.p]||PR.ham;
  return g(u(fr(),-30,-30,0,1.15)+u(fr('#9c5'),30,-28,60,1.15)+u(fr(),-28,34,120,1.15)+u(fr('#9c5'),30,34,200,1.15),204,144,-10)+st('tomato',[[176,104],[222,98],[180,186],[232,184]],60,1.6)+st(p.a(),[[186,146],[226,142],[208,118],[208,170]],60)+toast('',296,168,10);
}
function stewScene(o){ // lentils, beans, goulash
  return bowl('#edc',di('#431')+(o.b==='beans'?di('#831')+B.beans(240,150,120,120):o.b==='goulash'?di(RG('#c52','#932','#621'))+ts(chunk('#853'),14,94,34,1.35)+VEG.potato(ring(7,86,46)):B.lentils(240,150,120,120))+ts('carrot',8,96,42,1.25)
    +(o.p==='bacon'?ts('lardon',12,96,32)+u('bacon',216,134,-24,1.35)+u('bacon',258,164,-24,1.35):o.p&&PR[o.p]?st(PR[o.p].a(),ring(7,82,44),180,1.25):'')+ts('pars',6,86,48,1.3))+sp(430,150,6)+u('pars',50,90,-20,1.8)+st('carrot',[[46,214],[72,226]],40,1.4);
}
function saladScene(o){
  const p=o.p&&PR[o.p],v=(o.v.length?o.v:['tomato','cucumber','onion']).filter(x=>x!=='lettuce').slice(0,3);
  return bowl('#dfe5df',di('#684')+st([fr('#9c5'),fr('#694'),'spinach'],ring(20,106,34),180,1.3)+(o.b?B[o.b](240,158,70,60):'')+v.map(k=>(VEG[k]||VEG.tomato)(ring(6,96,50))).join('')+(p?(p.b&&o.p!=='tuna'?g(p.b(),240,150,-14,.98):ts(p.a(),9,64,30,1.25)):ts('feta',9,84,34,1.35))+hb(12,240,150,90))+lemH(430,84,.9)+fork(50,150,-6);
}
// == unknown dishes: composed from what is recognised
const PR={
  chicken:{a:()=>chunk(),b:()=>hen(6)},beef:{a:()=>strips(),b:()=>rare(6)},pork:{a:()=>strips('#c85'),b:()=>sliced(5,'#a63','#ecb')},
  salmon:{a:()=>'flake',b:()=>u(salmon(),0,0)},fish:{a:()=>chunk('#eec'),b:()=>u(salmon('#fff6dc'),0,0)},tuna:{a:()=>chunk('#db9'),b:()=>st(chunk('#db9'),pl(8,0,0,50,28,20))},
  egg:{a:()=>'hegg',b:()=>u('fegg',-38,-4,0,1.05)+u('fegg',40,6,90,1.05)},tofu:{a:()=>'tofu',b:()=>st('tofu',pl(7,0,0,56,28,28),30,1.05)},shrimp:{a:()=>'shrimp',b:()=>st('shrimp',pl(6,0,0,58,26,30))},
  bacon:{a:()=>'lardon',b:()=>u('bacon',0,-14,0,1.6)+u('bacon',4,14,0,1.6)},ham:{a:()=>'ham',b:()=>u('ham',-36,0,0,1.2)+u('ham',34,4,24,1.2)},mince:{a:()=>'ball',b:()=>crumbs(0,0,70,40)},ball:{a:()=>'ball',b:()=>st('ball',[[-46,-8],[0,-16],[44,-6],[-24,20],[24,20]],0)},
  sausage:{a:()=>'ball',b:()=>tm(2,i=>g(ln('M-54 0Q0-16 54 0','#310',26,.18)+ln('M-54-3Q0-20 54-3','#731',25)+ln('M-54-5Q0-22 54-5','#b64',19)+ln('M-30-16l8 16M-4-20l6 17M22-18l4 16','#621',3,.7)+gl('M-46-11Q-10-22 30-18',3,.5),i*8-4,i*30-12))},
  cheese:{a:()=>'feta',b:()=>st('feta',pl(9,0,0,60,28,24),60,1.5)},chickpea:{a:()=>'chickpea',b:()=>st('chickpea',pl(26,0,0,62,32,14))},beans:{a:()=>'kidney',b:()=>st('kidney',pl(20,0,0,60,32,16))}
};
const many=(id,s,k=1)=>ps=>st(typeof id==='function'?id():id,ps,180,s),small=(id,s)=>ps=>st(id,ps.flatMap(p=>[p,[p[0]+13,p[1]+6],[p[0]+3,p[1]+15]]),180,s);
const VEG={
  broccoli:ps=>st('broccoli',ps,40,1.15),spinach:many('spinach',1.05),tomato:many('tomato',1.25),pepper:ps=>ps.map((p,i)=>u(strip(['#d43','#ea3'][i%2]),p[0],p[1],rr(0,180),1.1)).join(''),carrot:many('carrot',1.25),pea:small('pea',1.1),corn:small('corn',1.25),cucumber:many('cucumber',1.2),zucchini:many('zucchini',1.2),
  onion:many(onionRing,1.05),mushroom:many('mushroom',1.15),kidney:small('kidney',.95),chickpea:small('chickpea',.95),olive:many('olive',1.1),asparagus:ps=>ps.map((p,i)=>i%2?'':spear(p[0],p[1]+30,rr(-40,40))).join(''),avocado:many('avo',1),lettuce:many(fr,1.05),
  cabbage:many(()=>fr('#848'),.95),sweet:many('cube',1.15),potato:many('pot',.8)
};
const SAUCE={tomato:'#c42',cream:'#fda',curry:'#e93',pesto:'#793',soy:'#631',none:'#db9'};
const VESSEL=['#41606b','#e9e1d3','#7f9b86','#c08a6a','#4a5560','#d3dcdf','#7f97ab'];
function side(o){
  const v=o.h%5;
  return[()=>np(48,150,'#f5efe3',pick(['#b64','#585','#58a','#c93']),-5)+fork(50,150,-4),()=>fork(50,150,-5)+u('pars',434,90,20,1.8),()=>sp(430,150,6)+lemH(48,86,.85),()=>fork(432,150,5)+st('cherry',[[44,70],[70,88],[48,102]],60),()=>dish(50,88,24,'#ece5d8','#fffefa')+np(436,160,'#eef0ea','#788',5)+fork(436,150,4)][v]();
}
function bowlUp(o){
  const p=o.p&&PR[o.p],pasta=/spag|penne|fus|spat|gnoc|nood/.test(o.b),c=SAUCE[o.s||'none'];
  const col=o.b==='penne'||o.b==='spaghetti'?{c:{tomato:'#e74',cream:'#fda',pesto:'#bb5',curry:'#ea4',soy:'#c85',none:'#ec8'}[o.s||'none']}:{};
  const base=o.b==='rice'&&o.s==='tomato'?'tomatorice':o.b||'rice',n=o.v.length;
  const inner=di(o.b==='potatoes'||o.b==='wedges'?RG('#f3dcae','#dfb877'):dk(c,.25))+B[base](240,150,120,120,col)+(o.s&&o.s!=='none'&&!pasta&&base!=='tomatorice'?pt(blob(70,52,12,.09,244,158),`fill="${RG(lt(c,.35),c,dk(c,.15))}" opacity=".93"`):'')+(pasta&&o.s==='cream'?ln('M150 130q40-24 84-4t92-8M154 196q50 22 96 2t78-6','#fff6dc',8,.7):'')
    +o.v.slice(0,4).map((k,i)=>(VEG[k]||VEG.tomato)(pl(n>2?5:7,240,150,96,96,n>2?56:44,.35))).join('')
    +(p?(o.p==='salmon'||o.h%2||o.b==='rice'&&o.p==='chicken')&&p.b&&!(o.p==='salmon'&&/gno|spat/.test(o.b))?g(p.b(),240,150,o.h%3*14-24,1.12):ts(p.a(),6,82,56,1.3):o.v.length?'':bs(240,146,1.5))+(o.d?dl(296,190,22):'')+hb(16,240,150,92);
  return(o.pan?pan(inner):bowl(VESSEL[o.h%7],inner))+side(o);
}
function plateUp(o){
  const p=PR[o.p]||PR.chicken,b=B[o.b]?o.b:'potatoes',c=SAUCE[o.s||'none'],v=o.v.length?o.v:['broccoli','carrot'],m=o.h%2,flip=x=>m?480-x:x;
  return plate(['#fbf8f1','#e7ebe8','#566','#edc','#fbf8f1'][o.h%5],136)+B[b](flip(192),110,66,52)+v.slice(0,3).map((k,i)=>(VEG[k]||VEG.tomato)(pl(v.length>1?4:7,flip(290),108+i*8,46,46,27))).join('')
    +(o.s?pt(blob(82,34,12,.08,240,206),RG(lt(c,.3),c,dk(c,.12))):'')+g(p.b(),240,190,m?8:-10,1.25)+(o.s?dz(240,196,46,40,lt(c,.2),6):'')+hb(14,240,188,70,26)+side(o);
}
// == choosing
const norm=s=>String(s??'').slice(0,300).toLowerCase().replace(/ß/g,'ss').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/ae/g,'a').replace(/oe/g,'o').replace(/ue(?=h)/g,'u')
  .replace(/huhn|hahnchen|hendl|poulet|turkey|\bpute|truthahn|geflugel/g,'chicken').replace(/susskartoffel|sweet.?potato/g,'batate').replace(/kartoffel|erdapfel|potato/g,'potato').replace(/seelachs/g,'cod').replace(/lachs/g,'salmon').replace(/joghurt|jogurt|yoghurt|skyr/g,'yogurt').replace(/spat?zle|spatzl|nockerl|knopfle/g,'spatzle').replace(/schokol?a?d?e?/g,'choc').replace(/hackfleisch|gehacktes|\w*faschiertes|\bhack\b|hacksteak/g,'mince').replace(/schussel/g,'bowl');
const first=(t,list)=>{for(const k in list)if(list[k].test(t))return k;return''};
const PROTS={salmon:/salmon|forelle|trout/,shrimp:/shrimp|prawn|garnele/,tuna:/tuna|thunfisch/,fish:/\bfish|fisch|\bcod\b|kabeljau|dorsch|zander/,ball:/meatball|fleischball|hackball|fleischlaib|frikadell|kofte|falafel/,mince:/\bmince|minced|ground (beef|meat|turkey)/,
  chicken:/chicken/,beef:/beef|steak|\brind|roastbeef|\blam[bm]|gulasch|goulash|hirsch|\bwild\b/,bacon:/bacon|speck|pancetta/,ham:/\bham\b|schinken|prosciutto/,sausage:/sausage|wurst|wurstel|chorizo|salami/,pork:/pork|schwein|schopf|kotelett/,tofu:/tofu|tempeh/,egg:/\beggs?\b|\beier\b|\bei\b|spiegelei|ruhrei/,chickpea:/chickpea|kichererbse/,cheese:/halloumi|feta|mozzarella|paneer|schafskase|ziegenkase/,beans:/\bbeans?\b|bohnen/};
const BASES={gnocchi:/gnocchi/,spatzle:/spatzle/,spaghetti:/spaghetti|linguine|tagliatelle|carbonara|bandnudel/,noodles:/noodle|ramen|udon|soba|pad thai|mie\b|asia.?nudel/,penne:/pasta|nudel|penne|rigatoni|makkaroni|fusilli|orzo|tortellini|ravioli/,couscous:/couscous|bulgur/,quinoa:/quinoa/,rice:/\brice|reis|risotto|paella|sushi|poke/,lentils:/lentil|linsen/,wedges:/wedge|fries|pommes|ofenpotato|frites/,mash:/mash|puree|pure\b|stampf/,potatoes:/potato|rosti/};
const VEGS={broccoli:/broc|brokkoli/,spinach:/spinach|spinat|mangold|kale|grunkohl/,tomato:/tomato(?! (paste|pur))|tomate(?!nmark)|cherrytom/,pepper:/(red|bell|yellow|green) pepper|\bpeppers\b|paprika(?!pulver| powder)/,carrot:/carrot|karotte|mohre|\brube/,pea:/\bpeas?\b|\berbsen/,corn:/\bcorn\b|sweetcorn|\bmais\b/,cucumber:/cucumber|gurke/,zucchini:/zucchini|courgette|aubergine|eggplant/,mushroom:/mushroom|champignon|pilz|schwammerl/,asparagus:/asparagus|spargel|green bean|fisole|grune bohne/,avocado:/avocado/,sweet:/batate|pumpkin|kurbis|butternut/,kidney:/kidney|black bean|schwarze bohne/,chickpea:/chickpea|kichererb/,olive:/olive(?! ?oil|nol)/,cabbage:/cabbage|kraut|kohl\b/,onion:/red onion|rote zwiebel/,lettuce:/lettuce|salat|rucola|rocket/};
// fruit, breakfast, drinks and dishes with a picture of their own; the first match in the name wins
const NAMED={
  shake:/shake|smoothie|\bdrink\b|lassi|kakao|cocoa/,oatjar:/overnight|chia|parfait|im glas/,pancakes:/pancake|pfannkuchen|palatschink|crepe|waffle|waffel|kaiserschmarr/,
  burrito:/burrito(?!.*bowl)|enchilada/,burritobowl:/(burrito|taco|fajita|mexic).*bowl|chicken bowl/,batatebowl:/(beef|mince|rind).*batate|batate.*(beef|mince|bowl)/,
  crispy:/(chicken|crispy|fisch|fish).*burger/,burger:/burger/,raclette:/raclette|fondue/,wraps:/\bwraps?\b|taco|doner|kebab|gyros|pita|durum|fajita|tortilla/,pizza:/pizza|flammkuchen/,
  eggtoast:/avocado.*(toast|brot|bread|egg|\bei)|(toast|brot).*avocado|poached|pochiert|egg.*benedict/,scrambled:/scrambled|ruhrei|fruhstucksteller/,omelette:/omelet|frittata|fried egg|spiegelei/,
  skyr:/(apple|apfel|cinnamon|zimt).*(yog|quark|topfen|bowl)|(yog|quark|topfen).*(apple|apfel|cinnamon|zimt)/,curdberries:/(cottage|huttenkase|kornig|quark|topfen).*(berr|beer|frucht|fruit)/,porridge:/porridge|oatmeal|haferbrei|haferflocken|\boats?\b|milchreis|rice pudding/,yoghurt:/yogurt|granola|musli|muesli|quark|topfen|cereal/,
  kasespatzle:/(kas|cheese).{0,3}\s?(spat|nudel|knopf)|mac.{0,8}cheese/,soup:/soup|suppe|bruhe|broth|ramen|gazpacho/,bake:/lasagn|auflauf|gratin|casserole|\bbake\b|uberback|\bquiche/,
  chilli:/chill?i\b(?!.*(noodle|nudel|garnele|shrimp|prawn|salmon))/,curry:/curry|masala|tikka|korma|dhal/,schnitzel:/schnitzel|cordon|paniert|breaded/,bolognese:/bolognese|bolo\b|ragu\b|fleischsauce|spaghetti.*(meat|mince)/,
  caesar:/casar/,tuscan:/tuscan|toskan/,teriyaki:/teriyaki|poke/,honeysalmon:/(honey|honig|garlic|knoblauch|lemon|zitron|asparagus|spargel).*salmon|salmon.*(honey|honig|garlic|asparagus|spargel)/,
  airfryer:/chicken.*(wedge|fries|pommes|potato)/,steak:/steak|roastbeef|tagliata/,stirfry:/(beef|rind).*(broc|brokk)|stir.?fry|\bwok/,pesto:/pesto/,couscous:/couscous|bulgur/,
  stew:/lentil|linsen|goulash|gulasch|stew|eintopf|ragout|beans? and/,sandwich:/sandwich|toast|\bbrot\b|bagel|baguette|brotchen/,salad:/salad|salat/
};
function choose(recipe){
  const r=recipe&&typeof recipe==='object'?recipe:{},name=norm(r.name),list=x=>Array.isArray(x)?x:[],ing=list(r.ing).slice(0,40).map(i=>norm(i&&i.n)),tags=norm(list(r.tags).slice(0,12).join(' ')),items=ing.join(' ; '),all=name+' ; '+items,h=hash(name);
  const veg=()=>{const out=[];for(const t of [name,items])for(const k in VEGS)if(VEGS[k].test(t)&&!out.includes(k))out.push(k);return out},p=first(name,PROTS)||first(items,PROTS),b=first(name,BASES)||first(items,BASES);
  const sauce=()=>first(name+' ; '+items,{pesto:/pesto/,curry:/curry|kurkuma|turmeric/,soy:/soy|soja|teriyaki|hoisin/,tomato:/passat|passiert|tomatensauce|tomato sauce|tomatenmark|canned tomato|tomato (pasta|rice)|tomaten(reis|nudel)/,cream:/cream|sahne|obers|rahm|cuisine|frischkase|coconut|kokos/});
  let k=first(name,NAMED),o={};
  if(k==='wraps'&&/fajita/.test(name)&&/rice|reis|pfanne/.test(all))k='burritobowl';
  if(k==='steak'&&p!=='beef'||k==='pesto'&&(!/chicken/.test(all)||b&&!/penne|spag/.test(b))||k==='couscous'&&p&&p!=='chicken')k='';
  if(k==='curdberries'&&/quark|topfen/.test(name))k='yoghurt';
  if(k==='salad'&&/(potato|nudel|pasta).{0,3}sala/.test(name))o.b=/potato/.test(name)?'potatoes':'penne';
  if(k==='shake'){o.c=first(name,C_SHAKE)||first(items,C_SHAKE)||'vanilla';o.ban=/banan/.test(all)&&o.c!=='vanilla'}
  else if(k==='soup')o.c=/nudel|noodle|ramen|chicken|bruhe|broth/.test(name)?'broth':first(name,C_SOUP)||first(items,C_SOUP)||'cream';
  else if(k==='curry'){o.c=/green|grun/.test(name)?'green':/red|rot|thai/.test(name)?'red':/butter|tikka/.test(name)?'red':'yellow';o.p=p||'chickpea';o.v=veg().filter(v=>v!==o.p&&v!=='tomato'&&v!=='lettuce').slice(0,2);if(!o.v.length)o.v=['pepper']}
  else if(k==='bake'){o.b=/lasagn/.test(name)?'':b&&/penne|spag|gnoc|spat|nood/.test(b)?'penne':'';o.p=/lasagn/.test(name)?'':p;o.v=veg().slice(0,2);if(!o.v.length)o.v=['tomato']}
  else if(k==='stew'){o.b=/gulasch|goulash|stew|ragout/.test(name)?'goulash':/bean|bohne/.test(name)?'beans':'lentils';o.p=o.b==='goulash'?'':first(name,PROTS)||p;if(o.p==='beans')o.p=''}
  else if(k==='salad'){o.p=p;o.v=veg().slice(0,4);if(!o.b)o.b=b&&!/potatoes|wedges|mash|spag|nood|spat/.test(b)?b:'';if(o.p==='beans'||o.p==='chickpea'&&o.b)o.v.unshift('kidney')}
  else if(k==='sandwich')o.p=p||'ham';
  if(!k){
    const sweet=/berr|beere|banana|banane|apple|apfel|mango|peach|pfirsich/.test(items)&&!p;
    if(!p&&!b&&/choc|kakao|protein powder|whey|eiweisspulver/.test(all)&&/milk|milch|drink/.test(items)){k='shake';o.c=/choc|kakao/.test(all)?'choc':'vanilla';o.ban=/banan/.test(all)}
    else if(sweet)k=/oat|hafer/.test(all)?'porridge':/cottage|huttenkase/.test(all)?'curdberries':'yoghurt';
    else{
      const v=veg().filter(x=>x!==p&&x!=='lettuce'&&!(x==='kidney'&&p==='beans')).slice(0,4);o={b,p,v,s:sauce(),h:h%840};
      if(!b&&!p&&!v.length){const q=seeded(h),w=a=>a[q()*a.length|0];o.b=w(['rice','couscous','potatoes','quinoa','penne']);o.p=w(['chicken','egg','salmon','beef','tofu']);o.v=[w(['broccoli','spinach','asparagus']),w(['tomato','carrot','pepper'])]}
      else if(!b)o.b=v.includes('potato')?'potatoes':p||v.length>2?'potatoes':'rice';
      if(!o.v.length&&o.p)o.v=[['broccoli','carrot'],['tomato','cucumber'],['asparagus','tomato'],['spinach','mushroom']][h%4];
      k=/potatoes|wedges|mash/.test(o.b)&&o.p&&!/bowl|pfanne|one.?pot/.test(name+tags)||!/bowl|pfanne|one.?pot/.test(name+tags)&&/rice|couscous|quinoa/.test(o.b)&&h%3===0&&o.p?'plateup':'bowlup';
      o.pan=/pfanne|skillet|\bpan\b/.test(name)||undefined;
      o.d=/yog|sour cream|sauerrahm|creme fraiche/.test(items);
    }
  }
  const tables=S[k][0].split(' ');
  const v=o.h===undefined?h%21:0;
  return{k,o,v,t:tables[(o.h===undefined?v:h)%tables.length]};
}
const C_SHAKE={choc:/choc|kakao|cocoa/,berry:/berr|beer/,green:/green|grun|spin|matcha|kale/,mango:/mango|orange|peach|pfirsich|carrot|karott/,vanilla:/vanil|banan/};
const C_SOUP={tomato:/tomat|paprika|gazpacho|red lentil|rote linsen/,pumpkin:/pumpkin|kurbis|carrot|karott|batate/,green:/pea\b|peas|erbse|broc|brokk|spinat|spinach|zucchini|lauch|leek/,cream:/potato|mushroom|champignon|pilz|cream|creme|spargel/};
function draw(c){
  const seed=hash(JSON.stringify(c));
  tone=c.v>8?VESSEL[c.v%7]:'';D=new Map();lays=0;R=seeded(seed);P='d'+(seed%46656).toString(36);
  if(c.k==='shake')c.o.t={choc:'blush',berry:'sky',green:'sand',vanilla:'sky',mango:'mint'}[c.o.c];
  const s=ground(c.t)+S[c.k][1](c.o);
  const t=s=>s.replace(/ d="[^"]*/g,d=>d.replace(/ -/g,'-')).replace(/ offset="0"/g,'').replace(/([ "(-])0\./g,'$1.');
  return`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 300" preserveAspectRatio="xMidYMid slice" stroke-linecap="round" stroke-linejoin="round"><defs>${t([...D.values()].map(e=>e.s).join(''))}</defs>${t(s)}</svg>`.replace(/(\.\d*?)0+(?=["\s,)])/g,(m,a)=>a==='.'?'':a);
}
const svgs=new Map(),urls=new Map();
const keep=(map,k,make)=>{let v=map.get(k);if(v===undefined){if(map.size>300)map.delete(map.keys().next().value);map.set(k,v=make())}return v};
const svg=recipe=>{const c=choose(recipe),k=JSON.stringify(c);return keep(svgs,k,()=>draw(c))};
const url=recipe=>{const c=choose(recipe),k=JSON.stringify(c);return keep(urls,k,()=>'data:image/svg+xml,'+encodeURIComponent(keep(svgs,k,()=>draw(c))))};
root.Dishes={svg,url};
if(typeof module!=='undefined')module.exports=root.Dishes;
})(typeof window!=='undefined'?window:globalThis);
