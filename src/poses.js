/* ---------- poses photos ---------- */
/* exemples de départ : photos libres de droits (CC0) d’Unsplash, prises sur Wikimedia Commons ; copiées une seule fois dans l’appareil, puis modifiables comme les autres */
const IDEES={
mariage:[[61710036,'Front contre front devant un grand bâtiment'],[61708042,'Enlacés, le regard de côté'],[58821769,'Baiser avec le voile au vent'],[61708230,'La mariée de dos, bras autour du cou'],[61708425,'Mains du marié dans le dos de la robe'],[61708631,'De dos sur une allée'],[61708672,'Main dans la main, bouquet en avant'],[61646594,'Assis au bord, jambes dans le vide'],[61711421,'Portrait de la mariée seule'],[61711941,'Les alliances dans les mains'],[61708616,'Détail des chaussures'],[61734386,'Détail de l’alliance du marié']],
mode:[[61829921,'Debout face à l’objectif, en ville'],[61825033,'Près d’un arbre, à contre-jour'],[61827361,'De profil, le regard vers le sol'],[61827176,'Contre-plongée, menton levé'],[61711710,'Debout, regard au loin'],[61829784,'Cheveux au vent'],[61715838,'Contre un muret, café en main'],[61777368,'De trois quarts dos, chapeau'],[61825597,'Jouer avec la robe'],[61828649,'Profil, regard baissé'],[61834038,'Avec accessoires, en contre-plongée']],
couple:[[61841288,'Nez à nez sous un plaid'],[61707021,'Portée sur le dos'],[61707392,'Main dans la main contre un mur'],[61707005,'Détail des mains'],[61707370,'« Suis-moi », vu par l’autre'],[61707333,'Blottis l’un contre l’autre'],[61706405,'De dos sous un parapluie'],[61708390,'Regards dans la même direction'],[61708370,'Dos contre épaule, style mode'],[61707810,'Détail des jambes, un pied levé'],[61706389,'Silhouettes au coucher du soleil'],[61707662,'Avec un cierge magique']],
famille:[[61852438,'L’enfant porté en l’air'],[61704993,'Main dans la main au bord de l’eau'],[61704863,'De dos sur un chemin'],[61733247,'Accroupi à hauteur d’enfant'],[61705055,'Câlin assis, tendresse'],[61706289,'Complicité, l’enfant devant'],[61830347,'Bébé dans les bras, au milieu des plantes'],[61705015,'À la maison, sur le canapé'],[62252959,'Étreinte entre adultes'],[61754284,'Détail de la main du bébé'],[61705068,'Les petits pieds dans les mains']],
corporate:[[61848093,'En duo, debout, de face'],[61756188,'Marche devant les bureaux'],[61875244,'Petit dans une grande architecture'],[61879256,'Silhouette dans un escalier'],[61681449,'Au travail, ordinateur devant soi'],[61806081,'Au téléphone, souriant'],[61684363,'Réunion à deux, en extérieur'],[61844715,'Ajuster la cravate'],[61715614,'Assis à table, café en main'],[61855718,'Détail de la montre']]};
let idRun=false;
async function idees(){
  if(idRun)return;const fait=new Set(store.get('rs.idees',[])),l=Object.entries(IDEES).flatMap(([th,x])=>x.map(([id,t],i)=>({id,t,th,u:1e3-i}))).filter(x=>!fait.has(x.id));if(!l.length)return;
  await pReady;if(!navigator.onLine)return toast('Les poses d’exemple se chargeront avec une connexion.');idRun=true;let n=0,ko=0;const tot=l.length;toast('Chargement des poses d’exemple…');
  try{const url={};for(let i=0;i<tot;i+=40){const j=await getJSON('https://commons.wikimedia.org/w/api.php?action=query&format=json&formatversion=2&origin=*&prop=imageinfo&iiprop=url&iiurlwidth=1280&pageids='+l.slice(i,i+40).map(x=>x.id).join('%7C'));for(const p of j.query.pages)url[p.pageid]=p.imageinfo?.[0]?.thumburl}
    const un=async()=>{for(let x;x=l.shift();){try{if(!url[x.id])throw 0;const i=await loadImg(url[x.id]),[g,w,h]=await toJpg(i,1600,.82),[m]=await toJpg(i,420,.75),p={id:'ex'+x.id,th:x.th,g,m,w,h,t:x.t,u:x.u};
        await ptx('readwrite',s=>s.put(p));if(!PZ.some(z=>z.id===p.id))PZ.push(p);fait.add(x.id);store.set('rs.idees',[...fait]);n++}catch{ko++}
      PZ.sort((a,b)=>b.u-a.u);if(!$('pv')&&(x.th===pth||n%6===0)){const y=$('pgr').scrollTop;drawPoses();$('pgr').scrollTop=y}toast(`Poses d’exemple : ${n} sur ${tot}…`)}};
    await Promise.all([un(),un(),un()]);
  }catch{ko=tot}
  idRun=false;if(!$('pv'))drawPoses();toast(ko?`${n} poses ajoutées. Les autres se chargeront la prochaine fois.`:`${n} poses d’exemple ajoutées.`);
}
function rempl(p,fin){ /* changer la photo en gardant le nom et le thème */
  const f=document.createElement('input');f.type='file';f.accept='image/*';f.id='prem';f.hidden=true;$('pv').append(f);
  f.onchange=async()=>{const x=f.files[0];f.remove();if(!x)return;const u=URL.createObjectURL(x);try{const i=await loadImg(u),[g,w,h]=await toJpg(i,1600,.82),[m]=await toJpg(i,420,.75);Object.assign(p,{g,m,w,h});delete purl[p.id+'g'];delete purl[p.id+'m'];await ptx('readwrite',s=>s.put(p));fin();toast('Photo remplacée.')}catch{toast('Cette photo n’a pas pu être utilisée.')}URL.revokeObjectURL(u)};
  f.click();
}
const TH=[['mariage','Mariages'],['mode','Mode'],['couple','Couple'],['famille','Famille'],['corporate','Corporate (pro)']];
/* les photos restent dans l’appareil (IndexedDB) */
let PZ=[],pth='mariage',purl={};
const pdb=new Promise((ok,ko)=>{try{const r=indexedDB.open('reperage-poses',1);r.onupgradeneeded=()=>r.result.createObjectStore('p',{keyPath:'id'});r.onsuccess=()=>ok(r.result);r.onerror=()=>ko(r.error)}catch(e){ko(e)}});
const ptx=async(m,f)=>{const d=await pdb;return new Promise((ok,ko)=>{const t=d.transaction('p',m),q=f(t.objectStore('p'));t.oncomplete=()=>ok(q?.result);t.onerror=t.onabort=()=>ko(t.error)})};
const pReady=ptx('readonly',s=>s.getAll()).then(l=>{PZ=l.sort((a,b)=>b.u-a.u);pCount()}).catch(()=>{});
const pUrl=(p,k)=>purl[p.id+k]??=URL.createObjectURL(new Blob([p[k]],{type:'image/jpeg'}));
const pOf=t=>PZ.filter(p=>p.th===t);
const loadImg=u=>new Promise((ok,ko)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=ko;i.crossOrigin='anonymous';i.src=u});
const toJpg=(i,max,q)=>new Promise((ok,ko)=>{const k=Math.min(1,max/Math.max(i.naturalWidth,i.naturalHeight)),c=document.createElement('canvas');c.width=Math.round(i.naturalWidth*k);c.height=Math.round(i.naturalHeight*k);const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);g.drawImage(i,0,0,c.width,c.height);c.toBlob(b=>b?b.arrayBuffer().then(a=>ok([a,c.width,c.height])):ko(Error('image')),'image/jpeg',q)});
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
async function addPoses(files,th){
  let n=0,bad=0,full=false;const l=[...files];
  for(const f of l){toast(`Ajout des photos, ${n+bad+1} sur ${l.length}…`);const u=URL.createObjectURL(f);
    try{const i=await loadImg(u),[g,w,h]=await toJpg(i,1600,.82),[m]=await toJpg(i,420,.75),p={id:uid(),th,g,m,w,h,t:'',u:Date.now()+n};
      try{await ptx('readwrite',s=>s.put(p))}catch{full=true;break}PZ.unshift(p);n++}catch{bad++}URL.revokeObjectURL(u)}
  drawPoses();toast((n?`${n} photo${n>1?'s':''} ajoutée${n>1?'s':''}.`:'Aucune photo ajoutée.')+(bad?` ${bad} illisible${bad>1?'s':''}.`:'')+(full?' La mémoire du téléphone est pleine ou bloquée.':''));navigator.storage?.persist?.().catch(()=>{});
}
{const st=document.createElement('style');st.textContent=`
#poses{position:fixed;z-index:25;inset:0;background:var(--bg);display:none;flex-direction:column;gap:12px;padding:calc(12px + env(safe-area-inset-top)) 14px 0}#poses.open{display:flex}#poses h2{margin:0;font-size:24px;line-height:1.1}
#pthm{display:flex;gap:8px;overflow-x:auto;margin:0 -14px;padding:0 14px 2px;flex:none;scrollbar-width:none}.pch{flex:none;white-space:nowrap}.pch[aria-pressed=true]{background:var(--btn);color:var(--btnt);font-weight:650}
#pgr{flex:1;overflow:auto;margin:0 -14px;padding:0 14px calc(16px + env(safe-area-inset-bottom))}.pg{display:grid;grid-template-columns:repeat(auto-fill,minmax(104px,1fr));gap:6px}.pg button{padding:0;aspect-ratio:1;overflow:hidden;position:relative;border-radius:10px}.pg img{width:100%;height:100%;object-fit:cover;display:block}
#pgr .acts{margin-top:14px}#pgr>.mut{margin:4px 0 14px}
#pv{width:100vw;max-width:none;height:100dvh;max-height:none;margin:0;padding:0;border-radius:0;background:#0b0d20;color:#fff;overflow:hidden}#pv[open]{display:flex;flex-direction:column}#pv img{flex:1;min-height:0;width:100%;object-fit:contain;touch-action:pan-y;user-select:none;-webkit-user-select:none}
#pv .hd{display:flex;gap:8px;align-items:center;justify-content:space-between;padding:calc(8px + env(safe-area-inset-top)) 12px 8px}#pv .ft{padding:10px 12px calc(12px + env(safe-area-inset-bottom));display:grid;gap:8px}#pv button,#pv select{background:#fff;color:#1d2040;border:0;border-radius:12px;min-height:44px;padding:0 12px;font:inherit;font-size:14px}#pv input{background:#1b1d33;color:#fff;border-color:#4a4e78}
#pv .rw{display:flex;gap:8px}#pv .rw>*{flex:1}#pv .rw .ar{flex:none;width:52px;padding:0;font-size:22px}
#home #gopos{background:#d9dcf5}`;document.head.append(st)}
$('gonotes').insertAdjacentHTML('afterend','<button id="gopos"><svg class="i" viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="12" cy="9" r="2.500"/><path d="M7 21v-3.500a5 5 0 0 1 10 0V21"/></svg><span><b>Poses photos</b><span id="pcount"></span></span></button>');
$('app').insertAdjacentHTML('afterend',`<section id="poses" aria-label="Poses photos"><div class="lh"><button id="phome" aria-label="Accueil"><svg class="i" viewBox="0 0 24 24"><path d="M3 11 12 3l9 8M5 9.500V21h5v-6h4v6h5V9.500"/></svg></button><h2>Poses photos</h2><button class="main" id="padd">Ajouter</button></div><div id="pthm"></div><div id="pgr"></div><input type="file" id="pfile" accept="image/*" multiple hidden><input type="file" id="pimp" accept=".json,application/json" hidden></section>`);
function pCount(){const n=PZ.length;$('pcount').textContent=n?`${n} photo${n>1?'s':''} dans ${new Set(PZ.map(p=>p.th)).size} thème${new Set(PZ.map(p=>p.th)).size>1?'s':''}`:'Mariages, mode, couple, famille, corporate'}
const chips=t=>TH.map(([k,n])=>`<button type="button" class="pch" data-k="${k}" aria-pressed="${k===t}">${n}${pOf(k).length?' '+pOf(k).length:''}</button>`).join('');
function drawPoses(){
  pCount();$('pthm').innerHTML=chips(pth);const l=pOf(pth);
  $('pgr').innerHTML=(l.length?`<div class="pg">${l.map(p=>`<button data-i="${p.id}" aria-label="${esc(p.t||'Pose')}"><img loading="lazy" alt="" src="${pUrl(p,'m')}"></button>`).join('')}</div>`:`<p class="mut">Aucune pose dans « ${TH.find(t=>t[0]===pth)[1]} ». Touchez « Ajouter » pour choisir des photos dans votre téléphone.</p>`)+`<div class="acts"><button data-s="1">Sauvegarder mes poses</button><button data-r="1">Restaurer</button></div><p class="mut">${JETON?'Vos poses sont enregistrées en ligne, chiffrées, et arrivent sur vos autres appareils.':'Les photos restent dans cet appareil. Sauvegardez-les pour ne pas les perdre ou pour les mettre sur un autre appareil.'} Les exemples sont des photos libres de droits (Unsplash, licence CC0).</p>`;
}
const poses=o=>$('poses').classList.toggle('open',o);
$('gopos').onclick=()=>{home(false);drawPoses();poses(true);idees()};
$('home').addEventListener('click',e=>{if(!e.target.closest('#gopos'))poses(false)});
$('phome').onclick=()=>{poses(false);home(true)};
$('padd').onclick=()=>$('pfile').click();$('pfile').onchange=async e=>{const f=[...e.target.files];e.target.value='';if(f.length)addPoses(f,pth)};
$('pthm').onclick=e=>{const k=e.target.closest('button')?.dataset.k;if(k){pth=k;drawPoses()}};
$('pgr').onclick=e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.i)viewPose(b.dataset.i);if(b.dataset.s)savePoses();if(b.dataset.r)$('pimp').click()};
const shareFile=async(f,title)=>{
  if(navigator.canShare?.({files:f})){try{await navigator.share({files:f,title})}catch(e){if(e.name!=='AbortError')toast('Envoi impossible. Réessayez.')}return}
  for(const x of f){const a=document.createElement('a');a.href=URL.createObjectURL(x);a.download=x.name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2e4)}
};
function viewPose(id){
  const d=document.createElement('dialog');d.id='pv';let l=pOf(pth),i=l.findIndex(p=>p.id===id);
  d.innerHTML=`<div class="hd"><span id="pvn"></span><button data-x>Fermer</button></div><img alt=""><div class="ft"><input maxlength="80" aria-label="Nom de la pose" placeholder="Nom de la pose (facultatif)"><div class="rw"><button class="ar" data-g="-1" aria-label="Photo précédente">‹</button><select aria-label="Thème">${TH.map(([k,n])=>`<option value="${k}">${n}</option>`).join('')}</select><button class="ar" data-g="1" aria-label="Photo suivante">›</button></div><div class="rw"><button data-p>Remplacer</button><button data-e>Envoyer</button><button data-d>Supprimer</button></div></div>`;
  const im=d.querySelector('img'),t=d.querySelector('input'),s=d.querySelector('select'),put=p=>ptx('readwrite',o=>o.put(p)).catch(()=>toast('Enregistrement impossible.'));
  const show=n=>{if(!l.length)return d.close();i=(n+l.length)%l.length;const p=l[i];im.src=pUrl(p,'g');im.alt=p.t||'Pose';t.value=p.t;s.value=p.th;d.querySelector('#pvn').textContent=`${i+1} sur ${l.length}`};
  t.onchange=()=>{l[i].t=t.value.trim();put(l[i])};
  s.onchange=()=>{const p=l[i];p.th=s.value;put(p);l=pOf(pth);toast('Pose déplacée.');show(Math.min(i,l.length-1))};
  let x0=null;im.onpointerdown=e=>x0=e.clientX;im.onpointerup=e=>{if(x0!=null&&Math.abs(e.clientX-x0)>45)show(i+(e.clientX<x0?1:-1));x0=null};im.onpointercancel=()=>x0=null;im.draggable=false;
  d.onclick=e=>{const b=e.target.closest('button');if(!b)return;const p=l[i],q=b.dataset;if('x'in q)d.close();if('p'in q)rempl(p,()=>show(i));if(q.g)show(i+ +q.g);if('e'in q)shareFile([new File([p.g],'pose.jpg',{type:'image/jpeg'})],p.t||'Pose');
    if('d'in q){if(b.textContent==='Supprimer'){b.textContent='Confirmer ?';setTimeout(()=>b.textContent='Supprimer',3000)}else{b.textContent='Supprimer';ptx('readwrite',o=>o.delete(p.id));PZ=PZ.filter(z=>z!==p);l=pOf(pth);show(Math.min(i,l.length-1))}}};
  d.onkeydown=e=>{if(e.target!==t&&/^Arrow(Left|Right)$/.test(e.key))show(i+(e.key==='ArrowRight'?1:-1))};
  d.onclose=()=>{d.remove();drawPoses()};document.body.append(d);d.showModal();show(i);
}
const b64=a=>new Promise(ok=>{const r=new FileReader();r.onload=()=>ok(r.result.split(',')[1]);r.readAsDataURL(new Blob([a]))});
async function savePoses(){
  if(!PZ.length)return toast('Aucune pose à sauvegarder.');toast('Préparation de la sauvegarde…');const s=['{"poses":['];
  for(const[i,p]of PZ.entries())s.push((i?',':'')+JSON.stringify({...p,g:await b64(p.g),m:await b64(p.m)}));s.push(']}');
  const f=new File(s,'mes-poses-photos.json',{type:'application/json'});toast('Sauvegarde prête.','Enregistrer',()=>shareFile([f],'Mes poses photos'));
}
$('pimp').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;try{const l=JSON.parse(await f.text()).poses,un=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0)).buffer;let n=0;
  for(const p of l){if(!p.id||!p.g||!p.m||PZ.some(z=>z.id===p.id))continue;const q={id:String(p.id).replace(/[^\w-]/g,''),th:TH.some(t=>t[0]===p.th)?p.th:'mariage',g:un(p.g),m:un(p.m),w:+p.w||3,h:+p.h||4,t:String(p.t||'').slice(0,80),u:+p.u||0};await ptx('readwrite',s=>s.put(q));PZ.push(q);n++}
  PZ.sort((a,b)=>b.u-a.u);drawPoses();toast(n?`${n} pose${n>1?'s':''} restaurée${n>1?'s':''}.`:'Toutes ces poses étaient déjà là.')}catch{toast('Ce fichier n’est pas une sauvegarde de poses.')}};
