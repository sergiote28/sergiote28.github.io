const CACHE = 'mislideres-v1';
const SHELL = ['./', './index.html', './styles.css', './app.js', './manifest.webmanifest',
  './icons/icon-192.png', './icons/icon-512.png', './icons/maskable-512.png', './icons/apple-touch-icon.png', './icons/candidato.jpg'];

self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(
  // Solo borra versiones viejas de ESTA app: CampañaPro vive en el mismo sitio y tiene su propia caché.
  caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('mislideres-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (url.hostname === 'www.gstatic.com' && url.pathname.startsWith('/firebasejs/')) {
    e.respondWith(caches.open(CACHE).then(async c => {
      const hit = await c.match(url.href); if (hit) return hit;
      // Con CORS para poder comprobar que llegó bien antes de guardarlo
      const r = await fetch(url.href, { mode: 'cors', credentials: 'omit' });
      if (r.ok) c.put(url.href, r.clone());
      return r;
    }));
    return;
  }
  if (url.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const cp = r.clone(); caches.open(CACHE).then(c => c.put(e.request, cp)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(h => h || caches.match('./index.html'))));
});

// ---- Aviso diario de cumpleaños (Android, cuando el sistema lo permite) ----
function kv(mode, key, val) {
  return new Promise((ok, no) => {
    const r = indexedDB.open('mislideres', 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('fotos'); r.result.createObjectStore('kv'); };
    r.onerror = () => no(r.error);
    r.onsuccess = () => {
      const t = r.result.transaction('kv', mode), s = t.objectStore('kv'), q = mode === 'readonly' ? s.get(key) : s.put(val, key);
      t.oncomplete = () => { ok(q.result); r.result.close(); }; t.onerror = () => { no(t.error); r.result.close(); };
    };
  });
}
async function avisar() {
  const d = new Date(), md = String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'), dia = d.getFullYear() + '-' + md;
  if (await kv('readonly', 'avisado') === dia) return;
  const hoy = ((await kv('readonly', 'cumples')) || []).filter(x => x.md === md);
  if (!hoy.length) return;
  await self.registration.showNotification('🎂 Hoy cumple años', { body: hoy.map(x => x.n).join(', ') + '. Toca para felicitar.', icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', tag: 'cumple', lang: 'es' });
  await kv('readwrite', 'avisado', dia);
}
self.addEventListener('periodicsync', e => { if (e.tag === 'cumples') e.waitUntil(avisar()); });
self.addEventListener('message', e => { if (e.data === 'avisar') e.waitUntil(avisar()); });
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(cs => { const c = cs.find(x => x.url.startsWith(self.registration.scope)); return c ? c.focus() : self.clients.openWindow('./#/cumples'); }));
});
