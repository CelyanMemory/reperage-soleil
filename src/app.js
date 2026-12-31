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
const planIgn=()=>ign('GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2','image/png',19),ortho=()=>ign('ORTHOIMAGERY.ORTHOPHOTOS','image/jpeg',19);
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
  baseL.forEach(l=>map.removeLayer(l));baseL=BASES[S.base][1]();baseL.forEach((l,i)=>l.setZIndex(i+1).addTo(map));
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
async function loadTile(x,y){
  const w=tlo(x),e=tlo(x+1),n=tla(y),s=tla(y+1);let out=[];
  if(inFr((n+s)/2,(w+e)/2)){
    const j=await getJSON(`https://data.geopf.fr/wfs/ows?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&TYPENAMES=BDTOPO_V3:batiment&OUTPUTFORMAT=application/json&SRSNAME=EPSG:4326&COUNT=5000&PROPERTYNAME=hauteur,geometrie&BBOX=${s},${w},${n},${e},urn:ogc:def:crs:EPSG::4326`);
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
  drawShadows(s);drawSun(s,T);band(T);
  const sh=s.alt>0&&shaded(s),L0=1.7/Math.tan(s.alt*D);
  const st=s.alt<-6?'Nuit':s.alt<-4?'Heure bleue':s.alt<0?'Heure dorée, soleil sous l’horizon':sh?'À l’ombre d’un bâtiment':s.alt<6?'Heure dorée, au soleil':'Au soleil';
  $('pname').textContent=S.name||`${S.lat.toFixed(5)}, ${S.lng.toFixed(5)}`;$('state').textContent=st;
  const h=m=>m==null?'–':hm(m);
  $('facts').innerHTML=[['Lever',h(T.rise)],['Coucher',h(T.set)],['Hauteur',Math.round(s.alt)+'°'],['Direction',Math.round(s.az)+'° '+card(s.az)],['Doré matin',h(T.gC)==='–'?'–':'→ '+h(T.gC)],['Doré soir',h(T.gD)==='–'?'–':h(T.gD)+' →'],['Midi soleil',h(T.noon)],['Ombre 1m70',s.alt>0?(L0>99?'> 99 m':f1(L0)+' m'):'–']].map(([a,b])=>`<div><b>${b}</b>${a}</div>`).join('');
  const set=(e,v)=>{if(document.activeElement!==e&&e.value!==v)e.value=v};
  $('rt').value=S.min;$('art').value=S.min;set($('tin'),hm(S.min));set($('din'),S.date);
  const y=+S.date.slice(0,4);$('rd').max=doy(y+'-12-31');$('rd').value=doy(S.date);
  $('rt').setAttribute('aria-valuetext',hm(S.min));
  const my=Intl.DateTimeFormat().resolvedOptions().timeZone;$('tzl').textContent=S.tz===my?'':'heure locale du lieu';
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
  mark.setLatLng([lat,lng]);$('bsave').textContent=cur?'Modifier':'Enregistrer';setNear();saveView();loadB();drawPois();
}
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

/* ---------- recherche ---------- */
let sn=0,st;
async function search(enter){
  const q=$('q').value.trim(),n=++sn,box=$('res');if(q.length<3){box.hidden=true;return}
  const m=q.match(/^(-?\d+(?:\.\d+)?)[,;\s]+(-?\d+(?:\.\d+)?)$/);
  if(m&&Math.abs(m[1])<=85&&Math.abs(m[2])<=180)return show([{t:q,s:'Coordonnées',lat:+m[1],lng:+m[2]}]);
  const c=map.getCenter(),e=encodeURIComponent(q);
  const ph=getJSON(`https://photon.komoot.io/api/?q=${e}&lang=fr&limit=7&lat=${c.lat.toFixed(3)}&lon=${c.lng.toFixed(3)}`).then(j=>j.features.map(f=>{const p=f.properties,a=[p.housenumber,p.street].filter(Boolean).join(' ');return{t:p.name||a||p.city,s:[p.name?a:'',p.city!==p.name?[p.postcode,p.city].filter(Boolean).join(' '):'',p.state,p.country].filter(Boolean).join(', '),lat:f.geometry.coordinates[1],lng:f.geometry.coordinates[0]}}));
  const ig=getJSON(`https://data.geopf.fr/geocodage/search?q=${e}&index=address,poi&limit=5&lat=${c.lat.toFixed(3)}&lon=${c.lng.toFixed(3)}`).then(j=>j.features.filter(f=>f.properties.score>.6).map(f=>{const p=f.properties,o=x=>Array.isArray(x)?x[0]:x;return{t:p.toponym||o(p.name),s:[p._type==='poi'?o(p.category):o(p.postcode),o(p.city)].filter(Boolean).join(', '),sc:p.score,lat:f.geometry.coordinates[1],lng:f.geometry.coordinates[0]}}));
  let r=await Promise.allSettled([ig,ph]);if(n!==sn)return;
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
let edit=null,ftype='pro';
const seg=(el,k,v)=>el.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',b.dataset[k]===v));
const setT=t=>{ftype=t;seg($('ft'),'t',t)};
$('ft').onclick=e=>{const t=e.target.dataset.t;if(t)setT(t)};
function openForm(p){
  edit=p;$('dt').textContent=p?'Modifier ce lieu':'Enregistrer ce lieu';
  $('fn').value=p?p.name:S.name==='Ma position'?'':S.name;setT(p?.type||S.filter||'pro');
  const same=p&&p.id===cur;$('fd').value=p&&!same?p.date:S.date;$('fh').value=hm(p&&!same?p.min:S.min);$('fo').value=p?.note||'';
  $('dlg').showModal();if(!p)$('fn').focus();
}
$('bsave').onclick=()=>{setPlay();openForm(places.find(p=>p.id===cur))};
$('fc').onclick=()=>$('dlg').close();
$('df').onsubmit=e=>{
  e.preventDefault();const name=$('fn').value.trim();if(!name)return $('fn').focus();
  const[h,m]=$('fh').value.split(':');const v={name,type:ftype,date:$('fd').value,min:+h*60+ +m,note:$('fo').value.trim(),u:Date.now()};
  if(edit)Object.assign(edit,v);else{edit={id:Date.now().toString(36)+Math.random().toString(36).slice(2,6),lat:S.lat,lng:S.lng,...v};places.push(edit)}
  if(edit.lat===S.lat&&edit.lng===S.lng){S.name=name;cur=edit.id;S.date=edit.date;S.min=edit.min;$('bsave').textContent='Modifier'}
  savePlaces();saveView();list();drawPois();dirty=true;$('dlg').close();toast(`« ${name} » est enregistré.`);
};
const frd=(d,m)=>new Date(d+'T00:00Z').toLocaleDateString('fr-FR',{timeZone:'UTC',weekday:'short',day:'numeric',month:'long',year:'numeric'})+' à '+hm(m);
function drawPois(){
  poiLayer.clearLayers();
  for(const p of places){if(p.id===cur||(S.filter&&p.type!==S.filter))continue;
    L.marker([p.lat,p.lng],{icon:pinIcon(COL[p.type]),alt:p.name}).bindTooltip(esc(p.name),{direction:'top',offset:[0,-26]}).on('click',()=>go(p)).addTo(poiLayer)}
}
function go(p){setPlay();S.date=p.date;S.min=p.min;setPoint(p.lat,p.lng,p.name,p.id);map.setView([p.lat,p.lng],Math.max(17,map.getZoom()));$('list').classList.remove('open');dirty=true}
function list(){
  seg($('flt'),'f',S.filter);const td=wall(Date.now(),S.tz).date;
  const l=places.filter(p=>!S.filter||p.type===S.filter).sort((a,b)=>{const x=a.date<td,y=b.date<td;return x-y||(x?-1:1)*((a.date+hm(a.min)).localeCompare(b.date+hm(b.min)))});
  $('items').innerHTML=l.map(p=>`<div class="it" data-id="${esc(p.id)}"><button class="go"><span class="dot" style="background:${COL[p.type]}"></span><strong>${esc(p.name)}</strong><br><span class="mut">${p.type==='pro'?'Pro':'Perso'}, ${esc(frd(p.date,p.min))}${p.date<td?' (passé)':''}</span>${p.note?`<p>${esc(p.note)}</p>`:''}</button><div class="acts"><button class="ed">Modifier</button><a target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}">Itinéraire</a><button class="rm">Supprimer</button></div></div>`).join('')||`<p class="mut">${places.length?'Aucun lieu dans cette catégorie.':'Touchez la carte ou cherchez un endroit, puis « Enregistrer ». Le lieu apparaîtra ici avec sa date, son heure et sa note.'}</p>`;
}
$('items').onclick=e=>{
  const id=e.target.closest('.it')?.dataset.id,p=places.find(x=>x.id===id);if(!p)return;
  if(e.target.closest('.go'))go(p);
  if(e.target.closest('.ed'))openForm(p);
  if(e.target.closest('.rm')){places=places.filter(x=>x!==p);if(cur===id){cur=null;$('bsave').textContent='Enregistrer'}savePlaces();list();drawPois();toast(`« ${p.name} » supprimé.`,'Annuler',()=>{places.push(p);savePlaces();list();drawPois()})}
};
$('flt').onclick=e=>{const f=e.target.dataset.f;if(f!=null){S.filter=f;saveView();list();drawPois()}};
$('bopen').onclick=()=>{list();$('list').classList.add('open')};$('bclose').onclick=()=>$('list').classList.remove('open');

/* ---------- accueil ---------- */
function home(o){
  $('home').hidden=!o;$('app').inert=o;if(!o)return;setPlay();
  const w=wall(Date.now(),S.tz),ms=Date.now(),t=SunCalc.getTimes(new Date(epoch(w.date,720,S.tz)),S.lat,S.lng),q=x=>isNaN(x)?'–':hm(wall(+x,S.tz).min);
  $('hinfo').textContent=`Aujourd’hui${S.name&&S.name!=='Ma position'?', '+S.name:''} : soleil de ${q(t.sunrise)} à ${q(t.sunset)}`;
  const f=(ms-t.sunrise)/(t.sunset-t.sunrise),day=f>0&&f<1,a=Math.PI*(1-f),x=200+140*Math.cos(a),y=165-125*Math.sin(a);
  $('harc').innerHTML=`<path d="M60 165A140 125 0 0 1 340 165" fill="none" stroke="#ffb400" stroke-width="4" stroke-dasharray="2 9" stroke-linecap="round"/><path d="M0 166H400" stroke="#7f84b5" stroke-width="2"/>${day?`<path d="M200 165 ${200-(x-200)*.8} 192" stroke="#0e1030" stroke-width="9" stroke-linecap="round"/><circle cx="${x}" cy="${y}" r="17" fill="#ffb400"/>`:''}<circle cx="200" cy="138" r="7" fill="#fff"/><path d="M200 147v18" stroke="#fff" stroke-width="9" stroke-linecap="round"/>`;
  const n=places.length;$('hcount').textContent=n?`${n} lieu${n>1?'x':''} enregistré${n>1?'s':''}`:'Aucun lieu enregistré pour l’instant';
  const k=w.date+hm(w.min),p=places.filter(p=>p.date+hm(p.min)>=k).sort((a,b)=>(a.date+hm(a.min)).localeCompare(b.date+hm(b.min)))[0];
  $('hnext').hidden=!p;if(p){$('hnext').innerHTML=`Prochain shooting<b>${esc(p.name)}</b>${esc(frd(p.date,p.min))}`;$('hnext').onclick=()=>{home(false);go(p)}}
}
const openNotes=()=>{home(false);list();$('list').classList.add('open')};
$('gomap').onclick=()=>{home(false);$('list').classList.remove('open')};$('gonotes').onclick=openNotes;
document.querySelectorAll('.gohome').forEach(b=>b.onclick=()=>home(true));

/* transfert et sauvegarde */
const enc=o=>btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(o)))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const dec=s=>JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0))));
function merge(a){
  let n=0;if(!Array.isArray(a))throw 0;
  for(const p of a){if(!p||!isFinite(p.lat)||!isFinite(p.lng)||Math.abs(p.lat)>90||Math.abs(p.lng)>180||!p.name||!/^\d{4}-\d\d-\d\d$/.test(p.date))continue;
    const c={id:String(p.id),name:String(p.name).slice(0,80),type:p.type==='perso'?'perso':'pro',note:String(p.note||'').slice(0,2000),lat:+p.lat,lng:+p.lng,date:p.date,min:Math.min(1439,Math.max(0,p.min|0)),u:+p.u||0};
    const i=places.findIndex(x=>x.id===c.id);if(i<0){places.push(c);n++}else if(places[i].u<c.u){places[i]=c;n++}}
  savePlaces();list();drawPois();toast(n?`${n} lieu${n>1?'x':''} ajouté${n>1?'s':''} ou mis à jour.`:'Tout était déjà à jour.');
}
$('bshare').onclick=async()=>{
  if(!places.length)return toast('Aucun lieu à envoyer.');
  if(location.protocol==='file:')return toast('Disponible une fois l’appli en ligne. En attendant, utilisez « Sauvegarder ».');
  const url=location.href.split('#')[0]+'#lieux='+enc(places);
  try{if(navigator.share)await navigator.share({title:'Mes lieux de shooting',url});else{await navigator.clipboard.writeText(url);toast('Lien copié. Ouvrez-le sur l’autre appareil.')}}catch(e){if(e.name!=='AbortError')toast('Envoi impossible. Utilisez « Sauvegarder ».')}
};
$('bexp').onclick=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(places,null,1)],{type:'application/json'}));a.download='mes-lieux-shooting.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)};
$('bimp').onclick=()=>$('fimp').click();
$('fimp').onchange=async e=>{try{merge(JSON.parse(await e.target.files[0].text()))}catch{toast('Ce fichier n’est pas une sauvegarde de l’appli.')}e.target.value=''};
function fromHash(){const m=location.hash.match(/^#lieux=(.+)/);if(!m)return;history.replaceState(null,'',location.pathname+location.search);try{merge(dec(m[1]));openNotes()}catch{toast('Lien incomplet : renvoyez-le depuis l’autre appareil.')}}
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
  const[la,lo]=AR.pos||[S.lat,S.lng],s=sunAt(now(),la,lo);
  $('arlab').textContent=`${frd(S.date,S.min)} · ${s.alt>0?'hauteur '+Math.round(s.alt)+'°':'sous l’horizon'}`;
  if(!AR.o||AR.off==null)return;
  const v=$('vid'),vw=v.videoWidth||W,vh=v.videoHeight||H,sc=Math.max(W/vw,H/vh),f=AR.f=Math.max(vw,vh)/2/Math.tan(33*D)*sc;
  const P=projector(AR.o,AR.off-AR.adj,screen.orientation?.angle??(window.orientation||0),f,W/2,H/2);
  const poly=(l,col,w,dash=[])=>{g.strokeStyle=col;g.lineWidth=w;g.setLineDash(dash);g.beginPath();let up=true;for(const q of l){const p=P(q.az,q.alt);if(p.z<.15||q.alt<-3){up=true;continue}g[up?'moveTo':'lineTo'](p.x,p.y);up=false}g.stroke();g.setLineDash([])};
  g.font='700 15px system-ui';g.textAlign='center';g.textBaseline='middle';g.lineJoin='round';
  const txt=(t,x,y)=>{g.lineWidth=4;g.strokeStyle='#0b0d20';g.strokeText(t,x,y);g.fillStyle='#fff';g.fillText(t,x,y)};
  const hz=[];for(let a=0;a<=360;a+=3)hz.push({az:a,alt:0});poly(hz,'#fff',2);
  for(let a=0;a<360;a+=15){const p=P(a,0);if(p.z>.15)txt(a%45?a+'°':card(a),p.x,p.y+16)}
  const Q=arPaths(la,lo);poly(Q.jun,'#ff7a4d',2,[6,6]);poly(Q.dec,'#7fb2ff',2,[6,6]);
  for(const[l,t]of[[Q.jun,'21 juin'],[Q.dec,'21 déc.']]){const n=l.reduce((a,b)=>b.alt>a.alt?b:a),p=P(n.az,n.alt);if(p.z>.15)txt(t,p.x,p.y-14)}
  poly(Q.day,'#0b0d20',8);poly(Q.day,'#ffb400',5);
  for(const q of Q.day)if(q.m%60===0&&q.m<1440&&q.alt>0){const p=P(q.az,q.alt);if(p.z>.15){g.fillStyle='#fff';g.beginPath();g.arc(p.x,p.y,4,0,7);g.fill();txt(q.m/60+' h',p.x,p.y-16)}}
  const p=P(s.az,s.alt);
  if(p.z>.15&&p.x>-20&&p.x<W+20&&p.y>-20&&p.y<H+20){g.fillStyle=s.alt>0?'#ffb400':'#8a8fb5';g.strokeStyle='#fff';g.lineWidth=4;g.beginPath();g.arc(p.x,p.y,22,0,7);g.fill();g.stroke()}
  else{const n=Math.hypot(p.sx,p.sy)||1,r=Math.min(W,H)*.34,x=W/2+p.sx/n*r,y=H/2-p.sy/n*r,a=Math.atan2(-p.sy,p.sx);
    g.save();g.translate(x,y);g.rotate(a);g.fillStyle='#ffb400';g.strokeStyle='#0b0d20';g.lineWidth=3;g.beginPath();g.moveTo(22,0);g.lineTo(-12,-16);g.lineTo(-12,16);g.closePath();g.stroke();g.fill();g.restore();txt('Soleil',x,y+(p.sy>0?34:-34))}
}

/* ---------- démarrage ---------- */
addEventListener('keydown',e=>{if(e.key==='Escape'){if(AR.on)arClose();$('list').classList.remove('open');$('res').hidden=true;layers(false)}});
base();loadM();place();list();drawPois();chip();loadB();home(true);fromHash();requestAnimationFrame(loop);
navigator.storage?.persist?.().catch(()=>{});
if('serviceWorker'in navigator&&location.protocol==='https:')navigator.serviceWorker.register('sw.js').catch(()=>{});
window.__t={S,AR,projector,sunAt,epoch,wall,shaded,near:()=>near,onOri,setPoint};
}
