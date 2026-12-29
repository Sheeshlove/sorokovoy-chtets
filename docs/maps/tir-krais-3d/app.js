/* Камера, подписи, карточки и маршруты. */
{
const $=i=>document.getElementById(i),view=$('view'),cv=$('c'),lab=$('lab');
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const touch=matchMedia('(pointer:coarse)').matches,mem={get:k=>{try{return localStorage.getItem('tk3d-'+k)}catch(e){return null}},set:(k,v)=>{try{localStorage.setItem('tk3d-'+k,v)}catch(e){}}};
let calm=mem.get('an')?mem.get('an')==='0':matchMedia('(prefers-reduced-motion:reduce)').matches;
const G={ost:['Ост-Пур','#b9a5dd'],gran:['Гран-Крайс','#eebc57'],hos:['Хос-Крайс','#e0906a'],drow:['Дроу-Крайс','#8f78c9'],out:['За стенами','#a3b66a'],cross:['Переправы','#5cb4d0'],post:['Посты и завесы','#ff8a2a']};
const BIG=new Set(['o1','g1','o6','d1','o2','z1','g5','x3','z2','g7','o5','f4','g8','x5','x8','z4','d5','o11','o12','o14']);
/* высота подписи над землёй */
const UP={o1:285,o7:80,g1:96,o6:62,o5:78,o4:52,o2:42,o3:34,g7:58,g3:44,g5:52,g6:58,d1:74,d2:48,z1:70,z2:56,x3:46,g8:98,g9:42,g10:34,o9:70,o10:52,o11:56,d6:20,o12:52,o13:62,o14:58,o15:46,o16:42,x5:30,x6:42,x7:30,x8:46,d5:30,z4:38};
const GEOL=[[3080,430,'Ост-Пур',1],[2330,2700,'Гран-Крайс',1],[1330,2830,'Хос-Крайс',1],[1330,520,'Дроу-Крайс',1],[830,1960,'Кожевенная слобода'],[4560,2060,'пролив'],[4010,2400,'гавань'],[4330,1300,'маяк',0,95],[3420,1090,'Северный рукав'],[3560,1690,'Средний рукав'],[3480,1960,'Остров Кессета'],[3500,1390,'Тириелев остров'],[940,3010,'река'],[1900,1500,'Солодовый канал'],[1380,2160,'Хмельной канал'],[1720,2880,'Пивоварный канал'],[3330,2890,'Замковый канал'],[2400,3240,'Хлебный затон'],[2240,1020,'Мельничная набережная'],[4050,3560,'мель'],
[2850,2050,'Львиная улица',3],[2885,2385,'Царская улица',3],[2790,1712,'Храмовая улица',3],[2235,1370,'Мукомольная улица',3],[2620,1625,'Лекарская улица',3],[2180,2465,'Солодовая улица',3],[3050,2745,'Портняжная улица',3],[2642,2860,'Соляная улица',3],[2420,3052,'Канатная улица',3],[1290,2447,'Приезжая улица',3],[1370,2860,'Долгая улица',3],[1680,3452,'Рыбная улица',3],[3050,3602,'Рыбная улица',3],[3490,1545,'Золотая улица',3],[3270,970,'Золотая улица',3],[3905,2080,'Причальная улица',3],[3996,1532,'Портовая набережная',3],[3950,1222,'Портовая набережная',3],[1765,735,'Литейная улица',3]];
if(!window.THREE){$('lT').textContent='Не загрузилась библиотека 3D. Обновите страницу.'}
else start();
async function start(){
const T=THREE;let rend;
try{rend=new T.WebGLRenderer({canvas:cv,antialias:true,alpha:true,powerPreference:'high-performance'})}catch(e){$('lT').textContent='Браузер не даёт рисовать 3D (WebGL выключен). Откройте карту в другом браузере.';return}
const low=touch||Math.min(innerWidth,innerHeight)<560;
rend.setPixelRatio(Math.min(devicePixelRatio||1,low?1.6:2));rend.outputEncoding=T.sRGBEncoding;rend.toneMapping=T.LinearToneMapping;rend.shadowMap.enabled=true;rend.shadowMap.type=T.PCFSoftShadowMap;rend.shadowMap.autoUpdate=false;
const pause=()=>new Promise(r=>setTimeout(r,20));
$('lT').textContent='Поднимаю рельеф';$('lB').style.width='10%';await pause();
const S=makeScene({low});rend.shadowMap.needsUpdate=true;
for(let i=0;i<S.steps.length;i++){$('lT').textContent=S.steps[i][0];$('lB').style.width=12+i*12+'%';await pause();S.steps[i][1]()}
S.light(1,1,1,rend);rend.shadowMap.needsUpdate=true;

/* ---------- камера ---------- */
const cam=new T.PerspectiveCamera(30,1,15,24000),st={x:2330,y:2130,d:7000,a:0,p:.86},V=new T.Vector3(),V2=new T.Vector3();
let W=1,Hh=1,dirty=true,fly=null,tA=1,tB=1,tK=1,home=null;
const cl=(v,a,b)=>Math.max(a,Math.min(b,v)),PMAX=1.36,PMIN=.02;
function fitD(p){const asp=W/Hh,t=Math.tan(cam.fov*Math.PI/360);const w=5650/(2*t*asp),h=(4950*Math.cos(p)+500*Math.sin(p))*1.06/(2*t);return Math.max(w+2475*Math.sin(p)*.92,h+900*Math.sin(p))}
function whole(){const tall=W/Hh<.8,p=tall?.62:.86;if(tall){const t=Math.tan(cam.fov*Math.PI/360);return{x:2500,y:2130,a:0,p,d:Math.min(fitD(p),4300/(2*t*W/Hh))}}return{x:2280,y:2230,a:0,p,d:fitD(p)*.9}}
function put(){
  st.x=cl(st.x,B0.x0+200,B0.x1-200);st.y=cl(st.y,B0.y0+200,B0.y1-200);st.p=cl(st.p,PMIN,PMAX);st.d=cl(st.d,170,16000);
  const ty=Math.max(S.H(st.x,st.y),0)*cl(2500/st.d,0,1),sp=Math.sin(st.p),cx=st.x-CX+Math.sin(st.a)*sp*st.d,cz=st.y-CY+Math.cos(st.a)*sp*st.d;let cy=ty+Math.cos(st.p)*st.d;
  const u=cx+CX,v=cz+CY;if(u>B0.x0&&u<B0.x1&&v>B0.y0&&v<B0.y1)cy=Math.max(cy,Math.max(S.H(u,v),0)+45);
  cam.position.set(cx,cy,cz);cam.up.set(0,1,0);cam.lookAt(st.x-CX,ty,st.y-CY);cam.near=Math.max(8,st.d*.02);cam.far=st.d+9000;cam.updateProjectionMatrix();cam.updateMatrixWorld();
  $('cmp').style.transform=`rotate(${st.a*180/Math.PI}deg)`;dirty=true}
function go(to,ms=1100){const f={...st};let da=(to.a??st.a)-st.a;da=Math.atan2(Math.sin(da),Math.cos(da));const e={x:to.x??st.x,y:to.y??st.y,d:to.d??st.d,p:to.p??st.p,a:st.a+da};
  if(calm){Object.assign(st,e);put();return}const far=Math.hypot(e.x-f.x,e.y-f.y),up=Math.max(0,far*.9-Math.max(f.d,e.d)*.5);fly={f,e,t0:performance.now(),ms,up}}
function resize(){const r=view.getBoundingClientRect();if(!r.width)return;const first=home===null;W=r.width;Hh=r.height;rend.setSize(W,Hh,false);cam.aspect=W/Hh;amb0();if(first||home){Object.assign(st,whole());home=true}put()}
const ro=new ResizeObserver(resize);ro.observe(view);
function ground(px,py){ /* точка рельефа под курсором */
  V.set(px/W*2-1,1-py/Hh*2,.5).unproject(cam).sub(cam.position).normalize();const o=cam.position;let t=0;if(V.y>-.02)return null;
  t=Math.max(0,(o.y-260)/-V.y);for(let i=0;i<400;i++){const x=o.x+V.x*t+CX,z=o.z+V.z*t+CY,h=(x>B0.x0&&x<B0.x1&&z>B0.y0&&z<B0.y1)?Math.max(S.H(x,z),0):0,g=o.y+V.y*t-h;if(g<.6)return[x,z];t+=Math.max(.5,g*.55)}return null}
function zoomAt(f,px,py){fly=null;home=false;const g=ground(px??W/2,py??Hh/2),d=cl(st.d*f,170,whole().d*1.15),k=1-d/st.d;if(g&&k>-1){st.x+=(g[0]-st.x)*k;st.y+=(g[1]-st.y)*k}st.d=d;put()}
function pan(dx,dy){const k=st.d*Math.tan(cam.fov*Math.PI/360)*2/Hh,ky=k/Math.max(.35,Math.cos(st.p)),s=Math.sin(st.a),c=Math.cos(st.a),u=-dx*k,v=-dy*ky;st.x+=u*c+v*s;st.y+=-u*s+v*c}

const amb0=t=>{mats=S.mats;const h=rend.domElement.height/(2*Math.tan(cam.fov*Math.PI/360));S.mats.puff.uniforms.s.value=h};let mats;
/* ---------- мышь, пальцы, клавиши ---------- */
const ptr=new Map();let moved=0,pinch=null,aim=null;
cv.addEventListener('contextmenu',e=>e.preventDefault());
cv.addEventListener('pointerdown',e=>{cv.setPointerCapture(e.pointerId);ptr.set(e.pointerId,{x:e.offsetX,y:e.offsetY,r:e.button===2||e.button===1||e.shiftKey||e.ctrlKey});moved=ptr.size>1?99:0;pinch=null;fly=null;cv.classList.add('drag')});
cv.addEventListener('pointermove',e=>{const p=ptr.get(e.pointerId);if(!p)return;const dx=e.offsetX-p.x,dy=e.offsetY-p.y;p.x=e.offsetX;p.y=e.offsetY;moved+=Math.abs(dx)+Math.abs(dy);if(moved<5)return;home=false;
  if(ptr.size===1){if(p.r){st.a-=dx*.006;st.p-=dy*.005;vbtn()}else pan(dx,dy);put()}
  else if(ptr.size===2){const[a,b]=[...ptr.values()],n={l:Math.hypot(a.x-b.x,a.y-b.y),g:Math.atan2(b.y-a.y,b.x-a.x),x:(a.x+b.x)/2,y:(a.y+b.y)/2};if(pinch){pan(n.x-pinch.x,0);const dg=Math.atan2(Math.sin(n.g-pinch.g),Math.cos(n.g-pinch.g));st.a-=dg*-1;st.p-=(n.y-pinch.y)*.004;vbtn();zoomAt(pinch.l/Math.max(20,n.l),n.x,n.y)}pinch=n}});
const up=e=>{if(!ptr.delete(e.pointerId))return;pinch=null;if(!ptr.size)cv.classList.remove('drag');if(e.type==='pointerup'&&moved<5&&!ptr.size){if(aim){const g=ground(e.offsetX,e.offsetY);if(g)setPt(aim,g)}else tap(e.offsetX,e.offsetY)}};
cv.addEventListener('pointerup',up);cv.addEventListener('pointercancel',up);
cv.addEventListener('wheel',e=>{e.preventDefault();zoomAt(Math.exp(cl(e.deltaY*(e.deltaMode?16:1),-240,240)*.0016),e.offsetX,e.offsetY)},{passive:false});
cv.addEventListener('dblclick',e=>zoomAt(.5,e.offsetX,e.offsetY));
cv.addEventListener('keydown',e=>{const k=e.key.toLowerCase(),m={arrowleft:[90,0],arrowright:[-90,0],arrowup:[0,90],arrowdown:[0,-90]}[k];if(m){home=false;pan(...m);put()}else if(k==='q'||k==='й')turn(-1);else if(k==='e'||k==='у')turn(1);else if(k==='+'||k==='=')zoomAt(.75);else if(k==='-')zoomAt(1.33);else if(k>='1'&&k<='4')nset(k-1);else return;e.preventDefault()});
/* подписи не перехватывают мышь: нажатие и наведение ищем по их экранным рамкам */
let hov=null;function labAt(x,y){if(lab.hidden)return null;let b=null;for(const o of els)if(o.p&&o.on){const r=o.box||[o.sx-12,o.sy-12,o.sx+12,o.sy+12];if((x>r[0]&&x<r[2]&&y>r[1]&&y<r[3])||Math.hypot(x-o.sx,y-o.sy)<(touch?18:12)){b=o;break}}return b}
cv.addEventListener('pointermove',e=>{if(ptr.size||e.pointerType==='touch')return;const o=aim?null:labAt(e.offsetX,e.offsetY);if(o===hov)return;if(hov)hov.e.classList.remove('hv');hov=o;if(o)o.e.classList.add('hv');cv.style.cursor=o?'pointer':''});
function tap(x,y){const o=labAt(x,y);if(o){show(o.p.id);return}const g=ground(x,y);if(!g)return;let b=null,m=95;for(const p of all()){const d=Math.hypot(p.x-g[0],p.y-g[1]);if(d<m){m=d;b=p}}if(b)show(b.id)}
const turn=s=>{home=false;go({a:(fly?fly.e.a:st.a)+s*Math.PI/4},450)};
$('zI').onclick=()=>zoomAt(.7);$('zO').onclick=()=>zoomAt(1.42);$('rL').onclick=()=>turn(-1);$('rR').onclick=()=>turn(1);
$('home').onclick=()=>{go(whole());home=true;v2=false;vbtn(true)};$('comp').onclick=()=>go({a:0},500);
let v2=false;function vbtn(f){const t=f?false:st.p<.12;$('v3').setAttribute('aria-pressed',!t);$('v2').setAttribute('aria-pressed',t)}
$('v3').onclick=()=>{go({p:.86},700);vbtn(true)};$('v2').onclick=()=>{go({p:PMIN,a:0},700);$('v2').setAttribute('aria-pressed',true);$('v3').setAttribute('aria-pressed',false)};
const TB=['t0','t1','t2','t3'].map($),nset=n=>{if(n===tB)return;tA=tK<.5?tA:tB;tB=n;tK=0;TB.forEach((b,i)=>b.setAttribute('aria-pressed',i===n));view.dataset.t=n;dirty=true};TB.forEach((b,i)=>b.onclick=()=>nset(i));
function txt(on){lab.hidden=!on;$('tog').setAttribute('aria-pressed',on);cv.style.cursor='';if(hov){hov.e.classList.remove('hv');hov=null}dirty=true}$('tog').onclick=()=>{txt(lab.hidden);mem.set('tx',lab.hidden?0:1)};if(mem.get('tx')==='0')txt(false);
/* без анимаций сцена замирает на текущей секунде, камера и свет переключаются сразу */
const anb=()=>$('an').setAttribute('aria-pressed',!calm);anb();$('an').onclick=()=>{calm=!calm;if(calm&&fly){Object.assign(st,fly.e);fly=null;put()}anb();mem.set('an',calm?0:1);dirty=true};
$('menu').onclick=e=>{e.stopPropagation();$('app').classList.add('open')};view.addEventListener('pointerdown',e=>{if($('app').classList.contains('open')&&e.target.id!=='menu')$('app').classList.remove('open')},true);
const shut=()=>$('app').classList.remove('open');

/* ---------- места и подписи ---------- */
let gm=null,cur=null,filt='',els=[];
const all=()=>gm?PLACES.concat(gm.secret||[]):PLACES,by=i=>all().find(p=>p.id===i);
function mkLabels(){lab.textContent='';els=[];hov=null;
  for(const[x,y,t,d,u]of GEOL){const e=document.createElement('div');e.className='geo'+(d===1?' d':d===3?' s':'');e.textContent=t;lab.append(e);els.push({e,x,y,h:Math.max(S.H(x,y),0)+(u||(d===1?60:d===3?4:10)),geo:d===3?3:d?2:1})}
  for(const p of all()){const e=document.createElement('button');e.className='lb';e.style.setProperty('--k',(G[p.d]||G.out)[1]);e.innerHTML=`<i></i><span>${esc(p.n)}</span>`;e.setAttribute('aria-label',p.n);e.onclick=()=>show(p.id);lab.append(e);els.push({e,p,x:p.x,y:p.y,h:Math.max(S.H(p.x,p.y),0)+(UP[p.id]||(p.d==='post'?32:36)),w:BIG.has(p.id)?2:p.d==='post'?0:1})}
  for(const o of els){const s=o.geo?o.e:o.e.lastChild;o.tw=s.offsetWidth||80;o.th=o.geo?s.offsetHeight:22}
  order()}
function order(){els.sort((a,b)=>rank(b)-rank(a))}
const rank=o=>o.p?(o.p.id===cur?100:0)+10+o.w*10+(o.p.id==='o1'?5:0)+(filt&&o.p.d===filt?40:0):o.geo===2?35:o.geo===3?1:2;
function labels(){if(lab.hidden)return;const vr=view.getBoundingClientRect(),box=[...view.querySelectorAll('.tl,.seg,.comp,.menu,.card:not([hidden])')].map(e=>{const b=e.getBoundingClientRect();return[b.left-vr.left,b.top-vr.top,b.right-vr.left,b.bottom-vr.top]}).filter(b=>b[2]>b[0]),dots=box.slice();
  const hit=(a,l)=>l.some(b=>a[0]<b[2]&&a[2]>b[0]&&a[1]<b[3]&&a[3]>b[1]);
  const vis=[];for(const o of els){V.set(o.x-CX,o.h,o.y-CY).project(cam);const x=(V.x+1)/2*W,y=(1-V.y)/2*Hh;let ok=V.z<1&&x>-20&&x<W+20&&y>8&&y<Hh-6;
    if(o.p&&filt&&o.p.d!==filt&&o.p.id!==cur)ok=false;if(o.geo===2&&(st.d<1700||filt))ok=false;if(o.geo===1&&(st.d>(W<700?3600:5200)||st.d<500))ok=false;
    if(o.geo===3&&(st.d>(W<700?2100:2600)||st.d<240))ok=false;
    if(o.p&&o.w===0&&st.d>4300&&!filt&&o.p.id!==cur)ok=false;
    o.on=ok;if(!ok){o.e.style.display='none';continue}o.sx=x;o.sy=y;vis.push(o)}
  for(const o of vis)if(o.p){const r=[o.sx-8,o.sy-8,o.sx+8,o.sy+8];if(o.p.id!==cur&&hit([r[0]+3,r[1]+3,r[2]-3,r[3]-3],dots)){o.on=false;o.e.style.display='none';continue}dots.push(r)}
  for(const o of vis){if(!o.on)continue;const x=o.sx,y=o.sy;
    if(o.geo){const r=[x-o.tw/2-3,y-o.th/2,x+o.tw/2+3,y+o.th/2];if(hit(r,box)||hit(r,dots)){o.e.style.display='none';continue}box.push(r);o.e.style.display='';o.e.style.transform=`translate(${x-o.tw/2}px,${y-o.th/2}px)`;continue}
    const R=[x+10,y-11,x+15+o.tw,y+11],L=[x-15-o.tw,y-11,x-10,y+11],own=dots.filter(d=>!(d[0]===x-8&&d[1]===y-8));let m='n';
    if(R[2]<W-2&&!hit(R,box)&&(o.p.id==='o1'||!hit(R,own)))m='r';else if(L[0]>2&&!hit(L,box)&&!hit(L,own))m='l';if(o.p.id===cur&&m==='n')m=R[2]<W?'r':'l';
    if(m!=='n')box.push(m==='r'?R:L);const c='lb'+(m==='n'?' n':m==='l'?' l':'')+(o.p.id===cur?' on':'');if(o===hov)o.e.className=c+' hv';else if(o.e.className!==c)o.e.className=c;o.box=m==='n'?null:m==='r'?R:L;o.e.style.display='';
    o.e.style.transform=m==='l'?`translate(${x+13}px,${y}px) translateX(-100%)`:`translate(${x-13}px,${y}px)`}}
function drawList(){const q=$('q').value.trim().toLowerCase();let h='';for(const k in G){if(filt&&filt!==k)continue;const l=all().filter(p=>p.d===k&&(!q||(p.n+' '+(p.pub||'')).toLowerCase().includes(q)));if(!l.length)continue;h+=`<h3>${G[k][0]}</h3>`+l.map(p=>`<button data-id="${esc(p.id)}" aria-current="${p.id===cur}" style="--k:${G[k][1]}"><span class="dia"></span><span>${esc(p.n)}</span><b>${esc(p.c||'')}</b></button>`).join('')}
  $('list').innerHTML=h||'<p class="mute">Ничего не нашлось. Попробуйте другое слово.</p>'}
$('chips').innerHTML='<button data-f="" aria-pressed="true">Все</button>'+Object.entries(G).map(([k,g])=>`<button data-f="${k}" aria-pressed="false">${g[0]}</button>`).join('');
$('chips').onclick=e=>{const b=e.target.closest('button');if(!b)return;filt=b.dataset.f;for(const x of $('chips').children)x.setAttribute('aria-pressed',x===b);drawList();order();dirty=true};
$('q').oninput=drawList;$('list').onclick=e=>{const b=e.target.closest('[data-id]');if(b){shut();show(b.dataset.id,true)}};
const DIST={d6:900,o12:1050,o14:900,o13:560,o15:800,o16:520,z4:680,o11:720,x5:760,g10:760,x8:560,o1:1150,g1:850,o7:620,z2:900};
/* ракурсы: замок виден с пролива, где три головы */
const VIEW={o1:{a:1.2,p:1.17},o7:{a:-.7,p:1},o2:{a:.5,p:1.05},z1:{a:.2,p:1.05},f4:{a:.95,p:.95},o4:{a:1.25,p:.95},o3:{a:.9,p:1.05},z2:{a:.5,p:1.1},o6:{a:-.35,p:.95},f3:{a:.6,p:1.05},d6:{a:-.35,p:1.0},o12:{a:.95,p:1.06},o13:{a:1.3,p:1.0},o14:{a:.95,p:1.02},o15:{a:.8,p:1.05},o16:{a:.75,p:1.0},g8:{a:.9,p:1.02},o9:{a:.2,p:1.05},o11:{a:.75,p:1.02},x5:{a:.9,p:1},g10:{a:.45,p:.98},z4:{a:.4,p:1.02},x8:{a:.35,p:.98},d5:{a:-.4,p:.92},x7:{a:.2,p:.98},x6:{a:.15,p:1.08}};
function show(id,near=true){const p=by(id);if(!p)return;cur=id;const g=gm&&((gm.places||{})[id]||(p.gm?p:null)),ln=(p.l||[]).map(by).filter(Boolean);
  $('card').innerHTML=`<button class="x" aria-label="Закрыть">×</button><h2>${esc(p.n)}</h2><div class="mute">${esc((p.c?p.c+', ':'')+(G[p.d]||G.out)[0])}</div>${p.pub?`<p>${esc(p.pub)}</p>`:''}`+(g?`<h3>Для Мастера</h3><p>${esc(g.gm)}</p>${g.who?`<p>${esc(g.who)}</p>`:''}`:'')
   +`<div class="acts"><button class="btn" data-r="A">Отсюда</button><button class="btn" data-r="B">Сюда</button></div>`+(ln.length?`<h3>Связано</h3><div class="links">${ln.map(q=>`<button class="btn" data-id="${esc(q.id)}">${esc(q.n)}</button>`).join('')}</div>`:'');
  $('card').hidden=false;$('card').scrollTop=0;drawList();order();dirty=true;if(near){home=false;const v={a:0,p:.98,...(VIEW[id]||{})},d=(DIST[id]||620)*(W<700?1.25:1),o=W<700?0:d*.09,q=W<700?d*.1:d*.02; /* цель сдвинута, чтобы карточка не закрывала место */
    go({x:p.x+Math.cos(v.a)*o+Math.sin(v.a)*q,y:p.y-Math.sin(v.a)*o+Math.cos(v.a)*q,d,...v})}
  try{history.replaceState(null,'','#'+id)}catch(e){}}
$('card').onclick=e=>{const b=e.target.closest('button');if(!b)return;if(b.className==='x'){$('card').hidden=true;cur=null;drawList();order();dirty=true}else if(b.dataset.id)show(b.dataset.id);else if(b.dataset.r){const p=by(cur);setPt(b.dataset.r,[p.x,p.y],p.id);tab(true);if(W<700&&pts.A&&pts.B)$('app').classList.add('open')}};

/* ---------- маршруты: поиск пути по сетке 15 м ---------- */
const NM=['Тириелев мост','Мост Кессета','Островной мост','Северный мост','Мост у Западных ворот города','Западные ворота Дроу-Крайса','Южные ворота Дроу-Крайса','','Царский мост','Львиный мост','Замковый мост','Хмельной мост'];
const NOTE={0:'светокаменная завеса и медведи',1:'светокаменная завеса и медведи',5:'писарь записывает каждого, рядом медведь',6:'писарь записывает каждого, рядом медведь',8:'открыт только для двора, гонцов и медведей',9:'застава, проверяют подорожные',11:'светокаменная завеса'};
let grid=null;const C=15,GX=Math.floor((B0.x1-B0.x0)/C),GY=Math.floor((B0.y1-B0.y0)/C);
function build(){const cost=new Float32Array(GX*GY),tag=new Int8Array(GX*GY).fill(-1),walls=GEO.WALLS.map(w=>S.field(S.curve(w))),dr=S.field(S.drow),rd=GEO.ROADS.map(r=>[S.field(S.curve(r.p)),r.w/2+9]),gates=GEO.GATES.concat([[1880,828],[1191,1195],[2352,389]]);
  for(let j=0;j<GY;j++)for(let i=0;i<GX;i++){const x=B0.x0+(i+.5)*C,y=B0.y0+(j+.5)*C,k=j*GX+i;let c=1.3;
    if(S.S(x,y)<4)c=0;else{for(let q=0;q<S.fCan.length&&c;q++)if(S.fCan[q][0](x,y,60)<S.fCan[q][1]+5)c=0;
      if(c&&!gates.some(g=>Math.hypot(g[0]-x,g[1]-y)<34)&&(walls.some(f=>f(x,y,60)<13)||dr(x,y,60)<11))c=0;
      if(c){for(const[f,w]of rd)if(f(x,y,80)<w){c=1;break}const sl=Math.hypot(S.H(x+12,y)-S.H(x-12,y),S.H(x,y+12)-S.H(x,y-12))/24;c*=1+Math.max(0,sl-.18)*2.5}}
    cost[k]=c}
  const seg=(a,b,w,t,v)=>{const L=Math.hypot(b[0]-a[0],b[1]-a[1]),u=[(b[0]-a[0])/L*24,(b[1]-a[1])/L*24],A=[a[0]-u[0],a[1]-u[1]],E=[b[0]+u[0],b[1]+u[1]];for(let i=Math.floor((Math.min(A[0],E[0])-30-B0.x0)/C);i<=(Math.max(A[0],E[0])+30-B0.x0)/C;i++)for(let j=Math.floor((Math.min(A[1],E[1])-30-B0.y0)/C);j<=(Math.max(A[1],E[1])+30-B0.y0)/C;j++){const x=B0.x0+(i+.5)*C,y=B0.y0+(j+.5)*C,k=j*GX+i;if(S.dSeg(x,y,A,E)<Math.max(11.5,w/2+3)){cost[k]=v;tag[k]=t}}};
  GEO.BRIDGES.forEach(([a,b,w],i)=>{if(i!==7)seg(a,b,w,i,1)});
  seg([1884,950],[1950,984],12,32,1);
  for(const[x,y]of GEO.FOOT){let bi=0,bd=1e9,an=0;S.canals.forEach((c)=>{for(let q=1;q<c.l.length;q++){const d=S.dSeg(x,y,c.l[q-1],c.l[q]);if(d<bd){bd=d;bi=c.w;an=Math.atan2(c.l[q][1]-c.l[q-1][1],c.l[q][0]-c.l[q-1][0])+Math.PI/2}}});const h=bi/2+4;seg([x-Math.cos(an)*h,y-Math.sin(an)*h],[x+Math.cos(an)*h,y+Math.sin(an)*h],6,30,1)}
  for(const[x,y,v]of GEO.FERRIES)v?seg([x,y-52],[x,y+52],6,31,3):seg([x-52,y],[x+52,y],6,31,3);
  const nk=(Math.floor((392-B0.y0)/C));for(let j=nk-3;j<=nk+3;j++)for(let i=Math.floor((1455-B0.x0)/C);i<=(1545-B0.x0)/C;i++)if(cost[j*GX+i])tag[j*GX+i]=20;
  grid={cost,tag}}
const MV=[];for(let i=-2;i<3;i++)for(let j=-2;j<3;j++)if((i||j)&&!(i%2===0&&j%2===0))MV.push([i,j,Math.hypot(i,j)*C]);
function route(A,B,open){if(!grid)build();const{cost,tag}=grid,N=GX*GY,cs=k=>{if(!open&&(tag[k]===8||tag[k]===20))return 0;return cost[k]};
  const near=p=>{const i0=Math.floor((p[0]-B0.x0)/C),j0=Math.floor((p[1]-B0.y0)/C);let b=-1,m=1e9;for(let r=0;r<14&&b<0;r++)for(let i=i0-r;i<=i0+r;i++)for(let j=j0-r;j<=j0+r;j++){if(i<0||j<0||i>=GX||j>=GY)continue;const k=j*GX+i;if(cs(k)){const d=Math.hypot(i-i0,j-j0);if(d<m){m=d;b=k}}}return b};
  const s=near(A),e=near(B);if(s<0||e<0)return null;const g=new Float32Array(N).fill(1e9),pv=new Int32Array(N).fill(-1),hp=[],ex=e%GX,ey=e/GX|0,hh=k=>Math.hypot(k%GX-ex,(k/GX|0)-ey)*C;
  const push=(k,f)=>{let i=hp.length;hp.push([f,k]);while(i){const p=i-1>>1;if(hp[p][0]<=f)break;hp[i]=hp[p];i=p}hp[i]=[f,k]},pop=()=>{const t=hp[0],l=hp.pop();if(hp.length){let i=0;for(;;){let c=2*i+1;if(c>=hp.length)break;if(c+1<hp.length&&hp[c+1][0]<hp[c][0])c++;if(hp[c][0]>=l[0])break;hp[i]=hp[c];i=c}hp[i]=l}return t};
  g[s]=0;push(s,hh(s));const done=new Uint8Array(N);while(hp.length){const[,k]=pop();if(done[k])continue;done[k]=1;if(k===e)break;const x=k%GX,y=k/GX|0,c0=cs(k);
    for(const[a,b,L]of MV){const u=x+a,v=y+b;if(u<0||v<0||u>=GX||v>=GY)continue;const n=v*GX+u,c=cs(n);if(!c||done[n])continue;let cc=(c+c0)/2;if(Math.abs(a)+Math.abs(b)===3){const p=(y+Math.sign(b))*GX+x+Math.sign(a),q=(y+(Math.abs(b)===2?Math.sign(b):0))*GX+x+(Math.abs(a)===2?Math.sign(a):0),cp=cs(p),cq=cs(q);if(!cp||!cq)continue;cc=(c+c0+cp+cq)/4}else if(a&&b&&(!cs(y*GX+u)||!cs(v*GX+x)))continue;
      const w=g[k]+L*cc;if(w<g[n]){g[n]=w;pv[n]=k;push(n,w+hh(n))}}}
  if(pv[e]<0&&e!==s)return null;const P=[],tg=[];for(let k=e;k>=0;k=pv[k]){P.push([B0.x0+(k%GX+.5)*C,B0.y0+((k/GX|0)+.5)*C]);const t=tag[k];if(t>=0&&!tg.includes(t))tg.push(t)}
  P.reverse();tg.reverse();P[0]=A;P[P.length-1]=B;let q=P;for(let r=0;r<2;r++)q=q.map((p,i)=>i&&i<q.length-1?[(q[i-1][0]+2*p[0]+q[i+1][0])/4,(q[i-1][1]+2*p[1]+q[i+1][1])/4]:p);
  let L=0;for(let i=1;i<q.length;i++){const m=[(q[i][0]+q[i-1][0])/2,(q[i][1]+q[i-1][1])/2],k=Math.floor((m[1]-B0.y0)/C)*GX+Math.floor((m[0]-B0.x0)/C),c=cost[k]||1;L+=Math.hypot(q[i][0]-q[i-1][0],q[i][1]-q[i-1][1])*(c>=3?1:Math.min(1.3,Math.max(1,c)))}
  return{p:q,L,tg}}
const pts={A:null,B:null},pin={};let lineM=[];
function opts(){for(const s of['A','B'])$('r'+s).innerHTML='<option value="">Выберите место</option><option value="*" hidden>Точка на карте</option>'+Object.keys(G).map(k=>`<optgroup label="${G[k][0]}">${all().filter(p=>p.d===k).map(p=>`<option value="${esc(p.id)}">${esc(p.n)}</option>`).join('')}</optgroup>`).join('')}
function setPt(s,xy,id){pts[s]={xy,id};$('r'+s).value=id||'*';aim=null;$('hint').hidden=true;cv.classList.remove('aim');drawPins();if(pts.A&&pts.B)run();else clr()}
function drawPins(){for(const s of['A','B']){if(!pin[s]){pin[s]=document.createElement('div');pin[s].className='pin';pin[s].textContent=s==='A'?'А':'Б';view.append(pin[s])}pin[s].hidden=!pts[s]}dirty=true}
function placePins(){for(const s of['A','B'])if(pin[s]&&pts[s]){const[x,y]=pts[s].xy;V.set(x-CX,Math.max(S.H(x,y),0)+6,y-CY).project(cam);pin[s].style.transform=`translate(${(V.x+1)/2*W-14}px,${(1-V.y)/2*Hh-36}px)`}}
const clr=()=>{drawPins();for(const m of lineM){S.scene.remove(m);m.geometry.dispose()}lineM=[];dirty=true};
function run(){clr();if(!pts.A||!pts.B){$('rOut').innerHTML='Выберите обе точки: откуда и куда.';return}const r=route(pts.A.xy,pts.B.xy,$('rO').checked);
  if(!r){$('rOut').innerHTML='Пешком туда не пройти: путь закрывают вода, стена или закрытые ворота. Попробуйте отметить царскую печать.';return}
  const w=Math.max(9,Math.min(30,r.L/75));lineM=[S.ribbon(r.p,w*1.7,0x1a0610,{z:5,op:.7}),S.ribbon(r.p,w,0xff4f9a,{z:6,op:1})];
  const m=Math.round(r.L/10)*10,mn=Math.max(1,Math.round(r.L/80)),ti=mn<90?mn+' мин':Math.floor(mn/60)+' ч '+mn%60+' мин';
  const li=r.tg.map(t=>t===30?'Деревянные мостки, без охраны':t===31?'Перевоз на плоскодонке, медяк днём':t===20?'Северные ворота Дроу-Крайса: закрыты с весны':NM[t]?NM[t]+(NOTE[t]?': '+NOTE[t]:''):'').filter(Boolean);
  const far=[pts.A,pts.B].some(p=>p.id==='z2')?'<p>Монастырь на макете придвинут к краю. На самом деле до него около 20 км, полдня пути.</p>':'';
  $('rOut').innerHTML=far||`<strong>${m.toLocaleString('ru-RU')} м</strong>${ti} пешком, без очередей на заставах${li.length?`<ul>${li.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`:''}`;
  let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9;for(const[x,y]of r.p){x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y)}home=false;const t=2*Math.tan(cam.fov*Math.PI/360);go({x:(x0+x1)/2,y:(y0+y1)/2,a:0,p:.72,d:Math.max(700,(x1-x0+260)/(t*W/Hh)*1.15,(y1-y0+260)/t*1.2)})}
$('rGo').onclick=()=>{run();if(pts.A&&pts.B&&W<700)shut()};$('rO').onchange=()=>{if(pts.A&&pts.B)run()};
$('rX').onclick=()=>{pts.A=pts.B=null;$('rA').value=$('rB').value='';clr();$('rOut').textContent='Выберите два места из списка или поставьте точки на карте. Маршрут идёт по улицам, через мосты и ворота.'};
$('rSw').onclick=()=>{[pts.A,pts.B]=[pts.B,pts.A];for(const s of['A','B'])$('r'+s).value=pts[s]?pts[s].id||'*':'';if(pts.A&&pts.B)run()};
for(const s of['A','B']){$('r'+s).onchange=e=>{const p=by(e.target.value);if(p)setPt(s,[p.x,p.y],p.id);else{pts[s]=null;clr()}};$('a'+s).onclick=()=>{aim=s;shut();cv.classList.add('aim');$('hint').textContent=s==='A'?'Нажмите на карту: откуда идём':'Нажмите на карту: куда идём';$('hint').hidden=false}}
function tab(r){$('tR').setAttribute('aria-selected',r);$('tP').setAttribute('aria-selected',!r);$('pR').hidden=!r;$('pP').hidden=r}
$('tP').onclick=()=>tab(false);$('tR').onclick=()=>tab(true);

/* ---------- Мастер ---------- */
const b64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));let gml=[],keep=null;
async function unlock(pw){const n=pw.trim().toUpperCase().replace(/Ё/g,'Е'),b=await crypto.subtle.importKey('raw',new TextEncoder().encode(n),'PBKDF2',false,['deriveKey']),k=await crypto.subtle.deriveKey({name:'PBKDF2',salt:b64(GM_BLOB.s),iterations:GM_BLOB.i,hash:'SHA-256'},b,{name:'AES-GCM',length:256},false,['decrypt']);return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:b64(GM_BLOB.v)},k,b64(GM_BLOB.c))))}
function setGM(d){gm=d;for(const m of gml)S.scene.remove(m);gml=[];if(gm){for(const l of gm.tun||[])gml.push(S.ribbon(l,20,0xffd08a,{dash:1,z:4}));if(gm.boat)gml.push(S.ribbon(gm.boat,18,0x4ff0dd,{dash:1,z:4}))}
  $('gmF').hidden=!!gm;$('gmX').hidden=!gm;$('gmS').textContent=gm?'Мастер: заметки открыты':'Вкладка Мастера';$('gmE').textContent=gm?'На карте показаны Каменный ход (песочный пунктир) и маршрут лодки Гвидо (бирюзовый).':'Пароль тот же, что у плоской карты.';
  if(cur&&!by(cur)){cur=null;$('card').hidden=true}mkLabels();drawList();const a=pts.A&&pts.A.id,b=pts.B&&pts.B.id;opts();$('rA').value=pts.A?a||'*':'';$('rB').value=pts.B?b||'*':'';if(cur)show(cur,false);dirty=true}
$('gmF').onsubmit=async e=>{e.preventDefault();$('gmE').textContent='Проверяю пароль';try{const d=await unlock($('gmP').value);$('gmP').value='';setGM(d)}catch(x){$('gmE').textContent=window.crypto&&crypto.subtle?'Пароль не подошёл.':'Этот браузер не умеет расшифровывать заметки.'}};
$('gmX').onclick=()=>setGM(null);

/* ---------- запуск и цикл ---------- */
opts();drawList();resize();await Promise.race([document.fonts.ready,new Promise(r=>setTimeout(r,2500))]);mkLabels();$('load').remove();amb0();
const t0=performance.now();let last=0;
let clk=8,lt=0;
function frame(n){if(!window.__stop)requestAnimationFrame(frame);
  if(fly){const k=cl((n-fly.t0)/fly.ms,0,1),e=k<.5?4*k*k*k:1-Math.pow(-2*k+2,3)/2,{f,e:q}=fly;for(const i of['x','y','a','p'])st[i]=f[i]+(q[i]-f[i])*e;st.d=Math.exp(Math.log(f.d)+(Math.log(q.d)-Math.log(f.d))*e)+fly.up*Math.sin(e*Math.PI);if(k>=1){fly=null}put()}
  if(tK<1){tK=calm?1:Math.min(1,tK+.035);S.light(tA,tB,tK,rend);if(calm)S.tick(clk);dirty=true}
  const amb=!calm&&!document.hidden&&n-last>(low?90:45);if(!dirty&&!amb)return;last=n;if(amb){clk+=Math.min(.25,(n-lt)/1000);S.tick(clk)}lt=n;if(dirty){labels();placePins()}rend.render(S.scene,cam);dirty=false}
requestAnimationFrame(frame);
const h=location.hash.slice(1);if(by(h))show(h);addEventListener('hashchange',()=>{const i=location.hash.slice(1);if(i!==cur&&by(i))show(i)});
window.__map={get els(){return els},st,put,show,S,rend,cam,route,setGM,labels,go,draw:()=>{amb0();S.tick(8);placePins();rend.render(S.scene,cam);labels()},tod:v=>{tA=tB=v;tK=1;S.light(v,v,1,rend)},flyEnd:()=>{if(fly){Object.assign(st,fly.e);fly=null}put()},whole};
}}
