# Assemble l'appli (src/) en une seule page dans dist/
import json, os, re
from PIL import Image, ImageDraw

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
for cle, val in (('LEAFLETCSS', css), ('STYLE', lire('src/style.css')), ('LIBS', libs), ('APP', lire('src/app.js'))):
    assert page.count('/*' + cle + '*/') == 1, cle
    page = page.replace('/*' + cle + '*/', val)
ecrire('index.html', page)

ecrire('manifest.webmanifest', json.dumps({
    'name': 'Repérage soleil', 'short_name': 'Repérage', 'lang': 'fr',
    'start_url': './', 'scope': './', 'display': 'standalone',
    'background_color': '#23264a', 'theme_color': '#23264a',
    'icons': [
        {'src': 'icon-192.png', 'sizes': '192x192', 'type': 'image/png'},
        {'src': 'icon-512.png', 'sizes': '512x512', 'type': 'image/png', 'purpose': 'any maskable'}],
}, ensure_ascii=False))

# Réseau d'abord, copie locale si hors ligne ; la carte n'est pas gardée
ecrire('sw.js', '''const C='reperage-v1',F=['./','manifest.webmanifest','icon-192.png','icon-180.png','icon-512.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(F)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>e.waitUntil(clients.claim()));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin)return;
const k=e.request.mode==='navigate'?'./':e.request;
e.respondWith(fetch(e.request).then(r=>{if(r.ok){const x=r.clone();caches.open(C).then(c=>c.put(k,x))}return r}).catch(()=>caches.match(k)))});
''')

im = Image.new('RGB', (1024, 1024), '#23264a')
d = ImageDraw.Draw(im)
d.polygon([(512, 640), (1024, 900), (1024, 1024), (400, 1024)], fill='#14173d')
d.ellipse((300, 190, 724, 614), fill='#ffb400')
d.rectangle((0, 640, 1024, 652), fill='#fff')
d.polygon([(512, 860), (440, 690), (584, 690)], fill='#fff')
d.ellipse((422, 590, 602, 770), fill='#fff')
d.ellipse((474, 642, 550, 718), fill='#23264a')
for s in (180, 192, 512):
    im.resize((s, s), Image.LANCZOS).save(f'dist/icon-{s}.png')
