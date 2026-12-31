{
const $=id=>document.getElementById(id), D=Math.PI/180;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const store={get(k,d){try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v));return true}catch{return false}}};
const pad=n=>String(n).padStart(2,'0');
const hm=m=>pad(Math.floor(m/60))+':'+pad(m%60);

/* ---------- heure locale du lieu ---------- */
const fmts={};
function wall(ms,tz){
  const f=fmts[tz]??=new Intl.DateTimeFormat('en-GB',{timeZone:tz,hourCycle:'h23',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit'});
  const o={};for(const p of f.formatToParts(ms))o[p.type]=p.value;
  return{date:`${o.year}-${o.month}-${o.day}`,min:+o.hour*60+ +o.minute,utc:Date.UTC(+o.year,o.month-1,+o.day,+o.hour,+o.minute,+o.second)};
}
function epoch(date,min,tz){
  const [y,m,d]=date.split('-').map(Number),w=Date.UTC(y,m-1,d,0,min);
  let t=w-(wall(w,tz).utc-w); t=w-(wall(t,tz).utc-t); return t;
}
const tzOf=(lat,lng)=>{try{return tzlookup(lat,lng)}catch{return Intl.DateTimeFormat().resolvedOptions().timeZone}};
const addDays=(date,n)=>new Date(Date.parse(date+'T00:00Z')+n*864e5).toISOString().slice(0,10);
const doy=d=>Math.round((Date.parse(d+'T00:00Z')-Date.UTC(+d.slice(0,4),0,1))/864e5)+1;

/* ---------- soleil ---------- */
SunCalc.addTime(-4,'gA','gB');SunCalc.addTime(6,'gC','gD');
const sunAt=(ms,la,lo)=>{const p=SunCalc.getPosition(new Date(ms),la,lo);return{az:(p.azimuth/D+180+360)%360,alt:p.altitude/D}};
const card=a=>['N','NE','E','SE','S','SO','O','NO'][Math.round(a/45)%8];

/* ---------- état ---------- */
const S=Object.assign({lat:43.6776,lng:4.6309,name:'Arènes d’Arles',zoom:17,base:'plan',mon:true,sh:true,filter:''},store.get('rs.view',{}));
S.tz=tzOf(S.lat,S.lng);{const w=wall(Date.now(),S.tz);S.date=w.date;S.min=w.min}
let cur=null, places=store.get('rs.places',[]);
const now=()=>epoch(S.date,S.min,S.tz);
const saveView=()=>store.set('rs.view',{lat:S.lat,lng:S.lng,name:S.name,zoom:map.getZoom(),base:S.base,mon:S.mon,sh:S.sh,filter:S.filter});
const savePlaces=()=>{if(!store.set('rs.places',places))toast('Enregistrement impossible : le stockage du navigateur est bloqué ou plein.')};

/* ---------- carte ---------- */
const map=L.map('map',{zoomControl:false,maxZoom:20,zoomSnap:.5}).setView([S.lat,S.lng],S.zoom);
map.attributionControl.setPrefix(false);
const ign=(l,f,mx)=>L.tileLayer(`https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&STYLE=normal&TILEMATRIXSET=PM&LAYER=${l}&FORMAT=${f}&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}`,{maxZoom:20,maxNativeZoom:mx,attribution:'© IGN'});
const FILE=location.protocol==='file:',ref={referrerPolicy:'strict-origin-when-cross-origin'},OSM='© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';
const planIgn=(m=19)=>ign('GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2','image/png',m),ortho=()=>ign('ORTHOIMAGERY.ORTHOPHOTOS','image/jpeg',19);
const BASES={
  plan:['Plan',()=>[L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:20,maxNativeZoom:19,...ref,attribution:OSM+', bâtiments IGN'})]],
  ign:['Plan IGN',()=>[planIgn()]],
  relief:['Relief',()=>[L.tileLayer('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',{maxZoom:20,maxNativeZoom:17,...ref,attribution:OSM+', SRTM, © <a href="https://opentopomap.org">OpenTopoMap</a>'})]],
  sat:['Satellite',()=>[ortho()]],
  hyb:['Satellite et noms',()=>[ortho(),ign('TRANSPORTNETWORKS.ROADS','image/png',18).setOpacity(.75),ign('GEOGRAPHICALNAMES.NAMES','image/png',18)]]};
if(FILE)delete BASES.plan; /* OpenStreetMap refuse les pages ouvertes depuis un fichier */
let baseL=[];
function base(){
  if(!BASES[S.base])S.base=FILE?'ign':'plan';
  baseL.forEach(l=>map.removeLayer(l));baseL=navigator.onLine?BASES[S.base][1]():[planIgn(16)];baseL.forEach((l,i)=>l.setZIndex(i+1).addTo(map));
  $('bases').innerHTML=Object.entries(BASES).map(([k,b])=>`<button data-b="${k}" aria-pressed="${k===S.base}">${b[0]}</button>`).join('');
  $('kmon').checked=S.mon;$('ksh').checked=S.sh;
}
const pinIcon=c=>L.divIcon({className:'pin',html:`<i style="background:${c}"></i>`,iconSize:null});
const COL={pro:'#e0522d',perso:'#2f7de1'};
const poiLayer=L.layerGroup().addTo(map);

/* deux calques : ombres (translucide) et soleil */
const mk=(o)=>{const c=L.DomUtil.create('canvas','ov leaflet-zoom-hide',map.getPanes().overlayPane);c.style.opacity=o;return c};
const cSh=mk(.42),cSun=mk(1);
let org,dirty=true;
function place(){
  const s=map.getSize(),p=s.multiplyBy(.15).round(),d=Math.min(2,devicePixelRatio||1);
  org=map.containerPointToLayerPoint([-p.x,-p.y]).round();
  for(const c of [cSh,cSun]){const w=s.x+2*p.x,h=s.y+2*p.y;c.width=w*d;c.height=h*d;c.style.width=w+'px';c.style.height=h+'px';L.DomUtil.setPosition(c,org);c.getContext('2d').setTransform(d,0,0,d,0,0)}
  dirty=true;
}
const pt=(la,lo)=>map.latLngToLayerPoint([la,lo]).subtract(org);

/* ---------- bâtiments (IGN en France, OpenStreetMap ailleurs) ---------- */
const ZB=15,tiles=new Map();let bstate='';
const tx=lo=>Math.floor((lo+180)/360*2**ZB),ty=la=>Math.floor((1-Math.asinh(Math.tan(la*D))/Math.PI)/2*2**ZB);
const tlo=x=>x/2**ZB*360-180,tla=y=>Math.atan(Math.sinh(Math.PI*(1-2*y/2**ZB)))/D;
const inFr=(la,lo)=>(la>41.2&&la<51.2&&lo>-5.3&&lo<9.7)||(la>14.2&&la<18.2&&lo>-63.3&&lo<-60.7)||(la>-21.5&&la<-20.7&&lo>55.1&&lo<55.9)||(la>2&&la<6&&lo>-54.7&&lo<-51.5);
async function getJSON(u,o){const c=new AbortController(),t=setTimeout(()=>c.abort(),25000);try{const r=await fetch(u,{...o,signal:c.signal});if(!r.ok)throw Error(r.status);return await r.json()}finally{clearTimeout(t)}}
const bUrl=(x,y)=>`https://data.geopf.fr/wfs/ows?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&TYPENAMES=BDTOPO_V3:batiment&OUTPUTFORMAT=application/json&SRSNAME=EPSG:4326&COUNT=5000&PROPERTYNAME=hauteur,geometrie&BBOX=${tla(y+1)},${tlo(x)},${tla(y)},${tlo(x+1)},urn:ogc:def:crs:EPSG::4326`;
async function loadTile(x,y){
  const w=tlo(x),e=tlo(x+1),n=tla(y),s=tla(y+1);let out=[];
  if(inFr((n+s)/2,(w+e)/2)){
    const j=await getJSON(bUrl(x,y));
    for(const f of j.features||[]){const g=f.geometry;if(!g)continue;
      for(const poly of g.type==='Polygon'?[g.coordinates]:g.coordinates)out.push({id:f.id,h:f.properties.hauteur||5,rings:poly.map(r=>r.map(c=>[c[1],c[0]]))})}
  }
  if(!out.length){
    const j=await getJSON('https://overpass-api.de/api/interpreter',{method:'POST',body:new URLSearchParams({data:`[out:json][timeout:20];way["building"](${s},${w},${n},${e});out tags geom;`})});
    for(const f of j.elements||[])if(f.geometry){const t=f.tags||{};out.push({id:'w'+f.id,h:parseFloat(t.height)||(parseFloat(t['building:levels'])||2)*3,rings:[f.geometry.map(c=>[c.lat,c.lon])]})}
  }
  return out;
}
function need(){
  const l=new Set(),add=(x,y)=>l.add(x+'/'+y);
  if(map.getZoom()>=16){const b=map.getBounds();for(let x=tx(b.getWest());x<=tx(b.getEast());x++)for(let y=ty(b.getNorth());y<=ty(b.getSouth());y++)add(x,y)}
  add(tx(S.lng),ty(S.lat));return [...l].slice(0,24);
}
let blist=[],near=[];
function rebuild(){
  const seen=new Set();blist=[];
  for(const t of tiles.values())for(const b of t.data||[]){const k=b.id+b.rings[0][0];if(!seen.has(k)){seen.add(k);blist.push(b)}}
  setNear();
}
function setNear(){ /* repère local en mètres autour du point */
  const ky=111320,kx=ky*Math.cos(S.lat*D);near=[];
  for(const b of blist){
    const [a,o]=b.rings[0][0],dx=(o-S.lng)*kx,dy=(a-S.lat)*ky;if(Math.hypot(dx,dy)>500)continue;
    const r=b.rings.map(r=>r.map(([a,o])=>[(o-S.lng)*kx,(a-S.lat)*ky]));
    if(!inside(r[0]))near.push({h:b.h,r:r[0]});
  }
  bandKey='';dirty=true;
}
function inside(r){let c=false;for(let i=0,j=r.length-1;i<r.length;j=i++){const[a,b]=r[i],[x,y]=r[j];if((b>0)!==(y>0)&&0<(x-a)*(0-b)/(y-b)+a)c=!c}return c}
function shaded(sun){ /* un bâtiment coupe-t-il le trajet du soleil vers le point ? */
  if(sun.alt<=0)return false;
  const ux=Math.sin(sun.az*D),uy=Math.cos(sun.az*D),k=Math.tan(sun.alt*D);
  for(const b of near){const M=b.h/k,r=b.r;
    for(let i=1;i<r.length;i++){const[ax,ay]=r[i-1],[bx,by]=r[i],ex=bx-ax,ey=by-ay,den=ux*ey-uy*ex;if(Math.abs(den)<1e-9)continue;
      const t=(ax*ey-ay*ex)/den,s=(ax*uy-ay*ux)/den;if(t>0&&t<M&&s>=0&&s<=1)return true}}
  return false;
}
let loading=0;
async function loadB(){
  await Promise.all(need().map(async k=>{
    const o=tiles.get(k);if(o&&(o.data||o.busy||Date.now()-o.fail<15000))return;
    const t={busy:true};tiles.set(k,t);loading++;chip();
    try{t.data=await loadTile(...k.split('/').map(Number))}catch{t.fail=Date.now()}
    t.busy=false;loading--;
    if(tiles.size>60){const keep=new Set(need());for(const q of tiles.keys())if(!keep.has(q)&&!tiles.get(q).busy){tiles.delete(q);if(tiles.size<=40)break}}
    rebuild();chip();
  }));
}
function chip(){
  const c=$('chip'),bad=need().some(k=>tiles.get(k)?.fail);
  const m=!S.sh?'':map.getZoom()<16?'Zoomer pour voir les ombres':loading?'Chargement des bâtiments…':bad?'Bâtiments indisponibles. Réessayer':'';
  c.hidden=!m;c.textContent=m;
}
$('chip').onclick=()=>{if(map.getZoom()<16)map.setView([S.lat,S.lng],17);else{for(const t of tiles.values())t.fail&&(t.fail=1);loadB()}};

function drawShadows(sun){
  const g=cSh.getContext('2d'),W=parseFloat(cSh.style.width),H=parseFloat(cSh.style.height);g.clearRect(0,0,W,H);
  if(sun.alt<=0){g.fillStyle='#1a1d45';g.fillRect(0,0,W,H);return}
  if(!S.sh||map.getZoom()<16)return;
  const c=map.getCenter(),mpp=40075016.7*Math.cos(c.lat*D)/(256*2**map.getZoom()),k=1/Math.tan(Math.max(sun.alt,1.5)*D)/mpp;
  const dx=-Math.sin(sun.az*D)*k,dy=Math.cos(sun.az*D)*k,z=map.getZoom(),o=map.getPixelOrigin().add(org),vis=[];
  g.fillStyle='#14173d';
  for(const b of blist){
    if(b.z!==z){b.z=z;b.px=b.rings.map(r=>r.map(p=>{const q=map.project(p,z);return[q.x,q.y]}));let x0=1/0,x1=-1/0,y0=1/0,y1=-1/0;for(const[x,y]of b.px[0]){x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y)}b.bb=[x0,x1,y0,y1]}
    const sx=dx*b.h,sy=dy*b.h,[x0,x1,y0,y1]=b.bb;
    if(Math.max(x1,x1+sx)<o.x||Math.min(x0,x0+sx)>o.x+W||Math.max(y1,y1+sy)<o.y||Math.min(y0,y0+sy)>o.y+H)continue;
    vis.push(b);const r=b.px[0];g.beginPath();
    let ar=0;for(let i=1;i<r.length;i++)ar+=r[i-1][0]*r[i][1]-r[i][0]*r[i-1][1];
    const fw=ar>0;
    for(let i=0;i<r.length;i++){const q=r[fw?i:r.length-1-i];g[i?'lineTo':'moveTo'](q[0]-o.x+sx,q[1]-o.y+sy)}g.closePath();
    for(let i=1;i<r.length;i++){const ax=r[i-1][0]-o.x,ay=r[i-1][1]-o.y,bx=r[i][0]-o.x,by=r[i][1]-o.y;
      const cr=(bx-ax)*sy-(by-ay)*sx;
      if(cr>0){g.moveTo(ax,ay);g.lineTo(bx,by);g.lineTo(bx+sx,by+sy);g.lineTo(ax+sx,ay+sy)}
      else{g.moveTo(bx,by);g.lineTo(ax,ay);g.lineTo(ax+sx,ay+sy);g.lineTo(bx+sx,by+sy)}g.closePath()}
    g.fill();
  }
  g.globalCompositeOperation='destination-out';
  for(const b of vis){g.beginPath();for(const r of b.px){r.forEach((q,i)=>g[i?'lineTo':'moveTo'](q[0]-o.x,q[1]-o.y));g.closePath()}g.fill('evenodd')}
  g.globalCompositeOperation='source-over';
}
function drawSun(sun,T){
  const g=cSun.getContext('2d'),W=parseFloat(cSun.style.width),H=parseFloat(cSun.style.height);g.clearRect(0,0,W,H);
  const p=pt(S.lat,S.lng),s=map.getSize(),R=Math.max(80,Math.min(s.x,s.y)*.36);
  const at=(az,r)=>[p.x+Math.sin(az*D)*r,p.y-Math.cos(az*D)*r];
  const line=(az,r,c,w,dash=[])=>{for(const[cc,ww]of[['#fffc',w+3],[c,w]]){g.strokeStyle=cc;g.lineWidth=ww;g.setLineDash(dash);g.beginPath();g.moveTo(p.x,p.y);g.lineTo(...at(az,r));g.stroke()}g.setLineDash([])};
  g.lineCap='round';g.lineJoin='round';
  g.strokeStyle='#23264a88';g.lineWidth=1.5;g.beginPath();g.arc(p.x,p.y,R,0,7);g.stroke();
  g.font='700 13px system-ui';g.textAlign='center';g.textBaseline='middle';
  const txt=(t,x,y,c='#23264a')=>{g.lineWidth=4;g.strokeStyle='#fff';g.strokeText(t,x,y);g.fillStyle=c;g.fillText(t,x,y)};
  const path=T.path;
  if(path.length>1){for(const[c,w]of[['#fffc',7],['#ffb400',4]]){g.strokeStyle=c;g.lineWidth=w;g.beginPath();path.forEach((q,i)=>g[i?'lineTo':'moveTo'](...at(q.az,R*Math.cos(q.alt*D))));g.stroke()}}
  if(T.rise!=null)line(T.riseAz,R,'#f08a00',3);
  if(T.set!=null)line(T.setAz,R,'#d63d1f',3);
  for(const[t,a]of[['N',0],['E',90],['S',180],['O',270]])txt(t,...at(a,R+13));
  if(sun.alt>0){
    line(sun.az,R*Math.cos(sun.alt*D),'#ffb400',4);
    line(sun.az+180,R*Math.min(.95,.12+.16/Math.tan(sun.alt*D)),'#23264a',5);
    const[x,y]=at(sun.az,R*Math.cos(sun.alt*D));g.fillStyle='#ffb400';g.strokeStyle='#fff';g.lineWidth=3;g.beginPath();g.arc(x,y,12,0,7);g.fill();g.stroke();
  }
}

/* ---------- journée ---------- */
let dayKey='',day,bandKey='';
function getDay(){
  const k=[S.date,S.lat,S.lng].join();if(k===dayKey)return day;dayKey=k;bandKey='';
  const t0=epoch(S.date,0,S.tz),t=SunCalc.getTimes(new Date(epoch(S.date,720,S.tz)),S.lat,S.lng);
  const m=x=>isNaN(x)?null:wall(+x,S.tz).min;
  day={rise:m(t.sunrise),set:m(t.sunset),noon:m(t.solarNoon),path:[],gA:m(t.gA),gB:m(t.gB),gC:m(t.gC),gD:m(t.gD),six:[]};
  if(day.rise!=null)day.riseAz=sunAt(+t.sunrise,S.lat,S.lng).az;if(day.set!=null)day.setAz=sunAt(+t.sunset,S.lat,S.lng).az;
  for(let i=0;i<144;i++){const s=sunAt(t0+i*6e5,S.lat,S.lng);s.min=i*10;day.six.push(s);if(s.alt>-.8)day.path.push(s)}
  return day;
}
function band(T){
  const k=dayKey+near.length;if(k===bandKey)return;bandKey=k;
  const st=T.six.map((s,i)=>{const c=s.alt<-6?'#23264a':s.alt<-4?'#4a63b5':s.alt<0?'#e8795a':shaded(s)?'#9296b5':s.alt<6?'#ff9a3c':'#ffdf7a';return`${c} ${(i/1.44).toFixed(2)}% ${((i+1)/1.44).toFixed(2)}%`});
  const b=`linear-gradient(90deg,${st.join()})`;$('rt').style.background=b;$('art').style.background=b;
}
const f1=n=>n.toLocaleString('fr-FR',{maximumFractionDigits:n<10?1:0});
function render(){
  const T=getDay(),s=sunAt(now(),S.lat,S.lng);
  drawShadows(s);if(astre==='lune')drawMoon();else{drawSun(s,T);band(T)}
  const sh=s.alt>0&&shaded(s),L0=1.7/Math.tan(s.alt*D);
  const st=s.alt<-6?'Nuit':s.alt<-4?'Heure bleue':s.alt<0?'Heure dorée, soleil sous l’horizon':sh?'À l’ombre d’un bâtiment':s.alt<6?'Heure dorée, au soleil':'Au soleil';
  $('pname').textContent=S.name||`${S.lat.toFixed(5)}, ${S.lng.toFixed(5)}`;$('state').textContent=st;$('nav').href=waze(S.lat,S.lng);wx();
  const h=m=>m==null?'–':hm(m);
  $('facts').innerHTML=[['Lever',h(T.rise)],['Coucher',h(T.set)],['Hauteur',Math.round(s.alt)+'°'],['Direction',Math.round(s.az)+'° '+card(s.az)],['Doré matin',h(T.gC)==='–'?'–':'→ '+h(T.gC)],['Doré soir',h(T.gD)==='–'?'–':h(T.gD)+' →'],['Midi soleil',h(T.noon)],['Ombre 1m70',s.alt>0?(L0>99?'> 99 m':f1(L0)+' m'):'–']].map(([a,b])=>`<div><b>${b}</b>${a}</div>`).join('');
  const set=(e,v)=>{if(document.activeElement!==e&&e.value!==v)e.value=v};
  $('rt').value=S.min;$('art').value=S.min;set($('tin'),hm(S.min));set($('din'),S.date);
  const y=+S.date.slice(0,4);$('rd').max=doy(y+'-12-31');$('rd').value=doy(S.date);
  $('rt').setAttribute('aria-valuetext',hm(S.min));
  const my=Intl.DateTimeFormat().resolvedOptions().timeZone;$('tzl').textContent=S.tz===my?'':'heure locale du lieu';plus(s,T);
}
let last=0,play=null;
function loop(t){
  if(play){const dt=Math.min(100,t-last);play.a+=dt*(play.k==='day'?.12:.03);const n=Math.floor(play.a);
    if(n){play.a-=n;if(play.k==='day'){S.min=(S.min+n)%1440}else{const y=S.date.slice(0,4);S.date=addDays(S.date,n);if(S.date.slice(0,4)!==y)S.date=y+'-01-01'}dirty=true}}
  last=t;if(dirty&&org){dirty=false;render()}
  if(AR.on)arDraw();
  requestAnimationFrame(loop);
}
function setPlay(k){play=play?.k===k||!k?null:{k,a:0};$('pday').textContent=play?.k==='day'?'Arrêter':'Lire le jour';$('pyear').textContent=play?.k==='year'?'Arrêter':'Lire l’année'}
$('pday').onclick=()=>setPlay('day');$('pyear').onclick=()=>setPlay('year');
function shift(min,d){
  S.min+=min;if(S.min<0){S.min+=1440;d--}if(S.min>1439){S.min-=1440;d++}if(d)S.date=addDays(S.date,d);dirty=true;
}
for(const b of document.querySelectorAll('.row>button')){ /* appui long = défilement */
  let a,i;const go=()=>shift(+b.dataset.min||0,+b.dataset.day||0),stop=()=>{clearTimeout(a);clearInterval(i)};
  b.onpointerdown=e=>{if(e.button)return;setPlay();go();stop();a=setTimeout(()=>{i=setInterval(go,60)},350)};
  b.onpointerup=b.onpointerleave=b.onpointercancel=stop;b.oncontextmenu=e=>e.preventDefault();
  b.onclick=e=>{if(!e.detail)go()};
}
$('rt').oninput=e=>{if(play?.k==='day')setPlay();S.min=+e.target.value;dirty=true};
$('art').oninput=$('rt').oninput;
$('rd').oninput=e=>{if(play?.k==='year')setPlay();S.date=addDays(S.date.slice(0,4)+'-01-01',e.target.value-1);dirty=true};
$('tin').oninput=e=>{const[h,m]=e.target.value.split(':');if(m){setPlay();S.min=+h*60+ +m;dirty=true}};
$('din').oninput=e=>{if(/^(19|20|21)\d\d-/.test(e.target.value)){setPlay();S.date=e.target.value;dirty=true}};
$('bnow').onclick=()=>{setPlay();const w=wall(Date.now(),S.tz);S.date=w.date;S.min=w.min;dirty=true};

/* ---------- point ---------- */
const mark=L.marker([S.lat,S.lng],{icon:pinIcon('#23264a'),draggable:true,zIndexOffset:1000,alt:'Point choisi'}).addTo(map);
function setPoint(lat,lng,name,id){
  lng=L.Util.wrapNum(lng,[-180,180],true);S.lat=lat;S.lng=lng;S.name=name||'';cur=id||null;S.tz=tzOf(lat,lng);
  mark.setLatLng([lat,lng]);$('bsave').textContent=cur?'Modifier':'Enregistrer';setNear();saveView();loadB();drawPois();loadW();drawTrk();
}
/* ---------- randonnée (fichier GPX) ---------- */
const trkL=L.featureGroup().addTo(map);
const encP=l=>{let o='',a=0,b=0;const w=v=>{v=v<0?~(v<<1):v<<1;while(v>=32){o+=String.fromCharCode((32|v&31)+63);v>>=5}o+=String.fromCharCode(v+63)};for(const[x,y]of l){const p=Math.round(x*1e5),q=Math.round(y*1e5);w(p-a);w(q-b);a=p;b=q}return o};
const decP=s=>{const l=[];let i=0,a=0,b=0;const r=()=>{let v=0,h=0,c;do{c=s.charCodeAt(i++)-63;v|=(c&31)<<h;h+=5}while(c>=32&&i<s.length);return v&1?~(v>>1):v>>1};while(i<s.length){a+=r();b+=r();if(Math.abs(a)<=9e6&&Math.abs(b)<=18e6)l.push([a/1e5,b/1e5])}return l};
const thin=(l,n)=>{let t=1,r=l;const P=l.map(p=>map.project(p,18));P.forEach((p,i)=>p.i=i);while(r.length>n){r=L.LineUtil.simplify(P,t).map(p=>l[p.i]);t*=1.5}return r};
const hd=m=>`${m/60|0} h ${pad(m%60)}`,trkTxt=t=>`${f1(t.km)} km, montée ${t.up} m, environ ${hd(t.dur)} de marche`;
function drawTrk(){
  trkL.clearLayers();const t=places.find(p=>p.id===cur)?.trk;if(!t)return;const l=decP(t.l);if(l.length<2)return;
  L.polyline(l,{color:'#fff',weight:8,interactive:false}).addTo(trkL);L.polyline(l,{color:'#c2185b',weight:4,interactive:false}).addTo(trkL);
  L.circleMarker(l.at(-1),{radius:7,color:'#fff',weight:3,fillColor:'#c2185b',fillOpacity:1,interactive:false}).addTo(trkL);
}
$('bgpx').onclick=()=>$('fgpx').click();
$('fgpx').onchange=async e=>{
  const f=e.target.files[0];e.target.value='';if(!f)return;
  try{
    const x=new DOMParser().parseFromString(await f.text(),'text/xml'),T=n=>[...x.getElementsByTagNameNS('*',n)];
    let q=T('trkpt');if(q.length<2)q=T('rtept');
    const l=q.map(p=>[+p.getAttribute('lat'),+p.getAttribute('lon'),parseFloat(p.getElementsByTagNameNS('*','ele')[0]?.textContent)]).filter(p=>isFinite(p[0])&&isFinite(p[1])&&(p[0]||p[1]));
    if(l.length<2)throw 0;
    let d=0,up=0,ref=l[0][2];for(let i=1;i<l.length;i++){d+=map.distance(l[i-1],l[i]);const h=l[i][2];if(isFinite(h)){if(!isFinite(ref)||h<ref)ref=h;else if(h-ref>=5){up+=h-ref;ref=h}}}
    const km=d/1000,a=km/4*60,b=up/300*60; /* marche : 4 km/h et 300 m de montée par heure */
    const t={l:encP(thin(l.map(p=>[p[0],p[1]]),400)),km:+km.toFixed(1),up:Math.round(up),dur:Math.round((Math.max(a,b)+Math.min(a,b)/2)/5)*5||5};
    const nm=T('name').map(n=>n.textContent.trim()).find(Boolean)||f.name.replace(/\.gpx$/i,'');
    home(false);$('list').classList.remove('open');setPoint(l[0][0],l[0][1],nm.slice(0,80));map.fitBounds(L.latLngBounds(l),{padding:[30,30]});openForm(null,t);
  }catch{toast('Fichier illisible. Choisissez le fichier GPX exporté depuis Komoot.')}
};
/* ---------- carte hors connexion (Plan IGN) ---------- */
let off=store.get('rs.off',{}),offBusy=false;const CARTES='reperage-cartes';
async function saveMap(p){
  if(offBusy)return toast('Un téléchargement est déjà en cours.');
  if(!inFr(p.lat,p.lng))return toast('La carte hors connexion couvre seulement la France.');
  if(!navigator.onLine)return toast('Connectez-vous à Internet pour télécharger la carte.');
  if(!window.caches||!navigator.serviceWorker?.controller)return toast('Rechargez la page, puis réessayez.');
  offBusy=true;const u=new Set(),X=(o,z)=>(o+180)/360*2**z,Y=(a,z)=>(1-Math.asinh(Math.tan(a*D))/Math.PI)/2*2**z,lay=planIgn();
  const add=(a,o,z,r)=>{const x=X(o,z),y=Y(a,z);for(let i=Math.floor(x-r);i<=Math.floor(x+r);i++)for(let j=Math.floor(y-r);j<=Math.floor(y+r);j++)u.add(L.Util.template(lay._url,{x:i,y:j,z}))};
  for(const[z,r]of[[10,1],[11,1],[12,1],[13,1.5],[14,2.5],[15,4],[16,6]])add(p.lat,p.lng,z,r);
  const l=p.trk?decP(p.trk.l):[];
  for(let i=1;i<l.length;i++){const n=Math.ceil(map.distance(l[i-1],l[i])/200)||1;for(let k=0;k<=n;k++)for(const z of[13,14,15,16])add(l[i-1][0]+(l[i][0]-l[i-1][0])*k/n,l[i-1][1]+(l[i][1]-l[i-1][1])*k/n,z,.8)}
  for(let i=-1;i<2;i++)for(let j=-1;j<2;j++)u.add(bUrl(tx(p.lng)+i,ty(p.lat)+j));
  const q=[...u].slice(0,2500),N=q.length;let ok=0,n=0,sz=0;
  try{const c=await caches.open(CARTES);
    await Promise.all(Array.from({length:6},async()=>{for(let v;v=q.pop();){try{let r=await c.match(v,{ignoreVary:true});if(!r){r=await fetch(v);if(!r.ok)throw 0;const b=await r.blob();sz+=b.size;await c.put(v,new Response(b,{headers:{'content-type':b.type,'access-control-allow-origin':'*'}}))}ok++}catch{}
      if(++n%10===0)toast(`Téléchargement de la carte : ${Math.round(n/N*100)} %`)}}));
  }catch{}
  offBusy=false;
  if(ok<N*.95)return toast('Carte incomplète. Vérifiez la connexion ou l’espace libre, puis recommencez.');
  off[p.id]=1;store.set('rs.off',off);list();toast(`Carte de « ${p.name} » enregistrée (${Math.max(1,Math.round(sz/1e6))} Mo). Elle s’ouvre sans connexion.`);
}
for(const e of['online','offline'])addEventListener(e,()=>{base();wkey='';loadW();loadB()});
map.on('click',e=>{$('res').hidden=true;$('q').blur();setPoint(e.latlng.lat,e.latlng.lng)});
mark.on('dragend',()=>{const p=mark.getLatLng();setPoint(p.lat,p.lng)});
let mt;map.on('moveend zoomend resize',()=>{place();chip();clearTimeout(mt);mt=setTimeout(()=>{loadB();loadM();saveView()},300)});
new ResizeObserver(()=>map.invalidateSize({pan:false})).observe($('map'));
const layers=o=>{$('layers').hidden=!o;$('tools').hidden=o;$('bsat').setAttribute('aria-expanded',o);if(o){const p=S.lat.toFixed(6)+','+S.lng.toFixed(6);$('lgm').href='https://www.google.com/maps/search/?api=1&query='+p;$('lsv').href='https://www.google.com/maps/@?api=1&map_action=pano&viewpoint='+p}};
$('bsat').onclick=()=>layers(true);$('lx').onclick=()=>layers(false);
$('bases').onclick=e=>{const b=e.target.dataset.b;if(b){S.base=b;base();saveView();layers(false)}};
$('ksh').onchange=e=>{S.sh=e.target.checked;saveView();dirty=true;chip()};
$('kmon').onchange=e=>{S.mon=e.target.checked;saveView();loadM()};

/* ---------- monuments (Wikipédia) ---------- */
const monL=L.layerGroup().addTo(map),mons=new Map();let mkeyLast='',monBig=null;
const NOT=/^(canton|si[èe]ge|bataille|aire urbaine|unité urbaine|histoire|arrondissement|communauté|gare routière|liste|rencontres|diocèse|archidiocèse|concile|traité|attentat|tramway|ligne)\b/i,NOTD=/\b(commune|canton|tableau|peinture|peint|festival|entité|unité urbaine|bataille|siège militaire|club|équipe|entreprise|journal|chef-lieu|circonscription|intercommunal|ville de|quartier)\b|^\d/i;
const monIcon=L.divIcon({className:'mon',iconSize:[28,28],html:'<svg viewBox="0 0 24 24"><path d="M3 9 12 3l9 6zM5 9v10M10 9v10M14 9v10M19 9v10M2 21h20"/></svg>'});
async function loadM(){
  if(!S.mon||map.getZoom()<14){monL.clearLayers();mkeyLast='';monBig=null;return}
  const c=map.getCenter(),r=Math.round(Math.min(1e4,Math.max(300,c.distanceTo(map.getBounds().getNorthEast())))),k=[c.lat.toFixed(3),c.lng.toFixed(3),Math.round(Math.log2(r)*2)].join();
  if(k!==mkeyLast){mkeyLast=k;
    try{const j=await getJSON(`https://fr.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&origin=*&generator=geosearch&ggscoord=${c.lat.toFixed(5)}%7C${c.lng.toFixed(5)}&ggsradius=${r}&ggslimit=50&prop=coordinates%7Cpageimages%7Cdescription&colimit=50&pilimit=50&piprop=thumbnail&pithumbsize=330`);
      for(const p of j.query?.pages||[]){const q=p.coordinates?.[0];if(!q||mons.has(p.pageid)||NOT.test(p.title)||NOTD.test(p.description||''))continue;
        const s=p.thumbnail?.source;mons.set(p.pageid,{id:p.pageid,t:p.title,d:p.description||'',lat:q.lat,lng:q.lon,img:/^https:\/\/[a-z]+\.wikimedia\.org\//.test(s||'')?s:''})}
      if(mons.size>1500){const b=map.getBounds().pad(2);for(const[i,m]of mons)if(!b.contains([m.lat,m.lng]))mons.delete(i)}
    }catch{if(mkeyLast===k)mkeyLast=''}
  }
  drawM();
}
const monShown=new Map();
function drawM(){
  if(!S.mon||map.getZoom()<14)return;
  const big=map.getZoom()>=17,b=map.getBounds().pad(.3);
  if(big!==monBig||!monL.getLayers().length){monL.clearLayers();monShown.clear();monBig=big}
  for(const m of mons.values()){if(monShown.has(m.id)||!b.contains([m.lat,m.lng]))continue;
    const k=L.marker([m.lat,m.lng],{icon:monIcon,alt:m.t,zIndexOffset:-500});monShown.set(m.id,k);
    if(big)k.bindTooltip(esc(m.t),{permanent:true,direction:'bottom',offset:[0,14],className:'ml'});
    k.bindPopup(()=>{const d=document.createElement('div');d.className='mp';
      d.innerHTML=`${m.img?`<img src="${esc(m.img)}" alt="">`:''}<strong>${esc(m.t)}</strong>${m.d?`<span class="mut">${esc(m.d)}</span>`:''}<div class="acts"><button class="main">Choisir</button><a target="_blank" rel="noopener" href="https://fr.wikipedia.org/?curid=${+m.id}">Wikipédia</a></div>`;
      d.querySelector('button').onclick=()=>{map.closePopup();setPoint(m.lat,m.lng,m.t)};return d},{maxWidth:254,minWidth:230,autoPanPaddingTopLeft:[10,80],autoPanPaddingBottomRight:[70,10]}).addTo(monL)}
}
$('bgps').onclick=()=>{
  if(!navigator.geolocation)return toast('La position n’est pas disponible ici.');
  toast('Recherche de votre position…');
  navigator.geolocation.getCurrentPosition(p=>{toast();const{latitude:a,longitude:o}=p.coords;setPoint(a,o,'Ma position');map.setView([a,o],17)},()=>toast('Position refusée ou introuvable. Autorisez la localisation dans les réglages du navigateur.'),{enableHighAccuracy:true,timeout:15000});
};

/* ---------- météo du lieu (MET Norway) ---------- */
let W=null,wkey='';
const CIEL=c=>{c=(c||'').replace(/_.*/,'');const p=/light/.test(c)?' faible':/heavy/.test(c)?' forte':'';
  return/thunder/.test(c)?['Orages','o']:/sleet/.test(c)?['Neige fondue','n']:/snow/.test(c)?['Neige'+p,'n']:/rain/.test(c)?[(/showers/.test(c)?'Averses':'Pluie'+p),'p']:({clearsky:['Dégagé','s'],fair:['Peu nuageux','v'],partlycloudy:['Partiellement nuageux','v'],cloudy:['Couvert','c'],fog:['Brouillard','b']})[c]||['–','c']};
const NUA='<path d="M7 18h10a4 4 0 0 0 .5-8A6 6 0 0 0 6 11.500 3.300 3.300 0 0 0 7 18z"/>';
const WI={s:'<circle cx="12" cy="12" r="4.500"/><path d="M12 2v2.500M12 19.500V22M2 12h2.500M19.500 12H22M5 5l1.700 1.700M17.300 17.300 19 19M19 5l-1.700 1.700M6.700 17.300 5 19"/>',v:'<path d="M9 4.500V3M4 9H2.500M5 5 4 4"/><circle cx="9" cy="9" r="3"/><path d="M9 20h8.500a3.500 3.500 0 0 0 .3-7A5 5 0 0 0 8.500 14 3 3 0 0 0 9 20z"/>',c:NUA,p:NUA+'<path d="M9 20.500 8 23M14 20.500 13 23"/>',n:NUA+'<path d="M9 21.500h.01M13 22.500h.01M16 21h.01"/>',o:NUA+'<path d="m13 18-2.500 3H13l-2 2.500"/>',b:'<path d="M4 8h16M6 12h14M4 16h13"/>'};
const wi=k=>`<svg class="i" viewBox="0 0 24 24">${WI[k]}</svg>`;
async function loadW(){
  const k=S.lat.toFixed(2)+','+S.lng.toFixed(2);if(k===wkey&&W&&Date.now()-W.at<36e5)return;
  if(k!==wkey){W=null;dirty=true}wkey=k;const[a,o]=k.split(',');
  try{const j=await getJSON(`https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=${a}&lon=${o}`);if(k!==wkey)return;
    W={at:Date.now(),l:j.properties.timeseries.map(x=>{const d=x.data.instant.details,n=x.data.next_1_hours||x.data.next_6_hours;return n&&{t:Date.parse(x.time),h:x.data.next_1_hours?1:6,c:CIEL(n.summary.symbol_code),T:Math.round(d.air_temperature),n:Math.round(d.cloud_area_fraction),v:Math.round(d.wind_speed*3.6),r:n.details?.precipitation_amount||0}}).filter(Boolean)}
  }catch{if(k===wkey)W={at:0,l:[]}}
  dirty=true;
}
let wtxt='';
function wx(){
  const T=now(),l=W?.l||[];let t;
  if(!W)t='Météo…';else if(!l.length)t='Météo indisponible';
  else{const end=l.at(-1),x=l.findLast(x=>x.t<=T)||(S.date===wall(l[0].t,S.tz).date?l[0]:null);
    if(T>end.t+end.h*36e5)t='Météo : 9 jours à l’avance au plus';else if(!x)t='Météo : date passée';
    else t=wi(x.c[1])+`<span><b>${x.T}° ${x.c[0]}</b>Nuages ${x.n} %, vent ${x.v} km/h${visLine(T)}</span>`}
  const d=!$('wxd').hidden?l.filter(x=>wall(x.t,S.tz).date===S.date):null;
  const full=t+(d?S.date+d.length+S.min:'');if(full===wtxt)return;wtxt=full;$('wx').innerHTML=t;
  if(d)$('wxd').innerHTML=`<b>${esc(frd(S.date,0).replace(/ à .*/,''))}</b>`+(d.length?`<div>${d.map(x=>{const m=wall(x.t,S.tz).min;return`<button data-m="${m}" aria-pressed="${S.min>=m&&S.min<m+x.h*60}">${m/60|0} h${wi(x.c[1])}<b>${x.T}°</b><small>${x.r?x.r.toLocaleString('fr-FR')+' mm':x.n+' %'}</small><small>${vTxt(visAt(x.t)?.[0])}</small></button>`}).join('')}</div><small>Nuages en %, pluie en mm, puis visibilité. Prévisions : <a target="_blank" rel="noopener" href="https://api.met.no/doc/License">MET Norway, CC BY 4.0</a>.${visNote()}</small>`:'<small>Pas de prévision pour ce jour.</small>');
}
$('wx').onclick=()=>{if(W&&!W.l.length){wkey='';loadW()}$('wxd').hidden=!$('wxd').hidden;$('wx').setAttribute('aria-expanded',!$('wxd').hidden);wtxt='';dirty=true};
$('wxd').onclick=e=>{const m=e.target.closest('button')?.dataset.m;if(m!=null){setPlay();S.min=+m;dirty=true}};

/* ---------- recherche ---------- */
let sn=0,st;
async function search(enter){
  const q=$('q').value.trim(),n=++sn,box=$('res');if(q.length<3){box.hidden=true;return}
  const m=q.match(/^(-?\d+(?:\.\d+)?)[,;\s]+(-?\d+(?:\.\d+)?)$/);
  if(m&&Math.abs(m[1])<=85&&Math.abs(m[2])<=180)return show([{t:q,s:'Coordonnées',lat:+m[1],lng:+m[2]}]);
  return suite(q,n,enter);
}
function sources(q){ /* IGN et OpenStreetMap, au plus près de la carte */
  const c=map.getCenter(),e=encodeURIComponent(q);
  const ph=getJSON(`https://photon.komoot.io/api/?q=${e}&lang=fr&limit=7&lat=${c.lat.toFixed(3)}&lon=${c.lng.toFixed(3)}`).then(j=>j.features.map(f=>{const p=f.properties,a=[p.housenumber,p.street].filter(Boolean).join(' ');return{t:p.name||a||p.city,s:[p.name?a:'',p.city!==p.name?[p.postcode,p.city].filter(Boolean).join(' '):'',p.state,p.country].filter(Boolean).join(', '),lat:f.geometry.coordinates[1],lng:f.geometry.coordinates[0]}}));
  const ig=getJSON(`https://data.geopf.fr/geocodage/search?q=${e}&index=address,poi&limit=5&lat=${c.lat.toFixed(3)}&lon=${c.lng.toFixed(3)}`).then(j=>j.features.filter(f=>f.properties.score>.6).map(f=>{const p=f.properties,o=x=>Array.isArray(x)?x[0]:x;return{t:p.toponym||o(p.name),s:[p._type==='poi'?o(p.category):o(p.postcode),o(p.city)].filter(Boolean).join(', '),sc:p.score,lat:f.geometry.coordinates[1],lng:f.geometry.coordinates[0]}}));
  return[ig,ph];
}
async function suite(q,n,enter){
  const e=encodeURIComponent(q);let r=await Promise.allSettled(sources(q));if(n!==sn)return;
  if(enter&&!r[1].value?.length){ /* secours, seulement à la validation */
    const nm=await Promise.allSettled([getJSON(`https://nominatim.openstreetmap.org/search?format=jsonv2&accept-language=fr&limit=6&q=${e}`).then(j=>j.map(x=>({t:x.name||x.display_name.split(',')[0],s:x.display_name.split(', ').slice(1).join(', '),lat:+x.lat,lng:+x.lon})))]);if(n!==sn)return;r=[nm[0],r[0]]}
  if(r.every(x=>x.status==='rejected'))return msg('Recherche indisponible. Vérifiez la connexion puis réessayez.');
  if(!enter&&r[1].status==='rejected'&&!r[0].value?.length)return msg('Appuyez sur Entrée pour lancer la recherche.');
  if(!enter&&/\d/.test(q)===false)r.reverse();
  const seen=new Set(),all=r.flatMap(x=>x.value||[]).filter(x=>{const k=x.t+'|'+x.lat.toFixed(3)+x.lng.toFixed(3);return!seen.has(k)&&seen.add(k)}).slice(0,10);all.length?show(all):msg('Aucun lieu trouvé. Essayez avec le nom de la ville.');
}
const msg=t=>{const b=$('res');b.innerHTML='<p></p>';b.firstChild.textContent=t;b.hidden=false};
function show(l){
  const b=$('res');b.innerHTML=l.map((x,i)=>`<button type="button" data-i="${i}">${esc(x.t)}<br><small>${esc(x.s)}</small></button>`).join('');b.hidden=false;
  b.onclick=e=>{const x=l[e.target.closest('button')?.dataset.i];if(!x)return;b.hidden=true;$('q').value=x.t;$('q').blur();setPoint(x.lat,x.lng,x.t);map.setView([x.lat,x.lng],17)};
}
$('q').oninput=()=>{clearTimeout(st);sn++;if(!$('q').value)$('res').hidden=true;st=setTimeout(()=>search(false),350)};
$('sf').onsubmit=e=>{e.preventDefault();clearTimeout(st);search(true)};

/* ---------- mes lieux ---------- */
let edit=null,ftype='pro',ftrk=null;
const seg=(el,k,v)=>el.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',b.dataset[k]===v));
const setT=t=>{ftype=t;seg($('ft'),'t',t)};
$('ft').onclick=e=>{const t=e.target.dataset.t;if(t)setT(t)};
function openForm(p,trk){
  edit=p;ftrk=trk||null;$('dt').textContent=p?'Modifier ce lieu':'Enregistrer ce lieu';
  $('fn').value=p?p.name:S.name==='Ma position'?'':S.name;setT(p?.type||(trk?'perso':S.filter||'pro'));
  const same=p&&(p.nd||p.id===cur);$('fd').value=p&&!same?p.date:S.date;$('fh').value=hm(p&&!same?p.min:S.min);$('fo').value=p?.note||'';setEnd(p?.dur||(trk?Math.min(1439,trk.dur):60));$('fpl').innerHTML='';for(const x of p?.plan||[])addStep(x.min,x.t);$('fli').innerHTML='';for(const x of p?.li||[])addLieu(x);
  $('dlg').showModal();if(!p)$('fn').focus();
}
$('bsave').onclick=()=>{setPlay();openForm(places.find(p=>p.id===cur))};
$('fc').onclick=()=>$('dlg').close();
/* planning du shooting et Google Agenda */
const tmin=v=>{const[h,m]=v.split(':');return+h*60+ +m};
let fdur=60;
const setEnd=d=>{fdur=d;$('fe').value=hm((tmin($('fh').value)+d)%1440)};
$('fh').onchange=()=>{if($('fh').value)setEnd(fdur)};
$('fe').onchange=()=>{if($('fe').value&&$('fh').value)fdur=(tmin($('fe').value)-tmin($('fh').value)+1440)%1440||60};
function addStep(min,t){
  const d=document.createElement('div');d.className='st';d.innerHTML='<input type="time" aria-label="Heure de l’étape" required><input maxlength="80" aria-label="Étape" placeholder="Ex. : photos de couple"><button type="button" aria-label="Retirer cette étape">×</button>';
  const[a,b]=d.querySelectorAll('input');a.value=hm(min%1440);b.value=t;d.lastChild.onclick=()=>d.remove();$('fpl').append(d);return b;
}
$('fadd').onclick=()=>{const l=[...$('fpl').querySelectorAll('[type=time]')].pop();addStep(l?.value?tmin(l.value)+15:tmin($('fh').value||'12:00'),'').focus()};
const readPlan=()=>[...$('fpl').children].map(d=>{const[a,b]=d.querySelectorAll('input');return{min:tmin(a.value||'00:00'),t:b.value.trim()}}).filter(x=>x.t).sort((a,b)=>a.min-b.min);
/* lieux de la journée : chacun a son bouton « Y aller » */
{const st=document.createElement('style');st.textContent='#fli{display:grid;gap:14px}.fl{display:grid;grid-template-columns:1fr 44px;gap:6px}.fl>button{padding:0;font-size:22px}.fl .fr{grid-column:1/-1;display:grid;gap:4px}.fl .fr:empty{display:none}.fl .fr button{text-align:left;padding:8px 12px;line-height:1.3}.fl .fa{grid-column:1/-1}.li{display:flex;align-items:center;gap:10px;padding:6px 0;border-top:1px solid var(--line)}.lis{margin:10px 0}.li span{flex:1;overflow-wrap:anywhere;line-height:1.25}.li small{display:block;color:var(--mut)}.li button{flex:none;font-size:15px}.li a{flex:none;display:inline-flex;align-items:center;min-height:44px;padding:0 16px;border-radius:12px;background:var(--btn);color:var(--btnt);font-weight:650;font-size:15px;text-decoration:none}#hplein{display:none}.plein #hplein{display:block;position:absolute;z-index:6;left:10px;top:calc(10px + env(safe-area-inset-top));width:50px;height:50px;padding:14px;background:var(--bg);box-shadow:0 2px 10px #0004}#app.plein #wxb{left:70px}';document.head.append(st);
$('mapbox').insertAdjacentHTML('beforeend','<button id="hplein" class="gohome" aria-label="Accueil">'+document.querySelector('.gohome').innerHTML+'</button>'); /* accueil depuis le plein écran */
$('fadd').parentElement.insertAdjacentHTML('beforebegin','<div class="pl"><span class="mut">Lieux où aller</span><div id="fli"></div><button type="button" id="fladd">Ajouter un lieu</button></div>')}
function addLieu(x){
  const d=document.createElement('div');d.className='fl';d.innerHTML='<input maxlength="60" aria-label="Nom du lieu à rejoindre" placeholder="Ex. : réception"><button type="button" aria-label="Retirer ce lieu">×</button><input class="fa" maxlength="120" autocomplete="off" aria-label="Adresse du lieu à rejoindre" placeholder="Chercher l’adresse"><div class="fr"></div>';
  const[a,b]=d.querySelectorAll('input'),r=d.querySelector('.fr');let t,n=0;
  if(x){d.P={a:x.a||'',lat:x.lat,lng:x.lng};a.value=x.n;b.value=x.a||x.lat+', '+x.lng}
  const go=async()=>{const q=b.value.trim(),k=++n;if(q.length<3)return r.innerHTML='';
    const m=q.match(/^(-?\d+(?:\.\d+)?)[,;\s]+(-?\d+(?:\.\d+)?)$/);let l;
    if(m&&Math.abs(m[1])<=85&&Math.abs(m[2])<=180)l=[{t:q,s:'Coordonnées',lat:+m[1],lng:+m[2]}];
    else{const v=(await Promise.allSettled(sources(q))).reverse();if(k!==n)return;const vu=new Set();l=v.flatMap(y=>y.value||[]).filter(y=>{const c=y.t+y.lat.toFixed(3)+y.lng.toFixed(3);return!vu.has(c)&&vu.add(c)}).slice(0,6)}
    r.innerHTML=l.map((y,i)=>`<button type="button" data-i="${i}">${esc(y.t)}<br><small>${esc(y.s)}</small></button>`).join('')||'<small class="mut">Aucun lieu trouvé. Ajoutez le nom de la ville.</small>';
    r.onclick=e=>{const y=l[e.target.closest('button')?.dataset.i];if(!y)return;const z=(y.s==='Coordonnées'?y.t:y.t+(y.s?', '+y.s:'')).slice(0,120);d.P={a:z,lat:y.lat,lng:y.lng};b.value=z;b.setCustomValidity('');r.innerHTML='';if(!a.value)a.value=y.t.slice(0,60)}};
  b.oninput=()=>{d.P=null;b.setCustomValidity('');clearTimeout(t);t=setTimeout(go,400)};
  b.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();clearTimeout(t);go()}};
  d.querySelector('button').onclick=()=>{n++;clearTimeout(t);d.remove()};$('fli').append(d);return a;
}
$('fladd').onclick=()=>addLieu().focus();
$('df').querySelector('.main').addEventListener('click',()=>{for(const d of[...$('fli').children]){const[a,b]=d.querySelectorAll('input');if(!a.value.trim()&&!b.value.trim())d.remove();else b.setCustomValidity(d.P?'':'Choisissez l’adresse dans la liste proposée.')}});
const readLieux=()=>[...$('fli').children].filter(d=>d.P).map(d=>({n:d.querySelector('input').value.trim()||d.P.a.slice(0,60),...d.P}));
const light=(p,m)=>{const a=sunAt(epoch(p.date,m,tzOf(p.lat,p.lng)),p.lat,p.lng).alt;return a<-6?'nuit':a<-4?'heure bleue':a<6?'heure dorée':'plein jour'};
const lien=p=>'https://celyanmemory.github.io/reperage-soleil/#note='+enc({...p,note:(p.note||'').slice(0,400),trk:p.trk&&{...p.trk,l:encP(thin(decP(p.trk.l),120))}});
const kom=p=>{const m=/^komoot(\d+)$/.exec(p.id);return m?'https://www.komoot.com/fr-fr/tour/'+m[1]:''};
const waze=(a,o)=>`https://www.waze.com/ul?ll=${a.toFixed(6)}%2C${o.toFixed(6)}&navigate=yes`;
function agenda(p){ /* rendez-vous prérempli : il reste à toucher « Enregistrer » dans Google Agenda */
  const f=n=>{const m=p.min+n,d=addDays(p.date,Math.floor(m/1440));return d.replace(/-/g,'')+'T'+hm(m%1440).replace(':','')+'00'};
  const txt=['Ouvrir dans Repérage : '+lien(p),kom(p)&&'Ouvrir dans Komoot : '+kom(p),(p.trk?'Aller au départ (Waze) : ':'Y aller (Waze) : ')+waze(p.lat,p.lng),...(p.li||[]).map(x=>x.n+' (Waze) : '+waze(x.lat,x.lng)),p.trk?'Randonnée : '+trkTxt(p.trk):'',(p.note||'').slice(0,1200),p.plan?.length?'Planning :\n'+p.plan.map(x=>`${hm(x.min)} ${x.t} (${light(p,x.min)})`).join('\n'):''].filter(Boolean).join('\n\n');
  return'https://calendar.google.com/calendar/render?'+new URLSearchParams({action:'TEMPLATE',text:(p.trk?'Randonnée : ':p.type==='pro'?'Shooting : ':'Photo perso : ')+p.name,dates:f(0)+'/'+f(p.dur||60),ctz:tzOf(p.lat,p.lng),location:p.lat.toFixed(6)+','+p.lng.toFixed(6),details:txt});
}
function ics(p){ /* fichier d’agenda standard : le téléphone propose dans quel agenda l’enregistrer */
  const q=new URL(agenda(p)).searchParams,B=String.fromCharCode(92),N=String.fromCharCode(10),R=String.fromCharCode(13)+N,E=k=>q.get(k).split(B).join(B+B).replace(/[,;]/g,B+'$&').split(N).join(B+'n'),D=m=>new Date(m).toISOString().slice(0,19).replace(/[-:]/g,'')+'Z',t=epoch(p.date,p.min,tzOf(p.lat,p.lng));
  return['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Celyan Memory//Reperage soleil//FR','BEGIN:VEVENT','UID:'+p.id+'-'+p.u+'@reperage-soleil','DTSTAMP:'+D(Date.now()),'DTSTART:'+D(t),'DTEND:'+D(t+(p.dur||60)*6e4),'SUMMARY:'+E('text'),'LOCATION:'+E('location'),'URL:'+(kom(p)||lien(p)),'DESCRIPTION:'+E('details'),'END:VEVENT','END:VCALENDAR'].map(l=>l.match(/.{1,45}/gu).join(R+' ')).join(R)+R;
}
function askDate(p){ /* la date se choisit au moment d’ajouter à l’agenda */
  const d=document.createElement('dialog');d.innerHTML='<form><h2>Ajouter à mon agenda</h2><label>Jour<input type="date" required></label><label>Heure<input type="time" required></label><div class="acts"><a class="ag" href="#">Ouvrir mon agenda</a><a href="#" target="_blank" rel="noopener">Google Agenda</a><button type="button">Annuler</button></div></form>';
  const[j,h]=d.querySelectorAll('input'),[a,g]=d.querySelectorAll('a');if(!p.nd)j.value=p.date;h.value=hm(p.min);
  a.onclick=g.onclick=e=>{if(!d.firstChild.reportValidity())return e.preventDefault();p.date=j.value;p.min=tmin(h.value);p.nd=0;p.u=Date.now();
    if(e.currentTarget===g)g.href=agenda(p);else{a.href=URL.createObjectURL(new Blob([ics(p)],{type:'text/calendar;charset=utf-8'}));if(!/iP(hone|ad|od)/.test(navigator.userAgent))a.download='agenda.ics'}
    savePlaces();list();setTimeout(()=>d.close(),600)};
  d.querySelector('button').onclick=()=>d.close();d.firstChild.onsubmit=e=>{e.preventDefault();a.click()};d.onclose=()=>d.remove();document.body.append(d);d.showModal();
}
$('df').onsubmit=e=>{
  e.preventDefault();const name=$('fn').value.trim();if(!name)return $('fn').focus();
  const[h,m]=$('fh').value.split(':');const v={name,type:ftype,date:$('fd').value,min:+h*60+ +m,note:$('fo').value.trim(),dur:fdur,plan:readPlan(),li:readLieux(),u:Date.now(),nd:0};if(ftrk)v.trk=ftrk;
  if(edit)Object.assign(edit,v);else{edit={id:Date.now().toString(36)+Math.random().toString(36).slice(2,6),lat:S.lat,lng:S.lng,...v};places.push(edit)}
  if(edit.lat===S.lat&&edit.lng===S.lng){S.name=name;cur=edit.id;S.date=edit.date;S.min=edit.min;$('bsave').textContent='Modifier'}
  arch=!!edit.ar;S.filter=ftype;savePlaces();saveView();list();drawPois();drawTrk();dirty=true;$('dlg').close();toast(`« ${name} » est enregistré.`);
};
const frd=(d,m)=>new Date(d+'T00:00Z').toLocaleDateString('fr-FR',{timeZone:'UTC',weekday:'short',day:'numeric',month:'long',year:'numeric'})+' à '+hm(m);
function drawPois(){
  poiLayer.clearLayers();
  for(const p of places){if(p.id===cur||p.ar)continue;
    L.marker([p.lat,p.lng],{icon:pinIcon(COL[p.type]),alt:p.name}).bindTooltip(esc(p.name),{direction:'top',offset:[0,-26]}).on('click',()=>go(p)).addTo(poiLayer)}
}
function go(p){setPlay();if(!p.nd){S.date=p.date;S.min=p.min}setPoint(p.lat,p.lng,p.name,p.id);if(p.trk&&trkL.getLayers().length)map.fitBounds(trkL.getBounds(),{padding:[30,30]});else map.setView([p.lat,p.lng],Math.max(17,map.getZoom()));$('list').classList.remove('open');dirty=true}
$('flt').insertAdjacentHTML('beforeend','<button data-f="arch">Archives</button>');
let arch=false,ouv=null; /* note dépliée : une seule à la fois */
function list(){
  const ft=S.filter||(places.length&&!places.some(p=>p.type==='pro')?'perso':'pro');$('flt').querySelectorAll('button').forEach(b=>b.textContent={pro:'Pro ',perso:'Perso ',arch:'Archives '}[b.dataset.f]+places.filter(p=>b.dataset.f==='arch'?p.ar:!p.ar&&p.type===b.dataset.f).length);seg($('flt'),'f',arch?'arch':ft);const td=wall(Date.now(),S.tz).date;
  const l=places.filter(p=>arch?p.ar:!p.ar&&p.type===ft).sort((a,b)=>{const x=a.date<td,y=b.date<td;return x-y||(x?-1:1)*((a.date+hm(a.min)).localeCompare(b.date+hm(b.min)))});
  $('items').innerHTML=l.map(p=>`<div class="it" data-id="${esc(p.id)}"><button class="go" aria-expanded="${ouv===p.id}"><span class="dot" style="background:${COL[p.type]}"></span><strong>${esc(p.name)}</strong></button><div class="det"${ouv===p.id?'':' hidden'}><span class="mut">${p.type==='pro'?'Pro':'Perso'}, ${p.nd?'date à choisir':esc(frd(p.date,p.min))+(p.dur?'–'+hm((p.min+p.dur)%1440):'')+(p.date<td?' (passé)':'')}</span>${p.trk?`<br><span>${esc(trkTxt(p.trk))}</span>`:''}${p.note?`<p>${esc(p.note)}</p>`:''}${p.li?.length?`<div class="lis">${p.li.map((x,i)=>`<div class="li"><span><b>${esc(x.n)}</b>${x.a&&!/^[-\d., ]+$/.test(x.a)?`<small>${esc(x.a)}</small>`:''}</span><button class="lc" data-i="${i}" aria-label="Voir sur la carte : ${esc(x.n)}">Carte</button><a target="_blank" rel="noopener" href="${waze(x.lat,x.lng)}" aria-label="Y aller : ${esc(x.n)}">Y aller</a></div>`).join('')}</div>`:''}${p.plan?.length?`<ul>${p.plan.map(x=>`<li><b>${hm(x.min)}</b> ${esc(x.t)} <small>${light(p,x.min)}</small></li>`).join('')}</ul>`:''}<div class="acts">${kom(p)?`<a class="ag" target="_blank" rel="noopener" href="${kom(p)}">Ouvrir dans Komoot</a>`:''}<button class="ag cal">Ajouter à mon agenda</button>${p.li?.some(x=>map.distance([x.lat,x.lng],[p.lat,p.lng])<150)?'':`<a target="_blank" rel="noopener" href="${waze(p.lat,p.lng)}">${p.trk?'Aller au départ (Waze)':'Naviguer (Waze)'}</a>`}<button class="mp">Voir sur la carte</button><button class="ed">Modifier</button><button class="of">${off[p.id]?'Carte téléchargée':'Télécharger la carte'}</button><button class="ar">${p.ar?'Remettre dans les notes':'Archiver'}</button><button class="rm">Supprimer</button></div></div></div>`).join('')||`<p class="mut">${arch?'Aucune note archivée. Ouvrez une note terminée, puis touchez « Archiver ».':places.length?'Aucun lieu dans cette catégorie.':'Touchez la carte ou cherchez un endroit, puis « Enregistrer ». Le lieu apparaîtra ici avec sa date, son heure et sa note.'}</p>`;
}
$('items').onclick=e=>{
  const id=e.target.closest('.it')?.dataset.id,p=places.find(x=>x.id===id);if(!p)return;
  if(e.target.closest('.go')){ouv=ouv===id?null:id;$('items').querySelectorAll('.it').forEach(d=>{const o=d.dataset.id===ouv;d.querySelector('.go').setAttribute('aria-expanded',o);d.querySelector('.det').hidden=!o});e.target.closest('.it').scrollIntoView({block:'nearest'});return}
  if(e.target.closest('.mp'))go(p);
  const lc=e.target.closest('.lc');if(lc){const x=p.li[lc.dataset.i];setPlay();if(!p.nd){S.date=p.date;S.min=p.min}setPoint(x.lat,x.lng,x.n);map.setView([x.lat,x.lng],17);$('list').classList.remove('open');dirty=true}
  if(e.target.closest('.ed'))openForm(p);if(e.target.closest('.cal'))askDate(p);
  if(e.target.closest('.of'))saveMap(p);
  if(e.target.closest('.ar')){const f=v=>{if(v)p.ar=1;else delete p.ar;p.u=Date.now();savePlaces();list();drawPois()},o=!p.ar;ouv=null;f(o);toast(`« ${p.name} » ${o?'est dans les archives':'est de retour dans les notes'}.`,'Annuler',()=>f(!o))}
  if(e.target.closest('.rm')){places=places.filter(x=>x!==p);if(cur===id){cur=null;$('bsave').textContent='Enregistrer';drawTrk()}savePlaces();list();drawPois();toast(`« ${p.name} » supprimé.`,'Annuler',()=>{p.u=Date.now();places.push(p);savePlaces();list();drawPois()})}
};
$('flt').onclick=e=>{const f=e.target.dataset.f;if(f==='arch'){arch=true;list()}else if(f!=null){arch=false;S.filter=f;saveView();list();drawPois()}};
$('bopen').onclick=()=>{list();$('list').classList.add('open')};$('bclose').onclick=()=>$('list').classList.remove('open');

/* ---------- accueil ---------- */
function home(o){
  $('home').hidden=!o;$('app').inert=o;if(!o)return;setPlay();
  const w=wall(Date.now(),S.tz),ms=Date.now(),t=SunCalc.getTimes(new Date(epoch(w.date,720,S.tz)),S.lat,S.lng),q=x=>isNaN(x)?'–':hm(wall(+x,S.tz).min);
  $('hinfo').textContent=`Aujourd’hui${S.name&&S.name!=='Ma position'?', '+S.name:''} : soleil de ${q(t.sunrise)} à ${q(t.sunset)}`+(navigator.onLine?'':'. Hors connexion : vos notes et les cartes téléchargées restent consultables.');
  const f=(ms-t.sunrise)/(t.sunset-t.sunrise),day=f>0&&f<1,a=Math.PI*(1-f),x=200+140*Math.cos(a),y=165-125*Math.sin(a);
  $('harc').innerHTML=`<path d="M60 165A140 125 0 0 1 340 165" fill="none" stroke="#ffb400" stroke-width="4" stroke-dasharray="2 9" stroke-linecap="round"/><path d="M0 166H400" stroke="#7f84b5" stroke-width="2"/>${day?`<path d="M200 165 ${200-(x-200)*.8} 192" stroke="#0e1030" stroke-width="9" stroke-linecap="round"/><circle cx="${x}" cy="${y}" r="17" fill="#ffb400"/>`:''}<circle cx="200" cy="138" r="7" fill="#fff"/><path d="M200 147v18" stroke="#fff" stroke-width="9" stroke-linecap="round"/>`;
  const n=places.filter(p=>!p.ar).length;$('hcount').textContent=n?`${n} lieu${n>1?'x':''} enregistré${n>1?'s':''}`:'Aucun lieu enregistré pour l’instant';
  const k=w.date+hm(w.min),p=places.filter(p=>!p.nd&&!p.ar&&p.date+hm(p.min)>=k).sort((a,b)=>(a.date+hm(a.min)).localeCompare(b.date+hm(b.min)))[0];
  $('hnext').hidden=!p;if(p){$('hnext').innerHTML=`Prochain shooting<b>${esc(p.name)}</b>${esc(frd(p.date,p.min))}`;$('hnext').onclick=()=>{home(false);go(p)}}
}
const openNotes=()=>{arch=false;home(false);list();$('list').classList.add('open')};
$('gomap').onclick=()=>{home(false);$('list').classList.remove('open')};$('gonotes').onclick=openNotes;
document.querySelectorAll('.gohome').forEach(b=>b.onclick=()=>{if($('app').classList.contains('plein'))full(false);home(true)});

/* transfert et sauvegarde */
const enc=o=>btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(o)))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const dec=s=>JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0))));
function merge(a){
  let n=0;if(!Array.isArray(a))throw 0;
  for(const p of a){if(p?.x){const i=places.findIndex(y=>y.id===p.id);if(i>=0&&places[i].u<=p.u){places.splice(i,1);n++}continue} /* note retirée */
    if(!p||!isFinite(p.lat)||!isFinite(p.lng)||Math.abs(p.lat)>90||Math.abs(p.lng)>180||!p.name||!/^\d{4}-\d\d-\d\d$/.test(p.date))continue;
    const c={id:String(p.id),name:String(p.name).slice(0,80),type:p.type==='perso'?'perso':'pro',note:String(p.note||'').slice(0,2000),lat:+p.lat,lng:+p.lng,date:p.date,min:Math.min(1439,Math.max(0,p.min|0)),dur:Math.min(1440,Math.max(0,p.dur|0)),plan:(Array.isArray(p.plan)?p.plan:[]).slice(0,40).map(x=>({min:Math.min(1439,Math.max(0,x?.min|0)),t:String(x?.t||'').slice(0,80)})).filter(x=>x.t),u:+p.u||0};if(p.nd)c.nd=1;if(p.ar)c.ar=1;
    c.li=(Array.isArray(p.li)?p.li:[]).slice(0,20).filter(x=>x&&isFinite(x.lat)&&isFinite(x.lng)&&Math.abs(x.lat)<=90&&Math.abs(x.lng)<=180).map(x=>({n:String(x.n||'').slice(0,60),a:String(x.a||'').slice(0,120),lat:+x.lat,lng:+x.lng}));
    const t=p.trk;if(t&&/^[?-~]{4,6000}$/.test(t.l))c.trk={l:t.l,km:+t.km||0,up:t.up|0,dur:Math.max(5,t.dur|0)};
    const i=places.findIndex(x=>x.id===c.id);if(i<0){places.push(c);n++}else if(places[i].u<c.u){places[i]=c;n++}}
  savePlaces();list();drawPois();toast(n?'Vos notes sont à jour.':'Tout était déjà à jour.');
}
$('bshare').onclick=async()=>{
  if(!places.length)return toast('Aucun lieu à envoyer.');
  if(location.protocol==='file:')return toast('Disponible une fois l’appli en ligne. En attendant, utilisez « Sauvegarder ».');
  const url=location.href.split('#')[0]+'#lieux='+enc(places);
  try{if(navigator.share)await navigator.share({title:'Mes lieux de shooting',url});else{await navigator.clipboard.writeText(url);toast('Lien copié. Ouvrez-le sur l’autre appareil.')}}catch(e){if(e.name!=='AbortError')toast('Envoi impossible. Utilisez « Sauvegarder ».')}
};
$('bexp').onclick=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(places,null,1)],{type:'application/json'}));a.download='mes-lieux-shooting.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)};
$('bimp').onclick=()=>$('fimp').click();
$('fimp').onchange=async e=>{try{merge(JSON.parse(await e.target.files[0].text()).map(p=>places.some(z=>z.id===p.id)?p:{...p,u:Date.now()}))}catch{toast('Ce fichier n’est pas une sauvegarde de l’appli.')}e.target.value=''};
function openLink(h){
  const n=h.match(/#(note|lieux)=([\w-]+)/);if(!n)return false;
  try{const x=dec(n[2]);if(n[1]==='lieux'){const a=h.endsWith('.a'),k=n[2].slice(-60);if(!a||store.get('rs.lien','')!==k)merge(x);if(a){store.set('rs.lien',k);$('list').classList.remove('open');home(true)}else openNotes();return true} /* .a : bouton de la page perso, importé une seule fois */
    const o=places.find(p=>p.id===x.id);if(!o||(o.u<x.u&&x.note.length<400))merge([x]);
    const p=places.find(p=>p.id===x.id);home(false);go(p)}catch{toast('Lien incomplet. Renvoyez-le depuis l’autre appareil.')}
  return true;
}
function fromHash(){const h=location.hash;if(/^#(note|lieux)=/.test(h)){history.replaceState(null,'',location.pathname);openLink(h)}}
$('bcol').onclick=async()=>{let t='';try{t=await navigator.clipboard.readText()}catch{}if(!openLink(t)){t=prompt('Collez ici le lien reçu :')||'';if(t&&!openLink(t))toast('Ce lien ne vient pas de l’appli.')}};
addEventListener('hashchange',fromHash);
let tt;function toast(m,b,f){const t=$('toast');clearTimeout(tt);t.hidden=!m;if(!m)return;t.textContent='';const s=document.createElement('span');s.textContent=m;t.append(s);if(b){const x=document.createElement('button');x.textContent=b;x.onclick=()=>{f();toast()};t.append(x)}tt=setTimeout(()=>t.hidden=true,b?7000:4500)}

/* ---------- caméra : soleil en réalité augmentée ---------- */
const AR={on:false,o:null,off:null,good:false,adj:0,pos:null,stream:null};
const norm=a=>((a+540)%360)-180;
function onOri(e){
  if(e.alpha==null)return;
  if(e.webkitCompassHeading!=null){ /* iPhone : alpha est relatif, on le recale sur la boussole */
    const g=e.beta>15&&e.beta<72&&Math.abs(e.gamma)<35,o=norm(360-e.webkitCompassHeading-e.alpha);
    if(e.webkitCompassHeading>=0&&(g||!AR.good))AR.off=AR.off==null||(g&&!AR.good)?o:AR.off+norm(o-AR.off)*.08;
    if(g)AR.good=true;
  }else if(e.type==='deviceorientationabsolute'||e.absolute)AR.off=0;
  else if(AR.off===0)return;
  AR.o=[e.alpha,e.beta,e.gamma];
}
$('bar').onclick=async()=>{
  setPlay();$('ar').hidden=false;Object.assign(AR,{on:true,o:null,off:null,good:false,adj:0,pos:null});arMsg('Ouverture de la caméra…');
  let ok=true;try{if(window.DeviceOrientationEvent?.requestPermission)ok=await DeviceOrientationEvent.requestPermission()==='granted'}catch{ok=false}
  if(!AR.on)return;
  addEventListener('deviceorientationabsolute',onOri);addEventListener('deviceorientation',onOri);
  navigator.geolocation?.getCurrentPosition(p=>{AR.pos=[p.coords.latitude,p.coords.longitude]},()=>{},{timeout:10000,maximumAge:3e5});
  let cam=true;
  try{const s=await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment',width:{ideal:1920},height:{ideal:1080}},audio:false});if(!AR.on){s.getTracks().forEach(t=>t.stop());return}AR.stream=s;$('vid').srcObject=s;await $('vid').play().catch(()=>{})}catch{cam=false}
  if(!AR.on)return;
  if(!cam&&!ok)return arMsg('La caméra et la boussole sont refusées. Autorisez-les dans les réglages du navigateur, puis rouvrez cette vue.');
  if(!cam)arMsg('Caméra refusée ou absente. Autorisez-la dans les réglages du navigateur.');
  else if(!ok)arMsg('Boussole refusée : le soleil ne peut pas être placé. Fermez puis rouvrez cette vue et acceptez.');
  else{arMsg('Tenez le téléphone incliné quelques secondes, puis levez-le. Si le tracé est décalé, faites-le glisser au doigt.');
    setTimeout(()=>{if(!AR.on)return;arMsg(AR.o?'':'Cet appareil n’a pas de boussole. Utilisez cette vue sur un téléphone.')},7000)}
};
const arMsg=t=>{$('armsg').textContent=t;$('armsg').style.visibility=t?'':'hidden'};
function arClose(){AR.on=false;AR.stream?.getTracks().forEach(t=>t.stop());AR.stream=null;$('vid').srcObject=null;removeEventListener('deviceorientation',onOri);removeEventListener('deviceorientationabsolute',onOri);$('ar').hidden=true}
$('arx').onclick=arClose;addEventListener('pagehide',()=>AR.on&&arClose());
let drag=null;
$('arc').onpointerdown=e=>{drag=[e.clientX,AR.adj];$('arc').setPointerCapture(e.pointerId)};
$('arc').onpointermove=e=>{if(drag)AR.adj=drag[1]+(e.clientX-drag[0])/(AR.f||500)/D};
$('arc').onpointerup=$('arc').onpointercancel=()=>drag=null;
/* direction (azimut, hauteur) -> pixel de l'écran ; null si derrière */
function projector(o,off,ang,f,cx,cy){
  const a=(o[0]+off)*D,b=o[1]*D,c=o[2]*D,ca=Math.cos(a),sa=Math.sin(a),cb=Math.cos(b),sb=Math.sin(b),cg=Math.cos(c),sg=Math.sin(c),t=ang*D;
  const X=[ca*cg-sa*sb*sg,sa*cg+ca*sb*sg,-cb*sg],Y=[-sa*cb,ca*cb,sb],Z=[ca*sg+sa*sb*cg,sa*sg-ca*sb*cg,cb*cg];
  const dot=(u,v)=>u[0]*v[0]+u[1]*v[1]+u[2]*v[2];
  return(az,alt)=>{const v=[Math.sin(az*D)*Math.cos(alt*D),Math.cos(az*D)*Math.cos(alt*D),Math.sin(alt*D)],x=dot(X,v),y=dot(Y,v),z=-dot(Z,v),sx=x*Math.cos(t)-y*Math.sin(t),sy=x*Math.sin(t)+y*Math.cos(t);
    return{x:cx+f*sx/z,y:cy-f*sy/z,z,sx,sy}};
}
let arKey='',arP;
function arPaths(la,lo){
  const k=[S.date,la,lo].join();if(k===arKey)return arP;arKey=k;const y=S.date.slice(0,4);
  const mkp=d=>{const t=epoch(d,0,S.tz),r=[];for(let i=0;i<=144;i++)r.push({...sunAt(t+i*6e5,la,lo),m:i*10});return r};
  return arP={day:mkp(S.date),jun:mkp(y+'-06-21'),dec:mkp(y+'-12-21')};
}
function arDraw(){
  const c=$('arc'),d=Math.min(2,devicePixelRatio||1),W=c.clientWidth,H=c.clientHeight;if(c.width!==Math.round(W*d)||c.height!==Math.round(H*d)){c.width=Math.round(W*d);c.height=Math.round(H*d)}
  const g=c.getContext('2d');g.setTransform(d,0,0,d,0,0);g.clearRect(0,0,W,H);
  const[la,lo]=AR.pos||[S.lat,S.lng],lu=astre==='lune',s=(lu?moonAt:sunAt)(now(),la,lo);
  $('arlab').textContent=`${frd(S.date,S.min)} · ${s.alt>0?'hauteur '+Math.round(s.alt)+'°':'sous l’horizon'}`;
  if(!AR.o||AR.off==null)return;
  const v=$('vid'),vw=v.videoWidth||W,vh=v.videoHeight||H,sc=Math.max(W/vw,H/vh),f=AR.f=Math.max(vw,vh)/2/Math.tan(33*D)*sc;
  const P=projector(AR.o,AR.off-AR.adj,screen.orientation?.angle??(window.orientation||0),f,W/2,H/2);
  const poly=(l,col,w,dash=[])=>{g.strokeStyle=col;g.lineWidth=w;g.setLineDash(dash);g.beginPath();let up=true;for(const q of l){const p=P(q.az,q.alt);if(p.z<.15||q.alt<-3){up=true;continue}g[up?'moveTo':'lineTo'](p.x,p.y);up=false}g.stroke();g.setLineDash([])};
  g.font='700 15px system-ui';g.textAlign='center';g.textBaseline='middle';g.lineJoin='round';
  const txt=(t,x,y)=>{g.lineWidth=4;g.strokeStyle='#0b0d20';g.strokeText(t,x,y);g.fillStyle='#fff';g.fillText(t,x,y)};
  const hz=[];for(let a=0;a<=360;a+=3)hz.push({az:a,alt:0});poly(hz,'#fff',2);
  for(let a=0;a<360;a+=15){const p=P(a,0);if(p.z>.15)txt(a%45?a+'°':card(a),p.x,p.y+16)}
  const Q=lu?{day:arMoon(la,lo)}:arPaths(la,lo);if(!lu){poly(Q.jun,'#ff7a4d',2,[6,6]);poly(Q.dec,'#7fb2ff',2,[6,6]);
  for(const[l,t]of[[Q.jun,'21 juin'],[Q.dec,'21 déc.']]){const n=l.reduce((a,b)=>b.alt>a.alt?b:a),p=P(n.az,n.alt);if(p.z>.15)txt(t,p.x,p.y-14)}}
  poly(Q.day,'#0b0d20',8);poly(Q.day,lu?'#cfd6ff':'#ffb400',5);
  for(const q of Q.day)if(q.m%60===0&&q.m<1440&&q.alt>0){const p=P(q.az,q.alt);if(p.z>.15){g.fillStyle='#fff';g.beginPath();g.arc(p.x,p.y,4,0,7);g.fill();txt(q.m/60+' h',p.x,p.y-16)}}
  const p=P(s.az,s.alt);
  if(p.z>.15&&p.x>-20&&p.x<W+20&&p.y>-20&&p.y<H+20){g.fillStyle=s.alt>0?lu?'#f4efdc':'#ffb400':'#8a8fb5';g.strokeStyle='#fff';g.lineWidth=4;g.beginPath();g.arc(p.x,p.y,22,0,7);g.fill();g.stroke()}
  else{const n=Math.hypot(p.sx,p.sy)||1,r=Math.min(W,H)*.34,x=W/2+p.sx/n*r,y=H/2-p.sy/n*r,a=Math.atan2(-p.sy,p.sx);
    g.save();g.translate(x,y);g.rotate(a);g.fillStyle='#ffb400';g.strokeStyle='#0b0d20';g.lineWidth=3;g.beginPath();g.moveTo(22,0);g.lineTo(-12,-16);g.lineTo(-12,16);g.closePath();g.stroke();g.fill();g.restore();txt(lu?'Lune':'Soleil',x,y+(p.sy>0?34:-34))}
}

/* ---------- démarrage ---------- */
addEventListener('keydown',e=>{if(e.key==='Escape'){if(AR.on)arClose();$('list').classList.remove('open');$('res').hidden=true;layers(false)}});
base();loadM();loadW();place();list();drawPois();drawTrk();chip();loadB();home(true);fromHash();requestAnimationFrame(loop);
for(const k in off)if(!places.some(p=>p.id===k)){delete off[k];store.set('rs.off',off);if(!Object.keys(off).length)window.caches?.delete(CARTES)}
navigator.storage?.persist?.().catch(()=>{});
if('serviceWorker'in navigator&&/^https:|^http:\/\/localhost/.test(location.href))navigator.serviceWorker.register('sw.js').catch(()=>{});
window.__t={S,AR,projector,sunAt,epoch,wall,shaded,near:()=>near,onOri,setPoint};
}
