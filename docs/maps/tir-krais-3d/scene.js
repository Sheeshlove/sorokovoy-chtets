/* Сцена: рельеф, вода, кварталы, стены и отдельные здания. Всё строится из geo.js, 1 единица = 1 метр.
   Координаты карты (x, y) переходят в мир как (x - CX, высота, y - CY). */
const CX=2250,CY=2075,B0={x0:-450,x1:4950,y0:-400,y1:4550};
const GEO=makeGeo();

function makeScene(opt){
const T=THREE,low=opt.low;
const lerp=(a,b,t)=>a+(b-a)*t,clamp=(v,a,b)=>v<a?a:v>b?b:v;
const ss=(a,b,v)=>{const t=clamp((v-a)/(b-a),0,1);return t*t*(3-2*t)};
let sd=20361;const R=()=>(sd=sd*16807%2147483647)/2147483647;
const pick=a=>a[Math.floor(R()*a.length)];

/* ---------- геометрические помощники ---------- */
const ext=p=>{p=p.map(q=>q.slice());for(const i of[0,p.length-1]){const q=p[i];if(q[0]<=0)q[0]=B0.x0-30;if(q[1]<=0)q[1]=B0.y0-30;if(q[1]>=GEO.H)q[1]=B0.y1+30}return p};
function curve(p,closed,k=8){
  const n=p.length,g=i=>closed?p[(i+n)%n]:p[clamp(i,0,n-1)],o=[],m=closed?n:n-1;
  for(let i=0;i<m;i++){const a=g(i-1),b=g(i),c=g(i+1),d=g(i+2),
    e=[b[0]+(c[0]-a[0])/6,b[1]+(c[1]-a[1])/6],f=[c[0]-(d[0]-b[0])/6,c[1]-(d[1]-b[1])/6];
    for(let j=0;j<k;j++){const t=j/k,u=1-t;o.push([0,1].map(q=>u*u*u*b[q]+3*u*u*t*e[q]+3*u*t*t*f[q]+t*t*t*c[q]))}}
  o.push(closed?o[0]:p[n-1]);return o}
const dSeg=(x,y,a,b)=>{const dx=b[0]-a[0],dy=b[1]-a[1],L=dx*dx+dy*dy;let t=L?((x-a[0])*dx+(y-a[1])*dy)/L:0;t=t<0?0:t>1?1:t;return Math.hypot(x-a[0]-t*dx,y-a[1]-t*dy)};
function field(l){ /* расстояние до ломаной с отсечением по рамке */
  let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9;for(const q of l){x0=Math.min(x0,q[0]);x1=Math.max(x1,q[0]);y0=Math.min(y0,q[1]);y1=Math.max(y1,q[1])}
  return(x,y,far=1e9)=>{const bx=Math.max(x0-x,0,x-x1),by=Math.max(y0-y,0,y-y1);if(bx>far||by>far)return far;
    let m=1e9;for(let i=1;i<l.length;i++){const d=dSeg(x,y,l[i-1],l[i]);if(d<m)m=d}return m}}
const inP=GEO.inPoly;
/* шум */
const hash=(i,j)=>{let h=(i*374761393+j*668265263)|0;h=Math.imul(h^(h>>>13),1274126177);return((h^(h>>>16))>>>0)/4294967296};
const noise=(x,y)=>{const i=Math.floor(x),j=Math.floor(y),u=x-i,v=y-j,a=u*u*(3-2*u),b=v*v*(3-2*v);return lerp(lerp(hash(i,j),hash(i+1,j),a),lerp(hash(i,j+1),hash(i+1,j+1),a),b)};
const fbm=(x,y)=>noise(x,y)*.5+noise(x*2.1+7,y*2.1)*.27+noise(x*4.3,y*4.3+3)*.15+noise(x*9,y*9)*.08;

/* ---------- вода ---------- */
const river=curve(ext(GEO.RIVER)),coast=[[4010,B0.y0-200],[3985,-160]].concat(GEO.COAST,[[4230,4330],[4260,B0.y1+200]]);
const seaPoly=coast.concat([[B0.x1+900,B0.y1+200],[B0.x1+900,B0.y0-200]]);
const est=curve(GEO.ESTUARY,true),isl=GEO.ISLANDS.map(p=>curve(p,true)),castle=GEO.CASTLE,cRing=castle.concat([castle[0]]);
const fR=field(river),fB=GEO.BRANCHES.map(b=>[field(curve(b.p)),b.w/2]),fE=field(est),fC=field(coast),fI=isl.map(field),fK=field(cRing);
const canals=GEO.CANALS.map(c=>({w:c.w,l:curve(c.p)}));canals.push({w:26,l:curve(GEO.MOAT)});
const fCan=canals.map(c=>[field(c.l),c.w/2]);
const shoals=GEO.SHOALS.map(p=>curve(p,true));
function water(x,y){ /* >0 суша, <0 вода, метры до берега */
  let s=fR(x,y,900)-GEO.RW/2;
  for(const[f,w]of fB)s=Math.min(s,f(x,y,900)-w);
  const de=fE(x,y,900);s=Math.min(s,inP(x,y,est)?-de:de);
  const dc=fC(x,y);s=Math.min(s,inP(x,y,seaPoly)?-dc:dc);
  if(x>4050)isl.forEach((p,i)=>{const d=fI[i](x,y);s=Math.max(s,inP(x,y,p)?d:-d)});
  if(x>3400&&y>2200&&y<2800){const d=fK(x,y);s=Math.max(s,(inP(x,y,castle)?d:-d)+38)}
  return s}
const inside=curve(GEO.INSIDE,true),fIn=field(inside),drow=curve(GEO.DIST.drow.ps[0],true),fDrow=field(drow);
const ravine=curve(GEO.RAVINE),fRav=field(ravine),fDitch=field(curve(GEO.DITCH));
const kozh=GEO.DIST.kozh.ps[0],fKz=field(kozh.concat([kozh[0]]));
const bankY=x=>x<3580?2050+(x-3400)*1.333:2290+(x-3580)*.14; /* линия реки севернее замка: холм через неё не переходит */
const fQ=GEO.QUAYS.map(l=>field(l)),qd=(x,y)=>{let m=999;for(const f of fQ)m=Math.min(m,f(x,y,999));return m},PORT=[[4000,1433,40],...GEO.ROW.map(q=>[q[0],q[1],20])];
function rawH(x,y,s){
  if(s<=0){let h=-9*(1-Math.exp(s/16));if(inP(x,y,seaPoly)){h-=34*ss(20,900,-s);for(const p of shoals)if(inP(x,y,p))h=Math.max(h,-2.6+noise(x/30,y/30)*1.2)}return h}
  const bank=1-Math.exp(-s/13);let h=8*bank;
  const inn=inP(x,y,inside)||inP(x,y,kozh),o=inn?0:Math.min(fIn(x,y),fKz(x,y));
  h+=bank*(fbm(x/260,y/260)-.5)*5;
  h+=14*ss(620,120,Math.hypot(x-2600,y-2000))*bank;
  if(x>3200&&y>bankY(x)&&y<3050)h+=54*ss(415,215,Math.hypot(x-GEO.HILL[0],(y-GEO.HILL[1])*1.02))*ss(0,38,s);
  if(o>0){const w=ss(1300,-300,x),n=fbm(x/620+3,y/620+9),rd=1-Math.abs(2*noise(x/430+20,y/430)-1);
    h+=ss(70,620,o)*ss(20,320,s)*(n*(50+110*w)+w*rd*rd*330*ss(250,950,o))}
  const rv=fRav(x,y,300);if(rv<150){h+=9*ss(150,60,rv)*ss(0,60,o);h-=15*ss(46,8,rv)}
  if(!inn){const di=fDitch(x,y,60);h-=5*ss(16,4,di)}
  const mz=Math.hypot(x-85,y-1500);if(mz<230)h=lerp(h,128,ss(230,95,mz)); /* площадка монастыря */
  if(x>3700){const q=qd(x,y);if(q<74)h=lerp(h,8.2,ss(74,30,q))}
  return Math.max(h,1.2*bank)}

/* ---------- сетка высот ---------- */
const st=low?18:12.5,NX=Math.round((B0.x1-B0.x0)/st)+1,NY=Math.round((B0.y1-B0.y0)/st)+1,dx=(B0.x1-B0.x0)/(NX-1),dy=(B0.y1-B0.y0)/(NY-1);
const hg=new Float32Array(NX*NY),sg=new Float32Array(NX*NY);
for(let j=0;j<NY;j++)for(let i=0;i<NX;i++){const x=B0.x0+i*dx,y=B0.y0+j*dy,s=water(x,y);sg[j*NX+i]=s;hg[j*NX+i]=rawH(x,y,s)}
const samp=g=>(x,y)=>{const u=clamp((x-B0.x0)/dx,0,NX-1.001),v=clamp((y-B0.y0)/dy,0,NY-1.001),i=u|0,j=v|0,a=u-i,b=v-j,k=j*NX+i;return(g[k]*(1-a)+g[k+1]*a)*(1-b)+(g[k+NX]*(1-a)+g[k+NX+1]*a)*b};
const H=samp(hg),S=samp(sg);

const scene=new T.Scene(),mats={};
const lin=c=>{const k=new T.Color(c);k.convertSRGBToLinear();return k};

/* ---------- текстура земли ---------- */
function groundTexture(){
  const W=low?2048:4096,s=W/(B0.x1-B0.x0),Hh=Math.round((B0.y1-B0.y0)*s),c=document.createElement('canvas');c.width=W;c.height=Hh;
  const g=c.getContext('2d'),sw=540,sh=Math.round(sw*Hh/W),t=document.createElement('canvas');t.width=sw;t.height=sh;
  const tg=t.getContext('2d'),im=tg.createImageData(sw,sh);
  const mix=(a,b,k)=>a.map((v,i)=>v+(b[i]-v)*k);
  for(let j=0;j<sh;j++)for(let i=0;i<sw;i++){
    const x=B0.x0+(i+.5)/sw*(B0.x1-B0.x0),y=B0.y0+(j+.5)/sh*(B0.y1-B0.y0),h=H(x,y),wd=S(x,y);let q;
    if(wd<0)q=mix(mix([176,160,112],[52,116,124],ss(1,9,-h)),[16,52,84],ss(10,42,-h));
    else{const sl=Math.hypot(H(x+14,y)-H(x-14,y),H(x,y+14)-H(x,y-14))/28,n=fbm(x/90,y/90);
      q=mix([128,134,66],[166,146,72],n*1.3-.2);q=mix(q,[104,112,56],ss(.5,.75,fbm(x/300+40,y/300)));
      q=mix(q,[118,116,116],ss(.34,.62,sl));q=mix(q,[150,150,152],ss(190,330,h)*.8);q=mix(q,[186,170,124],ss(14,0,wd)*.8)}
    const k=(j*sw+i)*4,e=(hash(i,j)-.5)*9;im.data[k]=q[0]+e;im.data[k+1]=q[1]+e;im.data[k+2]=q[2]+e;im.data[k+3]=255}
  tg.putImageData(im,0,0);g.imageSmoothingQuality='high';g.drawImage(t,0,0,W,Hh);
  g.setTransform(s,0,0,s,-B0.x0*s,-B0.y0*s);g.lineCap=g.lineJoin='round';
  const P=(p,cl)=>new Path2D(GEO.smooth(p,cl)),line=(p,w,col,a=1)=>{g.globalAlpha=a;g.lineWidth=w;g.strokeStyle=col;g.stroke(P(p));g.globalAlpha=1};
  /* поля разного цвета с бороздами */
  const fc=['#c9a94e','#a98a45','#8d9a48','#b8994f','#7c6a3e','#cdb566'];
  for(const f of GEO.fields().split('Z')){const n=f.match(/-?[\d.]+/g);if(!n||n.length<8)continue;const q=[0,2,4,6].map(i=>[+n[i],+n[i+1]]);
    const mx=(q[0][0]+q[2][0])/2,my=(q[0][1]+q[2][1])/2;if(S(mx,my)<30||Math.hypot(H(mx+40,my)-H(mx-40,my),H(mx,my+40)-H(mx,my-40))>24||fbm(mx/260+11,my/260)>.6)continue;
    g.fillStyle=pick(fc);g.globalAlpha=.8;g.beginPath();q.forEach(a=>g.lineTo(a[0],a[1]));g.closePath();g.fill();
    g.globalAlpha=.16;g.strokeStyle='#3a2c12';g.lineWidth=3;g.beginPath();for(let k=1;k<9;k++){const t=k/9;g.moveTo(lerp(q[0][0],q[3][0],t),lerp(q[0][1],q[3][1],t));g.lineTo(lerp(q[1][0],q[2][0],t),lerp(q[1][1],q[2][1],t))}g.stroke();g.globalAlpha=1}
  line(GEO.RAVINE,54,'#4a4030',.55);line(GEO.DITCH,16,'#574a34',.75);
  /* городская земля */
  const city=new Path2D(GEO.smooth(GEO.INSIDE,true));g.save();
  const land=new Path2D();coast.forEach(q=>land.lineTo(q[0],q[1]));land.lineTo(-900,B0.y1+200);land.lineTo(-900,B0.y0-200);land.closePath();g.clip(land); /* без морского дна */
  g.fillStyle='#a89a80';g.fill(city);g.fillStyle='#8d7d62';g.fill(P(kozh,true));
  const tint={ost:'#9f9a84',gran:'#97866a',hos:'#93795b',drow:'#665f6c'};
  for(const k in tint){g.fillStyle=tint[k];for(const p of GEO.DIST[k].ps)g.fill(P(p,true))}
  for(const p of GEO.DIST.pust.ps){g.fillStyle='#8c8152';g.fill(P(p,true))}
  g.fillStyle='#8d9a55';g.beginPath();g.rect(3300,2312,700,900);g.clip();g.beginPath();g.arc(GEO.HILL[0],GEO.HILL[1],330,0,7);g.fill();
  g.restore();
  for(const q of GEO.GARDENS){g.fillStyle='#7f9148';g.beginPath();g.ellipse(q[0],q[1],q[2],q[3],0,0,7);g.fill()}
  for(const[x,y]of GEO.ESTATES){g.fillStyle='#8f9c4e';g.beginPath();g.ellipse(x,y,140,95,0,0,7);g.fill()}
  g.fillStyle='#8f9c4e';g.beginPath();g.arc(85,1500,112,0,7);g.fill();g.fillStyle='#7f8a52';g.beginPath();g.ellipse(785,2590,118,92,0,0,7);g.fill();
  for(const r of GEO.ROADS)line(ext(r.p),r.w+7,'#5d4c34',.4);
  for(const r of GEO.ROADS)line(ext(r.p),r.w,'#cdbd97');
  for(const q of GEO.SQUARES){g.fillStyle='#d6cab0';g.beginPath();g.arc(q[0],q[1],q[2]+(q[2]>90?50:4),0,7);g.fill();
    g.strokeStyle='#9d9073';g.lineWidth=2;for(let r=16;r<q[2]+40;r+=16){g.globalAlpha=.35;g.beginPath();g.arc(q[0],q[1],Math.min(r,q[2]+(q[2]>90?44:0)),0,7);g.stroke()}g.globalAlpha=1}
  g.fillStyle='#d9d3c4';g.beginPath();castle.forEach(q=>g.lineTo(q[0],q[1]));g.fill();
  paintOst(g);
  /* водное дно под каналами */
  const tx=new T.CanvasTexture(c);tx.encoding=T.sRGBEncoding;tx.anisotropy=8;tx.flipY=false;return tx}

function terrain(){
  const g=new T.BufferGeometry(),p=new Float32Array(NX*NY*3),uv=new Float32Array(NX*NY*2),ix=new Uint32Array((NX-1)*(NY-1)*6);
  let k=0;for(let j=0;j<NY;j++)for(let i=0;i<NX;i++){const n=j*NX+i;p[n*3]=B0.x0+i*dx-CX;p[n*3+1]=hg[n];p[n*3+2]=B0.y0+j*dy-CY;uv[n*2]=i/(NX-1);uv[n*2+1]=j/(NY-1);
    if(i<NX-1&&j<NY-1){ix[k++]=n;ix[k++]=n+NX;ix[k++]=n+1;ix[k++]=n+1;ix[k++]=n+NX;ix[k++]=n+NX+1}}
  g.setAttribute('position',new T.BufferAttribute(p,3));g.setAttribute('uv',new T.BufferAttribute(uv,2));g.setIndex(new T.BufferAttribute(ix,1));g.computeVertexNormals();
  const m=new T.Mesh(g,new T.MeshLambertMaterial({map:groundTexture()}));m.receiveShadow=true;m.castShadow=true;scene.add(m)}

/* ---------- сборщик низкополигональных тел ---------- */
class Bld{
  constructor(){this.p=[];this.c=[]}
  tri(a,b,c,k){this.p.push(a[0]-CX,a[1],a[2]-CY,b[0]-CX,b[1],b[2]-CY,c[0]-CX,c[1],c[2]-CY);for(let i=0;i<3;i++)this.c.push(k.r,k.g,k.b)}
  quad(a,b,c,d,k){this.tri(a,b,c,k);this.tri(a,c,d,k)}
  mesh(mat,cast=true){const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(this.p,3));g.setAttribute('color',new T.Float32BufferAttribute(this.c,3));g.computeBoundingSphere();
    const m=new T.Mesh(g,mat);m.castShadow=cast;m.receiveShadow=cast;scene.add(m);return m}}
const jit=(c,a=.12)=>{const k=lin(c),f=1+(R()-.5)*2*a;k.r*=f;k.g*=f;k.b*=f;return k};
const hs=new Bld(),lm=new Bld(),win=new Bld(),winD=new Bld(),glow=new Bld(),dye=new Bld(),veil=new Bld(),wat=new Bld();
/* локальная система: начало (x,y,h), поворот a вокруг вертикали */
function at(x,y,h,a=0,s=1){const c=Math.cos(a),n=Math.sin(a);return(u,v,w)=>[x+(u*c-w*n)*s,h+v*s,y+(u*n+w*c)*s]} /* u вправо, v вверх, w вперёд(юг) */
function box(b,f,u,v,w,du,dv,dw,c,tp=1,noTop){const x=du/2,z=dw/2,k=jit(c,.05),k2=jit(c,.05),q=(a,e,t)=>f(u+a*x*(t?tp:1),v+(t?dv:0),w+e*z*(t?tp:1));
  const lo=[q(-1,-1),q(1,-1),q(1,1),q(-1,1)],hi=[q(-1,-1,1),q(1,-1,1),q(1,1,1),q(-1,1,1)];
  for(let i=0;i<4;i++){const j=(i+1)%4;b.quad(lo[i],lo[j],hi[j],hi[i],i%2?k:k2)}if(!noTop)b.quad(hi[0],hi[1],hi[2],hi[3],k)}
function cyl(b,f,u,v,w,r0,r1,h,n,c,cap=true){const k=jit(c,.05);for(let i=0;i<n;i++){const a=i/n*Math.PI*2,e=(i+1)/n*Math.PI*2,A=f(u+Math.cos(a)*r0,v,w+Math.sin(a)*r0),E=f(u+Math.cos(e)*r0,v,w+Math.sin(e)*r0),C=f(u+Math.cos(e)*r1,v+h,w+Math.sin(e)*r1),D=f(u+Math.cos(a)*r1,v+h,w+Math.sin(a)*r1);
  if(r1>0){b.quad(A,E,C,D,k);if(cap)b.tri(D,C,f(u,v+h,w),k)}else b.tri(A,E,C,k)}}
const cone=(b,f,u,v,w,r,h,n,c)=>cyl(b,f,u,v,w,r,0,h,n,c);
function dome(b,f,u,v,w,r,c,n=10){const st=[[1,0],[.92,.4],[.7,.72],[.38,.93],[0,1.05]];for(let i=0;i<4;i++)cyl(b,f,u,v+st[i][1]*r,w,r*st[i][0],r*st[i+1][0],(st[i+1][1]-st[i][1])*r,n,c,false)}
function gable(b,f,u,v,w,du,dw,h,c,wc){const x=du/2+1.5,z=dw/2+1.5,k=jit(c),k2=jit(c),e=jit(wc||c,.04),A=f(u-x,v,w-z),B=f(u+x,v,w-z),C=f(u+x,v,w+z),D=f(u-x,v,w+z),M=f(u-x,v+h,w),N=f(u+x,v+h,w);b.quad(A,B,N,M,k);b.quad(D,C,N,M,k2);b.tri(A,D,M,e);b.tri(B,C,N,e)}
function hip(b,f,u,v,w,du,dw,h,c){const x=du/2+2,z=dw/2+2,m=Math.max(0,x-z),k=jit(c,.06),k2=jit(c,.06),A=f(u-x,v,w-z),B=f(u+x,v,w-z),C=f(u+x,v,w+z),D=f(u-x,v,w+z),M=f(u-m,v+h,w),N=f(u+m,v+h,w);b.quad(A,B,N,M,k);b.quad(D,C,N,M,k);b.tri(A,D,M,k2);b.tri(B,C,N,k2)}
function crown(b,f,u,v,w,r,n,c){for(let i=0;i<n;i++){const a=(i+.5)/n*Math.PI*2;box(b,f,u+Math.cos(a)*r,v,w+Math.sin(a)*r,r*.32,r*.3,r*.32,c)}}
function tower(b,f,u,w,r,h,c,roof,rh,n=10,v=0){cyl(b,f,u,v,w,r*1.14,r,h*.12,n,c,false);cyl(b,f,u,v+h*.12,w,r,r*.93,h*.76,n,c,false);cyl(b,f,u,v+h*.88,w,r*.93,r*1.22,h*.05,n,c,false);cyl(b,f,u,v+h*.93,w,r*1.22,r*1.22,h*.07,n,c);
  if(roof)cone(b,f,u,v+h+.1,w,r*1.3,rh,n,roof);else crown(b,f,u,v+h,w,r*1.08,8,c);
  for(let i=0;i<Math.floor(h/26);i++)for(let q=0;q<4;q++){const a=q*Math.PI/2+i*.5,ww=r*.13,x=Math.cos(a),z=Math.sin(a),rr=r*1.02,y0=v+h*.25+i*22;
    (R()<.6?win:winD).quad(f(u+x*rr-z*ww,y0,w+z*rr+x*ww),f(u+x*rr+z*ww,y0,w+z*rr-x*ww),f(u+x*rr+z*ww,y0+r*.5,w+z*rr-x*ww),f(u+x*rr-z*ww,y0+r*.5,w+z*rr+x*ww),WK)}}
const WK=new T.Color(1,1,1);
function wins(f,u,v,w,du,dw,n,rows,sz=3,p=.55){ /* окна на двух длинных стенах */
  for(const s of[-1,1])for(let r=0;r<rows;r++)for(let i=0;i<n;i++){const x=u-du/2+du*(i+.5)/n,z=w+s*(dw/2+.35),y=v+r*sz*2.7;(R()<p?win:winD).quad(f(x-sz/2,y,z),f(x+sz/2,y,z),f(x+sz/2,y+sz*1.45,z),f(x-sz/2,y+sz*1.45,z),WK)}}
function hall(x,y,a,du,dw,h,rh,wc,rc,o={}){const f=at(x,y,Math.min(H(x,y),H(x+du/3,y),H(x-du/3,y),H(x,y+dw/3))-1,a);box(lm,f,0,0,0,du,h,dw,wc,1,true);(o.hip?hip:gable)(lm,f,0,h,0,du,dw,rh,rc,wc);if(o.n!==0)wins(f,0,3.5,0,du,dw,o.n||Math.round(du/9),o.r||Math.max(1,Math.floor(h/9)),o.sz||3,o.p);return f}

/* следы власти и сопротивления на стенах: мел, смытый мел, опечатанные двери */
const rdF=GEO.ROADS.map(r=>[field(curve(ext(r.p))),r.w/2]);
const road=(x,y)=>{let m=99;for(const[f,w]of rdF)m=Math.min(m,f(x,y,99)-w);return m};
/* знаки рисуют там, где их увидят: на стенах вдоль улиц */
function marks(q,h,p){const c=mid(q[0],q[2]);if(road(...c)>44||R()>p)return;const z=R();mark(q,h,z<.6?'chalk':z<.86?'wet':'seal')}
function mark(q,h,kind){const L=Math.hypot(q[1][0]-q[0][0],q[1][1]-q[0][1]),M=Math.hypot(q[2][0]-q[1][0],q[2][1]-q[1][1]);if(M>L)q=[q[1],q[2],q[3],q[0]];
  const m0=mid(q[0],q[1]),m1=mid(q[2],q[3]),s=road(...m1)<road(...m0)?[q[2],q[3]]:[q[0],q[1]],c=mid(q[0],q[2]),a=s[0],b=s[1],m=mid(a,b),l=Math.hypot(b[0]-a[0],b[1]-a[1])||1,d=Math.hypot(m[0]-c[0],m[1]-c[1])||1,y0=Math.max(H(...a),H(...b))+1,T0=(R()-.5)*l*.3,
  P=(u,v,o=.7)=>{const t=.5+(u+T0)/l,z=mid(a,b,t);return[z[0]+(m[0]-c[0])/d*o,y0+v,z[1]+(m[1]-c[1])/d*o]};wallMark(P,kind,Math.min(1.25,(h-1)/8.4))}
function wallMark(P,kind,s=1){const seg=(p,w,c,o)=>{const k=jit(c,.03);for(let i=1;i<p.length;i++){const a=p[i-1],b=p[i],L=Math.hypot(b[0]-a[0],b[1]-a[1])||1,n=[-(b[1]-a[1])/L*w/2,(b[0]-a[0])/L*w/2];lm.quad(P((a[0]+n[0])*s,(a[1]+n[1])*s,o),P((b[0]+n[0])*s,(b[1]+n[1])*s,o),P((b[0]-n[0])*s,(b[1]-n[1])*s,o),P((a[0]-n[0])*s,(a[1]-n[1])*s,o),k)}};
  if(kind==='chalk'){const k=lin('#75695c');lm.quad(P(-4.6*s,.1),P(4.4*s,-.1),P(4.8*s,8.4*s),P(-4*s,8.8*s),k);seg([[-2.6,.6],[-2.6,4],[-1.5,6],[1.5,6],[2.6,4],[2.6,.6]],.7,'#ffffff',.9);seg([[-3.6,4.6],[-1.2,7.6],[2.2,7.6]],.7,'#ffffff',.9)}
  if(kind==='wet'){const k=lin('#8b7f70');lm.quad(P(-4*s,.2),P(4.4*s,.2),P(3.4*s,7*s),P(-3.4*s,7.4*s),k);seg([[-2,2],[1,5]],.5,'#c9c2b4',.9)}
  if(kind==='seal'){const k=lin('#2b211b');lm.quad(P(-2.4*s,0),P(2.4*s,0),P(2.4*s,7*s),P(-2.4*s,7*s),k);seg([[-3.4,1.2],[3.4,6]],1.1,'#a98a5c',1);seg([[-3.4,6],[3.4,1.2]],1.1,'#a98a5c',1);seg([[-.9,3.6],[.9,3.6]],1.8,'#c4202c',1.2)}}
function board(x,y,a){const f=at(x,y,H(x,y),a);for(const s of[-1,1])box(lm,f,s*5,0,0,.9,10,.9,'#5b452d');box(lm,f,0,3,0,11,6.6,.6,'#6b4d31');gable(lm,f,0,10,0,11,2.6,1.8,'#5a4a4a');for(let i=0;i<4;i++){box(lm,f,-3.8+i*2.6,4+(i%2)*.7,.5,2,3.6,.3,'#f3e9cf');box(lm,f,-3.8+i*2.6,5.4+(i%2)*.7,.7,1,1.2,.2,'#4a3a30')}}
function bear(x,y,a){const f=at(x,y,H(x,y),a);box(lm,f,0,0,0,1,22,1,'#3a2f28');box(lm,f,0,21,0,8,.8,.8,'#3a2f28');const k=jit('#26242b',.03),o=lin('#ff8a2a');for(const s of[-1,1]){const z=s*.5;lm.quad(f(-3.6,21,z),f(3.6,21,z),f(3.6,10,z),f(0,7.5,z),k);lm.quad(f(-3.6,21,z),f(0,7.5,z),f(-3.6,10,z),f(-3.6,21,z),k);lm.quad(f(-2,13,z*1.4),f(2,13,z*1.4),f(1.5,17,z*1.4),f(-1.5,17,z*1.4),o);for(const q of[-1,1])lm.quad(f(q*1.7-.6,16.6,z*1.4),f(q*1.7+.6,16.6,z*1.4),f(q*1.7+.6,18,z*1.4),f(q*1.7-.6,18,z*1.4),o)}}
/* двор вместо дома: колодец, бельё, сарай, грядки */
function court(q,t){const c=mid(q[0],q[2]),a=Math.atan2(q[1][1]-q[0][1],q[1][0]-q[0][0]),f=at(c[0],c[1],H(...c),a);
  if(t==='well'){cyl(lm,f,0,0,0,3,3,2.4,8,'#9d968a');for(const s of[-1,1])box(lm,f,s*2.8,0,0,.7,7,.7,'#5b452d');gable(lm,f,0,6.6,0,7,5,2.6,'#6e4f36');trees.push([c[0]+9,c[1]+5,.55]);folk.push([c[0]-5,c[1]+3])}
  if(t==='line'){for(const s of[-9,9])box(lm,f,s,0,0,.8,9,.8,'#5b4a38');box(lm,f,0,8.4,0,18,.25,.25,'#d8cfbd');for(let i=0;i<5;i++)box(lm,f,-7+i*3.5,4,0,2.7,4.4,.3,pick(['#f3efe6','#cfd9de','#d9a58c','#e7d9b0','#8fa3ad']));box(lm,f,6,0,6,7,5,5,'#8d6d4c')}
  if(t==='plot'){for(let i=0;i<4;i++)box(lm,f,-10+i*6.4,0,0,4.6,1.1,15,pick(['#6f8a3c','#87953f','#5d7a38','#9a7d45']));box(lm,f,13,0,3,7,7,8,'#7a5b3f');gable(lm,f,13,7,3,7,8,3,'#5d4532')}
  if(t==='shop'){box(lm,f,-6,0,0,18,9,15,'#cdb48a',1,true);gable(lm,f,-6,9,0,18,15,6,'#7b4a34','#cdb48a');box(lm,f,10,8,0,13,.8,14,'#8c6a4a');for(const s of[-1,1])box(lm,f,15.5,0,s*6,1,8,1,'#5b452d');box(lm,f,10,0,2,6,3,4,'#6b4d31');box(glow,f,10,3,2,2,1.4,2,'#ff7a30');chim.push([c[0],c[1],22])}}
const chim=[];
/* ---------- кварталы ---------- */
const CLEAR=[[2600,2000,172],[3720,2540,238],[3300,2060,92],[3245,1985,85],[2450,1700,40],[2850,1700,72],[2750,2260,84],[2300,3110,78],[1985,2640,92],[2760,985,66],[1500,2050,54],[1300,3420,44],[2000,3520,46],[1650,640,96],[1860,540,66],[1400,640,62],[1960,760,36],[3150,750,92],[3650,2040,60],[4040,2060,110],[3840,2240,60],[3098,2548,62],[3240,2550,50],[2545,2566,72],[2775,1874,27],[3310,915,62],[3700,1825,62],[3885,1868,76],[3545,3500,78],[1828,2235,44],[1674,2146,60],[1178,2395,64],[1470,500,50],...Array.from({length:19},(_,i)=>[1992,1160+i*31,27])];
const quads=k=>GEO.blocks(k).split('Z').map(s=>(s.match(/-?[\d.]+/g)||[]).map(Number)).filter(n=>n.length===8).map(n=>[[n[0],n[1]],[n[2],n[3]],[n[4],n[5]],[n[6],n[7]]]);
const mid=(a,b,t=.5)=>[lerp(a[0],b[0],t),lerp(a[1],b[1],t)];
function house(q,h,rh,wc,rc,kind,wn){
  const L=Math.hypot(q[1][0]-q[0][0],q[1][1]-q[0][1]),M=Math.hypot(q[2][0]-q[1][0],q[2][1]-q[1][1]);if(M>L)q=[q[1],q[2],q[3],q[0]];
  const hh=q.map(p=>H(p[0],p[1])),lo=Math.min(...hh)-1,tp=Math.max(...hh)+h,k=jit(wc,.08),k2=jit(wc,.08),r=jit(rc,.16),r2=r.clone().multiplyScalar(.9);
  const v=(p,y)=>[p[0],y,p[1]];
  for(let i=0;i<4;i++){const j=(i+1)%4;hs.quad(v(q[i],lo),v(q[j],lo),v(q[j],tp),v(q[i],tp),i%2?k:k2)}
  const c=mid(q[0],q[2]),o=q.map(p=>[c[0]+(p[0]-c[0])*1.07,c[1]+(p[1]-c[1])*1.09]);
  if(kind==='flat'){ /* плоская крыша с парапетом */
    const n=q.map(p=>[c[0]+(p[0]-c[0])*.86,c[1]+(p[1]-c[1])*.82]);for(let i=0;i<4;i++){const j=(i+1)%4;hs.quad(v(q[i],tp),v(q[j],tp),v(n[j],tp),v(n[i],tp),k);hs.quad(v(n[i],tp),v(n[j],tp),v(n[j],tp-2),v(n[i],tp-2),k2)}
    hs.quad(v(n[0],tp-2),v(n[1],tp-2),v(n[2],tp-2),v(n[3],tp-2),r);
    if(R()<.3){const z=mid(mid(n[0],n[1],.25),mid(n[3],n[2],.25)),a=Math.atan2(q[1][1]-q[0][1],q[1][0]-q[0][0]);box(hs,at(z[0],z[1],tp-2,a),0,0,0,8,7,7,wc)}
  }else{const y=tp-.6;let m0=mid(o[0],o[3]),m1=mid(o[1],o[2]);if(kind==='hip'){const a=mid(m0,m1,.24),b=mid(m0,m1,.76);m0=a;m1=b}
    hs.quad(v(o[0],y),v(o[1],y),v(m1,tp+rh),v(m0,tp+rh),r);hs.quad(v(o[3],y),v(o[2],y),v(m1,tp+rh),v(m0,tp+rh),r2);hs.tri(v(o[0],y),v(o[3],y),v(m0,tp+rh),kind==='hip'?r2:k);hs.tri(v(o[1],y),v(o[2],y),v(m1,tp+rh),kind==='hip'?r:k2);
    if(R()<.35){const z=mid(mid(q[0],q[1],.3),mid(q[3],q[2],.3),.3);box(hs,at(z[0],z[1],tp),0,0,0,3,rh+3,3,'#6f6257')}}
  for(const[a,b]of[[q[0],q[1]],[q[2],q[3]]]){const ux=(b[0]-a[0]),uy=(b[1]-a[1]),l=Math.hypot(ux,uy)||1,nx=a[0]+ux/2-c[0],ny=a[1]+uy/2-c[1],nl=Math.hypot(nx,ny)||1,ox=nx/nl*.4,oy=ny/nl*.4,n=low?1:wn;
    for(let i=0;i<n;i++){const t=(i+.5)/n+(R()-.5)*.1,w=1.5/l,y=tp-h*(R()<.5?.42:.85)-0,A=mid(a,b,t-w),E=mid(a,b,t+w),d=p=>[p[0]+ox,p[1]+oy];(R()<.42?win:winD).quad(v(d(A),y),v(d(E),y),v(d(E),y+4),v(d(A),y+4),WK)}}}
const splits=(q,n)=>{const L=Math.hypot(q[1][0]-q[0][0],q[1][1]-q[0][1]),M=Math.hypot(q[2][0]-q[1][0],q[2][1]-q[1][1]);if(M>L)q=[q[1],q[2],q[3],q[0]];const o=[];for(let i=0;i<n;i++)o.push([mid(q[0],q[1],i/n),mid(q[0],q[1],(i+1)/n),mid(q[3],q[2],(i+1)/n),mid(q[3],q[2],i/n)]);return o};

/* ---------- детали домов ---------- */
/* стена дома: s — длинная сторона 0/1, t — доля длины, y — высота от земли, o — вынос наружу */
function walled(q,h){const L=Math.hypot(q[1][0]-q[0][0],q[1][1]-q[0][1]),M=Math.hypot(q[2][0]-q[1][0],q[2][1]-q[1][1]);if(M>L)q=[q[1],q[2],q[3],q[0]];
  const hh=q.map(p=>H(p[0],p[1])),y0=Math.max(...hh),lo=Math.min(...hh)-1,c=mid(q[0],q[2]),sd=[[q[0],q[1]],[q[3],q[2]]].map(([a,b])=>{const l=Math.hypot(b[0]-a[0],b[1]-a[1])||1;let n=[-(b[1]-a[1])/l,(b[0]-a[0])/l];const m=mid(a,b);if(n[0]*(m[0]-c[0])+n[1]*(m[1]-c[1])<0)n=[-n[0],-n[1]];return{a,b,l,n}});
  const P=(s,t,y,o=.3)=>{const e=sd[s],p=mid(e.a,e.b,t);return[p[0]+e.n[0]*o,y0+y,p[1]+e.n[1]*o]};
  const bar=(s,t0,y0_,t1,y1,w,c,o=.35)=>{const l=sd[s].l,dx=(t1-t0)*l,dy=y1-y0_,d=Math.hypot(dx,dy)||1,nx=-dy/d*w/2/l,ny=dx/d*w/2,k=lin(c);hs.quad(P(s,t0+nx,y0_+ny,o),P(s,t1+nx,y1+ny,o),P(s,t1-nx,y1-ny,o),P(s,t0-nx,y0_-ny,o),k)};
  const rect=(s,t,y,w,g,c,o=.4)=>{const u=w/2/sd[s].l,k=lin(c);hs.quad(P(s,t-u,y,o),P(s,t+u,y,o),P(s,t+u,y+g,o),P(s,t-u,y+g,o),k)};
  const shade=(s,t,y,w,d,c)=>{const u=w/2/sd[s].l,n=4;for(let i=0;i<n;i++){const a=t-u+2*u*i/n,b=t-u+2*u*(i+1)/n,k=lin(i%2?'#efe6d2':c);hs.quad(P(s,a,y,.2),P(s,b,y,.2),P(s,b,y-2,d),P(s,a,y-2,d),k)}};
  const near=road(...mid(sd[0].a,sd[0].b))<road(...mid(sd[1].a,sd[1].b))?0:1,a=Math.atan2(q[1][1]-q[0][1],q[1][0]-q[0][0]);
  return{q,c,y0,lo,sd,P,bar,rect,shade,near,a,L:sd[0].l,D:Math.hypot(...[0,1].map(i=>(q[3][i]+q[2][i]-q[0][i]-q[1][i])/2)),road:road(...c)}}
const DOORS=['#6b3f2a','#4a5a40','#3f5f70','#7a2f2a','#4a3a30'];
function granDeco(q,h,rh,wc,rc){const w=walled(q,h),street=w.road<34;
  if(!low||street)w.rect(w.near,.3+R()*.4,-.5,3,5.6,pick(DOORS));
  if(street&&R()<.4)w.shade(w.near,.5,7.4,Math.min(9,w.L*.6),3.6,pick(['#b4492d','#4f7a82','#8a9a50','#c79032','#7a4f86']));
  if(street&&R()<.3){const f=at(...(p=>[p[0],p[2],p[1]])(w.P(w.near,.85,8,2)),w.a);box(lm,f,0,0,0,.4,2.8,2.6,pick(['#d2a12f','#4f7a82','#a8322e','#efe6d2']));box(lm,f,0,3,-.6,.4,.4,4,'#3a2a1c')}
  const z=R();
  if(z<.36){const c=pick(['#5b3d29','#4a3324','#6e4a30']);for(const s of low?[w.near]:[0,1]){w.bar(s,0,h*.5,1,h*.5,.9,c);w.bar(s,0,h-.7,1,h-.7,.9,c);w.bar(s,.02,0,.02,h,.9,c);w.bar(s,.98,0,.98,h,.9,c);if(!low){w.bar(s,.5,h*.5,.5,h,.8,c);w.bar(s,.04,h*.5,.26,h,.8,c);w.bar(s,.96,h*.5,.74,h,.8,c)}}} /* фахверк */
  else if(z<.5&&!low)for(const s of[0,1])w.bar(s,0,h*.45,1,h*.45,1.1,'#f3e9d2'); /* светлый пояс */
  if(R()<(low?.08:.24)){const f=at(w.c[0],w.c[1],w.y0+h,w.a),s=R()<.5?1:-1,e=w.D*.26,u=(R()-.5)*w.L*.4;box(hs,f,u,0,s*e,3.6,rh*.5+3,4.4,wc);gable(hs,at(...(p=>[p[0],p[2],p[1]])(f(u,rh*.5+3,s*e)),w.a+Math.PI/2),0,0,0,2.2,2.2,2.6,rc,wc);const k=f(u-1,rh*.5,s*(e+2.35)),k1=f(u+1,rh*.5,s*(e+2.35)),k2=f(u+1,rh*.5+2.4,s*(e+2.35)),k3=f(u-1,rh*.5+2.4,s*(e+2.35));(R()<.5?win:winD).quad(k,k1,k2,k3,WK)} /* слуховое окно */
}
function hosDeco(q,h){const w=walled(q,h),f=at(w.c[0],w.c[1],w.y0+h-2,w.a),street=w.road<34,X=w.L*.24,Z=w.D*.2;
  if(!low||street)w.rect(w.near,.25+R()*.5,-.5,3,5.6,pick(['#2f6f8c','#4f8a72','#a8553a','#7a5b3f','#c08a34']));
  if(street&&R()<.35)w.shade(w.near,.5,7.6,Math.min(10,w.L*.6),4,pick(['#a8322e','#2f6f8c','#c08a34','#4f7a52']));
  const z=R();
  if(z<.1){const c=pick(['#c8602c','#d9a12c','#2f6f8c','#a8322e','#e7d9b0','#6f8f6a']);for(const a of[-1,1])for(const b of[-1,1])box(hs,f,a*4,0,b*3,.6,7,.6,'#5b4a38');box(hs,f,0,7,0,9.6,.4,7.6,c)} /* навес на крыше */
  else if(z<.17){for(let i=0;i<4;i++)cyl(hs,f,-X+i*2.8,0,Z,1.1,.8,2.6,6,pick(['#a8553a','#b98a5a','#8a4a34']))} /* кувшины */
  else if(z<.23){for(let i=0;i<3;i++)box(hs,f,-X+i*4.4,0,-Z*.6,3.6,1.6,5,pick(['#5d7a38','#6f8a3c','#87953f']))} /* грядки на крыше */
  else if(z<.27){cyl(hs,f,X*.5,0,0,4.6,4.6,2.2,10,'#e6dccb');dome(hs,f,X*.5,2.2,0,4.6,pick(['#6f9a94','#d8cdb8','#b9785a']),low?6:10)}
  else if(z<.32){box(hs,f,-X,0,0,4.4,5,4,'#8d6d4c');box(hs,f,-X,5,0,5,.6,4.6,'#5d4532')} /* голубятня */
  if(!low&&R()<.4){const s=R()<.5?0:1;for(let i=0;i<5;i++)w.rect(s,.14+i*.18,h-3.6,.9,.9,'#5b4230',1.1)} /* торцы балок */
  if(!low&&R()<.22)w.bar(R()<.5?0:1,0,h*.3,1,h*.3,h*.6,pick(['#c79a72','#8fa9a8','#c98f6a','#b8a06a']),.25); /* крашеный низ стены */
}
function drowDeco(q,h,rh,wc){const w=walled(q,h),f=at(w.c[0],w.c[1],w.y0,w.a),lamp=pick(['#b48cff','#6fd0c8','#d46fc0']);
  if(!low)w.rect(w.near,.3+R()*.4,-.5,3,6,'#231d33');
  if(R()<.16){const s=R()<.5?-1:1,c=pick(['#6c6480','#7d7590','#5f5872']);cyl(hs,f,s*w.L*.42,-3,w.D*.36,3.8,3.2,h+rh*.7+3,low?6:8,c,false);cone(hs,f,s*w.L*.42,h+rh*.7,w.D*.36,4.8,11+R()*7,low?6:8,pick(['#3b3353','#2f2a45','#5a3a66','#2f4556']))} /* угловая башенка */
  if(R()<.35)for(const s of[-1,1])cone(hs,f,s*w.L*.44,h+rh-1,0,1,5.5,4,'#2a2440'); /* шпили на коньке */
  if(R()<.22){const p=w.P(w.near,.5,6.5,1.4),g=at(p[0],p[2],p[1]);box(glow,g,0,0,0,1.6,2.2,1.6,lamp)} /* цветной фонарь у двери */
  if(!low&&R()<.25){const c='#4b4460',s=w.near,p=w.P(s,.5,h*.55,1.8),g=at(p[0],p[2],p[1],w.a);box(hs,g,0,0,0,8,.8,3.4,c);box(hs,g,0,.8,(s?1:-1)*1.4,8,2,.4,c)} /* балкон */
}
/* ---------- усадьбы Ост-Пура ---------- */
let ostPlots=null;
function plotsOst(){if(ostPlots)return ostPlots;const o=[];let last=-1;
  const bad=t=>GEO.ISLANDS.some(p=>p.some(e=>Math.hypot(t[0]-e[0],t[1]-e[1])<80))||CLEAR.some(e=>Math.hypot(t[0]-e[0],t[1]-e[1])<e[2])||qd(...t)<=(t[1]>1050&&t[1]<1750?136:96)||PORT.some(e=>Math.hypot(t[0]-e[0],t[1]-e[1])<e[2]+26)||GEO.SHEDS.some(e=>Math.hypot(t[0]-e[0],t[1]-e[1])<72);
  for(const q0 of quads('ost')){const t=mid(q0[0],q0[2]);if(bad(t)||!q0.every(p=>S(p[0],p[1])>5))continue;
    let q=q0;const L=Math.hypot(q[1][0]-q[0][0],q[1][1]-q[0][1]),M=Math.hypot(q[2][0]-q[1][0],q[2][1]-q[1][1]);if(M>L)q=[q[1],q[2],q[3],q[0]];
    const big=q.map(p=>[t[0]+(p[0]-t[0])*1.2,t[1]+(p[1]-t[1])*1.2]),ed=q=>q.concat(q.map((p,i)=>mid(p,q[(i+1)%4]))),fit=ed(big).every(p=>S(p[0],p[1])>7&&road(p[0],p[1])>5);const g=fit?big:q;
    let a=Math.atan2(q[1][1]+q[2][1]-q[0][1]-q[3][1],q[1][0]+q[2][0]-q[0][0]-q[3][0]);const s=Math.sin(a),c=Math.cos(a);if(road(t[0]+s*30,t[1]-c*30)<road(t[0]-s*30,t[1]+c*30))a+=Math.PI;
    /* вписанный прямоугольник участка */
    const ca=Math.cos(a),sa=Math.sin(a),uv=g.map(p=>[(p[0]-t[0])*ca+(p[1]-t[1])*sa,-(p[0]-t[0])*sa+(p[1]-t[1])*ca]),xs=uv.map(p=>Math.abs(p[0])).sort((a,b)=>a-b),ys=uv.map(p=>Math.abs(p[1])).sort((a,b)=>a-b);
    let k;do k=Math.floor(R()*9);while(k===last);last=k;o.push({c:t,a,X:clamp((xs[0]+xs[1])/2,19,42),Z:clamp((ys[0]+ys[1])/2,15,32),k,g})}
  /* свободные места: сначала участки вдоль улиц, потом в глубине */
  const rc=(c,a,X,Z,m)=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j])=>{const u=i*(X+m),w=j*(Z+m);return[c[0]+u*Math.cos(a)-w*Math.sin(a),c[1]+u*Math.sin(a)+w*Math.cos(a)]});
  const apart=(p,q)=>{for(const r of[p,q])for(let i=0;i<2;i++){const nx=r[i+1][1]-r[i][1],ny=r[i][0]-r[i+1][0],s=l=>l.map(v=>v[0]*nx+v[1]*ny),A=s(p),B=s(q);if(Math.max(...A)<=Math.min(...B)||Math.max(...B)<=Math.min(...A))return true}return false};
  const rects=o.map(p=>rc(p.c,p.a,p.X,p.Z,1)),put=(c,a,X,Z)=>{if(bad(c)||H(...c)>26||!GEO.DIST.ost.ps.some(p=>inP(c[0],c[1],p))||GEO.GARDENS.some(g=>((c[0]-g[0])/(g[2]+X*.7))**2+((c[1]-g[1])/(g[3]+Z*.7))**2<1))return false;
    const r=rc(c,a,X,Z,1);if(![...r,...r.map((p,i)=>mid(p,r[(i+1)%4]))].every(p=>S(p[0],p[1])>9&&road(p[0],p[1])>3&&CLEAR.every(e=>Math.hypot(p[0]-e[0],p[1]-e[1])>e[2]*.8)&&!GEO.WALLS.some(w=>w.some((b,i)=>i&&dSeg(p[0],p[1],w[i-1],b)<22))))return false;
    const s=rc(c,a,X,Z,5);if(rects.some(q=>!apart(s,q)))return false;rects.push(r);let k;do k=Math.floor(R()*9);while(k===last);last=k;o.push({c,a,X,Z,k,g:r});return true};
  for(const r of GEO.ROADS){const l=curve(r.p);for(let i=1;i<l.length;i++){const n=Math.ceil(Math.hypot(l[i][0]-l[i-1][0],l[i][1]-l[i-1][1])/8);for(let j=0;j<n;j++){const p=mid(l[i-1],l[i],j/n);if(p[0]<2600)continue;const t=Math.atan2(l[i][1]-l[i-1][1],l[i][0]-l[i-1][0]);for(const s of[1,-1]){const X=22+R()*13,Z=19+R()*9,d=r.w/2+Z+7;put([p[0]-Math.sin(t)*d*s,p[1]+Math.cos(t)*d*s],t+(s>0?Math.PI:0),X,Z)}}}}
  for(let i=0;i<2600;i++){const c=[2650+R()*1650,320+R()*2700],n=o.reduce((b,p)=>{const d=Math.hypot(p.c[0]-c[0],p.c[1]-c[1]);return d<b[0]?[d,p.a]:b},[1e9,0]);put(c,n[1]+(R()-.5)*.2,20+R()*13,17+R()*9)}
  return ostPlots=o}
/* газоны, дорожки и клумбы на земле */
function paintOst(g){for(const p of plotsOst()){g.save();g.translate(p.c[0],p.c[1]);g.rotate(p.a);const{X,Z,k}=p,r=(x,y,w,h,c)=>{g.fillStyle=c;g.fillRect(x-w/2,y-h/2,w,h)};
    if(k===7){r(0,0,X*2,Z*2,'#a99c84');g.restore();continue}
    r(0,0,X*2+2,Z*2+2,'#8f8a62');r(0,0,X*2,Z*2,pick(['#7f9148','#8a9a50','#768a46','#90994f']));r(0,Z*.55,5,Z*.95,'#d6c8a4');r(0,Z*.32,X*1.3,4,'#d6c8a4');if(k===0||k===5)r(0,Z*.2,X*.9,Z*.8,'#cbbb98');g.restore()}}
function villa(p){const{X,Z,k}=p,[x,y]=p.c,gy=Math.min(H(x,y),...[-1,1].flatMap(i=>[-1,1].map(j=>{const c=Math.cos(p.a),s=Math.sin(p.a);return H(x+i*X*.5*c-j*Z*.4*s,y+i*X*.5*s+j*Z*.4*c)}))),top=Math.max(H(x,y),gy),f=at(x,y,gy-.4,p.a),
  wc=pick(['#efeae0','#f4f0e8','#e9dcc4','#ead2c8','#d5dfe3','#dbe2d0','#e6dfef','#e3c9a6']),rc=pick(['#4f6684','#3f5673','#5e7590','#54607c','#3f6f78','#5a8a80','#6a5f88','#35506b','#7d6a78']),tr='#f7f3ea',N=low?6:10;
  const base=(u,w,du,dw)=>box(hs,f,u,-4,w,du+2.4,6,dw+2.4,'#c9c1b2');
  const body=(u,w,du,dw,h,rh,roof,o={})=>{base(u,w,du,dw);box(hs,f,u,1,w,du,h,dw,o.c||wc,1,true);if(!low)box(hs,f,u,h*.52,w,du+.8,.8,dw+.8,tr);box(hs,f,u,h+.2,w,du+1.8,1,dw+1.8,tr);const v=h+1.2,r=o.r||rc;
    if(roof==='hip'){if(dw>du){const c=f(u,v,w);hip(hs,at(c[0],c[2],c[1],p.a+Math.PI/2),0,0,0,dw,du,rh,r)}else hip(hs,f,u,v,w,du,dw,rh,r)}
    else if(roof==='gab'){if(dw>du){const c=f(u,v,w);gable(hs,at(c[0],c[2],c[1],p.a+Math.PI/2),0,0,0,dw,du,rh,r,wc)}else gable(hs,f,u,v,w,du,dw,rh,r,wc)}
    else{for(const s of[-1,1]){box(hs,f,u+s*(du/2-.4),v,w,.8,1.8,dw,tr);box(hs,f,u,v,w+s*(dw/2-.4),du,1.8,.8,tr)}}
    const n=Math.max(1,Math.round(du/(low?11:6.6)));wins(f,u,4,w,du,dw,n,Math.max(1,Math.round((h-3)/8)),low?2.6:2.2,.42);if(!low&&dw>14){const c=f(u,0,w),e=at(c[0],c[2],c[1],p.a+Math.PI/2);wins(e,0,4,0,dw,du,Math.round(dw/7),Math.max(1,Math.round((h-3)/8)),2.2,.42)}};
  const door=(u,w,s=1)=>{box(hs,f,u,1,w+.3,4*s,6.6*s,.8,pick(DOORS));box(hs,f,u,-1,w+2.4,8*s,2.4,4.4,'#cfc7b8')};
  const col=(u0,u1,w,h,n)=>{for(let i=0;i<n;i++)cyl(hs,f,lerp(u0,u1,i/(n-1)),1,w,.95,.8,h,low?4:7,tr,false);box(hs,f,(u0+u1)/2,1+h,w,Math.abs(u1-u0)+3,1.4,3,tr)};
  const chimney=(u,w,v)=>{box(hs,f,u,v,w,2.4,8,2.4,'#a59a8c');if(R()<.12){const c=f(u,0,w);chim.push([c[0],c[2],v+7])}};
  const bush=(u,w,s=1)=>{cone(hs,f,u,0,w,2.1*s,6.5*s,5,pick(['#4f6b35','#587339','#446031']))};
  const tree=(u,w,s=.6)=>{const c=f(u,0,w);trees.push([c[0],c[2],s])};
  const fountain=(u,w)=>{cyl(hs,f,u,0,w,4.6,4.6,1.6,N,'#d8d0c2');cyl(hs,f,u,1.62,w,3.8,3.8,.05,N,'#4f9ab0');cyl(hs,f,u,1.6,w,.9,.6,3.4,6,'#e9e2d5');cyl(hs,f,u,5,w,.5,2,.9,N,'#e9e2d5')};
  const pool=(u,w,a,b)=>{box(hs,f,u,-.2,w,a+2,1.1,b+2,'#d8d0c2');box(hs,f,u,.95,w,a,.12,b,'#4f9ab0')};
  const summer=(u,w)=>{for(let i=0;i<6;i++){const a=i*Math.PI/3;box(hs,f,u+Math.cos(a)*3.6,0,w+Math.sin(a)*3.6,.6,6.4,.6,tr)}cone(hs,f,u,6.4,w,5,4.4,6,rc)};
  const zb=-Z*.32; /* дом в глубине участка, перед ним сад */
  if(k===0){ /* палаццо с двумя крыльями и парадным двором */
    const w=Math.min(48,X*1.5),d=15;body(0,zb-2,w,d,19+R()*4,8,'hip');for(const s of[-1,1])body(s*(w/2-5.500),zb+d/2+7,11,16,13,6,'hip');door(0,zb-2+d/2);col(-7,7,zb+d/2+1.6,10,4);fountain(0,Z*.38);for(const s of[-1,1])chimney(s*w*.28,zb-4,24)}
  else if(k===1){ /* дом с круглой угловой башней */
    const w=26+R()*6,h=17+R()*5;body(3,zb,w,17,h,9,'gab');const u=3-w/2,t=h+13+R()*6;cyl(hs,f,u,-3,zb+6,6.2,5.6,t+3,N,wc,false);cyl(hs,f,u,t,zb+6,6.6,6.6,1.2,N,tr);cone(hs,f,u,t+1.2,zb+6,7.4,13+R()*5,N,rc);for(let i=0;i<4;i++){const a=i*Math.PI/2+.4,q=(r,b,v)=>f(u+Math.cos(a+b)*r,v,zb+6+Math.sin(a+b)*r);(R()<.6?win:winD).quad(q(6,-.18,t-7),q(6,.18,t-7),q(6,.18,t-3),q(6,-.18,t-3),WK)}door(5,zb+8.500);chimney(12,zb-3,h+3);body(3+w/2+6,zb+2,12,11,10,5,'hip');summer(-X*.5,Z*.55)}
  else if(k===2){ /* вилла с куполом и колоннадой */
    const w=30+R()*5,h=14+R()*3;body(0,zb,w,19,h,0,'flat');cyl(hs,f,0,h+1,zb,7.6,7.6,5,N,wc);cyl(hs,f,0,h+6,zb,8.2,8.2,.9,N,tr);dome(hs,f,0,h+6.8,zb,7.6,pick(['#5a8a80','#4f6684','#c79b3a','#7b6fa0']),low?7:12);cone(hs,f,0,h+14.5,zb,.8,5,5,'#d9b04a');door(0,zb+9.500);col(-w/2+2,w/2-2,zb+13,9.5,low?4:7);box(hs,f,0,11.9,zb+11,w,1,5,tr);for(const s of[-1,1])for(let i=0;i<3;i++)bush(s*(5+i*5),Z*.55)}
  else if(k===3){ /* дом углом с террасой и перголой */
    const h=16+R()*4;body(-6,zb-1,28,14,h,8,'hip');body(13,zb+7,12,28,h-5,0,'flat');for(let i=0;i<4;i++)for(const s of[-1,1])box(hs,f,13+s*4,h-2.8,zb-2+i*6,.6,6,.6,'#6b4d31');for(let i=0;i<8;i++)box(hs,f,13,h+3,zb-3+i*3,10,.6,.7,i%3?'#6b4d31':'#5d7a38');door(-6,zb+6);pool(-10,Z*.42,13,7);chimney(-15,zb-3,h+3)}
  else if(k===4){ /* эльфийский дом со стройными шпилями */
    const h=24+R()*6;body(0,zb,17,17,h,13,'hip');for(const s of[-1,1]){body(s*14,zb+1,12,13,h-10,8,'hip');const u=s*8.500,t=h+12+R()*7;cyl(hs,f,u,-3,zb+8.500,2.8,2.3,t+3,low?5:8,tr,false);cone(hs,f,u,t,zb+8.500,3.6,13,low?5:8,rc);cone(hs,f,u,t+12,zb+8.500,.6,5,4,'#d9b04a')}door(0,zb+8.500,1.2);for(const s of[-1,1]){bush(s*6,Z*.4,1.3);bush(s*6,Z*.72,1.3)}}
  else if(k===5){ /* дом кольцом вокруг внутреннего сада */
    const w=Math.min(44,X*1.35),d=Math.min(36,Z*1.5),h=12+R()*3,z0=-Z*.1;body(0,z0-d/2+4.500,w,9,h+4,6,'gab');for(const s of[-1,1])body(s*(w/2-4.500),z0+3,9,d-8,h,5,'gab');base(0,z0+d/2-1,w-18,2);col(-w/2+10,w/2-10,z0+d/2-1,8,low?4:7);pool(0,z0+2,w-28,8);tree(-5,z0-4,.4);tree(6,z0+9,.4);door(0,z0-d/2+9);chimney(w*.3,z0-d/2+3,h+7)}
  else if(k===6){ /* ступенчатый дом с садами на крышах */
    const c=wc;[[34,24,9],[24,17,18],[14,11,27]].forEach(([w,d,h],i)=>{const z=zb+3-(24-d)/2;body(0,z,w,d,h,0,'flat',{c});if(i<2)for(const s of[-1,1])box(hs,f,s*(w/2-2.500),h+1.2,z+1,3,1.8,d-5,pick(['#5d7a38','#6f8a3c','#87953f']))});cone(hs,f,0,28,zb-3.500,8,7,4,rc);door(0,zb+15);tree(-X*.6,Z*.5);tree(X*.6,Z*.4)}
  else if(k===7){ /* ряд городских домов разного цвета и высоты */
    const n=Math.max(3,Math.round(X*2/14)),w=(X*2-2)/n;for(let i=0;i<n;i++){const u=-X+1+w*(i+.5),h=15+R()*11,d=17+R()*4,c=pick(['#ead2c8','#d5dfe3','#e9dcc4','#dbe2d0','#efeae0','#e0bfa0','#cdd3e4','#e6cf9a']),r=pick(['#4f6684','#5a8a80','#6a5f88','#7d6a78','#3f5673','#8a5a4a']);body(u,-2,w-.4,d,h,7+R()*4,'gab',{c,r});door(u+(R()-.5)*3,-2+d/2);if(R()<.4){box(hs,f,u,h*.55,d/2,w*.6,.8,3,tr);box(hs,f,u,h*.55+.8,d/2+1.3,w*.6,2,.4,'#4a4a55')}if(R()<.5)chimney(u+3,-5,h+4)}for(let i=0;i<3;i++)tree(-X*.6+i*X*.6,Z*.85,.45)}
  else{ /* купеческий дом: склад внизу, высокая крыша, мансардные окна */
    const w=30+R()*8,h=15+R()*4;body(0,zb+2,w,19,h,15,'gab');for(const s of[-1,1])for(let i=0;i<(low?1:3);i++){const u=(i-1)*8.500,v=h+4,z=zb+2+s*6.4;box(hs,f,u,v,z,3.6,4.4,4,wc);const c=f(u,v+4.4,z);gable(hs,at(c[0],c[2],c[1],p.a+Math.PI/2),0,0,0,4,3.4,2.4,rc,wc);(R()<.6?win:winD).quad(f(u-1,v+1,z+s*2.2),f(u+1,v+1,z+s*2.2),f(u+1,v+3.6,z+s*2.2),f(u-1,v+3.6,z+s*2.2),WK)}door(0,zb+11.500,1.3);chimney(-w*.38,zb,h+8);chimney(w*.38,zb+3,h+8);body(X*.72,Z*.35,10,14,8,5,'gab')}
  if(k===7)return;
  /* ограда: живая изгородь, каменная стенка или решётка */
  const z=R(),hed=z<.4,c=hed?pick(['#55703a','#4a6535','#637a3c']):z<.72?'#d3cbbd':'#2f3238',th=hed?2.4:z<.72?1.4:.5,fh=hed?4:z<.72?4.4:5;
  const seg=(u0,w0,u1,w1)=>{const L=Math.hypot(u1-u0,w1-w0),n=Math.max(1,Math.round(L/16)),r=Math.abs(u1-u0)>Math.abs(w1-w0);for(let i=0;i<n;i++){const u=lerp(u0,u1,(i+.5)/n),w=lerp(w0,w1,(i+.5)/n),c0=f(u,0,w),v=H(c0[0],c0[2])-c0[1]-1;if(road(c0[0],c0[2])<1)continue;box(hs,f,u,v,w,r?L/n+.3:th,fh+1,r?th:L/n+.3,c)}};
  seg(-X,-Z,X,-Z);seg(-X,-Z,-X,Z);seg(X,-Z,X,Z);seg(-X,Z,-5,Z);seg(5,Z,X,Z);for(const s of[-1,1]){const c=f(s*4.6,0,Z),v=H(c[0],c[2])-c[1]-1;box(hs,f,s*4.6,v,Z,2.4,8,2.4,'#d3cbbd');if(!low)cyl(hs,f,s*4.6,v+8,Z,1.3,.4,1.8,6,'#c9b36a')}
  for(let i=0;i<(low?2:4);i++)tree((i%2?1:-1)*X*(.62+R()*.25),Z*(i<2?.62:-.75)+(R()-.5)*5,.45+R()*.3);if(!low)for(const s of[-1,1])for(let i=0;i<3;i++)bush(s*4.4,Z*(.5+i*.17),.6);
  if(R()<.35){const c=f(6,0,Z+4);folk.push([c[0],c[2]],[c[0]+3,c[2]+1])}
}

const trees=[],roofs=[];
function city(){
  const ok=q=>{const c=mid(q[0],q[2]);return!CLEAR.some(e=>Math.hypot(c[0]-e[0],c[1]-e[1])<e[2])&&q.every(p=>S(p[0],p[1])>5)};
  const outer=(x,y)=>x<1160||y>3640||(x>2700&&y>3560);
  for(const q of quads('hos'))if(ok(q)){const cc=mid(q[0],q[2]);if(outer(...cc)&&R()<.2){court(q,'plot');continue}if(R()<.06){court(q,pick(['well','line','line','plot']));continue}
    if(R()<.12){const h=9+R()*6;house(q,h,6,pick(['#cbb190','#b99d7c','#d8c4a2']),pick(['#7d5a42','#8f6a4c','#6d5040']),'gable',2);if(R()<.4)chim.push([cc[0],cc[1],h+9]);continue}
    const h=10+R()*R()*17;house(q,h,0,pick(['#e6dccb','#ded2be','#ece4d6','#d6c6ae','#cfb89c','#e0c3a0','#d9b48f','#e9d6c6','#cdbfae']),pick(['#b98f6c','#a97f60','#c39c78','#9b7a62']),'flat',3);hosDeco(q,h);marks(q,h,.3);if(R()<.02)chim.push([cc[0],cc[1],h+3]);
    if(R()<.1){const a=Math.atan2(q[1][1]-q[0][1],q[1][0]-q[0][0]),f=at(cc[0],cc[1],H(...cc)+h,a);box(hs,f,(R()-.5)*8,-1,0,9+R()*5,6+R()*4,8,pick(['#d6c6ae','#c9b497','#b58a68']))}
    if(R()<.13)roofs.push([mid(q[0],q[2]),h])}
  for(const q of quads('gran'))if(ok(q)){const z=R();if(z<.045){court(q,'well');continue}if(z<.1){court(q,'shop');continue}for(const s of splits(q,R()<.55?2:3)){const h=z>.93?25+R()*7:14+R()*11,c=mid(s[0],s[2]);marks(s,h,.2);if(R()<.035)chim.push([c[0],c[1],h+13]);const rh=7+R()*7,wc=pick(['#e8d3a4','#dcc08c','#efe0bd','#cfa978','#d9b27c','#e3b794','#d8c9b4','#c9cfb0','#e6c0a0','#f0e6d0','#c7a88a']);const rc=pick(['#b4492d','#a43d2a','#c25a35','#94402f','#8a4a34','#7c5a48','#a8663c','#6f4a40','#c9703f','#9c5238']);granDeco(s,h,rh,wc,rc);house(s,h,rh,wc,rc,R()<.14?'hip':'gable',3)}}
  for(const q of quads('drow'))if(ok(q)){const c=mid(q[0],q[2]);if(R()<.05){court(q,'line');continue}const h=13+R()*10,wc=pick(['#7d7590','#6c6480','#8c849b','#5f5872','#6f7f92','#86708c']),rh=8+R()*8;marks(q,h,.3);if(R()<.05)chim.push([c[0],c[1],h+9]);drowDeco(q,h,rh,wc);house(q,h,rh,wc,pick(['#3b3353','#453a63','#2f2a45','#54466f','#2f4556','#5a3a5c','#4a4152']),R()<.2?'hip':'gable',2)}
  for(const q of quads('kozh'))if(ok(q))house(q,8+R()*4,6,pick(['#8d6d4c','#7a5b3f','#9b7a55']),pick(['#5d4532','#6e4f36','#7b6245']),'gable',1);
  for(const p of plotsOst())villa(p);
  /* верёвки с бельём на крышах Хос-Крайса */
  for(const[c,h]of roofs){const a=R()*3,f=at(c[0],c[1],H(c[0],c[1])+h,a);for(const s of[-9,9])box(lm,f,s,-2,0,.7,9,.7,'#5b4a38');for(let i=0;i<4;i++)if(R()<.7)box(lm,f,-6+i*4,2.5,0,2.8,4,.3,pick(['#f3efe6','#cfd9de','#d9a58c','#e7d9b0']))}
}

/* ---------- стены, ворота, мосты ---------- */
const gates=GEO.GATES.map(g=>({x:g[0],y:g[1]}));gates.push({x:2352,y:389});
function strip(l,wd,h,c,o={}){ /* стена по ломаной с зубцами */
  let acc=0;const tw=[];let nt=0;
  for(let i=1;i<l.length;i++){const a=l[i-1],b=l[i],L=Math.hypot(b[0]-a[0],b[1]-a[1]);if(L<.1)continue;const n=Math.max(1,Math.round(L/12)),an=Math.atan2(b[1]-a[1],b[0]-a[0]);
    for(let k=0;k<n;k++){const m=mid(a,b,(k+.5)/n);acc+=L/n;if(S(m[0],m[1])<2||canals.some((c,q)=>fCan[q][0](m[0],m[1],50)<c.w/2+2)||gates.some(g=>Math.hypot(g.x-m[0],g.y-m[1])<(o.gap||22)))continue;
      const y=Math.min(H(m[0]-6,m[1]),H(m[0]+6,m[1]),H(m[0],m[1]-6),H(m[0],m[1]+6))-2,f=at(m[0],m[1],y,an);
      box(lm,f,0,0,0,L/n+1.2,h+2,wd,c);if(o.teeth)for(const s of[-1,1])box(lm,f,0,h+2,s*(wd/2-1),L/n*.5,3.4,2,c);
      if(o.tw&&acc>nt){tw.push([m,y]);nt=acc+118}}}
  for(const[m,y]of tw)if(!gates.some(g=>Math.hypot(g.x-m[0],g.y-m[1])<48))tower(lm,at(m[0],m[1],y),0,0,11.5,h+15,c,R()<.6?'#5a4a4a':null,17,8)}
function gate(x,y,a,h,c,o={}){const f=at(x,y,H(x,y)-1,a);for(const s of[-1,1])tower(lm,f,s*19,0,10,h+16,c,o.roof||'#5a4a4a',16,8);box(lm,f,0,h*.62,0,30,h*.5,14,c);box(lm,f,0,0,0,24,h*.63,3,'#3a2c20');for(let i=-1;i<2;i++)box(lm,f,i*9,h*1.12,0,4,4,14,c);guard(x+Math.sin(-a)*18,y+Math.cos(a)*18);return f}
function walls(){
  const S1='#b7ab98';GEO.WALLS.forEach((w,i)=>strip(curve(w),i===2?9:11,i===2?17:22,i===2?'#a99a82':S1,{teeth:1,tw:1}));
  strip(drow,7,12,'#7f7785',{gap:16});
  const sm=GEO.WALLS.map(w=>curve(w));
  for(const g of GEO.GATES){let a=g[0]===1080?Math.PI/2:0,b=1e9;if(g[0]!==1080)for(const l of sm)for(let i=1;i<l.length;i++){const d=dSeg(g[0],g[1],l[i-1],l[i]);if(d<b){b=d;a=Math.atan2(l[i][1]-l[i-1][1],l[i][0]-l[i-1][0])}}gate(g[0],g[1],a,24,S1)}
  gates.push({x:1880,y:828},{x:1191,y:1195});gate(1880,822,0,15,'#8b8391',{roof:'#453a63'});gate(2352,389,-.03,15,S1);gate(1184,1189,.95,15,'#8b8391',{roof:'#453a63'});
}
const guards=[],folk=[],queue=[];
const guard=(x,y)=>guards.push([x,y]);
function bridge(a,b,w,c='#b9ad97',o={}){
  const L=Math.hypot(b[0]-a[0],b[1]-a[1]),an=Math.atan2(b[1]-a[1],b[0]-a[0]),ha=Math.max(H(a[0],a[1]),5),hb=Math.max(H(b[0],b[1]),5),m=mid(a,b),n=Math.max(4,Math.round(L/9)),f=at(a[0],a[1],0,an);
  const top=t=>lerp(ha,hb,t)+1.2+Math.sin(t*Math.PI)*Math.min(9,L*.07);
  decks.push({x:a[0],y:a[1],c:Math.cos(an),s:Math.sin(an),L,w,top});
  for(let i=0;i<n;i++){const u=L*(i+.5)/n,y=top((i+.5)/n);box(lm,f,u,y-4,0,L/n+.6,4,w,c);box(lm,f,u,y-.1,0,L/n+.6,.3,w-4,'#dccfac');for(const s of[-1,1])box(lm,f,u,y,s*(w/2-.8),L/n+.5,3,1.6,c)}
  const k=Math.max(1,Math.round(L/34));for(let i=1;i<=k;i++){const t=i/(k+1);box(lm,f,L*t,-9,0,7,top(t)+6,w+5,c,.86)}
  return{f,L,an,top,m}}
function arch(x,y,a,w,h){const f=at(x,y,H(x,y),a);for(const s of[-1,1]){box(lm,f,s*w/2,0,0,5,h,5,'#4b4440',.8);box(glow,f,s*w/2,h*.25,0,5.4,h*.12,5.4,'#ff8a2a');box(glow,f,s*w/2,h*.6,0,5,h*.1,5,'#ff8a2a')}box(lm,f,0,h,0,w+9,4,6,'#4b4440');const k=new T.Color(1,1,1);veil.quad(f(-w/2,0,0),f(w/2,0,0),f(w/2,h,0),f(-w/2,h,0),k);halo.push([x,y,h*.6,70])}
const halo=[];
function bridges(){
  const X=GEO.BRIDGES;
  X.forEach(([a,b,w],i)=>{const B=bridge(a,b,i===8?w+4:w,i===8?'#e4e0d6':i===7?'#9c8f7b':'#b9ad97');
    if(i===8){for(const t of[.12,.5,.88])for(const s of[-1,1]){const f=B.f,y=B.top(t)+3;box(lm,f,B.L*t,y,s*15,7,6,5,'#efece4');dragon(at(...(q=>[q[0],q[2],y+6])(f(B.L*t,0,s*15)),B.an+(s>0?Math.PI/2:-Math.PI/2)-Math.PI/2),0,0,0,.24)}
      gate(3118,2563,B.an+Math.PI/2,20,'#dcd7cb',{roof:'#46607d'});for(let j=0;j<5;j++)guard(3098-j*3,2540+j*12)}
    if(i===7){ /* мельницы и кладка */
      for(const t of[.25,.55,.82]){const f=B.f,u=B.L*t;box(lm,f,u,2,14,17,18,14,'#d8c7a4',1,true);gable(lm,f,u,20,14,17,14,9,'#7b4a34','#d8c7a4');const q=f(u,0,24);wheel(q[0],q[2],B.an)}
      box(lm,at(2050,832,H(2050,832)-2),0,0,0,30,20,8,'#6d6258')}});
  /* завесы Светокамня и посты */
  arch(3000,1480,.6+Math.PI/2+.0,26,24);arch(3148,1741,-.4+Math.PI/2,26,24);arch(3086,2061,Math.PI/2,28,26);arch(1862,2400,Math.PI/2,20,20);
  for(const[x,y]of[[2984,1462],[2975,1490],[3130,1735],[3134,1762],[3076,2040],[3074,2082],[1850,2385],[1850,2414],[1868,812],[1200,1180]])guard(x,y);
  for(const[x,y,a]of[[1902,806,0],[1212,1172,.9]]){const f=at(x,y,H(x,y),a);box(lm,f,0,0,0,9,4,4,'#6b4d31');box(lm,f,0,4,0,4,.8,3,'#f1ead6')}
  bridge([1888,958],[1944,984],12);
  /* цепь через реку */
  const[a,b]=GEO.CHAIN;for(let i=0;i<=16;i++){const m=mid(a,b,i/16);box(lm,at(m[0],m[1],3+Math.pow(Math.abs(i-8)/8,2)*8,Math.atan2(b[1]-a[1],b[0]-a[0])),0,0,0,5.5,1.8,2.4,'#3c3a3c')}for(const p of[a,b])tower(lm,at(p[0],p[1],H(p[0],p[1])-4),0,0,8,28,'#a99a82','#46607d',10,8);
  /* мостки */
  for(const[x,y]of GEO.FOOT){let best=0,bd=1e9;canals.forEach((c,i)=>{const d=fCan[i][0](x,y,300);if(d<bd){bd=d;best=i}});const l=canals[best].l;let an=0;bd=1e9;for(let i=1;i<l.length;i++){const d=dSeg(x,y,l[i-1],l[i]);if(d<bd){bd=d;an=Math.atan2(l[i][1]-l[i-1][1],l[i][0]-l[i-1][0])}}
    const f=at(x,y,H(x,y),an+Math.PI/2),L=canals[best].w+16;for(let i=0;i<6;i++){const u=-L/2+L*(i+.5)/6;box(lm,f,u,2+Math.sin((i+.5)/6*Math.PI)*2.4,0,L/6+.3,1,6,'#8a6a45')}}
  /* перевозы */
  for(const[x,y,v]of GEO.FERRIES){const f=at(x,y,0,v?Math.PI/2:0);box(lm,f,0,7,0,112,.7,.7,'#4a3a28');for(const s of[-1,1])box(lm,f,s*56,0,0,3,14,3,'#5b452d');halo.push([x,y,8,26])}
}
function wheel(x,y,a){const f=at(x,y,7,a);for(let i=0;i<10;i++){const t=i/10*Math.PI*2,e=(i+1)/10*Math.PI*2,k=jit('#5b452d'),r=11;for(const z of[-2.5,2.5])lm.quad(f(Math.cos(t)*r,Math.sin(t)*r,z),f(Math.cos(e)*r,Math.sin(e)*r,z),f(Math.cos(e)*r*.82,Math.sin(e)*r*.82,z),f(Math.cos(t)*r*.82,Math.sin(t)*r*.82,z),k);lm.quad(f(Math.cos(t)*r,Math.sin(t)*r,-3.5),f(Math.cos(t)*r,Math.sin(t)*r,3.5),f(Math.cos(t)*r*.7,Math.sin(t)*r*.7,3.5),f(Math.cos(t)*r*.7,Math.sin(t)*r*.7,-3.5),k);if(i<5){lm.quad(f(Math.cos(t)*r,Math.sin(t)*r,.6),f(-Math.cos(t)*r,-Math.sin(t)*r,.6),f(-Math.cos(t)*r,-Math.sin(t)*r-1,.6),f(Math.cos(t)*r,Math.sin(t)*r-1,.6),k)}}}

/* ---------- лодки и корабли ---------- */
function hull(b,f,L,W,h,c){const s=[[-.5,.55,1.25],[-.3,.95,1.02],[.05,1,.95],[.32,.72,1.05],[.52,.04,1.35]];const k=jit(c,.06),k2=jit('#c9a271',.05);
  for(let i=0;i<4;i++){const p=s[i],q=s[i+1];for(const z of[-1,1])b.quad(f(p[0]*L,0,z*W*.32*p[1]),f(q[0]*L,0,z*W*.32*q[1]),f(q[0]*L,h*q[2],z*W/2*q[1]),f(p[0]*L,h*p[2],z*W/2*p[1]),k);b.quad(f(p[0]*L,h*.8,-W*.46*p[1]),f(q[0]*L,h*.8,-W*.46*q[1]),f(q[0]*L,h*.8,W*.46*q[1]),f(p[0]*L,h*.8,W*.46*p[1]),k2)}
  b.quad(f(-.5*L,0,-W*.17),f(-.5*L,0,W*.17),f(-.5*L,h*1.25,W*.27),f(-.5*L,h*1.25,-W*.27),k)}
function boat(x,y,a,s=1){hull(lm,at(x,y,-1,a,s),24,9,5,'#7a5636')}
function ship(x,y,a,s,sail,furl){const f=at(x,y,-3,a,s);hull(lm,f,78,22,14,'#6b4a30');box(lm,f,-30,13,0,16,8,16,'#7d5938');for(const[u,h]of[[-16,58],[8,68],[27,50]]){box(lm,f,u,10,0,1.6,h,1.6,'#4c3724');for(const[v,w]of[[.34,30],[.62,23]]){const y0=10+h*v,wd=w;box(lm,f,u,y0+h*.24,0,1.2,1.2,wd,'#4c3724');if(!furl){const k=jit(sail,.05);lm.quad(f(u+.5,y0+h*.24,-wd/2),f(u+.5,y0+h*.24,wd/2),f(u+5,y0+h*.1,wd/2*1.04),f(u+5,y0+h*.1,-wd/2*1.04),k);lm.quad(f(u+5,y0+h*.1,-wd/2*1.04),f(u+5,y0+h*.1,wd/2*1.04),f(u+1,y0,wd/2),f(u+1,y0,-wd/2),k)}else box(lm,f,u,y0+h*.2,0,2.6,2.6,wd*.92,sail)}}}

/* ---------- каменная драконья голова: смотрит в сторону +w ---------- */
function dragon(f,u,v,w,s,c='#e9e5dc'){const g=(a,b,d)=>f(u+a*s,v+b*s,w+d*s),k=jit(c,.03),k2=jit(c,.05),dk=lin('#8b857b');
  const rg=[[-34,-4,15,17],[-14,8,13,15],[4,20,12,13],[16,25,13,12]];
  const ring=(z,y,rw,rh)=>[[-rw,-rh*.5],[-rw*.72,rh*.6],[0,rh],[rw*.72,rh*.6],[rw,-rh*.5],[0,-rh*.95]].map(q=>g(q[0],y+q[1],z));
  const loft=(rs,kk)=>{for(let i=1;i<rs.length;i++){const a=ring(...rs[i-1]),b=ring(...rs[i]);for(let j=0;j<6;j++){const n=(j+1)%6;lm.quad(a[j],a[n],b[n],b[j],j%2?kk:k2)}}const e=ring(...rs[rs.length-1]);for(let j=1;j<5;j++)lm.tri(e[0],e[j],e[j+1],kk)};
  loft(rg,k);loft([[16,27,15,12],[28,27,14,11],[42,22,9,7],[58,18,7,5.5],[62,17,4,3]],k);loft([[18,13,10,4],[36,8,7,3.4],[54,5,5,2.6]],k2); /* череп, морда, нижняя челюсть */
  for(const q of[-1,1]){const h=[[q*9,36,18],[q*14,36,14],[q*11,31,12],[q*20,54,-16]].map(p=>g(...p));lm.tri(h[0],h[1],h[3],k);lm.tri(h[1],h[2],h[3],k2);lm.tri(h[2],h[0],h[3],k2);
    const e=[[q*15,26,14],[q*15,18,16],[q*13,22,24],[q*27,27,0]].map(p=>g(...p));lm.tri(e[0],e[1],e[3],k2);lm.tri(e[1],e[2],e[3],k);
    lm.quad(g(q*12.6,31,29),g(q*11.4,30,35),g(q*12,27.4,35),g(q*13.8,28,29),dk);
    for(let i=0;i<4;i++){const z=40+i*5.5;lm.tri(g(q*(7-i*.5),14.5-i*.4,z-1.6),g(q*(7-i*.5),14.5-i*.4,z+1.6),g(q*(6.6-i*.5),10-i*.4,z),k)}}
  for(let i=0;i<4;i++)lm.tri(g(0,36-i*8,18-i*13),g(0,31-i*9,8-i*13),g(0,44-i*8,6-i*13),k2)}

/* ---------- отдельные места ---------- */
function banner(f,u,v,w,h,c){box(lm,f,u,v,w,1,h,1,'#4a3a2a');const k=jit(c);lm.quad(f(u+.5,v+h,w),f(u+9,v+h-1,w+1),f(u+9,v+h-8,w+1),f(u+.5,v+h-9,w),k)}
function places(){
  const W='#ebe8e0',W2='#dcd8ce',SL='#46607d';
  { /* О1 Белое Сердце */
    const y=H(3720,2540)-2,n=castle.length;
    for(let i=0;i<n;i++){const a=castle[i],b=castle[(i+1)%n],L=Math.hypot(b[0]-a[0],b[1]-a[1]),an=Math.atan2(b[1]-a[1],b[0]-a[0]),f=at(a[0],a[1],y-26,an),k=Math.round(L/14);
      for(let j=0;j<k;j++){const u=L*(j+.5)/k;box(lm,f,u,0,0,L/k+.5,56,12,W2);for(const s of[-1,1])box(lm,f,u,56,s*5,L/k*.5,5,2.2,W)}
      tower(lm,at(a[0],a[1],y-30),0,0,20,96,W,SL,34,12)}
    const C=at(3720,2535,y);
    box(lm,C,0,0,0,150,8,130,W2,.96);box(lm,C,0,8,0,112,44,84,W,1,true);hip(lm,C,0,52,0,112,84,26,SL);wins(C,0,18,0,112,84,8,3,4.5,.8);
    box(lm,C,0,8,48,44,34,30,W,1,true);gable(lm,at(3720,2583,y+42,Math.PI/2),0,0,0,30,44,20,SL,W);wins(C,0,20,48,44,30,3,1,5,1);
    box(lm,C,-68,8,0,30,30,60,W,1,true);hip(lm,at(3652,2535,y+38,Math.PI/2),0,0,0,60,30,16,SL);
    tower(lm,C,0,-10,27,190,W,SL,72,14); /* Башня Азраифиля */
    tower(lm,C,-58,-46,18,138,W,SL,50,12);tower(lm,C,60,-48,18,128,W,SL,48,12);tower(lm,C,58,44,17,118,W,SL,46,12);
    for(const[u,w,h]of[[0,-10,190+72],[-58,-46,188],[60,-48,176],[58,44,164]])banner(C,u,h-3,w,20,'#c9581a');
    for(const q of[[-46,40],[34,-42],[-30,-44]])tower(lm,C,q[0],q[1],9,84,W2,SL,26,8);
    for(const d of[-66,4,74])dragon(at(3884,2532+d,y-6,-Math.PI/2),0,0,0,1.02,'#f1eee7'); /* три головы на восточной стене */
    gate(3557,2558,Math.PI/2,40,W2,{roof:SL});const G=at(3548,2558,y-6,Math.PI/2);for(const s of[-1,1]){box(lm,G,s*30,22,2,9,26,1,'#2b2624');box(glow,G,s*30,33,2.6,4,5,1,'#ff8a2a')}
    for(const q of[[3540,2535],[3540,2582],[3536,2559]])guard(...q);
    /* О7 Молчальня: кухонный двор и низкие решётки */
    const M=at(3592,2632,y,.35);box(lm,M,0,0,0,58,20,30,'#8f8a84');box(lm,M,0,20,0,60,3,32,'#6d6864');for(let i=0;i<5;i++)box(lm,M,-22+i*11,5,15.4,6,8,.8,'#211d1c');box(lm,M,14,0,-22,16,13,12,'#a39d94');
  }
  { /* О2 Батакийский причал */
    for(const[a,b,w]of GEO.PIERS)pier(a,b,w,w>14?'#c7a673':'#8d6f4c');
    const f=at(4030,2040,H(4030,2040),-.1);for(let i=0;i<7;i++)for(let j=0;j<3;j++){if(R()<.2)continue;const h=6+R()*7;box(lm,f,-24+i*9,0,-6+j*10,7.4,h,7,'#9a7a4e');box(glow,f,-24+i*9,h*.45,-6+j*10,7.8,.9,7.4,'#ff8a2a');box(lm,f,-24+i*9,h,-6+j*10,8.2,1,7.8,'#8c8a78')}
    for(let i=0;i<14;i++)box(lm,f,-44+i*7,0,-20,1.5,9,1.5,'#6b4d31');box(lm,f,2,5,-20,98,1.4,1,'#6b4d31');halo.push([4030,2045,10,110]);
    for(const q of[[3985,2030],[3985,2062],[4060,2000],[4075,2022],[4020,2075],[4100,2005]])guard(...q);
    ship(4185,2040,1.75,1,'#3a3440',true);ship(4150,1945,.1,.9,'#3a3440',false)}
  { /* О3 семь обугленных свай */
    for(let i=0;i<7;i++){const x=3778+i*13;let y=2180;while(S(x,y)>-9&&y<2330)y+=3;cyl(lm,at(x,y,-9),0,0,0,3.4,2.2,30+((i*7)%5)*4,6,'#241f1d')}
    hall(3812,2222,.3,16,11,8,6,'#a9a095','#5a4a4a',{n:1})}
  { /* О4 дом Орф'Либера */
    const f=hall(3650,2036,-.25,52,24,27,11,'#e9e1cf','#3d5d6d',{hip:1,n:6,r:3,sz:3.2,p:.35});for(const s of[-1,1]){box(lm,f,s*30,0,8,16,18,20,'#e9e1cf',1,true);hip(lm,f,s*30,18,8,16,20,8,'#3d5d6d')}yard(f,38,42);guard(3652,2085);guard(3664,2082);guard(3640,2088);for(let i=0;i<7;i++)trees.push([3650+(R()-.5)*80,1998+R()*14,.7])}
  { /* О5 Золотой двор */
    const f=hall(3150,744,0,92,30,30,14,'#f1e6c8','#d2a12f',{hip:1,n:9,r:3,sz:3.4});for(const s of[-1,1]){box(lm,f,s*52,0,22,20,24,50,'#f1e6c8',1,true);hip(lm,at(...(q=>[q[0],q[2],q[1]])(f(s*52,24,22)),Math.PI/2),0,0,0,50,20,10,'#d2a12f')}tower(lm,f,0,0,13,62,'#f1e6c8','#e0b13a',26,10);yard(f,64,64);for(const s of[-1,1])box(lm,f,s*10,3,65,2.4,16,.8,'#1d1a1c');for(let i=0;i<10;i++)trees.push([3150+(R()-.5)*120,690+R()*16,.8])}
  { /* О6 площадь Присяги */
    const f=hall(3300,2004,.06,104,32,24,11,'#4a4648','#2c2a30',{hip:1,n:11,r:2,sz:3.6,p:1});box(lm,f,0,0,18,14,16,6,'#3a3638');
    for(const s of[-1,1]){const t=at(3300+s*62,2028,H(3300,2028));tower(lm,t,0,0,6,44,'#4a4648','#2c2a30',12,8);box(glow,t,0,37,0,12,4,12,'#ff8a2a');halo.push([3300+s*62,2028,40,80])}
    const g=hall(3300,2114,0,36,24,17,10,'#efece4','#7a8a99',{n:3,p:1});for(let i=-1;i<2;i++)dragon(g,i*10,18,-13-4,-.17);box(lm,at(3300,2062,H(3300,2062)),0,0,0,12,3,12,'#8b8378');box(lm,at(3300,2062,H(3300,2062)),0,3,0,2,18,2,'#3c2d20');box(lm,at(3300,2062,H(3300,2062)),0,18,0,12,1.5,1.5,'#3c2d20');for(let i=0;i<9;i++)folk.push([3282+i*5,2094+R()*5])}
  { /* Г1 площадь Богов: Храм Трёх Голов и пятнадцать храмов по кругу */
    const x=2600,y=2000,f=at(x,y-138,H(x,y-138)-1);
    for(let i=0;i<5;i++)box(lm,f,0,i*2,22-i*3,96-i*5,2,40,'#f1eee6');box(lm,f,0,0,-12,80,42,64,W,1,true);gable(lm,at(x,y-150,H(x,y-138)+41,Math.PI/2),0,0,0,64,82,20,'#8b9aa8',W);for(let i=0;i<8;i++)cyl(lm,f,-35+i*10,10,24,2.6,2.2,30,8,W);box(lm,f,0,40,24,82,5,10,W2);
    for(let i=-1;i<2;i++)dragon(f,i*24,46+(i?0:6),24,.5,'#f3f0ea');for(const s of[-1,1])tower(lm,f,s*46,-34,10,78,W,'#8b9aa8',30,10);wins(f,0,14,-12,80,64,6,2,4,.9);halo.push([x,y-110,16,70]);
    const cs=['#5b8a78','#b4492d','#6f86a6','#c79a3b','#7a4f6d','#8f8676','#3f6b7a'];
    for(let i=1;i<16;i++){const a=i/16*Math.PI*2-Math.PI/2,r=142,px=x+Math.cos(a)*r,py=y+Math.sin(a)*r;if(Math.abs(Math.sin(a*1))<.14&&Math.cos(a)>0)continue;const g=at(px,py,H(px,py)-1,a+Math.PI/2),c=cs[i%7],k=i%5,wc=i===7?'#2d2930':pick(['#e6dfd0','#d9cdb6','#cfc8bd']);
      if(i===7){box(lm,g,0,0,0,18,16,20,wc);cone(lm,g,0,16,0,14,16,4,'#1c191f');continue} /* опечатанная часовня */
      if(k===0){box(lm,g,0,0,0,30,15,28,wc);cyl(lm,g,0,15,0,12,12,8,10,wc);dome(lm,g,0,23,0,13,c)}
      if(k===1){box(lm,g,0,0,0,26,20,34,wc,1,true);gable(lm,at(px,py,H(px,py)+19,a),0,0,0,34,26,13,c,wc);tower(lm,g,0,-12,6,40,wc,c,18,8)}
      if(k===2){cyl(lm,g,0,0,0,17,16,17,10,wc);cone(lm,g,0,17,0,19,17,10,c);for(let j=0;j<10;j++)cyl(lm,g,Math.cos(j*.628)*19,0,Math.sin(j*.628)*19,1.5,1.3,16,6,wc)}
      if(k===3){for(let j=0;j<4;j++)box(lm,g,0,j*8,0,34-j*8,8,32-j*8,j%2?wc:c)}
      if(k===4){box(lm,g,0,0,0,28,18,28,wc,1,true);hip(lm,g,0,18,0,28,28,12,c);for(const s of[-1,1])tower(lm,g,s*14,14,4,30,wc,c,11,8)}
      box(lm,g,0,0,(k===2?16:16),6,9,3,'#33261c')}
    const o=at(x,y,H(x,y));cyl(lm,o,0,0,0,13,13,2.5,12,W2);cyl(lm,o,0,2.5,0,3,2.2,17,8,W);dome(lm,o,0,19,0,3.4,'#c79a3b',8);
    for(let i=0;i<46;i++){const a=.35+R()*2.4,r=30+R()*58;folk.push([x+Math.cos(a)*r*.7,y-88+Math.abs(Math.sin(a))*r*.6])}folk.push([x,y-113]);for(const s of[-1,1])for(let i=0;i<3;i++)folk.push([x+s*74,y-70+i*30,1])}
  { /* Г2 лавка Маларка */
    const f=hall(2450,1700,-.6,30,20,18,11,'#7c4a52','#5a2434',{n:3,p:.9});box(lm,f,0,13,11.5,20,4,1.4,'#e9d9a6');for(const s of[-1,1]){cyl(lm,f,s*19,0,8,3.6,3.6,7,8,'#7a5430')}halo.push([2450,1712,10,36])}
  { /* Г3 Лихорадочный двор */
    const c=at(2850,1700,H(2850,1700)-1,-.35);for(const[u,w,a]of[[0,-34,0],[-40,0,1],[40,0,1]]){const q=c(u,0,w);hall(q[0],q[2],-.35+(a?Math.PI/2:0),a?60:98,20,18,9,'#cfd0bf','#5f6a55',{n:7,r:2,p:.5})}box(lm,c,-16,0,32,26,13,3,'#b9baa9');box(lm,c,22,0,32,30,13,3,'#b9baa9');box(lm,c,0,15,32,11,5,3,'#b9baa9');box(lm,c,0,13,34,6,8,1,'#2b2624');for(let i=0;i<3;i++)box(glow,c,-12+i*12,0,4,4,3,4,'#ff7a30');smoke.push([2850,1705,8,.5]);guard(2838,1742);guard(2866,1738)}
  { /* Г4 ряды и сукновальня */
    const cs=['#b4492d','#e3c27f','#4f7a82','#8a9a50','#efe6d2'];for(let i=0;i<34;i++){const a=i*.9,r=20+i%4*13+R()*4,x=2750+Math.cos(a)*r,y=2260+Math.sin(a)*r*.85,f=at(x,y,H(x,y),R()*3);for(const s of[-1,1])for(const t of[-1,1])box(lm,f,s*4,0,t*3,.8,7,.8,'#5b452d');gable(lm,f,0,7,0,9,7,3.6,cs[i%5]);box(lm,f,0,0,2,8,3,2.4,'#8a6a45');folk.push([x+7,y+5])}
    const g=hall(2822,2222,.4,42,18,16,10,'#dcc9a2','#6b5a86',{n:5});for(let i=0;i<3;i++)box(lm,g,-14+i*14,9,16,10,.6,13,['#7a4f6d','#4f7a82','#c79a3b'][i])}
  { /* Г5 Хлебный двор */
    const f=hall(2300,3108,.12,122,32,22,15,'#cdbb94','#8a5a34',{n:0});for(let i=0;i<9;i++)box(lm,f,-56+i*14,0,16.6,3,19,2,'#b7a47c');box(lm,f,0,0,17.4,16,15,1.4,'#4a3523');box(lm,f,30,0,26,20,1.4,14,'#a98a5c');box(lm,f,30,10,26,22,1,16,'#8c8a78');for(let i=0;i<10;i++)box(lm,f,-46+R()*24,0,24+R()*9,5,4,4,'#d9c48e')}
  { /* Г6 Солодовая улица: солодовня с сушильными башнями, зелёные ставни, пристань */
    const f=hall(2010,2622,1.35,58,24,20,12,'#b4694a','#6e3a2a',{n:5});for(const s of[-1,0,1]){cyl(lm,f,s*17,0,24,10,10,22,10,'#b4694a');cone(lm,f,s*17,22,24,12,22,10,'#6e3a2a');box(lm,f,s*17,41,24,4,6,4,W)}
    const g=hall(1992,2700,.2,24,17,17,10,'#ddcfae','#7d5a3a',{n:3});for(let i=0;i<4;i++)box(lm,g,-9+i*6,8,8.9,1.8,5.5,.8,'#3f8a55');const s=hall(2040,2560,.2,24,17,18,10,'#c9bfae','#5c5560',{n:3,p:0});box(lm,s,0,3,8.9,4,4,1,'#a3202a');pier([1978,2652],[1946,2652],9,'#8d6f4c');boat(1943,2668,1.5,.7)}
  { /* О8 особняк Орф'Ваер */
    const f=hall(2760,976,.42,62,24,29,12,'#e6d8e2','#6b4a72',{hip:1,n:8,r:3,sz:3.2,p:.85});box(lm,f,0,0,14,20,33,10,'#e6d8e2',1,true);gable(lm,at(...(q=>[q[0],q[2],q[1]])(f(0,33,14)),.42+Math.PI/2),0,0,0,10,20,9,'#6b4a72','#e6d8e2');yard(f,42,34);pier([2740,1022],[2726,1056],8,'#a88a60');boat(2716,1062,.5,.7);for(let i=0;i<8;i++)trees.push([2760+(R()-.5)*90,934+R()*14,.7])}
  { /* Х1 пекарня и очередь */
    const f=hall(1500,2036,0,32,20,14,9,'#efe4cf','#a8573a',{n:3,p:1});cyl(lm,f,10,10,-4,4,3,22,8,'#a8573a');smoke.push([1510,2032,38,.35]);for(let i=0;i<64;i++){const a=i*.115;queue.push([1500+18*Math.cos(a)+i*.42*Math.cos(a),2052+(12+i*.36)*Math.abs(Math.sin(a*.5))+(i%2)*2])}}
  for(let i=0;i<5;i++)for(const s of[-1,1]){const x=1268+i*15,y=3420+s*13;hall(x,y,0,13,13,13+R()*5,6,'#d8cdbb','#7a6a5c',{n:1,p:1})} /* Х2 переулок Вдов */
  { /* Х3 «Кривая Чаша» */
    const f=hall(2000,3515,.18,40,26,19,14,'#8a5a3a','#4d3325',{n:5,p:1});box(lm,f,-14,0,17,16,13,14,'#8a5a3a',1,true);gable(lm,f,-14,13,17,16,14,7,'#4d3325','#8a5a3a');box(lm,f,10,16,14,1,1,8,'#3a2a1c');cyl(lm,f,10,10,17,1.6,3.4,5,8,'#d2a12f');halo.push([2000,3532,10,44])}
  { /* Д1 литейная */
    const f=hall(1650,604,0,78,28,22,13,'#5f5872','#2f2a45',{n:7,p:.7});for(const s of[-1,1]){cyl(lm,f,s*28,10,0,7,5,48,8,'#6e5a56');smoke.push([1650+s*28,604,62,.4])}
    const g=at(1650,652,H(1650,652));box(lm,g,0,0,0,56,3.4,6,'#7a5a3a');for(let i=0;i<4;i++)for(const s of[-1,1])box(lm,g,-27+i*18,0,s*11,1.2,13,1.2,'#4c3724');const cl=['#efe6d2','#d9a58c','#cfd9de','#e3c27f'];for(let i=0;i<3;i++)for(const s of[-1,1]){const k=jit(cl[(i+s+2)%4]);lm.quad(g(-27+i*18,13,s*11),g(-9+i*18,13,s*11),g(-9+i*18,17,0),g(-27+i*18,17,0),k)}
    for(let i=0;i<4;i++)box(glow,g,-22+i*14,0,16,3,3,3,'#ff7a30');box(lm,g,34,0,4,1,15,9,'#2a2622');for(const s of[0,1]){cyl(lm,g,-42,0,-6+s*13,6,3,9,8,'#a98544')}for(let i=0;i<30;i++)folk.push([1625+R()*52,642+R()*34]);halo.push([1650,655,8,90])}
  { /* Д2 казармы, Д4 оружейня */
    hall(1860,532,0,84,30,20,12,'#6c6480','#3b3353',{n:8,p:.8});const f=at(1860,574,H(1860,574));for(let i=0;i<14;i++)folk.push([1832+i%7*9,570+(i>6?11:0)]);banner(f,-42,0,-6,28,'#54466f');
    const g=hall(1960,756,.1,30,22,12,8,'#5f5872','#2f2a45',{n:2});box(lm,g,0,0,12,9,8,3,'#241f2b')}
  { /* Д3 простыни между домами */
    for(let i=0;i<26;i++){const x=1400+(R()-.5)*98,y=640+(R()-.5)*92;if(Math.hypot(x-1400,y-640)>56)continue;const f=at(x,y,H(x,y),R()*3);if(i%3)gable(lm,f,0,0,0,11,9,8,pick(['#e8dfcd','#c9bda8','#a9b0b0','#cbb08c']));else{for(const s of[-1,1])box(lm,f,s*8,0,0,.8,10,.8,'#5b452d');box(lm,f,0,2,0,15,7,.4,pick(['#f0ebe0','#d7cbb6']))}folk.push([x+7,y+3])}
    const f=at(1400,640,H(1400,640));cyl(lm,f,0,0,0,5,5,4,8,'#8b8391')}
  { /* З1 три печи */
    for(const[x,y]of[[1462,118],[1504,136],[1546,118]]){const f=at(x,y,H(x,y)-2);box(lm,f,0,0,0,26,18,24,'#a2553c',.9);cyl(lm,f,0,16,0,8,5,40,8,'#8a4431');box(lm,f,0,2,12.4,9,9,1,'#1e1512');box(glow,f,0,3,12.9,6,5,.6,'#ff5a20');smoke.push([x,y,58,1])}hall(1590,150,.3,24,14,10,7,'#7a5b3f','#5d4532',{n:1});for(let i=0;i<3;i++){const f=at(1480+i*24,172,H(1480+i*24,172),R());box(lm,f,0,2,0,13,3,7,'#6b4d31')}halo.push([1500,130,8,120])}
  { /* З2 монастырь на западном холме */
    const x=80,y=1500,f=hall(x,y,.3,46,24,20,14,'#e8e2d4','#7a6a58',{n:5,p:1});tower(lm,f,-28,0,8,46,'#e8e2d4','#7a6a58',20,8);for(let i=-1;i<2;i++)dragon(f,i*9,22,12,.16);for(const[a,b]of[[50,-30],[56,10],[-60,30]])hall(x+a,y+b,.3,24,13,11,7,'#d8cfbe','#7a6a58',{n:2})}
  for(let i=0;i<16;i++){const a=i/16*6.283;trees.push([85+Math.cos(a)*98,1500+Math.sin(a)*92,.7])}
  { /* маяк */
    const[x,y]=GEO.LIGHT,f=at(x,y,H(x,y)-1);tower(lm,f,0,0,11,66,'#f0ece2',null,0,10);cyl(glow,f,0,66,0,6,6,9,8,'#ffb347');cone(lm,f,0,75,0,9,10,8,'#a43d2a');halo.push([x,y,70,200])}
  for(const m of GEO.MOLES){const l=curve(m);for(let i=1;i<l.length;i++){const a=l[i-1],b=l[i],q=mid(a,b);box(lm,at(q[0],q[1],-12,Math.atan2(b[1]-a[1],b[0]-a[0])),0,0,0,Math.hypot(b[0]-a[0],b[1]-a[1])+2,17,20,'#8f877b',.9)}}
  for(const[x,y,r]of GEO.ESTATES){const f=hall(x,y,r*Math.PI/180,50,24,17,11,'#e9e1cf','#8a4a34',{hip:1,n:5});for(const s of[-1,1])box(lm,f,s*44,0,10,20,10,14,'#cdb98f');for(let i=0;i<12;i++){const a=i/12*6.283;trees.push([x+Math.cos(a)*122,y+Math.sin(a)*78,.8])}}
  for(const[x,y,a,s]of[[3935,2352,.5,.8],[4030,2300,-.3,.95],[4390,2480,.25,1.1],[4640,1760,-.2,1.05],[4470,1080,.4,1.05],[4600,2150,.1,1],[4400,3020,.7,.95],[4500,3200,.9,1.1],[4250,900,1.2,.9]])ship(x,y,a,s,'#efe6d2',s<.96&&x<4100);
  for(const[x,y]of[[3790,2310],[3900,3225],[3895,3300],[3780,1105],[3720,1800]])boat(x,y,R()*6,.9);
}
function pier(a,b,w,c){const L=Math.hypot(b[0]-a[0],b[1]-a[1]),f=at(a[0],a[1],0,Math.atan2(b[1]-a[1],b[0]-a[0]));const n=Math.round(L/7);for(let i=0;i<n;i++){const u=L*(i+.5)/n;box(lm,f,u,5,0,L/n-.5,1.4,w,c);if(i%2)for(const s of[-1,1])box(lm,f,u,-10,s*(w/2-1),1.6,17,1.6,'#5b452d')}}
function yard(f,x,z){for(const s of[-1,1]){for(let i=0;i<5;i++)box(lm,f,s*x,0,-z*.5+z*1.5*i/4,2.4,9,2.4,'#cfc8bb');box(lm,f,s*x,0,z*.25,1.2,6,z*1.5,'#cfc8bb');box(lm,f,s*(x*.56),0,z,x*.86,6,1.2,'#cfc8bb')}for(const s of[-1,1])box(lm,f,s*7,0,z,3,13,3,'#cfc8bb')}

/* ---------- места обычной городской жизни ---------- */
const PL=id=>PLACES.find(p=>p.id===id);
function stall(x,y,a,c){const f=at(x,y,H(x,y),a);for(const s of[-1,1])for(const t of[-1,1])box(lm,f,s*4,0,t*3,.8,7,.8,'#5b452d');gable(lm,f,0,7,0,9,7,3.4,c||pick(['#b4492d','#e3c27f','#4f7a82','#8a9a50','#efe6d2']));box(lm,f,0,0,2,8,3,2.4,'#8a6a45')}
function wagon(x,y,a,c){const f=at(x,y,H(x,y),a);box(lm,f,0,2,0,13,1,7,'#6b4d31');for(const u of[-4,4])for(const w of[-4,4])cyl(lm,at(...(q=>[q[0],q[2],q[1]])(f(u,1.8,w)),a),0,-1.8,0,1.6,1.6,3.4,6,'#4a3624');if(c)gable(lm,f,0,3,0,12,7,6,c,c);else box(lm,f,0,3,0,10,3,5,'#d9c48e')}
function daily(){let p,f;
  { /* З4 кладбище: старые плиты, свежие холмики, таблички без могил */
    p=PL('z4');for(let i=0;i<9;i++)for(let j=0;j<7;j++){const x=p.x-74+i*13+(R()-.5)*4,y=p.y-52+j*17+(R()-.5)*4;if(R()<.12||Math.hypot(x-p.x-34,y-p.y+30)<22)continue;f=at(x,y,H(x,y)-.5,(R()-.5)*.3);if(R()<.2){box(lm,f,0,0,0,1.2,8,1.2,'#a39d94');box(lm,f,0,5,0,4.4,1.2,1.2,'#a39d94')}else box(lm,f,0,0,0,4.4,4.6+R()*2.4,1.4,pick(['#a8a297','#8f8a80','#b9b3a6']),.86)}
    for(let i=0;i<9;i++)for(let j=0;j<5;j++){const x=p.x+48+i*4.6,y=p.y-40+j*20;f=at(x,y,H(x,y)-.4,0);box(lm,f,0,0,0,.7,4.4,.7,'#6b4d31');box(lm,f,0,3,.3,3.2,2.4,.5,'#e6dcc2')}
    f=hall(p.x+34,p.y-30,.1,18,13,12,9,'#cfc8ba','#5a5f66',{n:2});tower(lm,f,-9,0,3.6,24,'#cfc8ba','#5a5f66',10,6);for(let i=0;i<12;i++)trees.push([p.x-84+i*7.4,p.y-65+(i%2)*131,.55]);
    const F=(u,w,l,a)=>{const g=at(p.x+u,p.y+w,H(p.x+u,p.y+w)-1,a);box(lm,g,0,0,0,l,5,1.6,'#8d8579')};F(-5,-72,170,0);F(-91,0,140,Math.PI/2);F(-5,70,170,0);folk.push([p.x+58,p.y+50],[p.x+63,p.y+53],[p.x-20,p.y+20])}
  { /* Г8 магистрат с часовой башней и караульня стражи */
    p=PL('g8');f=hall(p.x-20,p.y,Math.PI/2,66,26,26,13,'#efe0bd','#6b4a3a',{hip:1,n:8,r:3,sz:3.2});tower(lm,f,0,0,8.5,66,'#efe0bd','#46607d',20,8);for(let i=0;i<4;i++){const a=i*Math.PI/2,g=at(p.x-20,p.y,H(p.x,p.y)+50,a);cyl(glow,g,0,0,0,0,0,1,3,'#fff');box(lm,g,0,0,8.4,8,8,.8,'#f7f2e4');box(lm,g,0,4,9,.8,3.4,.4,'#2b2624');box(lm,g,1,3.6,9,2.6,.8,.4,'#2b2624')}
    for(let i=0;i<6;i++)cyl(lm,f,-20+i*8,0,-16,1.7,1.5,14,7,'#f7f0dc');box(lm,f,0,14,-15,48,2,6,'#e2d3ae');const g=hall(p.x+4,p.y+44,0,40,16,12,8,'#d8cdb6','#46607d',{n:4});banner(g,20,0,8,26,'#46607d');for(let i=0;i<5;i++)folk.push([p.x+16+i*4,p.y+31]);board(p.x+14,p.y-26,0);board(p.x+28,p.y-26,.2);wagon(p.x+34,p.y+20,1.3)}
  { /* О9 посольство Черна: тёмный базальтовый дом за решёткой */
    p=PL('o9');f=hall(p.x,p.y,-.15,50,24,28,13,'#55525e','#2f3a4c',{hip:1,n:6,r:3,sz:3.4,p:.7});for(const s of[-1,1])tower(lm,f,s*27,0,7,42,'#4d4c55','#2f3a4c',17,8);yard(f,38,38);for(const s of[-1,1]){const g=at(...(q=>[q[0],q[2],q[1]])(f(s*7,13,38)),0);cyl(lm,g,0,0,0,2.4,2.4,2.4,10,s<0?'#ffcf5a':'#c25a2e')}banner(f,-27,59,0,16,'#d2a12f');banner(f,27,59,0,16,'#2b2a2e');folk.push([p.x-9,p.y+44],[p.x+6,p.y+45]);for(let i=0;i<6;i++)trees.push([p.x-30+i*12,p.y-26-R()*8,.6])}
  { /* О10 двор дварфских артелей: блоки белого камня и кран */
    p=PL('o10');for(let i=0;i<26;i++){const x=p.x-34+i%7*11,y=p.y+4+(i/7|0)*11;f=at(x,y,H(x,y)-.5,(R()-.5)*.15);box(lm,f,0,0,0,8,6,7,'#f1eee6');if(R()<.4)box(lm,f,0,6,0,8,6,7,'#e6e2d8')}
    f=at(p.x+20,p.y-22,H(p.x+20,p.y-22)-.5,-.7);box(lm,f,0,0,0,10,3,10,'#6b4d31');for(const s of[-1,1])box(lm,f,s*3,3,0,1.6,34,1.6,'#5b452d');box(lm,f,0,36,8,2,2,34,'#6b4d31');box(lm,f,0,14,24,.4,22,.4,'#d8cfbd');box(lm,f,0,8,24,7,6,6,'#f1eee6');cyl(lm,f,0,5,-6,4,4,2,8,'#4a3624');
    hall(p.x-34,p.y-26,.15,34,18,13,8,'#b9ae9b','#5a4e48',{n:4});for(let i=0;i<7;i++)folk.push([p.x-20+R()*50,p.y-8+R()*8,1]);wagon(p.x-4,p.y-34,.3)}
  { /* О11 верфь: корпус на стапеле в лесах, второй корабль у берега */
    p=PL('o11');const a=-.72;f=at(p.x+4,p.y-6,H(p.x,p.y)+3,a);hull(lm,f,92,27,20,'#8a6242');for(let i=0;i<9;i++)for(const s of[-1,1]){const u=-40+i*10;box(lm,f,u,-4,s*18,1.1,30,1.1,'#a98a5c');if(i<8)for(const v of[8,18])box(lm,f,u+5,v,s*18,10,.8,3,'#b99a68')}for(let i=0;i<8;i++)box(lm,f,-36+i*10,-4,0,3,5,12,'#5b452d');for(const u of[-14,10])box(lm,f,u,14,0,1.8,u<0?34:18,1.8,'#4c3724');box(lm,f,45,5,0,8,8,7,'#6a6a70');
    f=at(p.x+56,p.y-54,0,a);box(lm,f,-4,2,0,46,2,22,'#a98a5c');hall(p.x-44,p.y+30,.4,42,18,14,9,'#a98d68','#5b4636',{n:4});for(let i=0;i<10;i++){const g=at(p.x-30+R()*46,p.y+34+R()*18,H(p.x,p.y+40),R()*.4);box(lm,g,0,0,0,15,2+R()*3,4,'#c9a271')}for(let i=0;i<9;i++)folk.push([p.x-34+R()*60,p.y+20+R()*12]);chim.push([p.x-44,p.y+30,24]);let x=p.x+96,y=p.y-86;while(S(x,y)>-16&&x<4400)x+=6;ship(x+18,y,1.2,1,'#d8cfbd',true)}
  { /* Д5 Колодезная площадь: колодец, очередь, палатки */
    p=PL('d5');f=at(p.x,p.y,H(p.x,p.y));cyl(lm,f,0,0,0,6,6,4,10,'#8b8391');cyl(lm,f,0,4,0,4.4,4.4,.2,10,'#17131a');for(const s of[-1,1])box(lm,f,s*6,0,0,1.2,12,1.2,'#4c3724');hip(lm,f,0,12,0,14,11,5,'#453a63');for(let i=0;i<26;i++){const a=.5+i*.16;queue.push([p.x+(10+i*.75)*Math.cos(a),p.y+(10+i*.75)*Math.sin(a)])}
    for(let i=0;i<11;i++){const a=i/11*6.28+.2,x=p.x+Math.cos(a)*36,y=p.y+Math.sin(a)*34;if(Math.sin(a)>.8)continue;gable(lm,at(x,y,H(x,y),a),0,0,0,10,9,7,pick(['#c9bda8','#a9b0b0','#cbb08c','#8f86a0']));if(i%3===0){box(glow,at(x-8*Math.cos(a),y-8*Math.sin(a),H(x,y)),0,0,0,2,1.6,2,'#ff7a30');halo.push([x-8*Math.cos(a),y-8*Math.sin(a),4,26])}}}
  { /* Х5 рыбачья пристань: лодки, сети, коптильни, торг с бортов */
    p=PL('x5');for(let i=0;i<4;i++){const y=p.y-54+i*36;let x=p.x;while(S(x,y)>2&&x<3900)x+=3;pier([x-10,y],[x+48,y-4],8,'#8d6f4c');for(const s of[0,1])boat(x+20+s*18,y+11,Math.PI/2+(R()-.5)*.4,.75);stall(x-24,y+6,Math.PI/2);folk.push([x-16,y+2],[x-15,y+9],[x-30,y+12])}
    for(let i=0;i<5;i++){f=at(p.x-46+i*13,p.y+44,H(p.x-40,p.y+44),.2);for(const s of[-1,1])box(lm,f,s*5,0,0,.9,9,.9,'#5b452d');box(lm,f,0,2.5,0,10,6,.3,i%2?'#a8a184':'#7d8a80')}for(const s of[0,1]){hall(p.x-44,p.y-34+s*30,.1,16,12,15,8,'#6b5644','#40332a',{n:0});chim.push([p.x-44,p.y-34+s*30,24]);chim.push([p.x-40,p.y-30+s*30,24])}}
  { /* Х6 бани: купола и пар */
    p=PL('x6');f=at(p.x,p.y,H(p.x,p.y)-1,.05);box(lm,f,0,0,0,56,12,34,'#e6dccb');box(lm,f,0,12,0,58,1.4,36,'#cfc2aa');for(const[u,w,r]of[[-15,0,10],[9,-6,8],[9,9,6]]){cyl(lm,f,u,13,w,r,r,2.4,12,'#d8cdb8');dome(lm,f,u,15,w,r,'#6f9a94',12)}cyl(lm,f,24,12,-10,3,2.4,18,7,'#9c5a40');for(let i=0;i<5;i++)box(lm,f,-22+i*8,0,17.4,4.4,8,.8,'#5b4a3a');chim.push([p.x+24,p.y-10,32],[p.x-15,p.y,27],[p.x+9,p.y-4,25]);for(let i=0;i<6;i++)folk.push([p.x-16+i*5,p.y+24+R()*4]);halo.push([p.x,p.y+20,8,44])}
  { /* Х7 красильни: чаны и цветные полотна */
    p=PL('x7');const cs=['#a8322e','#d9a12c','#2f6f8c','#7a4f86','#4f8a55','#c8602c'];for(let i=0;i<8;i++){f=at(p.x-34+i%4*16,p.y-14+(i>3?13:0),H(p.x,p.y));cyl(lm,f,0,0,0,5.4,5.4,4.4,9,'#7a5b3f');cyl(lm,f,0,4.5,0,4.6,4.6,.2,9,cs[i%6])}
    for(let i=0;i<10;i++){f=at(p.x-38+i%5*17,p.y+14+(i>4?18:0),H(p.x,p.y+16),.12);for(const s of[-1,1])box(lm,f,s*7,0,0,.9,14,.9,'#5b452d');box(lm,f,0,3,0,13,10.6,.4,cs[(i*5+1)%6])}hall(p.x+36,p.y-4,1.5,30,15,13,8,'#d8c7a4','#7d5a3a',{n:4});folk.push([p.x-20,p.y-6],[p.x-4,p.y-7],[p.x+12,p.y+6]);chim.push([p.x+36,p.y-4,22])
    const l=canals[1].l;for(let i=1;i<l.length;i++){const a=l[i-1],b=l[i];if(a[0]>1665)continue;const L=Math.hypot(b[0]-a[0],b[1]-a[1])||1,n=[-(b[1]-a[1])/L,(b[0]-a[0])/L],y=p=>Math.max(H(p[0],p[1]),0)+1.35,V=(p,k)=>[p[0]+n[0]*k,y(p),p[1]+n[1]*k];[['#a8322e',-6.4,-2.4],['#7a4f86',-2.4,1.8],['#d08a2c',1.8,6.4]].forEach(([c,u,w])=>{const k=lin(c).lerp(lin('#2d7089'),clamp(.25+(1665-a[0])/520,0,1));dye.quad(V(a,u),V(b,u),V(b,w),V(a,w),k)})}}
  { /* Х8 постоялый двор «Последняя верста» */
    p=PL('x8');f=hall(p.x-6,p.y-24,0,62,20,20,12,'#d8b98a','#6e3a2a',{n:7,r:2,p:.9});box(lm,f,33,14,6,1,1,8,'#3a2a1c');box(lm,f,33,7,10,.8,7,6,'#e0c070');hall(p.x-40,p.y+8,Math.PI/2,44,14,11,7,'#8d6d4c','#5d4532',{n:0});for(let i=0;i<5;i++)box(lm,at(p.x-32,p.y-8+i*8,H(p.x-32,p.y+8)),0,0,0,1,8,6,'#4a3624');for(let i=0;i<5;i++)wagon(p.x-14+i%3*18,p.y+6+(i/3|0)*18,.2+i*.3,i%2?'#e8dfcd':null);for(let i=0;i<8;i++)folk.push([p.x-20+R()*56,p.y-6+R()*34]);chim.push([p.x-20,p.y-24,36]);halo.push([p.x,p.y-8,10,56])}
  { /* Г9 мастерская масок */
    p=PL('g9');f=hall(p.x,p.y,.55,26,17,18,11,'#c9a3a8','#6a2f4a',{n:3,p:1});box(lm,f,0,11,9.4,22,6,.8,'#3a2030');for(let i=0;i<4;i++){const u=-8+i*5.4;cyl(lm,at(...(q=>[q[0],q[2],q[1]])(f(u,12.2,10)),.55),0,0,0,1.9,1.5,3.4,7,['#f6f1e4','#d2a12f','#26242b','#a8322e'][i])}f=at(p.x+20,p.y+12,H(p.x+20,p.y+12));cone(lm,f,0,0,0,3.6,9,8,'#26242b');cyl(lm,f,4,2.4,0,1.7,1.7,2.4,7,'#17151a');halo.push([p.x+6,p.y+12,9,36])}
  { /* Г10 вязовая аллея: половина деревьев спилена */
    for(let i=0;i<30;i++){const y=1170+i*18.5;for(const x of[1978,2006]){if(R()<.52){f=at(x,y,H(x,y)-.3);cyl(lm,f,0,0,0,3,2.6,2.6,8,'#6b4d31');cyl(lm,f,0,2.6,0,2.5,2.5,.2,8,'#e0c090')}else trees.push([x+(R()-.5)*3,y+(R()-.5)*3,.95])}if(i%6===2){f=at(1992,y,H(1992,y),Math.PI/2);box(lm,f,0,0,-5,8,2,2.6,'#b7ab98')}}for(let i=0;i<4;i++)for(let j=0;j<4-i;j++)box(lm,at(1992,1560+j*3.4+i*1.7,H(1992,1562)+i*2.8),0,0,0,18,2.8,2.8,'#7a5b3f')}
  { /* Д6 пустырь: хижина перевозчика, козы, старые фундаменты, шалаш */
    const b=y=>{while(S(2300,y)<4)y-=2;return y},y0=b(880),hx=2266,hy=y0-22;
    f=hall(hx,hy,.12,17,13,8,7,'#8d6d4c','#5d4a36',{n:2,sz:2.4,p:1});box(lm,f,3,0,6.7,3,6,.6,'#3a2a1c');box(lm,f,-13,0,1,6,3,7,'#7a5b3f');chim.push([hx-5,hy,15]);box(lm,f,-5,7,0,2.4,9,2.4,'#7d746a');halo.push([hx+3,hy+9,6,34]);hull(lm,at(hx-24,hy+6,H(hx-24,hy+6)+3.6,.5),20,8,4.5,'#7a5636');for(const s of[-1,1])box(lm,at(hx-24+s*6,hy+6+s*3,H(hx-24,hy+6)-.5,.5),0,0,0,1.4,4.4,8,'#5b452d');
    for(const s of[0,1]){f=at(2240+s*16,y0-8,H(2240+s*16,y0-8),.1);for(const u of[-6,6])box(lm,f,u,0,0,.8,8,.8,'#5b4a38');box(lm,f,0,2.6,0,11.4,5,.3,s?'#7d8a80':'#a8a184')}
    /* причальный столб со знаками: мелом шлем, углём медведь */
    f=at(2316,y0-4,H(2316,y0-4)-1,-.15);box(lm,f,0,0,0,4.6,15,4.6,'#7a5b3f');box(lm,f,0,15,0,5.4,1,5.4,'#4a3624');wallMark((u,v,o=.7)=>f(u,v+8.4,1.9+o),'chalk',.62);{const k=lin('#16130f'),z=2.5;lm.quad(f(-1.5,2.6,z),f(1.5,2.6,z),f(1.3,5.6,z),f(-1.3,5.6,z),k);for(const s of[-1,1])lm.quad(f(s*1.2-.6,5.4,z),f(s*1.2+.6,5.4,z),f(s*1.2+.6,6.7,z),f(s*1.2-.6,6.7,z),k)}
    folk.push([2306,y0-9],[2309,y0-12],[2296,y0-14],[2322,y0-16]);
    /* фундаменты снесённых домов */
    for(const[x,y,a,u,w]of[[2190,560,.1,34,24],[2230,622,.08,28,22],[2186,690,.15,30,22],[2420,520,-.1,38,26],[2478,590,-.05,30,24],[2424,668,.05,34,22],[2510,700,-.12,28,24],[2262,480,.05,26,20]]){f=at(x,y,H(x,y)-1,a);for(let i=0;i<4;i++){const long=i%2===0,n=5,L=long?u:w;for(let j=0;j<n;j++){if(R()<.24)continue;const t=(j+.5)/n*L-L/2,s=i<2?-1:1;box(lm,f,long?t:s*u/2,0,long?s*w/2:t,long?L/n+.1:2.2,1.8+R()*R()*5,long?2.2:L/n+.1,pick(['#a39a8b','#8f8677','#b0a797']))}}if(R()<.5){box(lm,f,u*.3,0,-w*.3,5,11+R()*7,4,'#8a7466');box(lm,f,u*.3,1,-w*.3+2.1,2.6,3,.4,'#231d1a')}for(let i=0;i<6;i++)box(lm,f,(R()-.5)*u*1.2,0,(R()-.5)*w*1.2,1.6+R()*2,1.4+R(),1.6+R(),'#9b9182');if(R()<.6)trees.push([x+(R()-.5)*12,y+(R()-.5)*8,.4])}
    /* загон, пастух, кострище */
    f=at(2505,790,H(2505,790)-.5,-.1);for(let i=0;i<20;i++){const a=i/20*6.283;if(i===5)continue;box(lm,f,Math.cos(a)*20,0,Math.sin(a)*14,.9,5,.9,'#6b4d31');const e=a+.157;box(lm,at(...(q=>[q[0],q[2],q[1]])(f(Math.cos(e)*20,2.6,Math.sin(e)*14)),-.1+Math.atan2(Math.cos(e)*14,-Math.sin(e)*20)),0,0,0,5.8,.7,.5,'#7a5b3f')}gable(lm,f,8,0,-4,10,8,6,'#8a7a4e');folk.push([2478,770],[2388,612]);
    f=at(2368,588,H(2368,588));for(let i=0;i<7;i++){const a=i*.9;box(lm,f,Math.cos(a)*3,0,Math.sin(a)*3,1.4,1.2,1.4,'#7d746a')}box(glow,f,0,0,0,1.8,1.4,1.8,'#ff7a30');halo.push([2368,588,4,28])}
  /* доски с розыскными листами и знамёна с медведем на главных улицах */
  for(const[x,y,a]of[[2486,1898,.6],[2716,2068,-1.2],[2500,2092,.8],[3072,2032,0],[3258,2036,1.2],[1935,2432,1.4],[1106,2452,1.5],[1530,2066,.2],[1322,3386,0],[2028,3494,.2],[2622,3226,.1],[1862,960,0],[1262,1290,.5],[3000,1512,-.5],[3160,722,0],[2290,3130,0],[2782,2280,.3]])board(x,y,a);
  for(const[r,s,g]of[[0,46,10],[2,60,13],[1,70,11],[8,120,9],[12,150,10]]){const l=curve(GEO.ROADS[r].p);let acc=s*.6,o=1;for(let i=1;i<l.length;i++){const a=l[i-1],b=l[i],L=Math.hypot(b[0]-a[0],b[1]-a[1]);acc+=L;if(acc<s||!L)continue;acc=0;o=-o;const x=b[0]-(b[1]-a[1])/L*g*o,y=b[1]+(b[0]-a[0])/L*g*o;if(S(x,y)>8&&!canals.some((c,q)=>fCan[q][0](x,y,60)<c.w/2+4)&&Math.hypot(x-2600,y-2000)>120)bear(x,y,Math.atan2(b[1]-a[1],b[0]-a[0])+Math.PI/2)}}
  for(const s of[-1,1])bear(2600+s*58,1892,0);
  /* смытый мел на стене Белого Сердца: двое слуг с вёдрами */
  {const g=at(3534,2592,H(3530,2592),Math.PI/2+.05);wallMark((u,v,o=.7)=>g(u,v+2,o),'wet',1.6);folk.push([3527,2590],[3527,2597])}
  {const g=at(2252,3142,H(2252,3142)-1,0);box(lm,g,0,0,0,30,13,3,'#e0c79a');for(const s of[-1,1])wallMark((u,v,o=.7)=>g(u*s,v+2,s*(1.1+o)),'chalk',1.15)} /* стена напротив ворот Хлебного двора */
}

/* ---------- порт: набережные, причалы, склады, краны, стоянки ---------- */
const jibs=[];
function shore(l){ /* точка на набережной: s — метры вдоль берега, d — метры от кромки в сушу */
  const c=[0];for(let i=1;i<l.length;i++)c.push(c[i-1]+Math.hypot(l[i][0]-l[i-1][0],l[i][1]-l[i-1][1]));const L=c[c.length-1];
  const P=(s,d=0)=>{let i=1;while(i<l.length-1&&c[i]<s)i++;const a=l[i-1],b=l[i],p=mid(a,b,(s-c[i-1])/(c[i]-c[i-1])),q=l[Math.max(0,i-2)],r=l[Math.min(l.length-1,i+1)],t=Math.atan2(r[1]-q[1],r[0]-q[0]);return[p[0]-Math.sin(t)*d,p[1]+Math.cos(t)*d,t]};return{L,P}}
const QT=8.6;
function quay(l){const{L,P}=shore(l),n=Math.round(L/9),k=i=>P(L*i/n,-12),m=i=>P(L*i/n,-9.5),e=i=>P(L*i/n,25),v=(p,y)=>[p[0],y,p[1]];
  for(let i=0;i<n;i++){const c=jit('#a79e90',.05),c2=jit('#8d8477',.07);lm.quad(v(m(i),QT),v(m(i+1),QT),v(e(i+1),QT),v(e(i),QT),c);lm.quad(v(k(i),QT+.9),v(k(i+1),QT+.9),v(m(i+1),QT+.9),v(m(i),QT+.9),jit('#c9c0b0',.04));lm.quad(v(m(i),QT),v(m(i+1),QT),v(m(i+1),QT+.9),v(m(i),QT+.9),c2);lm.quad(v(k(i),QT+.9),v(k(i+1),QT+.9),v(k(i+1),-14),v(k(i),-14),c2);lm.quad(v(e(i),QT),v(e(i+1),QT),v(e(i+1),2),v(e(i),2),c2);if(i%2){const q=m(i);cyl(lm,at(q[0],q[1],QT),0,.4,0,1.1,1.4,2.6,6,'#3a3431')}}
  for(const i of[0,n])lm.quad(v(k(i),QT+.9),v(e(i),QT),v(e(i),-14),v(k(i),-14),jit('#8d8477',.05))}
/* длина причала: до мели, острова или глубокой воды */
function reach(x,y,a,m){let r=12;while(r<m&&r<400){const g=k=>[x+Math.cos(a)*(r+k),y+Math.sin(a)*(r+k)];if((r>30&&S(...g(40))>-24)||S(...g(8))>-2||shoals.some(p=>inP(...g(4),p)))break;r+=6}return r}
function jetty(x,y,a,L,w,c){const f=at(x,y,0,a),n=Math.round(L/6);for(let i=0;i<n;i++){const u=L*(i+.5)/n;box(lm,f,u,QT-1.6,0,L/n-.35,1.6,w,c);if(i%2)for(const s of[-1,1])box(lm,f,u,-12,s*(w/2-.4),2,QT+13.4,2,'#5b452d')}
  decks.push({x,y,c:Math.cos(a),s:Math.sin(a),L,w,top:()=>QT-.3});return f}
function cog(x,y,a,s,sail){const f=at(x,y,-2,a,s);hull(lm,f,46,16,11,'#7a5636');box(lm,f,-17,10,0,10,5,11,'#8a6242');box(lm,f,1,8,0,1.4,42,1.4,'#4c3724');box(lm,f,1,38,0,2.4,2.4,24,sail)}
function warship(x,y,a,s){ship(x,y,a,s,'#3b4a63',true);const f=at(x,y,-3,a,s);for(const z of[-1,1])for(let i=0;i<6;i++)box(lm,f,-26+i*8,7.5,z*(i===0||i===5?9.6:10.6),3,2.8,1.4,'#1d1a1c');box(lm,f,38,5,0,9,9,4,'#6a6a70');box(lm,f,-37,24,0,.8,14,.8,'#3a2a1c');box(lm,f,-42,31,0,9,6,.5,'#46607d')}
function cargo(x,y,a){const f=at(x,y,QT,a);for(let i=0;i<5;i++){const u=(R()-.5)*20,w=(R()-.5)*8;if(R()<.5)cyl(lm,f,u,0,w,1.7,1.7,4,7,pick(['#7a5636','#8d6a44']));else{const h=3+R()*3;box(lm,f,u,0,w,4+R()*3,h,4+R()*2,pick(['#a98452','#8f6f47','#c2a06c','#d9ccb0']))}}}
function crane(x,y,a){const f=at(x,y,QT,a);box(lm,f,0,0,0,11,2,11,'#8d8477');tower(lm,f,0,0,4.4,13,'#a98a5c','#5b4636',7,7,2);jibs.push([x,y,a])}
function depot(x,y,a,k){const wc=pick(['#cdb48a','#bfa27a','#d8c7a4','#b9ae9b','#a98d68']),h=14+R()*5,f=hall(x,y,a,k,24,h,10,wc,pick(['#5e7590','#54607c','#7b4a34','#5a4e48','#6b4a3a']),{n:0});for(let i=-1;i<2;i++)box(lm,f,i*k*.3,1,-12.2,7,8.5,.8,'#4a3626');for(let i=-1;i<2;i++)box(win,f,i*k*.3,h-3.6,-12.2,2.6,2.2,.6,'#fff');box(lm,f,0,h+1,-14,1.4,1.4,6,'#4c3724');box(lm,f,0,h-5,-16.4,2.6,2.6,2.6,'#a98452')}
function port(){
  GEO.QUAYS.forEach((l,q)=>{quay(l);const{L,P}=shore(l),n=[4,7,2,2][q],mil=q===0;
    for(let i=0;i<n;i++){const s=L*(i+.5)/n,p=P(s,-9),a=p[2]-Math.PI/2,len=reach(p[0],p[1],a,[150,175,100,120][q]),w=mil?17:14;
      if(len>30){const f=jetty(p[0],p[1],a,len,w,mil?'#9a8f80':pick(['#a88a60','#b3946a','#9c7f58']));
        const big=len>84,c=len-(big?44:26);let j=0;for(const z of[-1,1]){const d=w/2+(big?13:10),x=p[0]+Math.cos(a)*c-Math.sin(a)*d*z,y=p[1]+Math.sin(a)*c+Math.cos(a)*d*z;if(S(x,y)>-14)continue;const b=a+(R()<.5?Math.PI:0);
            if(mil)warship(x,y,b,.98);else if(big&&R()<.8)ship(x,y,b,.86+R()*.14,pick(['#efe6d2','#d8cfbd','#c9a58a','#b9c4c4']),true);else cog(x,y,b,1,pick(['#efe6d2','#c9a58a','#d8cfbd']));
            if(len>140&&!mil){const k=len-112,u=p[0]+Math.cos(a)*k-Math.sin(a)*(w/2+10)*z,v=p[1]+Math.sin(a)*k+Math.cos(a)*(w/2+10)*z;if(S(u,v)<-12)cog(u,v,b,.95,pick(['#efe6d2','#c9a58a','#d8cfbd']))}}
        for(let k=0;k<len/26;k++){const u=12+k*26,g=at(...(t=>[t[0],t[2],QT])(f(u,0,(k%2?1:-1)*w*.28)),a);box(lm,g,0,-.1,0,5,3+R()*2,3.4,pick(['#a98452','#8f6f47','#d9ccb0']));folk.push([p[0]+Math.cos(a)*(u+6),p[1]+Math.sin(a)*(u+6),0,QT-.2])}
        const e=f(len-3,QT,0);box(lm,f,len-3,QT,0,.8,10,.8,'#3a3230');box(win,f,len-3,QT+10,0,2,2.4,2,'#fff');halo.push([e[0],e[2],QT+11,30])}
      const g=P(s+15,2);crane(g[0],g[1],g[2]);if(!mil&&q===1){const g=P(s-19,2);crane(g[0],g[1],g[2])}
      for(const o of[-38,34]){const c=P(clamp(s+o,14,L-14),13);cargo(c[0],c[1],c[2])}
      for(let k=0;k<5;k++){const c=P(clamp(s+(R()-.5)*90,6,L-6),2+R()*18);folk.push([c[0],c[1],0,QT])}
      if(i<n-1&&!mil){const b=P(s+L/n/2,-20);if(S(b[0],b[1])<-9)hull(lm,at(b[0],b[1],-1.5,b[2]),32,12,6,'#7a5636')}}
    /* склады вторым рядом за улицей */
    if(q!==2)for(const row of q===1?[68,103]:[68])for(let s=24;s<L-18;s+=50){const c=P(s,row),k=(row>90?34:38)+R()*6;if(PORT.some(e=>Math.hypot(c[0]-e[0],c[1]-e[1])<e[2]+22))continue;if([-.5,0,.5].some(o=>{const t=P(clamp(s+o*k,0,L),row);return road(t[0],t[1])<11||S(t[0],t[1])<14||H(t[0],t[1])>22}))continue;depot(c[0],c[1],c[2],k)}
  });
  /* погрузочный двор между улицами: штабеля, повозки, навесы */
  for(let i=0;i<34;i++){const x=3800+R()*170,y=1150+R()*135;if(road(x,y)<14||GEO.QUAYS[1].length&&qd(x,y)<92||GEO.ROW.some(e=>Math.hypot(x-e[0],y-e[1])<26))continue;const z=R(),a=R()*.5+.4,f=at(x,y,H(x,y),a);if(z<.35)wagon(x,y,a+R(),R()<.5?'#e8dfcd':null);else if(z<.55)stall(x,y,a);else{const c=pick(['#a98452','#8f6f47','#c2a06c']);for(let k=0;k<5;k++)box(lm,f,(k%3)*5.4-5,k>2?4.4:0,0,5,4.2,5,c)}folk.push([x+7,y+4])}
  let p=PL('o13'),f; /* таможня: весы под навесом, часы пошлин на башне */
  {const a=1.68;f=hall(p.x,p.y,a,58,26,24,12,'#efe6d2','#46607d',{hip:1,n:7,r:2,sz:3.2,p:.8});tower(lm,f,0,0,8,46,'#efe6d2','#46607d',16,8);banner(f,25,34,-10,18,'#46607d');box(lm,f,0,0,-19,20,1.4,12,'#8d8477');for(const s of[-1,1])box(lm,f,s*8,1,-19,1,12,1,'#5b452d');box(lm,f,0,13,-19,18,1.2,1.2,'#5b452d');for(const s of[-1,1]){box(lm,f,s*5,6,-19,.3,7,.3,'#d8cfbd');box(lm,f,s*5,5,-19,5,1,5,'#8a6a45')}for(let i=0;i<6;i++)queue.push([p.x+24+i*3,p.y+18+(i%2)*3]);wagon(p.x+27,p.y-22,1.6,'#e8dfcd')}
  p=PL('o16'); /* портовый ряд: кабаки и ночлежка */
  GEO.ROW.forEach(([x,y,a],i)=>{f=hall(x,y,a,24,18,15+i%3*5,10,pick(['#d8b98a','#cfa978','#d9c3a0','#c9a07c']),pick(['#7b4a34','#94402f','#5a4e48','#6b3f33']),{n:3,p:1});box(lm,f,9,10,-10.5,.8,.8,4,'#3a2a1c');box(lm,f,9,6,-12,.6,4,4.4,pick(['#d2a12f','#4f7a82','#a8322e']));halo.push([x+Math.sin(a)*14,y-Math.cos(a)*14,8,34]);if(i%2)chim.push([x,y,28]);for(let k=0;k<3;k++)folk.push([x+Math.sin(a)*(14+k*2)+k*2-2,y-Math.cos(a)*(14+k*2)])});
  { /* военная гавань: два эллинга и ворота с медведями */
    const s=shore(GEO.SHEDS);for(const u of[.27,.76]){const c=s.P(s.L*u,8),a=c[2]+Math.PI/2;f=at(c[0],c[1],2,a);box(lm,f,2,-9,0,92,9.4,30,'#8d8477');for(let i=0;i<7;i++)for(const z of[-1,1])box(lm,f,-39+i*13.6,.4,z*13.6,2.4,25,2.4,'#6b4d31');gable(lm,f,2,25,0,94,34,12,'#54607c','#8d6d4c');hull(lm,at(...(t=>[t[0],t[2],4.4])(f(0,0,0)),a+Math.PI),70,20,15,'#8a6242')}
    p=PL('o14');bear(p.x-52,p.y-14,.1);bear(p.x-52,p.y+16,.1);for(const q of[[-46,-9],[-46,11],[-8,-30],[2,40]])guard(p.x+q[0],p.y+q[1])}
  { /* южные причалы: повозки для замковой кухни */
    p=PL('o15');wagon(p.x-14,p.y-8,.5,'#e8dfcd');wagon(p.x-22,p.y+14,1.9);stall(p.x-26,p.y+30,1.2)}
}

/* ---------- каналы: лента воды с каменными бортами ---------- */
function canal(){
  const wc=new T.Color(1,1,1);
  canals.forEach((c,n)=>{const l=c.l,q=[];for(let i=0;i<l.length;i++){const a=l[Math.max(0,i-1)],b=l[Math.min(l.length-1,i+1)],L=Math.hypot(b[0]-a[0],b[1]-a[1])||1;q.push([-(b[1]-a[1])/L,(b[0]-a[0])/L])}
    for(let i=1;i<l.length;i++){const a=l[i-1],b=l[i],m=mid(a,b);if(S(m[0],m[1])<1)continue;const A=q[i-1],B=q[i],w=c.w/2,hh=p=>Math.max(H(p[0],p[1]),0)+1.1,ya=hh(a),yb=hh(b),P=(p,n,k,y)=>[p[0]+n[0]*k,y,p[1]+n[1]*k];
      wat.quad(P(a,A,-w,ya),P(b,B,-w,yb),P(b,B,w,yb),P(a,A,w,ya),wc);if(canals.some((o,k)=>k!==n&&fCan[k][0](m[0],m[1],60)<o.w/2+c.w/2+3))continue;const k=jit(n===4?'#7d7358':'#b9ad97',.06);
      for(const s of[-1,1]){const o=w+4;lm.quad(P(a,A,s*w,ya+1.4),P(b,B,s*w,yb+1.4),P(b,B,s*o,yb+1.4),P(a,A,s*o,ya+1.4),k);lm.quad(P(a,A,s*o,ya+1.4),P(b,B,s*o,yb+1.4),P(b,B,s*o,yb-4),P(a,A,s*o,ya-4),k);lm.quad(P(a,A,s*w,ya+1.4),P(b,B,s*w,yb+1.4),P(b,B,s*w,yb-1),P(a,A,s*w,ya-1),k)}}});
  for(const[x,y,a,b]of GEO.BASINS){const f=at(x,y,H(x,y)+1.4),n=22;for(let i=0;i<n;i++){const t=i/n*6.2832,e=(i+1)/n*6.2832,k=jit('#b9ad97',.05);wat.tri(f(0,0,0),f(Math.cos(t)*a,0,Math.sin(t)*b),f(Math.cos(e)*a,0,Math.sin(e)*b),wc);lm.quad(f(Math.cos(t)*a,1,Math.sin(t)*b),f(Math.cos(e)*a,1,Math.sin(e)*b),f(Math.cos(e)*(a+5),1,Math.sin(e)*(b+5)),f(Math.cos(t)*(a+5),1,Math.sin(t)*(b+5)),k)}boat(x+a*.3,y,1,.6)}
}

/* ---------- деревья ---------- */
function forest(){
  const mw=1080,mh=990,c=document.createElement('canvas');c.width=mw;c.height=mh;const g=c.getContext('2d',{willReadFrequently:true}),s=mw/(B0.x1-B0.x0);
  g.fillStyle='#fff';g.fillRect(0,0,mw,mh);g.setTransform(s,0,0,s,-B0.x0*s,-B0.y0*s);g.fillStyle=g.strokeStyle='#000';g.fill(new Path2D(GEO.smooth(GEO.INSIDE,true)));g.lineJoin='round';
  g.lineWidth=60;g.stroke(new Path2D(GEO.smooth(GEO.INSIDE,true)));g.fill(new Path2D(GEO.smooth(kozh,true)));for(const r of GEO.ROADS){g.lineWidth=r.w+30;g.stroke(new Path2D(GEO.smooth(ext(r.p))))}
  for(const[x,y]of GEO.ESTATES){g.beginPath();g.ellipse(x,y,125,85,0,0,7);g.fill()}g.lineWidth=150;g.stroke(new Path2D(GEO.smooth(GEO.RAVINE)));g.lineWidth=60;g.stroke(new Path2D(GEO.smooth(GEO.MOAT)));g.beginPath();g.arc(90,1500,95,0,7);g.fill();g.beginPath();g.ellipse(785,2590,122,96,0,0,7);g.fill();
  const d=g.getImageData(0,0,mw,mh).data,free=(x,y)=>{const i=Math.floor((x-B0.x0)*s),j=Math.floor((y-B0.y0)*s);return i>=0&&j>=0&&i<mw&&j<mh&&d[(j*mw+i)*4]>200};
  const pts=[],N=low?3200:7600;let tries=0;
  while(pts.length<N&&tries++<N*14){const x=B0.x0+12+R()*(B0.x1-B0.x0-24),y=B0.y0+12+R()*(B0.y1-B0.y0-24);if(S(x,y)<16||!free(x,y))continue;const n=fbm(x/260+11,y/260);if(n<.535&&R()>.035)continue;const h=H(x,y),sl=Math.hypot(H(x+12,y)-h,H(x,y+12)-h)/12;if(sl>.75)continue;pts.push([x,y,.75+R()*.6,h>60?R()<.5:R()<.2])}
  for(const q of GEO.GARDENS)for(let i=0;i<q[2]*q[3]/330;i++){const a=R()*6.28,r=Math.sqrt(R())*.9;trees.push([q[0]+Math.cos(a)*q[2]*r,q[1]+Math.sin(a)*q[3]*r,.75])}
  for(let i=0;i<120;i++){const a=R()*6.28,r=232+R()*95,x=GEO.HILL[0]+Math.cos(a)*r,y=GEO.HILL[1]+Math.sin(a)*r;if(y>2320&&S(x,y)>12&&Math.abs(y-2560)>28&&!(y<2440&&x<3660))trees.push([x,y,.7])}
  for(let i=0;i<50;i++){const x=2130+R()*440,y=410+R()*400;if(S(x,y)>20&&i%2)trees.push([x,y,.6])}
  for(const t of trees)if(S(t[0],t[1])>6)pts.push([t[0],t[1],t[2]*(.6+R()*.25),R()<.16]);
  const O=new T.Object3D(),mk=(geo,list,cols)=>{const m=new T.InstancedMesh(geo,new T.MeshLambertMaterial({flatShading:true}),list.length);list.forEach((p,i)=>{const k=p[2];O.position.set(p[0]-CX,H(p[0],p[1])+(cols===FR?9*k:11*k),p[1]-CY);O.scale.set(k*(.85+R()*.3),k*(.85+R()*.45),k*(.85+R()*.3));O.rotation.set(0,R()*6.28,cols===FR?R()*.5:0);O.updateMatrix();m.setMatrixAt(i,O.matrix);m.setColorAt(i,jit(pick(cols),.14))});m.castShadow=m.receiveShadow=true;m.frustumCulled=false;scene.add(m)};
  const FR=['#c4511f','#d2702a','#b23a1e','#d99433','#a8432a','#c9822f','#8f2f22','#8c8b3a'],EV=['#2f4a38','#38563c','#294236'];
  mk(new T.IcosahedronGeometry(13,0),pts.filter(p=>!p[3]),FR);const cg=new T.ConeGeometry(9,30,6);mk(cg,pts.filter(p=>p[3]),EV)}

/* ---------- люди и гвардия ---------- */
function people(){
  const O=new T.Object3D(),mk=(list,geo,mat,dy,col)=>{const m=new T.InstancedMesh(geo,mat,list.length);list.forEach((p,i)=>{O.position.set(p[0]-CX,(p[3]??H(p[0],p[1]))+dy,p[1]-CY);O.rotation.set(0,i,0);O.updateMatrix();m.setMatrixAt(i,O.matrix);if(col)m.setColorAt(i,jit(p[2]?'#8b8d90':pick(['#5a4636','#6e3f33','#42505a','#7a6a4a','#e0d6c4','#4a5a40'])))});m.castShadow=true;m.frustumCulled=false;scene.add(m)};
  for(let i=folk.length-1;i>0;i--){const j=Math.floor(R()*(i+1));[folk[i],folk[j]]=[folk[j],folk[i]]}
  for(const[l,sh]of[[folk,[.7,1,.45,0]],[queue,[1,.45,0,0]]]){mk(l,new T.ConeGeometry(1.7,6.5,5),new T.MeshLambertMaterial({flatShading:true}),3.2,true);still.push([scene.children[scene.children.length-1],l.length,sh])}
  mk(guards,new T.CylinderGeometry(1.9,2.6,9,6),new T.MeshLambertMaterial({color:lin('#2b2a2e'),flatShading:true}),4.5);
  mats.armor=new T.MeshBasicMaterial({color:'#ff8a2a'});mk(guards,new T.CylinderGeometry(2.35,2.45,1.5,6),mats.armor,6);
  for(const g of guards)halo.push([g[0],g[1],6,22,1])}

/* ---------- дым и сияние ---------- */
const smoke=[];let puffs=[],halos=[];
function soft(a,b){const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d'),r=g.createRadialGradient(32,32,2,32,32,32);r.addColorStop(0,a);r.addColorStop(.5,b);r.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=r;g.fillRect(0,0,64,64);return new T.CanvasTexture(c)}
function fx(){
  const st=soft('rgba(255,255,255,.75)','rgba(255,255,255,.3)');
  for(const[x,y,h,k]of smoke)for(let i=0;i<7;i++){const m=new T.Sprite(new T.SpriteMaterial({map:st,color:lin(k>=1?'#6d6762':'#a49d95'),transparent:true,depthWrite:false}));m.userData={x:x-CX,z:y-CY,y:H(x,y)+h,k,t:i/7};scene.add(m);puffs.push(m)}
  const ht=soft('rgba(255,170,80,.9)','rgba(255,110,20,.25)');mats.halo=new T.SpriteMaterial({map:ht,transparent:true,depthWrite:false,blending:T.AdditiveBlending,opacity:.2});
  for(const[x,y,h,s]of halo){const m=new T.Sprite(mats.halo);m.position.set(x-CX,Math.max(H(x,y),0)+h,y-CY);m.scale.set(s,s,1);scene.add(m);halos.push(m)}
  hearths();mats.lamp.map=mats.halo.map;const lp=new T.Points(lampG,mats.lamp);lp.frustumCulled=false;scene.add(lp);mats.far.map=mats.halo.map;const fp=new T.Points(farG,mats.far);fp.frustumCulled=false;scene.add(fp);moving();tick(0)}
function tick(t){for(const m of puffs){const d=m.userData,p=(d.t+t*.035)%1,s=(16+p*85)*(.45+d.k*.55);m.position.set(d.x+p*p*150*d.k,d.y+p*150*(.5+d.k*.5),d.z+p*120*d.k);m.scale.set(s,s,1);m.material.opacity=(p<.1?p*10:1-p)*(.62*Math.min(1,.5+d.k*.5))}move(t);mats.puff.uniforms.t.value=t;if(mats.wn){mats.wn.offset.set(t*.004,t*.006)}}

/* ---------- море и срез макета ---------- */
function sea(){
  const n=128,c=document.createElement('canvas');c.width=c.height=n;const g=c.getContext('2d'),im=g.createImageData(n,n),h=(x,y)=>{const a=x/n*6.2832,b=y/n*6.2832;return Math.sin(a*3+Math.sin(b*2)*1.3)+Math.sin(b*4+Math.sin(a*3)*1.1)*.8+Math.sin(a*5+b*3)*.5+Math.sin(a*7-b*6)*.3};
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){const k=(j*n+i)*4;im.data[k]=128+(h(i-1,j)-h(i+1,j))*70;im.data[k+1]=128+(h(i,j-1)-h(i,j+1))*70;im.data[k+2]=255;im.data[k+3]=255}g.putImageData(im,0,0);
  const t=new T.CanvasTexture(c);t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(26,24);t.anisotropy=4;mats.wn=t;
  mats.water=new T.MeshPhongMaterial({color:lin('#2f86a4'),specular:lin('#8fb8c4'),shininess:60,normalMap:t,normalScale:new T.Vector2(.35,.35),transparent:true,opacity:.8});
  const w=B0.x1-B0.x0,l=B0.y1-B0.y0,m=new T.Mesh(new T.PlaneGeometry(w,l),mats.water);m.rotation.x=-Math.PI/2;m.position.set((B0.x0+B0.x1)/2-CX,0,(B0.y0+B0.y1)/2-CY);m.receiveShadow=true;m.renderOrder=1;scene.add(m);
  mats.canal=new T.MeshLambertMaterial({color:lin('#2d7089'),side:T.DoubleSide,flatShading:true});wat.mesh(mats.canal,false).receiveShadow=true;
  /* срез: порода, над ней вода */
  const e=new Bld(),v=new Bld(),D=-95,a=[];for(let i=0;i<NX;i++)a.push([B0.x0+i*dx,B0.y1]);for(let j=NY-1;j>=0;j--)a.push([B0.x1,B0.y0+j*dy]);for(let i=NX-1;i>=0;i--)a.push([B0.x0+i*dx,B0.y0]);for(let j=0;j<NY;j++)a.push([B0.x0,B0.y0+j*dy]);
  const k1=lin('#6b5842'),k2=lin('#443830'),k3=lin('#2c2624'),kw=new T.Color(1,1,1);
  for(let i=1;i<a.length;i++){const p=a[i-1],q=a[i];if(p[0]===q[0]&&p[1]===q[1])continue;const hp=H(p[0],p[1]),hq=H(q[0],q[1]),P=(o,y)=>[o[0],y,o[1]],b1=o=>lerp(o,D,.22)+noise(p[0]/60+p[1]/60,2)*3,b2=o=>lerp(o,D,.6);
    e.quad(P(p,hp),P(q,hq),P(q,b1(hq)),P(p,b1(hp)),k1);e.quad(P(p,b1(hp)),P(q,b1(hq)),P(q,b2(hq)),P(p,b2(hp)),k2);e.quad(P(p,b2(hp)),P(q,b2(hq)),P(q,D),P(p,D),k3);if(hp<0||hq<0)v.quad(P(p,0),P(q,0),P(q,Math.min(hq,0)),P(p,Math.min(hp,0)),kw)}
  e.mesh(new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,flatShading:true}),false);v.mesh(new T.MeshLambertMaterial({color:lin('#2f86a4'),transparent:true,opacity:.7,side:T.DoubleSide,flatShading:true}),false)}

/* ---------- движение: прохожие, телеги, дозоры, лодки, корабль, чайки ---------- */
const decks=[];
function deckH(x,y){let h=Math.max(H(x,y),1);for(const d of decks){const dx=x-d.x,dy=y-d.y,u=dx*d.c+dy*d.s,w=-dx*d.s+dy*d.c;if(u>=-2&&u<=d.L+2&&Math.abs(w)<d.w/2)h=Math.max(h,d.top(clamp(u/d.L,0,1))+.3)}return h}
function track(l){ /* ломаная с шагом 6 м: точки, высоты, направление */
  const p=[];for(let i=1;i<l.length;i++){const a=l[i-1],b=l[i],L=Math.hypot(b[0]-a[0],b[1]-a[1]),n=Math.max(1,Math.round(L/6));for(let k=0;k<n;k++)p.push(mid(a,b,k/n))}p.push(l[l.length-1]);
  let L=0;const o=p.map((q,i)=>{const a=p[Math.max(0,i-1)],b=p[Math.min(p.length-1,i+1)];if(i)L+=Math.hypot(q[0]-p[i-1][0],q[1]-p[i-1][1]);return[q[0],deckH(q[0],q[1]),q[1],Math.atan2(b[1]-a[1],b[0]-a[0])]});return{o,L,k:(o.length-1)/L}}
const tp=[0,0,0,0];function along(t,s,side){ /* туда и обратно; side — сдвиг от оси улицы */
  s=((s%(2*t.L))+2*t.L)%(2*t.L);const back=s>t.L;if(back)s=2*t.L-s;const u=s*t.k,i=Math.min(t.o.length-2,u|0),f=u-i,a=t.o[i],b=t.o[i+1],r=a[3]+(back?Math.PI:0),q=back?-side:side;
  tp[0]=lerp(a[0],b[0],f)-Math.sin(a[3])*q;tp[1]=lerp(a[1],b[1],f);tp[2]=lerp(a[2],b[2],f)+Math.cos(a[3])*q;tp[3]=r;return tp}
const geoOf=fn=>{const b=new Bld();fn(b,at(CX,CY,0));const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(b.p,3));g.setAttribute('color',new T.Float32BufferAttribute(b.c,3));return g};
let movers=[],MO=null,tod=1,upd=[];
const TW=[.75,1,.55,0],TC=[1,1,.35,0]; /* доля прохожих и телег по времени суток */
function inst(geo,mat,n,fn,share){const m=new T.InstancedMesh(geo,mat,n);m.frustumCulled=false;m.castShadow=false;scene.add(m);movers.push({m,n,fn,share});return m}
let shipG=null;function moving0(){const old=lm.p.length,oc=lm.c.length;ship(CX,CY,0,1.15,'#efe6d2',false);const sg=new T.BufferGeometry();sg.setAttribute('position',new T.Float32BufferAttribute(lm.p.splice(old),3));sg.setAttribute('color',new T.Float32BufferAttribute(lm.c.splice(oc),3));shipG=sg}
function moving(){MO=new T.Object3D();const R0=GEO.ROADS.map(r=>curve(ext(r.p))),rv=l=>l.slice().reverse(),B=GEO.BRIDGES;
  const pierT=decks.filter(d=>d.L>60&&d.w>=14&&d.x>3700).map(d=>[[d.x-d.c*14,d.y-d.s*14],[d.x+d.c*(d.L-6),d.y+d.s*(d.L-6)]]);
  const tr=[R0[0].concat(R0[1]),R0[2].slice(0,-1),rv(R0[4]).slice(0,0).concat(R0[4],[[1880,888]],rv(R0[15])),R0[5],R0[6],R0[7].concat(R0[8]),R0[9],R0[10],R0[11],R0[12],R0[13],R0[18].concat(R0[19]),rv(R0[21]).concat(R0[20]),R0[23],R0[24],R0[16].concat(R0[9].slice(0,12)),R0[29],R0[29],R0[26],R0[27],R0[32],R0[28],R0[33],...pierT].map(l=>track(l.filter(q=>(S(q[0],q[1])>3||deckH(q[0],q[1])>Math.max(H(q[0],q[1]),1)+.2)&&q[0]>B0.x0+25&&q[1]>B0.y0+25&&q[1]<B0.y1-25&&q[0]<B0.x1-25)));
  const wt=[5,4,4,2,3,5,5,5,4,3,1.5,2.5,2.5,2,1,1.5,5,4,1.5,1.5,1.5,1.5,1,...pierT.map(()=>1)],W=[];wt.forEach((w,i)=>{for(let k=0;k<w*2;k++)W.push(i)});
  const lam=new T.MeshLambertMaterial({flatShading:true}),vc=new T.MeshLambertMaterial({vertexColors:true,flatShading:true,side:T.DoubleSide});
  /* прохожие */
  const n=low?300:960,wk=Array.from({length:n},()=>{const i=pick(W);return{t:tr[i],s:R()*tr[i].L*2,v:(3.2+R()*3)*(R()<.5?1:-1),q:(R()-.5)*11,f:R()*6}});
  const wm=inst(new T.ConeGeometry(1.7,6.5,5),lam,n,(i,t)=>{const w=wk[i],p=along(w.t,w.s+t*w.v,w.q);MO.position.set(p[0]-CX,p[1]+3.3+Math.abs(Math.sin(t*5+w.f))*.5,p[2]-CY);MO.rotation.set(0,p[3],0)},TW);
  for(let i=0;i<n;i++)wm.setColorAt(i,jit(pick(['#5a4636','#6e3f33','#42505a','#7a6a4a','#e0d6c4','#4a5a40','#8a3f34','#3f5f70'])));
  /* телеги с лошадью */
  const cart=geoOf((b,f)=>{box(b,f,-3,2.2,0,10,1,6,'#6b4d31');box(b,f,-3,3.2,0,8.6,3,5,'#cdb27a');for(const u of[-6,0])for(const w of[-3.4,3.4])box(b,f,u,0,w,3.4,3.4,.7,'#4a3624');box(b,f,6.5,2.8,0,6.5,3.2,2.6,'#6a4a32');for(const u of[4.4,8.6])for(const w of[-.8,.8])box(b,f,u,0,w,.8,3,.8,'#4a3222');box(b,f,10.4,4.6,0,1.8,3.6,1.6,'#6a4a32');box(b,f,1,3.4,0,1.6,5,1.8,'#42505a')});
  const nc=low?26:78,ck=Array.from({length:nc},()=>{const i=pick([0,2,5,5,6,7,7,8,9,16,16,20,21,18]);return{t:tr[i],s:R()*tr[i].L*2,v:(4+R()*2)*(R()<.5?1:-1),q:3.6}});
  inst(cart,vc,nc,(i,t)=>{const w=ck[i],p=along(w.t,w.s+t*w.v,w.v>0?w.q:w.q);MO.position.set(p[0]-CX,p[1],p[2]-CY);MO.rotation.set(0,-p[3]+(w.v<0?Math.PI:0),0)},TC);
  /* дозоры медведей: по двое, ночью светятся */
  const pr=[0,1,3,4,5,6,7,8,9,10,11,12,13,6,7,5],pk=[];pr.forEach(i=>{const s=R()*tr[i].L*2,v=4.2;for(const q of[-2.4,2.4])pk.push({t:tr[i],s,v,q})});
  const pf=(dy)=>(i,t)=>{const w=pk[i],p=along(w.t,w.s+t*w.v,w.q);MO.position.set(p[0]-CX,p[1]+dy,p[2]-CY);MO.rotation.set(0,-p[3],0)};
  inst(new T.CylinderGeometry(2,2.7,9.4,6),new T.MeshLambertMaterial({color:lin('#2b2a2e'),flatShading:true}),pk.length,pf(4.7));inst(new T.CylinderGeometry(2.45,2.55,1.7,6),mats.armor,pk.length,pf(6.2));
  const hp=new Float32Array(pk.length/2*3),hg=new T.BufferGeometry();hg.setAttribute('position',new T.BufferAttribute(hp,3));mats.watch=new T.PointsMaterial({map:mats.halo.map,size:58,transparent:true,depthWrite:false,blending:T.AdditiveBlending,opacity:0});const hm=new T.Points(hg,mats.watch);hm.frustumCulled=false;scene.add(hm);
  upd.push(t=>{for(let i=0;i<pk.length;i+=2){const w=pk[i],p=along(w.t,w.s+t*w.v,0),k=i/2*3;hp[k]=p[0]-CX;hp[k+1]=p[1]+7;hp[k+2]=p[2]-CY}hg.attributes.position.needsUpdate=true});
  /* лодки на реке и два перевоза */
  const skiff=geoOf((b,f)=>{hull(b,f,24,9,5,'#7a5636');box(b,f,-5,4,0,1.8,6,2,'#42505a')}),barge=geoOf((b,f)=>{box(b,f,0,-.5,0,24,3,12,'#8d6f4c');for(const s of[-1,1])box(b,f,0,2.5,s*5.6,24,2,.8,'#6b4d31');for(let i=0;i<5;i++)box(b,f,-7+i*3.4,2.5,(i%2)*3-1.5,1.8,5.4,1.8,pick(['#5a4636','#6e3f33','#e0d6c4','#4a5a40']))});
  const rt=track(river.filter(q=>q[0]>-380&&(q[0]<1080||q[1]>1500)));for(const q of rt.o)q[1]=-.6;const nb=low?7:14,bk=Array.from({length:nb},(_,i)=>({s:rt.L*2*(i+R()*.6)/nb,v:5+R()*3,q:10+R()*12,k:.6+R()*.35}));
  inst(skiff,vc,nb,(i,t)=>{const w=bk[i],p=along(rt,w.s+t*w.v,w.q);MO.position.set(p[0]-CX,-.7+Math.sin(t*1.2+i)*.25,p[2]-CY);MO.rotation.set(0,-p[3],0);MO.scale.setScalar(w.k)},[1,1,.6,0]);
  inst(barge,vc,GEO.FERRIES.length,(i,t)=>{const[x,y,v]=GEO.FERRIES[i],c=tod===3?1:Math.sin(t*.11+i*2),k=clamp(c*1.5,-1,1)*42;MO.position.set(x+(v?0:k)-CX,.2,y+(v?k:0)-CY);MO.rotation.set(0,v?Math.PI/2:0,0)});
  /* корабль приходит в гавань и уходит */
  const hb=track(curve([[3990,2330],[4180,2170],[4330,2080],[4350,1880],[4340,1700],[4250,1560],[4300,1430]]));for(const q of hb.o)q[1]=-.6;const nh=low?3:7;
  inst(skiff,vc,nh,(i,t)=>{const p=along(hb,hb.L*2*i/nh+t*(6+i%3),8);MO.position.set(p[0]-CX,-.7+Math.sin(t*1.2+i)*.25,p[2]-CY);MO.rotation.set(0,-p[3],0);MO.scale.setScalar(.7)},[1,1,.6,0]);
  const jib=geoOf((b,f)=>{box(b,f,0,20,0,2.2,9,2.2,'#4c3724');for(let i=0;i<8;i++)box(b,f,2+i*2.7,20.5+i*1.5,0,3.2,1.5,1.5,'#6b4d31');box(b,f,-5,20,0,9,1.6,1.6,'#6b4d31');box(b,f,-9,18,0,3.4,4,3.4,'#8d8477');box(b,f,22.6,11,0,.35,20,.35,'#d8cfbd');box(b,f,22.6,6.6,0,5,4.4,4.4,'#a98452')});
  inst(jib,vc,jibs.length,(i,t)=>{const j=jibs[i],c=tod===3?.4:Math.sin(t*.16+i*1.7);MO.position.set(j[0]-CX,QT,j[1]-CY);MO.rotation.set(0,-(j[2]-Math.PI/2+c*1.25),0)});
  const sg=shipG;const sh=new T.Mesh(sg,vc);sh.castShadow=false;scene.add(sh);
  const sp=track(curve([[4880,2950],[4640,2860],[4420,2640],[4290,2480],[4160,2400],[4040,2370],[3960,2360]]));
  const sh2=new T.Mesh(sg,vc);sh2.castShadow=false;scene.add(sh2);const sp2=track(curve([[4890,1330],[4700,1440],[4500,1500],[4370,1520]]));
  for(const[m,sp_,o]of[[sh,sp,70],[sh2,sp2,165]])upd.push(t=>{const c=(t*1+o)%230,run=80,s=c<run?ss(0,1,c/run):c<115?1:c<195?1-ss(0,1,(c-115)/run):0,p=along(sp_,Math.min(s,.9999)*sp_.L,0),turn=c<run?0:c<115?ss(run+8,112,c)*Math.PI:c<195?Math.PI:Math.PI*(1-ss(198,228,c))+0;m.position.set(p[0]-CX,Math.sin(t*.9)*.6,p[2]-CY);m.rotation.set(Math.sin(t*.7)*.02,-p[3]+turn,0)});
  /* козы на пустыре пасутся и переходят с места на место */
  const goat=geoOf((b,f)=>{box(b,f,0,2,0,4.6,2.4,1.9,'#e9e2d2');for(const u of[-1.7,1.7])for(const w of[-.6,.6])box(b,f,u,0,w,.5,2.1,.5,'#6b5c48');box(b,f,2.8,3.4,0,1.7,1.7,1.2,'#ddd2bb');for(const w of[-.4,.4])box(b,f,2.5,5,w,.3,1.5,.3,'#4a3f33');box(b,f,-2.5,3.8,0,.7,.9,.5,'#cfc4ac')});
  const gt=Array.from({length:18},(_,i)=>{const c=[[2360,480],[2350,660],[2470,640],[2230,740]][i%4];return{x:c[0]+(R()-.5)*60,y:c[1]+(R()-.5)*44,r:4+R()*13,a:R()*6.3,v:.05+R()*.06,s:.85+R()*.4}});
  inst(goat,vc,gt.length,(i,t)=>{const g=gt[i],p=g.a+t*g.v+Math.sin(t*g.v*4+g.a)*.5,x=g.x+Math.cos(p)*g.r,y=g.y+Math.sin(p)*g.r;MO.position.set(x-CX,H(x,y),y-CY);MO.rotation.set(0,-p-Math.PI/2,0);MO.scale.setScalar(g.s)},[.7,1,1,0]);
  /* ночной обмен: корзины на верёвках со стены Дроу-Крайса и люди внизу */
  const bk4=[470,540,612,690,760].map(y=>{let b=null,m=1e9;for(let i=1;i<drow.length;i++)for(let k=0;k<6;k++){const p=mid(drow[i-1],drow[i],k/6),d=Math.abs(p[1]-y)+Math.max(0,2050-p[0])*9;if(d<m){m=d;b=p}}return[b[0]+7,b[1],H(b[0]+7,b[1])]});
  inst(geoOf((b,f)=>{box(b,f,0,0,0,3.4,2.6,3.4,'#b98a4a');box(b,f,0,2.6,0,2.2,1,2.2,'#e6dcc2')}),vc,5,(i,t)=>{const q=bk4[i];MO.position.set(q[0]-CX,q[2]+1+(.5+.5*Math.sin(t*.3+i*1.4))*9,q[1]-CY);MO.rotation.set(0,Math.sin(t*.6+i)*.4,0)},[0,0,0,1]);
  inst(geoOf((b,f)=>{box(b,f,0,0,0,.35,1,.35,'#d8cfbd')}),vc,5,(i,t)=>{const q=bk4[i],h=3.6+(.5+.5*Math.sin(t*.3+i*1.4))*9;MO.position.set(q[0]-CX,q[2]+h,q[1]-CY);MO.rotation.set(0,0,0);MO.scale.set(1,Math.max(.2,15-h),1)},[0,0,0,1]);
  inst(new T.ConeGeometry(1.7,6.5,5),new T.MeshLambertMaterial({color:lin('#4a5560'),flatShading:true}),10,(i,t)=>{const q=bk4[i>>1],x=q[0]+4+(i%2)*3,y=q[1]+(i%2?3:-1);MO.position.set(x-CX,H(x,y)+3.2,y-CY);MO.rotation.set(0,i,0)},[0,0,0,1]);
  inst(new T.BoxGeometry(1.5,2,1.5),new T.MeshBasicMaterial({color:'#ffc060'}),5,(i,t)=>{const q=bk4[i],x=q[0]+6,y=q[1]+1;MO.position.set(x-CX,H(x,y)+1.2,y-CY);MO.rotation.set(0,0,0)},[0,0,0,1]);
  /* чайки над портом и рыбачьей пристанью */
  const gg=new T.BufferGeometry();gg.setAttribute('position',new T.Float32BufferAttribute([0,0,-1.6,0,0,1.6,-6,2,.4,0,0,1.6,0,0,-1.6,6,2,.4],3));gg.computeVertexNormals();
  const ng=low?18:46,gk=Array.from({length:ng},()=>{const h=pick([[4060,2120],[3700,3500],[3880,1900],[4250,2350],[3660,3420],[4280,1320]]);return{x:h[0]+(R()-.5)*160,y:h[1]+(R()-.5)*160,r:30+R()*110,h:40+R()*60,v:(.16+R()*.2)*(R()<.5?1:-1),a:R()*6.3}});
  inst(gg,new T.MeshBasicMaterial({color:'#f4f2ec',side:T.DoubleSide}),ng,(i,t)=>{const g=gk[i],a=g.a+t*g.v;MO.position.set(g.x+Math.cos(a)*g.r-CX,g.h+Math.sin(t*.5+g.a)*6,g.y+Math.sin(a)*g.r-CY);MO.rotation.set(0,-a+(g.v>0?0:Math.PI),(g.v>0?1:-1)*.25);MO.scale.set(1,1+Math.sin(t*7+g.a)*.9,1)},[1,1,.5,0])}
function move(t){for(const o of movers){const n=o.share?Math.round(o.n*o.share[tod]):o.n;o.m.visible=n>0;o.m.count=n;if(!n)continue;for(let i=0;i<n;i++){MO.scale.set(1,1,1);o.fn(i,t);MO.updateMatrix();o.m.setMatrixAt(i,MO.matrix)}o.m.instanceMatrix.needsUpdate=true}for(const f of upd)f(t)}

/* печной дым одним облаком точек */
function hearths(){const p=[],q=[],N=low?4:6;for(const[x,y,h]of chim)for(let i=0;i<N;i++){p.push(x-CX,H(x,y)+h,y-CY);q.push(i/N+(x*7%10)/50,.7+((x*13+y*7)%10)/14)}const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('q',new T.Float32BufferAttribute(q,2));
  mats.puff=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{t:{value:0},o:{value:.4},c:{value:new T.Color('#cfc8be')},s:{value:1}},vertexShader:'attribute vec2 q;uniform float t,s;varying float a;void main(){float p=fract(q.x+t*.045);vec3 v=position+vec3(p*p*46.,p*62.*q.y,p*38.);a=smoothstep(0.,.12,p)*(1.-p);vec4 m=modelViewMatrix*vec4(v,1.);gl_Position=projectionMatrix*m;gl_PointSize=(7.+p*30.)*q.y*s/-m.z;}',fragmentShader:'uniform vec3 c;uniform float o;varying float a;void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(c,(1.-smoothstep(.1,1.,d))*a*o);}'});
  const m=new T.Points(g,mats.puff);m.frustumCulled=false;m.renderOrder=3;scene.add(m)}
/* фонари на главных улицах: вечером и ночью */
function lampposts(){const p=[],lamp=new Bld();for(const i of[0,1,2,3,4,6,8,10,12,13,18,20,23,26,27,28,29,30,32]){const l=curve(GEO.ROADS[i].p);let acc=0,o=1;for(let k=1;k<l.length;k++){const a=l[k-1],b=l[k],L=Math.hypot(b[0]-a[0],b[1]-a[1]);acc+=L;if(acc<52||!L)continue;acc=0;o=-o;const g=GEO.ROADS[i].w/2+1,x=b[0]-(b[1]-a[1])/L*g*o,y=b[1]+(b[0]-a[0])/L*g*o;if(S(x,y)<8)continue;const f=at(x,y,H(x,y));box(lm,f,0,0,0,.8,10,.8,'#3a3230');box(win,f,0,10,0,1.9,2.4,1.9,'#fff');p.push(x-CX,H(x,y)+11,y-CY)}}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));mats.lamp=new T.PointsMaterial({size:46,transparent:true,depthWrite:false,blending:T.AdditiveBlending,opacity:0,color:lin('#ffcf90')});lampG=g;
  const q=[],e=low?90:54;for(let i=0;i<win.p.length;i+=18*e/6)q.push(win.p[i],win.p[i+1]+1.5,win.p[i+2]);const g2=new T.BufferGeometry();g2.setAttribute('position',new T.Float32BufferAttribute(p.concat(q),3));mats.far=new T.PointsMaterial({size:low?4.5:6,sizeAttenuation:false,transparent:true,depthWrite:false,blending:T.AdditiveBlending,opacity:0,color:lin('#ffc978')});farG=g2}
let lampG=null,farG=null; /* издали окна и фонари видны точками */

/* ---------- четыре времени суток ---------- */
const mk4=(sun,si,sky,gr,hi,win,ha,ex,wat,can,ve,pos,lamp,watch,puff,pc)=>({sun:lin(sun),si,sky:lin(sky),gr:lin(gr),hi,win:lin(win),ha,ex,wat:lin(wat),can:lin(can),ve,pos,lamp,watch,puff,pc:lin(pc)});
const TODS=[mk4('#ffc79a',1.35,'#a9bcd8','#8a7468',.66,'#8a6c48',.3,1,'#2b6480','#2a637c',.5,[3300,1500,1250],.12,.15,.62,'#e6dccf'),
 mk4('#ffdcab',1.62,'#9fbfe0','#7d6a55',.62,'#3a3230',.16,1,'#1c5f7d','#235f7a',.42,[-3000,2500,1700],0,0,.34,'#cfc8be'),
 mk4('#ffae78',1.22,'#8e90ba','#5c4a52',.62,'#ffb350',.6,1,'#2a4f74','#2b4c68',.65,[-3500,1050,600],.7,.45,.5,'#b9a09a'),
 mk4('#7f9fd6',.42,'#3f5788','#231f33',.5,'#ffc463',.95,1.02,'#17405e','#173c56',.8,[-3000,2500,1700],.85,1,.22,'#5a6278')];
function light(a,b,k,renderer){const A=TODS[a],B=TODS[b],m=(o,p)=>o.copy(A[p]).lerp(B[p],k),n=p=>lerp(A[p],B[p],k);m(sun.color,'sun');sun.intensity=n('si');m(hemi.color,'sky');m(hemi.groundColor,'gr');hemi.intensity=n('hi');m(mats.win.color,'win');mats.halo.opacity=n('ha');mats.veil.opacity=n('ve');m(mats.water.color,'wat');m(mats.canal.color,'can');renderer.toneMappingExposure=n('ex');mats.lamp.opacity=n('lamp');mats.far.opacity=n('lamp')*.95;mats.watch.opacity=n('watch');mats.puff.uniforms.o.value=n('puff');m(mats.puff.uniforms.c.value,'pc');
  const t=k<.5?a:b,ps=TODS[t].pos;if(t!==tod||sun.position.x!==ps[0]){tod=t;sun.position.set(...ps);renderer.shadowMap.needsUpdate=true;crowd()}}
/* стоящие люди: очереди утром, толпа днём, ночью никого */
let still=[];function crowd(){for(const[m,n,s]of still){m.count=Math.round(n*s[tod]);m.visible=m.count>0}}

/* ---------- свет ---------- */
const sun=new T.DirectionalLight('#fff',1),hemi=new T.HemisphereLight('#fff','#888',1);
sun.position.set(-3000,2500,1700);sun.castShadow=true;sun.shadow.mapSize.set(low?2048:4096,low?2048:4096);
Object.assign(sun.shadow.camera,{left:-3500,right:3500,top:3000,bottom:-3000,near:200,far:9000});sun.shadow.bias=-.0009;scene.add(sun,hemi);

/* ---------- порядок сборки ---------- */
const steps=[['Поднимаю рельеф',terrain],['Строю кварталы',city],['Ставлю стены и мосты',()=>{walls();bridges();canal()}],['Возвожу Белое Сердце',places],['Заселяю дворы и рынки',daily],['Строю порт',port],['Сажаю лес',forest],['Выпускаю людей на улицы',()=>{people();
  mats.hs=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,flatShading:true});moving0();lampposts();hs.mesh(mats.hs);lm.mesh(mats.hs);mats.win=new T.MeshBasicMaterial({color:'#fff',side:T.DoubleSide});win.mesh(mats.win,false);winD.mesh(new T.MeshLambertMaterial({color:lin('#352e2e'),side:T.DoubleSide}),false);
  mats.glow=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});glow.mesh(mats.glow,false);mats.veil=new T.MeshBasicMaterial({color:lin('#ff8a2a'),transparent:true,opacity:.5,side:T.DoubleSide,depthWrite:false});veil.mesh(mats.veil,false).renderOrder=2;dye.mesh(new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,flatShading:true}),false);sea();fx();mats.win.color.set('#fff')}]];

/* лента поверх рельефа: маршруты и линии Мастера */
function ribbon(l,w,color,o={}){const p=[],pt=[];for(let i=1;i<l.length;i++){const L=Math.hypot(l[i][0]-l[i-1][0],l[i][1]-l[i-1][1]),n=Math.max(1,Math.ceil(L/12));for(let k=0;k<n;k++)pt.push(mid(l[i-1],l[i],k/n))}pt.push(l[l.length-1]);
  const nn=pt.map((_,i)=>{const a=pt[Math.max(0,i-1)],b=pt[Math.min(pt.length-1,i+1)],L=Math.hypot(b[0]-a[0],b[1]-a[1])||1;return[-(b[1]-a[1])/L*w/2,(b[0]-a[0])/L*w/2]}),y=q=>Math.max(H(q[0],q[1]),6)+5;
  for(let i=1;i<pt.length;i++){if(o.dash&&i%3===0)continue;const a=pt[i-1],b=pt[i],A=nn[i-1],B=nn[i],v=(q,n,s)=>[q[0]+n[0]*s-CX,y(q),q[1]+n[1]*s-CY];p.push(...v(a,A,-1),...v(b,B,-1),...v(b,B,1),...v(a,A,-1),...v(b,B,1),...v(a,A,1))}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));const m=new T.Mesh(g,new T.MeshBasicMaterial({color,transparent:true,opacity:o.op||.92,depthTest:false,side:T.DoubleSide,toneMapped:false}));m.renderOrder=o.z||5;m.frustumCulled=false;scene.add(m);return m}

return{scene,steps,mats,H,S,tick,light,ribbon,canals,fCan,dSeg,curve,field,drow,sun}}
