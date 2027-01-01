# Assemble l'appli (src/) en une seule page dans dist/
import base64, hashlib, io, json, os, re, urllib.request
from PIL import Image

def lire(f):
    return open(f, encoding='utf8').read()

def ecrire(f, t):
    open('dist/' + f, 'w', encoding='utf8').write(t)

os.makedirs('dist', exist_ok=True)
libs = '\n;'.join([
    lire('node_modules/leaflet/dist/leaflet.js').replace('//# sourceMappingURL=leaflet.js.map', ''),
    lire('node_modules/suncalc/suncalc.js'),
    lire('node_modules/tz-lookup/tz.js'),
])
css = re.sub(r'url\(images[^)]*\)', 'none', lire('node_modules/leaflet/dist/leaflet.css'))
page = lire('src/index.html')
for cle, val in (('LEAFLETCSS', css), ('STYLE', lire('src/style.css')), ('LIBS', libs), ('APP', lire('src/app.js').replace('/* ---------- démarrage', lire('src/plus.js') + lire('src/poses.js') + lire('src/sync.js') + lire('src/gemini.js') + lire('src/voix.js') + '\n/* ---------- démarrage', 1))):
    assert page.count('/*' + cle + '*/') == 1, cle
    page = page.replace('/*' + cle + '*/', val)
# Accès : le secret ACCES contient l'identifiant, le mot de passe et la clé d'accès aux données (une ligne chacun) ; la page est alors chiffrée
acces = [l.strip() for l in os.environ.get('ACCES', '').splitlines() if l.strip()]
if acces:
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM
    assert len(acces) == 3 and acces[2].startswith('github_pat_'), 'ACCES : identifiant, mot de passe, clé github_pat_'
    assert len(acces[1]) >= 12, 'ACCES : mot de passe de 12 caractères au moins'
    cle = hashlib.pbkdf2_hmac('sha256', (acces[0].lower() + '\n' + acces[1]).encode(), b'reperage-soleil/CelyanMemory', 600000)
    page = page.replace('/*JETON*/', acces[2])
    iv = os.urandom(12)
    b64 = lambda x: base64.b64encode(x).decode()
    page = lire('src/porte.html').replace('/*IV*/', b64(iv)).replace('/*DONNEES*/', b64(AESGCM(cle).encrypt(iv, page.encode(), None)))
ecrire('index.html', page.replace('/*JETON*/', ''))

ecrire('manifest.webmanifest', json.dumps({
    'name': 'Repérage soleil', 'short_name': 'Repérage', 'lang': 'fr',
    'start_url': './', 'scope': './', 'display': 'standalone',
    'background_color': '#23264a', 'theme_color': '#23264a',
    'icons': [
        {'src': 'icon-192.png', 'sizes': '192x192', 'type': 'image/png'},
        {'src': 'icon-512.png', 'sizes': '512x512', 'type': 'image/png'},
        {'src': 'icon-plein.png', 'sizes': '512x512', 'type': 'image/png', 'purpose': 'maskable'}],
}, ensure_ascii=False))

# Réseau d'abord, copie locale si hors ligne ; la carte n'est pas gardée
ecrire('sw.js', '''const C='reperage-v1',F=['./','manifest.webmanifest','icon-192.png','icon-180.png','icon-512.png','logo.webp'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(F)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>e.waitUntil(clients.claim()));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);
if(u.hostname==='data.geopf.fr'&&e.request.method==='GET'&&/^.(wmts|wfs)/.test(u.pathname)){e.respondWith(caches.open('reperage-cartes').then(c=>c.match(e.request.url,{ignoreVary:true})).then(r=>r||fetch(e.request)));return}
if(e.request.method!=='GET'||u.origin!==location.origin)return;
const k=e.request.mode==='navigate'?'./':e.request;
const copie=()=>caches.match(k,{ignoreSearch:true});
e.respondWith(new Promise((ok,ko)=>{const t=setTimeout(()=>copie().then(r=>r&&ok(r)),4000);
fetch(e.request).then(r=>{clearTimeout(t);if(r.ok){const x=r.clone();caches.open(C).then(c=>c.put(k,x))}ok(r)}).catch(()=>{clearTimeout(t);copie().then(r=>r?ok(r):ko(Error('hors ligne')))})}))});
''')

# Logo : pris sur le site de Célyan Memory Photography, sinon copie déjà en ligne
LOGO = ['https://fotostudio-io.s3.amazonaws.com/editor_images/files/126402/email.png',
        'https://celyanmemory.github.io/reperage-soleil/logo.png']
logo = None
for u in LOGO:
    try:
        logo = Image.open(io.BytesIO(urllib.request.urlopen(u, timeout=30).read())).convert('RGBA')
        break
    except Exception as e:
        print('Logo indisponible :', u, e)
assert logo, 'Aucun logo'
logo.save('dist/logo.png', optimize=True)
logo.resize((1000, round(logo.height * 1000 / logo.width)), Image.LANCZOS).save('dist/logo.webp', quality=90)
rond = logo.crop((0, 0, logo.height, logo.height))  # l'emblème rond, à gauche
rond = rond.crop(rond.getbbox())
for nom, s, part in (('180', 180, .94), ('192', 192, .94), ('512', 512, .94), ('plein', 512, .78)):
    fond = Image.new('RGBA', (s, s), '#23264a')
    n = round(s * part)
    r = rond.resize((n, n), Image.LANCZOS)
    fond.alpha_composite(r, ((s - n) // 2, (s - n) // 2))
    fond.convert('RGB').save(f'dist/icon-{nom}.png')
