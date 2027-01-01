/* ---------- synchronisation chiffrée entre appareils ---------- */
/* La clé JETON et la copie en ligne n’existent que dans la page chiffrée ; les données sont chiffrées avec la clé tirée du mot de passe. */
const JETON='/*JETON*/',API='https://api.github.com/repos/CelyanMemory/reperage-donnees/contents/';
{
const cle=(()=>{try{return localStorage.getItem('rs.cle')}catch{return null}})();
$('hnext').insertAdjacentHTML('afterend','<div id="hsync" hidden><button id="sgo"></button><button id="sout">Se déconnecter</button></div>');
{const st=document.createElement('style');st.textContent='#home #hsync{display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap}#home #hsync button{all:unset;cursor:pointer;color:#cfd1e8;font-size:14px;min-height:44px;display:flex;align-items:center}#home #hsync button:focus-visible{outline:2px solid #ffb400;border-radius:6px}#home #sout{text-decoration:underline}';document.head.append(st)}
$('hsync').hidden=!cle;
let etat='';const dire=t=>{etat=t;$('sgo').textContent=t};
let enAttente=false;
if(cle&&JETON){
  const brut=Uint8Array.from(atob(cle),c=>c.charCodeAt(0));let K,D;
  const pret=(async()=>{K=await crypto.subtle.importKey('raw',brut,'AES-GCM',false,['encrypt','decrypt']);
    const h=await crypto.subtle.digest('SHA-256',new Uint8Array([...brut,...new TextEncoder().encode('dossier')]));D=[...new Uint8Array(h)].slice(0,8).map(x=>x.toString(16).padStart(2,'0')).join('')})();
  const chiffre=async u=>{const iv=crypto.getRandomValues(new Uint8Array(12));return new Blob([iv,await crypto.subtle.encrypt({name:'AES-GCM',iv},K,u)]).arrayBuffer()};
  const clair=async b=>crypto.subtle.decrypt({name:'AES-GCM',iv:b.slice(0,12)},K,b.slice(12));
  const req=async(f,o={},brutes)=>{const r=await fetch(API+D+'/'+f,{cache:'no-store',...o,headers:{Authorization:'Bearer '+JETON,Accept:brutes?'application/vnd.github.raw+json':'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'}});
    if(r.ok||[404,409,422].includes(r.status))return r;throw Object.assign(Error('http'),{s:r.status})};
  const envoi=async(f,b,sha)=>req(f,{method:'PUT',body:JSON.stringify({message:'maj',content:await b64(b),...(sha?{sha}:{})})});
  const un64=s=>Uint8Array.from(atob(s.replace(/\s/g,'')),c=>c.charCodeAt(0)).buffer;
  /* mémoire locale : ce que cet appareil a déjà partagé */
  let B=store.get('rs.base',null);const garder=()=>store.set('rs.base',B);
  const sig=p=>p.th+'|'+p.t,ORIG=Object.fromEntries(Object.entries(IDEES).flatMap(([th,l])=>l.map(([id,t])=>['ex'+id,th+'|'+t])));
  const faits=(id,oui)=>{const n=+id.slice(2),s=new Set(store.get('rs.idees',[]));oui?s.add(n):s.delete(n);store.set('rs.idees',[...s])};
  function posesLocales(){ /* repère ce qui a changé ici depuis la dernière fois */
    const t=Date.now(),vu=new Set(),debut=!Object.keys(B.p).length;
    if(!PZ.length&&Object.values(B.p).filter(x=>!x.x).length>3){B.p={};store.set('rs.idees',[]);return} /* photos effacées par le téléphone : on les reprendra en ligne */
    for(const p of PZ){vu.add(p.id);const s=sig(p),n=p.g.byteLength,b=B.p[p.id];
      if(!b||b.x){const ex=p.id in ORIG&&!b,neuf=!ex||(p.w!==1280&&p.h!==1600);B.p[p.id]={s,n,u:p.u,e:neuf||ORIG[p.id]!==s?t:0,v:neuf?t:0}}
      else{if(b.s!==s){b.s=s;b.e=t}if(b.n!==n){b.n=n;b.e=b.v=t;delete b.o}}}
    for(const id in B.p)if(!vu.has(id)&&!B.p[id].x)B.p[id]={x:1,e:t};
    if(debut&&PZ.length&&!idRun)for(const n of store.get('rs.idees',[]))if(!vu.has('ex'+n))B.p['ex'+n]={x:1,e:t};
    garder()}
  function notes(R){ /* la modification la plus récente gagne */
    let env=false,ici=false;const t=Date.now();
    for(const id in B.n)if(!places.some(p=>p.id===id)&&!R[id]?.x){R[id]={x:1,u:t};env=true}
    for(const p of [...places]){const r=R[p.id];
      if(!r||p.u>r.u||(r.x&&!r.u)){R[p.id]={...p};env=true}
      else if(r.x){places=places.filter(z=>z!==p);if(cur===p.id)cur=null;ici=true}
      else if(r.u>p.u){for(const k in p)delete p[k];Object.assign(p,r);ici=true}}
    for(const id in R)if(!R[id].x&&!places.some(p=>p.id===id)){places.push({...R[id]});ici=true}
    if(ici){savePlaces();$('bsave').textContent=cur?'Modifier':'Enregistrer';list();drawPois();drawTrk();dirty=true}
    return env}
  const paquet=p=>new Blob([new Uint32Array([p.m.byteLength]),p.m,p.g]).arrayBuffer();
  async function posesEnvoi(R){
    let env=false;const a=Object.entries(B.p).filter(([id,b])=>b.v&&!b.o&&!b.x&&(!R[id]||b.e>R[id].e));let i=0;
    for(const[id,b]of a){const p=PZ.find(z=>z.id===id);if(!p)continue;dire(`Envoi des photos, ${++i} sur ${a.length}…`);
      const v=b.v,r=await envoi('p/'+id+'-'+v,await chiffre(await paquet(p)));if(r.status===409)throw Object.assign(Error('conflit'),{s:409});if(b.v===v){b.o=1;garder()}}
    for(const id in B.p){const b=B.p[id],r=R[id];if(b.x?r?.x||(r&&r.e>b.e):(r&&r.e>=b.e)||(b.v&&!b.o))continue;
      if(!b.x&&!b.e&&!r)continue; /* exemple jamais modifié */
      R[id]=b.x?{x:1,e:b.e}:{th:b.s.split('|')[0],t:b.s.slice(b.s.indexOf('|')+1),u:b.u,e:b.e,v:b.v};env=true}
    return env}
  async function posesRecues(R){
    const a=[];let ici=false;
    for(const id in R){const r=R[id],b=B.p[id],p=PZ.find(z=>z.id===id);if(b&&b.e>=r.e&&(p||b.x))continue;
      if(r.x){if(p){await ptx('readwrite',s=>s.delete(id));PZ=PZ.filter(z=>z!==p);ici=true}if(id in ORIG)faits(id,true);B.p[id]={x:1,e:r.e};continue}
      if(!p&&!r.v){if(id in ORIG&&b?.x)faits(id,false);continue}
      if(r.v&&(!p||b?.v!==r.v)){a.push(id);continue}
      p.th=r.th;p.t=r.t;await ptx('readwrite',s=>s.put(p));B.p[id]={...b,s:sig(p),n:p.g.byteLength,u:p.u,e:r.e};ici=true}
    garder();let i=0,rate=0;const tot=a.length;
    const un=async()=>{for(let id;id=a.shift();){const r=R[id],q=await req('p/'+id+'-'+r.v,{},true);dire(`Réception des photos, ${++i} sur ${tot}…`);if(!q.ok){rate++;continue}
      const d=await clair(await q.arrayBuffer()),n=new Uint32Array(d.slice(0,4))[0];let p=PZ.find(z=>z.id===id);const neuf=!p;p??={id};
      Object.assign(p,{th:TH.some(t=>t[0]===r.th)?r.th:'mariage',t:String(r.t||''),u:+r.u||0,m:d.slice(4,4+n),g:d.slice(4+n)});
      const im=await loadImg(URL.createObjectURL(new Blob([p.g],{type:'image/jpeg'})));p.w=im.naturalWidth;p.h=im.naturalHeight;URL.revokeObjectURL(im.src);
      await ptx('readwrite',s=>s.put(p));delete purl[id+'g'];delete purl[id+'m'];if(neuf&&!PZ.some(z=>z.id===id))PZ.push(p);if(id in ORIG)faits(id,true);
      B.p[id]={s:sig(p),n:p.g.byteLength,u:p.u,e:r.e,v:r.v,o:1};garder();ici=true}};
    await Promise.all([un(),un(),un()]);
    if(ici){PZ.sort((x,y)=>y.u-x.u);pCount();if(!$('pv')&&$('poses').classList.contains('open')){const y=$('pgr').scrollTop;drawPoses();$('pgr').scrollTop=y}}
    return rate}
  const heure=()=>new Date().toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'});
  let court=false,encore=false,vus='';
  const trace=()=>JSON.stringify(places)+(store.get('rs.gem',null)?.u||'')+PZ.map(p=>p.id+sig(p)+p.g.byteLength).join();
  async function sync(){
    if(court){encore=true;return}if($('dlg').open||$('pv')||idRun)return;
    if(!navigator.onLine)return dire('Hors connexion. Tout sera envoyé plus tard.');
    court=true;dire('Synchronisation…');
    try{await pret;await ptx('readonly',s=>s.count());await pReady; /* si la mémoire est illisible, on n’en déduit aucune suppression */
      if(!B||B.f!==D){B={f:D,n:{},p:{}}}
      for(let k=0;;k++){
        const debut=trace();posesLocales();const r=await req('etat');let R={n:{},p:{}},sha;
        if(r.ok){const j=await r.json();sha=j.sha;const c=j.content?un64(j.content):await(await req('etat',{},true)).arrayBuffer();R=JSON.parse(new TextDecoder().decode(await clair(c)))}
        const a=notes(R.n),b=await posesEnvoi(R.p),g=gemSync(R);
        if(a||b||g){const w=await envoi('etat',await chiffre(new TextEncoder().encode(JSON.stringify(R))),sha);if(!w.ok){if(k<5){await new Promise(z=>setTimeout(z,400+Math.random()*900));continue}throw Object.assign(Error('conflit'),{s:409})}}
        B.n=Object.fromEntries(Object.entries(R.n).filter(([,x])=>!x.x).map(([id,x])=>[id,x.u]));garder();
        const rate=await posesRecues(R.p);if(debut!==trace())encore=k<5;vus=trace();enAttente=false;
        dire(rate?'Quelques photos n’ont pas pu être reçues.':`Notes et poses en ligne, à jour à ${heure()}`);break}
    }catch(e){enAttente=true;dire(e.s===401||e.s===403?'La clé d’accès en ligne n’est plus valable.':e.s===404?'Espace en ligne introuvable.':'Pas encore synchronisé. Touchez pour réessayer.')}
    court=false;if(!$('home').hidden)home(true);if(encore){encore=false;setTimeout(sync,300)}
  }
  window.__sync=sync;$('sgo').onclick=sync;
  addEventListener('online',sync);document.addEventListener('visibilitychange',()=>{if(!document.hidden)sync()});
  setInterval(()=>{if(!document.hidden&&!court&&vus&&trace()!==vus){enAttente=true;sync()}},4000);
  setInterval(()=>{if(!document.hidden&&navigator.onLine)sync()},60000);
  setTimeout(sync,600);
}
$('sout').onclick=async e=>{const b=e.currentTarget;
  if(!b.dataset.ok){b.dataset.ok=1;b.textContent=!JETON||enAttente||!navigator.onLine?'Tout n’est pas en ligne. Effacer quand même ?':'Confirmer ? Vos données restent en ligne.';setTimeout(()=>{delete b.dataset.ok;b.textContent='Se déconnecter'},6000);return}
  try{(await pdb).close();await new Promise(z=>{const r=indexedDB.deleteDatabase('reperage-poses');r.onsuccess=r.onerror=r.onblocked=z})}catch{}
  try{for(const k of await caches.keys())if(k!=='reperage-v1')await caches.delete(k)}catch{}
  try{localStorage.clear()}catch{}location.replace(location.pathname)};
}
