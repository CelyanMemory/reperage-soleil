/* ---------- lune, visibilité et carte plein écran ---------- */
/* position de la lune (P. Schlyter, avec perturbations) : quelques minutes d’arc */
const sd=a=>Math.sin(a*D),cd=a=>Math.cos(a*D),m360=a=>(a%360+360)%360;
function moonEcl(ms){
  const d=ms/864e5+2440587.5-2451543.5+8e-4,N=125.1228-.0529538083*d,w=318.0634+.1643573223*d,M=m360(115.3654+13.0649929509*d),Ms=m360(356.047+.9856002585*d),ws=282.9404+4.70935e-5*d,e=.0549;
  let E=M+e/D*sd(M)*(1+e*cd(M));for(let i=0;i<4;i++)E-=(E-e/D*sd(E)-M)/(1-e*cd(E));
  const x=60.2666*(cd(E)-e),y=60.2666*Math.sqrt(1-e*e)*sd(E),v=Math.atan2(y,x)/D+w,r=Math.hypot(x,y),i=5.1454;
  const L=Math.atan2(sd(N)*cd(v)+cd(N)*sd(v)*cd(i),cd(N)*cd(v)-sd(N)*sd(v)*cd(i))/D,B=Math.asin(sd(v)*sd(i))/D;
  const Q=N+w+M-ws-Ms,F=w+M;
  const lon=L-1.274*sd(M-2*Q)+.658*sd(2*Q)-.186*sd(Ms)-.059*sd(2*M-2*Q)-.057*sd(M-2*Q+Ms)+.053*sd(M+2*Q)+.046*sd(2*Q-Ms)+.041*sd(M-Ms)-.035*sd(Q)-.031*sd(M+Ms)-.015*sd(2*F-2*Q)+.011*sd(M-4*Q);
  const lat=B-.173*sd(F-2*Q)-.055*sd(M-F-2*Q)-.046*sd(M+F-2*Q)+.033*sd(F+2*Q)+.017*sd(2*M+F);
  const sun=ws+Ms+1.9146*sd(Ms)+.02*sd(2*Ms);
  return{lon,lat,r:r-.58*cd(M-2*Q)-.46*cd(2*Q),ph:m360(lon-sun),k:(1-cd(lon-sun)*cd(lat))/2,d};
}
function moonAt(ms,la,lo){
  const m=moonEcl(ms),o=23.4393-3.563e-7*m.d,x=cd(m.lon)*cd(m.lat),y=sd(m.lon)*cd(m.lat)*cd(o)-sd(m.lat)*sd(o),z=sd(m.lon)*cd(m.lat)*sd(o)+sd(m.lat)*cd(o);
  const H=280.46061837+360.98564736629*(ms/864e5+2440587.5-2451545)+lo-Math.atan2(y,x)/D,dc=Math.asin(z)/D;
  const h=Math.asin(sd(la)*sd(dc)+cd(la)*cd(dc)*cd(H))/D,az=m360(Math.atan2(sd(H),cd(H)*sd(la)-Math.tan(dc*D)*cd(la))/D+180);
  const t=h-Math.asin(1/m.r)/D*cd(h); /* parallaxe : la lune est proche */
  return{az,t,alt:t>-1?t+1.02/60/Math.tan((t+10.3/(t+5.11))*D):t,ph:m.ph,k:m.k};
}
const MN=['Nouvelle lune','Premier croissant','Premier quartier','Gibbeuse croissante','Pleine lune','Gibbeuse décroissante','Dernier quartier','Dernier croissant'];
const mName=p=>{const q=Math.round(p/90)%4,g=Math.abs(m360(p-q*90+180)-180);return g<6.2?MN[q*2]:MN[Math.floor(p/90)*2+1]};
/* date de la prochaine phase principale (0 nouvelle, 90, 180 pleine, 270) */
function nextPh(ms,a){let t=ms+m360(a-moonEcl(ms).ph)/12.1907*864e5;for(let i=0;i<6;i++)t+=(m360(a-moonEcl(t).ph+180)-180)/12.1907*864e5;return t<ms?nextPh(ms+2*864e5,a):t}
const mPath=(p,r)=>{const w=p<=180,c=Math.cos((w?p:360-p)*D),s=w?1:0;return`M0 ${-r}A${r} ${r} 0 0 ${s} 0 ${r}A${(Math.abs(c)*r).toFixed(2)} ${r} 0 0 ${c>0?1-s:s} 0 ${-r}Z`};
const mIcon=(p,n=26)=>`<svg width="${n}" height="${n}" viewBox="-12 -12 24 24" aria-hidden="true"><g${S.lat<0?' transform="rotate(180)"':''}><circle r="11" fill="#3a3f66"/><path d="${mPath(p,11)}" fill="#f4efdc"/></g><circle r="11" fill="none" stroke="#8d92b8"/></svg>`;
let mdk='',mday;
function getMoon(){
  const k=[S.date,S.lat,S.lng].join();if(k===mdk)return mday;mdk=k;
  const t0=epoch(S.date,0,S.tz),t1=epoch(addDays(S.date,1),0,S.tz),f=t=>moonAt(t,S.lat,S.lng);mday={path:[],bg:[]};
  let a=f(t0);
  for(let t=t0;t<=t1;t+=6e5){const b=f(t);
    if(t>t0&&(a.t<-.833)!==(b.t<-.833)){let x=t-6e5,y=t;for(let i=0;i<12;i++){const z=(x+y)/2;(f(z).t<-.833)===(a.t<-.833)?x=z:y=z}
      const n=b.t>a.t?'rise':'set';mday[n]??=wall(y,S.tz).min;mday[n+'Az']??=f(y).az}
    if(b.t>-.833)mday.path.push(b);else if(mday.path.at(-1))mday.path.push(null);
    if(t<t1){const s=sunAt(t,S.lat,S.lng).alt;mday.bg.push(b.t<-.833?'#23264a':s>0?'#a9bbd8':s>-6?'#c5cdee':'#f4efdc')}a=b}
  return mday;
}
let astre=store.get('rs.astre','soleil'),yk='';
function drawMoon(){
  const g=cSun.getContext('2d'),W=parseFloat(cSun.style.width),H=parseFloat(cSun.style.height);g.clearRect(0,0,W,H);
  const T=getMoon(),m=moonAt(now(),S.lat,S.lng),p=pt(S.lat,S.lng),z=map.getSize(),R=Math.max(80,Math.min(z.x,z.y)*.36),at=(az,r)=>[p.x+sd(az)*r,p.y-cd(az)*r];
  const st=(f)=>{for(const[c,w]of f){g.strokeStyle=c;g.lineWidth=w;g.stroke()}};
  g.lineCap='round';g.lineJoin='round';g.beginPath();g.arc(p.x,p.y,R,0,7);st([['#23264a88',1.5]]);
  g.beginPath();let on=0;for(const q of T.path){if(!q){on=0;continue}g[on?'lineTo':'moveTo'](...at(q.az,R*cd(Math.max(0,q.alt))));on=1}st([['#fffd',8],['#5b6bc0',4]]);
  for(const[a,c]of[[T.riseAz,'#3f8fd0'],[T.setAz,'#7a4fb0']])if(a!=null){g.beginPath();g.moveTo(p.x,p.y);g.lineTo(...at(a,R));st([['#fffc',6],[c,3]])}
  g.font='700 13px system-ui';g.textAlign='center';g.textBaseline='middle';
  for(const[t,a]of[['N',0],['E',90],['S',180],['O',270]]){const q=at(a,R+13);g.lineWidth=4;g.strokeStyle='#fff';g.strokeText(t,...q);g.fillStyle='#23264a';g.fillText(t,...q)}
  if(m.t>-.833){const q=at(m.az,R*cd(Math.max(0,m.alt)));g.beginPath();g.moveTo(p.x,p.y);g.lineTo(...q);st([['#fffc',7],['#5b6bc0',4]]);
    g.save();g.translate(...q);if(S.lat<0)g.rotate(Math.PI);g.beginPath();g.arc(0,0,14,0,7);g.fillStyle='#3a3f66';g.fill();g.fillStyle='#f4efdc';g.fill(new Path2D(mPath(m.ph,14)));st([['#fff',3]]);g.restore()}
}
let amk='',amp;
const arMoon=(la,lo)=>{const k=[S.date,la.toFixed(2),lo.toFixed(2)].join();if(k!==amk){amk=k;amp=[];const t=epoch(S.date,0,S.tz);for(let i=0;i<=144;i++)amp.push({...moonAt(t+i*6e5,la,lo),m:i*10})}return amp};
const dShort=t=>{const w=wall(t,S.tz);return w.date.slice(8)+'/'+w.date.slice(5,7)};
const hh=m=>m==null?'–':hm(m);

/* visibilité prévue (météo allemande DWD, station la plus proche) */
let V=null,vkey='';
const vTxt=m=>m==null?'–':m!==m?'< 1 km':m<1e3?Math.round(m/50)*50+' m':f1(m/1e3)+' km';
const vMot=m=>m!==m||m<1e3?'brouillard':m<4e3?'faible':m<1e4?'moyenne':m<2e4?'bonne':'très bonne';
async function loadV(){
  const k=S.lat.toFixed(2)+','+S.lng.toFixed(2);if(k===vkey&&V&&Date.now()-V.at<36e5)return;if(k!==vkey)V=null;vkey=k;if(!navigator.onLine)return;const[a,o]=k.split(',');V??={at:Date.now(),h:new Map(),load:1};
  try{const d=new Date().toISOString().slice(0,10),j=await getJSON(`https://api.brightsky.dev/weather?lat=${a}&lon=${o}&date=${d}&last_date=${addDays(d,11)}&max_dist=100000`);if(k!==vkey)return;
    V={at:Date.now(),h:new Map(),src:j.sources||[]};for(const x of j.weather||[])if(x.visibility!=null)V.h.set(Date.parse(x.timestamp)/36e5,[x.visibility,x.source_id])
  }catch{if(k===vkey)V={at:Date.now()-33e5,h:new Map()}}
  wtxt='';dirty=true;
}
const visAt=t=>{const v=V?.h.get(Math.floor(t/36e5));return v&&v[0]>=1e3&&W?.l?.findLast(x=>x.t<=t)?.c[0]==='Brouillard'?[NaN,v[1]]:v}; /* brouillard annoncé sur place : moins de 1 km */
const visLine=t=>{const v=visAt(t);return v?`<br>Visibilité ${vTxt(v[0])}, ${vMot(v[0])}`:V&&!V.load?'<br>Visibilité inconnue':''};
const visNote=()=>{const v=visAt(now()),s=v&&V.src.find(x=>x.id===v[1]);return s?` Visibilité : prévision <a target="_blank" rel="noopener" href="https://brightsky.dev/">DWD</a> à ${esc(s.station_name.toLowerCase().replace(/(^|[ /-])./g,c=>c.toUpperCase()))}, à ${Math.round(s.distance/1e3)} km d’ici et ${Math.round(s.height)} m d’altitude. Sur place, le relief et la brume locale peuvent changer la vue.`:''};

/* commandes ajoutées */
{const st=document.createElement('style');st.textContent=`
.astre{display:flex;gap:8px}.astre .seg{flex:1}.astre .seg button{display:flex;gap:6px;align-items:center;justify-content:center;min-height:38px}.astre>button{min-height:44px;font-size:14px}
#pb{position:absolute;z-index:5;left:0;right:0;bottom:0;background:var(--bg);border-radius:18px 18px 0 0;box-shadow:0 -2px 14px #0004;padding:10px 14px calc(10px + env(safe-area-inset-bottom));display:none;gap:8px}
#pb .in{font-size:14px;color:var(--mut);display:flex;flex-wrap:wrap;gap:2px 12px}#pb .in b{color:var(--ink);font-variant-numeric:tabular-nums}
#pb .dt{display:flex;gap:6px;align-items:center;justify-content:space-between}#pb .dt button{padding:0;width:44px;font-size:20px;flex:none}#pb .dt input:not([type=range]){border:0;text-align:center;background:none;font-weight:700;font-size:17px;padding:0;height:44px;font-variant-numeric:tabular-nums}
.plein #pb{display:grid}.plein #side{display:none}.plein #tools{bottom:calc(var(--pb,180px) + 10px)}.plein #chip{bottom:calc(var(--pb,180px) + 10px)}.plein #layers{bottom:calc(var(--pb,180px) + 10px);max-height:calc(100% - var(--pb,180px) - 20px)}.plein #wxb{top:calc(10px + env(safe-area-inset-top))}.plein .leaflet-control-attribution{margin-bottom:var(--pb,180px)!important}
@media(max-width:899px) and (max-height:740px){#tools{grid-template-columns:1fr 1fr;gap:6px}#tools button{width:46px;height:46px;padding:12px}}.lab button{white-space:nowrap}@media(max-width:360px){.lab button{font-size:12px;padding:0 3px}.astre .seg svg{display:none}}@media(max-width:899px) and (max-height:700px){#facts div:nth-child(n+5){display:none}}@media(max-width:899px) and (max-height:600px){#facts{display:none}#ctl .lab{height:30px}#state{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#head button,#nav{min-height:40px;height:40px}}
@media(min-width:900px){#pb{left:50%;right:auto;translate:-50% 0;width:620px;border-radius:18px;bottom:14px}.plein #tools,.plein #layers{bottom:28px}.plein .leaflet-control-attribution{margin-bottom:0!important}}
#phd .cal{display:grid;grid-template-columns:repeat(7,1fr);gap:2px;text-align:center;font-size:12px;color:var(--mut)}#phd .cal button{padding:4px 0;min-height:52px;display:grid;justify-items:center;gap:2px;font-size:13px;background:none}#phd .cal button[aria-pressed=true]{background:var(--soft);outline:2px solid var(--sun);outline-offset:-2px}
#phd .mo{display:flex;justify-content:space-between;align-items:center;margin:10px 0 4px}#phd .mo button{width:48px;padding:0;font-size:20px}#phd .nx{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:12px 0}#phd .nx button{display:flex;gap:8px;align-items:center;text-align:left;font-size:13px;line-height:1.25;padding:6px 10px}#phd .nx b{display:block;font-size:14px}`;document.head.append(st)}
const SUNI='<svg class="i" viewBox="0 0 24 24"><circle cx="12" cy="12" r="4.500"/><path d="M12 2v2.500M12 19.500V22M2 12h2.500M19.500 12H22M5 5l1.700 1.700M17.300 17.300 19 19M19 5l-1.700 1.700M6.700 17.300 5 19"/></svg>',MOONI='<svg class="i" viewBox="0 0 24 24"><path d="M20 14.500A8.500 8.500 0 0 1 9.500 4a8.500 8.500 0 1 0 10.500 10.500z"/></svg>';
const astreH=`<div class="astre"><div class="seg" role="group" aria-label="Astre affiché"><button data-a="soleil">${SUNI}Soleil</button><button data-a="lune">${MOONI}Lune</button></div><button data-a="phases">Cycles</button></div>`;
$('facts').insertAdjacentHTML('beforebegin',astreH);
$('mapbox').insertAdjacentHTML('beforeend',`<div id="pb">${astreH}<div class="in"></div><div class="dt"><button data-d="-1" aria-label="Jour précédent">‹</button><input type="date" aria-label="Date"><button data-d="1" aria-label="Jour suivant">›</button><input type="time" aria-label="Heure"></div><div class="dt"><button data-m="-10" aria-label="Reculer de 10 minutes">‹</button><input type="range" min="0" max="1439" aria-label="Heure de la journée"><button data-m="10" aria-label="Avancer de 10 minutes">›</button></div></div>`);
$('tools').insertAdjacentHTML('afterbegin','<button id="bfull" aria-label="Carte en plein écran" title="Carte en plein écran" aria-pressed="false"></button>');
const[pbD,pbH,pbR]=$('pb').querySelectorAll('input'),pbI=$('pb').querySelector('.in');
pbD.oninput=e=>$('din').oninput(e);pbH.oninput=e=>$('tin').oninput(e);pbR.oninput=e=>$('rt').oninput(e);
$('pb').onclick=e=>{const b=e.target.closest('.dt button');if(b){setPlay();shift(+b.dataset.m||0,+b.dataset.d||0)}};
document.querySelectorAll('.astre').forEach(x=>x.onclick=e=>{const a=e.target.closest('button')?.dataset.a;if(!a)return;if(a==='phases')return phases();astre=a;store.set('rs.astre',a);bandKey='';yk='';dirty=true});
new ResizeObserver(()=>{if($('pb').offsetHeight)$('mapbox').style.setProperty('--pb',$('pb').offsetHeight+'px')}).observe($('pb'));
const fIcon=o=>`<svg class="i" viewBox="0 0 24 24"><path d="${o?'M9 3v6H3M15 3v6h6M9 21v-6H3M15 21v-6h6':'M3 9V3h6M21 9V3h-6M3 15v6h6M21 15v6h-6'}"/></svg>`;
function full(o){
  $('app').classList.toggle('plein',o);$('bfull').setAttribute('aria-pressed',o);$('bfull').title=o?'Quitter le plein écran':'Carte en plein écran';$('bfull').setAttribute('aria-label',$('bfull').title);
  $('bfull').innerHTML=fIcon(o);dirty=true;
  setTimeout(()=>{map.invalidateSize({pan:false});const z=map.getSize(),p=map.latLngToContainerPoint([S.lat,S.lng]);map.panBy([p.x-z.x/2,p.y-(z.y-(o?$('pb').offsetHeight:0))/2],{animate:false});dirty=true},60);
  const r=document.documentElement;if(o)r.requestFullscreen?.().catch(()=>{});else if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});
}
$('bfull').innerHTML=fIcon(false);$('bfull').onclick=()=>full(!$('app').classList.contains('plein'));
addEventListener('fullscreenchange',()=>{if(!document.fullscreenElement&&$('app').classList.contains('plein'))full(false)});

/* boutons + et - : le lieu choisi reste à sa place s’il est visible */ {const st=document.createElement('style');st.textContent=` #zoom{position:absolute;z-index:4;left:10px;bottom:84px;display:grid;background:var(--bg);border-radius:14px;box-shadow:0 2px 10px #0004;overflow:hidden}#zoom button{width:50px;height:48px;padding:0;border-radius:0;background:none;font-size:26px;line-height:1}#zoom button+button{border-top:1px solid var(--line)}#zoom button:disabled{opacity:.35} .plein #zoom{bottom:calc(var(--pb,180px) + 66px)}@media(max-width:899px) and (max-height:740px){#zoom{display:flex}#zoom button{height:44px}#zoom button+button{border-top:0;border-left:1px solid var(--line)}}@media(min-width:900px){.plein #zoom{bottom:84px}}`;document.head.append(st); $('mapbox').insertAdjacentHTML('beforeend','<div id="zoom" role="group" aria-label="Zoom de la carte"><button id="zin" aria-label="Zoomer">+</button><button id="zout" aria-label="Dézoomer">−</button></div>'); const lim=()=>{const z=map.getZoom();$('zin').disabled=z>=map.getMaxZoom();$('zout').disabled=z<=map.getMinZoom()}; const zo=d=>{const z=Math.max(map.getMinZoom(),Math.min(map.getMaxZoom(),Math.round(map.getZoom()+d))),p=L.latLng(S.lat,S.lng);map.setZoomAround(map.getBounds().contains(p)?p:map.getCenter(),z)}; $('zin').onclick=()=>zo(1);$('zout').onclick=()=>zo(-1);map.on('zoomend',lim);lim()} /* anciennes notes d’essai de la même randonnée : on ne garde que celle de Komoot */ setTimeout(()=>{const k=places.find(p=>/^komoot\d+$/.test(p.id)),v=['bivouaccrete','leveraigoual','nuitforet','nuitplodufour'];if(!k||!places.some(p=>v.includes(p.id)))return; if(v.includes(cur))cur=null;places=places.filter(p=>!v.includes(p.id));savePlaces();list();drawPois();if(!$('home').hidden)home(true)}); /* calendrier des phases */
function phases(){
  let mo=S.date.slice(0,7);const d=document.createElement('dialog');d.id='phd';
  const go=(date,min)=>{setPlay();S.date=date;if(min!=null)S.min=min;astre='lune';store.set('rs.astre',astre);bandKey='';yk='';dirty=true;d.close()};
  const draw=()=>{
    const a=mo+'-01',n=new Date(Date.UTC(+mo.slice(0,4),+mo.slice(5),0)).getUTCDate(),w=(new Date(a+'T00:00Z').getUTCDay()+6)%7,t0=epoch(a,0,S.tz);
    const nx=[0,90,180,270].map(p=>[nextPh(t0,p),p]).sort((x,y)=>x[0]-y[0]);
    d.innerHTML=`<h2>Cycles de la lune</h2><div class="mo"><button aria-label="Mois précédent">‹</button><strong>${new Date(a+'T00:00Z').toLocaleDateString('fr-FR',{timeZone:'UTC',month:'long',year:'numeric'})}</strong><button aria-label="Mois suivant">›</button></div><div class="cal">${['L','M','M','J','V','S','D'].map(x=>`<span>${x}</span>`).join('')}${'<span></span>'.repeat(w)}${Array.from({length:n},(_,i)=>{const j=mo+'-'+pad(i+1),p=moonEcl(epoch(j,1260,S.tz)).ph;return`<button data-j="${j}" aria-pressed="${j===S.date}" aria-label="${i+1}, ${mName(p)}">${mIcon(p,24)}${i+1}</button>`}).join('')}</div><div class="nx">${nx.map(([t,p])=>{const w=wall(t,S.tz);return`<button data-j="${w.date}" data-m="${w.min}">${mIcon(p||.01,30)}<span><b>${MN[p/45]}</b>${dShort(t)} à ${hm(w.min)}</span></button>`}).join('')}</div><button class="main" style="width:100%">Fermer</button>`;
    const[l,r]=d.querySelectorAll('.mo button');l.onclick=()=>{mo=addDays(a,-1).slice(0,7);draw()};r.onclick=()=>{mo=addDays(a,n).slice(0,7);draw()};
    d.querySelectorAll('[data-j]').forEach(b=>b.onclick=()=>go(b.dataset.j,b.dataset.m&&+b.dataset.m));d.querySelector('.main').onclick=()=>d.close();
  };
  draw();d.onclose=()=>d.remove();document.body.append(d);d.showModal();
}

/* appelé à chaque affichage */
function plus(s,T){
  loadV();const lune=astre==='lune',f=(l)=>l.map(([a,b])=>`<div><b>${b}</b>${a}</div>`).join('');
  document.querySelectorAll('.astre [data-a]').forEach(b=>b.dataset.a!=='phases'&&b.setAttribute('aria-pressed',b.dataset.a===astre));
  const M=lune?getMoon():null,m=lune?moonAt(now(),S.lat,S.lng):null,v=visAt(now());
  if(lune){
    const t=epoch(S.date,720,S.tz),up=m.t>-.833;$('state').textContent=(up?'Lune levée':'Lune sous l’horizon')+', '+mName(m.ph).toLowerCase();
    $('facts').innerHTML=f([['Lever',hh(M.rise)],['Coucher',hh(M.set)],['Hauteur',Math.round(m.alt)+'°'],['Direction',Math.round(m.az)+'° '+card(m.az)],['Éclairée',Math.round(m.k*100)+' %'],['Pleine lune',dShort(nextPh(t-432e5,180))],['Nouv. lune',dShort(nextPh(t-432e5,0))],['Phase',mIcon(m.ph,22)]]);
    const b=`linear-gradient(90deg,${M.bg.map((c,i,l)=>`${c} ${(i/l.length*100).toFixed(2)}% ${((i+1)/l.length*100).toFixed(2)}%`).join()})`;if($('rt').dataset.k!==mdk||yk===''){$('rt').dataset.k=mdk;$('rt').style.background=b;$('art').style.background=b}
  }
  const y=S.date.slice(0,4)+astre;if(y!==yk){yk=y;let b='';if(lune){const t0=Date.parse(S.date.slice(0,4)+'-01-01T21:00Z');b=`linear-gradient(90deg,${Array.from({length:183},(_,i)=>{const k=moonEcl(t0+i*2*864e5).k;return`color-mix(in srgb,#f4efdc ${Math.round(k*100)}%,#23264a) ${(i/1.82).toFixed(2)}%`}).join()})`}$('rd').style.background=b}
  if($('app').classList.contains('plein')){
    const set=(e,v)=>{if(document.activeElement!==e&&e.value!==v)e.value=v};set(pbD,S.date);set(pbH,hm(S.min));pbR.value=S.min;pbR.style.background=$('rt').style.background;
    const q=lune?m:s,R=lune?M:T;pbI.innerHTML=`<span>Lever <b>${hh(R.rise)}</b></span><span>Coucher <b>${hh(R.set)}</b></span><span>Hauteur <b>${Math.round(q.alt)}°</b></span><span>Direction <b>${Math.round(q.az)}° ${card(q.az)}</b></span>${lune?`<span><b>${mName(m.ph)}</b>, ${Math.round(m.k*100)} %</span>`:`<span>Doré <b>${hh(T.gC)}</b> et <b>${hh(T.gD)}</b></span>`}${v?`<span>Visibilité <b>${vTxt(v[0])}</b></span>`:''}`;
  }
}
