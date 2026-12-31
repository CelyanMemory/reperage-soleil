/* ---------- poses photos ---------- */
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
#pgr{flex:1;overflow:auto;margin:0 -14px;padding:0 14px calc(16px + env(safe-area-inset-bottom))}.pg{display:grid;grid-template-columns:repeat(auto-fill,minmax(104px,1fr));gap:6px}.pg button{padding:0;aspect-ratio:3/4;overflow:hidden;position:relative;border-radius:10px}.pg img{width:100%;height:100%;object-fit:cover;display:block}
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
  $('pgr').innerHTML=(l.length?`<div class="pg">${l.map(p=>`<button data-i="${p.id}" aria-label="${esc(p.t||'Pose')}"><img loading="lazy" alt="" src="${pUrl(p,'m')}"></button>`).join('')}</div>`:`<p class="mut">Aucune pose dans « ${TH.find(t=>t[0]===pth)[1]} ». Touchez « Ajouter » pour choisir des photos dans votre téléphone.</p>`)+`<div class="acts"><button data-s="1">Sauvegarder mes poses</button><button data-r="1">Restaurer</button></div><p class="mut">Les photos restent dans cet appareil. Sauvegardez-les pour ne pas les perdre ou pour les mettre sur un autre appareil.</p>`;
}
const poses=o=>$('poses').classList.toggle('open',o);
$('gopos').onclick=()=>{home(false);drawPoses();poses(true)};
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
  d.innerHTML=`<div class="hd"><span id="pvn"></span><button data-x>Fermer</button></div><img alt=""><div class="ft"><input maxlength="80" aria-label="Nom de la pose" placeholder="Nom de la pose (facultatif)"><div class="rw"><button class="ar" data-g="-1" aria-label="Photo précédente">‹</button><select aria-label="Thème">${TH.map(([k,n])=>`<option value="${k}">${n}</option>`).join('')}</select><button class="ar" data-g="1" aria-label="Photo suivante">›</button></div><div class="rw"><button data-e>Envoyer</button><button data-d>Supprimer</button></div></div>`;
  const im=d.querySelector('img'),t=d.querySelector('input'),s=d.querySelector('select'),put=p=>ptx('readwrite',o=>o.put(p)).catch(()=>toast('Enregistrement impossible.'));
  const show=n=>{if(!l.length)return d.close();i=(n+l.length)%l.length;const p=l[i];im.src=pUrl(p,'g');im.alt=p.t||'Pose';t.value=p.t;s.value=p.th;d.querySelector('#pvn').textContent=`${i+1} sur ${l.length}`};
  t.onchange=()=>{l[i].t=t.value.trim();put(l[i])};
  s.onchange=()=>{const p=l[i];p.th=s.value;put(p);l=pOf(pth);toast('Pose déplacée.');show(Math.min(i,l.length-1))};
  let x0=null;im.onpointerdown=e=>x0=e.clientX;im.onpointerup=e=>{if(x0!=null&&Math.abs(e.clientX-x0)>45)show(i+(e.clientX<x0?1:-1));x0=null};im.onpointercancel=()=>x0=null;im.draggable=false;
  d.onclick=e=>{const b=e.target.closest('button');if(!b)return;const p=l[i],q=b.dataset;if('x'in q)d.close();if(q.g)show(i+ +q.g);if('e'in q)shareFile([new File([p.g],'pose.jpg',{type:'image/jpeg'})],p.t||'Pose');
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
