
/* ---------- parler à Gemini ---------- */
/* on enregistre la voix, Gemini la transcrit, puis la demande part comme si elle était écrite ; la réponse est lue à voix haute */
{
const MIC='<svg class="i" viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>',HP=o=>`<svg class="i" viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9z${o?'M16.500 9a4 4 0 0 1 0 6M19 6.500a8 8 0 0 1 0 11':'M17 9.500l5 5M22 9.500l-5 5'}"/></svg>`;
{const st=document.createElement('style');st.textContent='#gmic{flex:none;width:50px;padding:0;display:grid;place-items:center}#gmic.on{background:#d63d1f;color:#fff;box-shadow:0 0 0 calc(var(--v,0)*1px) #d63d1f55}#gson{width:44px;padding:0;display:grid;place-items:center}#gem .gh{gap:6px}#gem .gh button:not(#gson){padding:0 11px}#gem .gh h2{font-size:20px}';document.head.append(st)}
$('gok').insertAdjacentHTML('beforebegin','<button type="button" id="gmic"></button>');$('gset').insertAdjacentHTML('beforebegin','<button type="button" id="gson"></button>');
let R=null,sonOk=store.get('rs.son',true);const sy=window.speechSynthesis;
const taire=()=>{try{sy?.cancel()}catch{}};
const dessine=()=>{const o=!!R;$('gmic').innerHTML=o?'<svg class="i" viewBox="0 0 24 24"><rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor"/></svg>':MIC;$('gmic').classList.toggle('on',o);$('gmic').setAttribute('aria-label',o?'Envoyer ce que j’ai dit':'Parler à Gemini');$('gq').placeholder=R?.e==='t'?'Un instant…':o?'Je vous écoute…':'Votre demande';
  $('gson').hidden=!sy;$('gson').innerHTML=HP(sonOk);$('gson').setAttribute('aria-pressed',sonOk);$('gson').setAttribute('aria-label','Réponses à voix haute')};
$('gson').onclick=()=>{sonOk=!sonOk;store.set('rs.son',sonOk);if(!sonOk)taire();dessine();toast(sonOk?'Les réponses aux demandes parlées sont lues à voix haute.':'Les réponses ne sont plus lues.')};
function lire(t){
  if(!sonOk||!sy||$('gem').hidden||!t)return;taire();const fr=sy.getVoices().filter(v=>/^fr/i.test(v.lang)),v=fr.find(v=>/fr.FR/i.test(v.lang))||fr[0];
  for(const x of t.match(/[^.!?\n]+[.!?]*\n*/g)||[]){if(!/[\p{L}\d]/u.test(x))continue;const u=new SpeechSynthesisUtterance(x.trim());u.lang='fr-FR';if(v)u.voice=v;sy.speak(u)}
}
const fin=r=>{clearInterval(r.i);r.s?.getTracks().forEach(t=>t.stop());r.x?.close().catch(()=>{});if(R===r)R=null;$('gmic').style.removeProperty('--v');dessine()};
async function wav(blob,x){ /* son du téléphone -> WAV mono 16 kHz */
  const a=await x.decodeAudioData(await blob.arrayBuffer()),n=Math.ceil(a.duration*16000),o=new OfflineAudioContext(1,n,16000),s=o.createBufferSource();s.buffer=a;s.connect(o.destination);s.start();
  const d=(await o.startRendering()).getChannelData(0),b=new DataView(new ArrayBuffer(44+d.length*2)),w=(p,t)=>[...t].forEach((c,i)=>b.setUint8(p+i,c.charCodeAt(0)));
  w(0,'RIFF');b.setUint32(4,36+d.length*2,true);w(8,'WAVEfmt ');b.setUint32(16,16,true);b.setUint16(20,1,true);b.setUint16(22,1,true);b.setUint32(24,16000,true);b.setUint32(28,32000,true);b.setUint16(32,2,true);b.setUint16(34,16,true);w(36,'data');b.setUint32(40,d.length*2,true);
  for(let i=0;i<d.length;i++)b.setInt16(44+i*2,Math.max(-1,Math.min(1,d[i]))*32767,true);return b.buffer;
}
async function transcrire(buf){
  const data=await b64(buf);let er;
  for(const m of[GMOD.at(-1),...GMOD.slice(0,-1)]){
    const r=await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`,{method:'POST',signal:AbortSignal.timeout?.(40000),headers:{'Content-Type':'application/json','x-goog-api-key':gKey()},body:JSON.stringify({contents:[{role:'user',parts:[{text:'Transcris exactement cet enregistrement en français. C’est un photographe près d’Arles qui parle à son assistant. Écris seulement ses paroles, sans y répondre. S’il n’y a aucune parole, écris seulement VIDE.'},{inlineData:{mimeType:'audio/wav',data}}]}]})});
    if(r.ok){const j=await r.json();return(j.candidates?.[0]?.content?.parts||[]).filter(p=>p.text&&!p.thought).map(p=>p.text).join('').trim()}
    er=r.status;if(![404,429,500,503].includes(er))break}
  throw Error(er===429?'La limite gratuite de Gemini est atteinte. Réessayez plus tard.':er===401||er===403?'Google refuse la clé Gemini.':'Gemini n’a pas pu écouter. Réessayez.');
}
async function demander(t){
  const n=gMsgs.length,av=gMsgs[0];await gAsk(t);if(gBusy)return;
  const l=gMsgs[0]===av||!n?gMsgs.slice(n):[];
  lire(l.filter(d=>!d.classList.contains('u')).map(d=>d.classList.contains('a')?[...d.querySelectorAll('p,li')].map(x=>x.textContent).join('\n'):[...d.querySelectorAll('strong')].map(x=>x.textContent.replace(/^(\d+)\. /,'$1, ')).join('.\n')).join('\n'));
}
async function ecouter(){
  if(!navigator.onLine)return toast('Gemini a besoin d’une connexion.');
  if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder)return toast('Le micro n’est pas disponible ici. Utilisez celui du clavier.');
  taire();if(sy&&sonOk){const u=new SpeechSynthesisUtterance(' ');u.volume=0;sy.speak(u)} /* l’iPhone n’autorise la voix qu’après un toucher */
  const r=R={e:'e'},AC=window.AudioContext||window.webkitAudioContext;r.x=new AC();r.x.resume?.().catch(()=>{});dessine();
  try{r.s=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true}})}catch{if(R===r)toast('Micro refusé. Autorisez-le dans les réglages du navigateur.');return fin(r)}
  if(R!==r)return fin(r);
  const an=r.x.createAnalyser(),d=new Float32Array(an.fftSize=1024),l=[],t0=Date.now();r.x.createMediaStreamSource(r.s).connect(an);
  const m=r.m=new MediaRecorder(r.s);let bas=.01,parle=0,der=0;m.ondataavailable=e=>e.data.size&&l.push(e.data);
  m.onstop=async()=>{if(R!==r)return fin(r);clearInterval(r.i);r.s.getTracks().forEach(t=>t.stop());
    if(r.non){fin(r);return toast('Je n’ai rien entendu. Touchez le micro et parlez.')}
    r.e='t';dessine();let t;try{t=await transcrire(await wav(new Blob(l,{type:m.mimeType}),r.x))}catch(e){if(R===r)toast(/^(La|Google|Gemini) /.test(e.message)?e.message:'Connexion impossible. Réessayez.');return fin(r)}
    const ok=R===r;fin(r);if(!ok)return;if(!t||/^VIDE\W*$/i.test(t))return toast('Je n’ai pas compris. Réessayez plus près du micro.');demander(t.slice(0,2000))};
  m.start();
  r.i=setInterval(()=>{ /* envoi automatique après un silence */
    an.getFloatTimeDomainData(d);const v=Math.sqrt(d.reduce((a,x)=>a+x*x,0)/d.length),t=Date.now();bas=v<bas?v:bas*1.004;
    if(v>Math.max(.012,bas*2.5)){parle+=100;der=t}$('gmic').style.setProperty('--v',Math.min(12,v*120).toFixed(1));
    if(m.state==='recording'&&((parle>=300&&t-der>1800)||t-t0>45000)){m.stop()}
    else if(m.state==='recording'&&parle<300&&t-t0>9000){r.non=1;m.stop()}
  },100);
}
$('gmic').onclick=()=>{if(R){if(R.m?.state==='recording')R.m.stop();return}if(gBusy)return toast('Gemini répond déjà. Un instant.');ecouter()};
$('gf').addEventListener('submit',()=>{taire();if(R?.m?.state==='recording')R.m.stop()});$('gnew').addEventListener('click',taire);
new MutationObserver(()=>{if($('gem').hidden){taire();const r=R;if(r){R=null;if(r.m?.state==='recording')r.m.stop();fin(r)}}}).observe($('gem'),{attributes:true,attributeFilter:['hidden']});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&R?.m?.state==='recording'){const r=R;R=null;r.m.stop();fin(r)}});
sy?.getVoices();dessine();
}
