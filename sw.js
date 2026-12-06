/* Service Worker: الواجهة بتفتح سريع. الـ API دايماً من الشبكة. غيّر VERSION بعد أي تعديل في الواجهة. */
const VERSION = 'qous2-v1';
const SHELL = ['/', '/css/app.css', '/js/common.js', '/js/customer.js', '/icons/icon.svg'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return;
  e.respondWith(fetch(r).then((res) => { const cp = res.clone(); caches.open(VERSION).then((c) => c.put(r, cp)); return res; })
    .catch(() => caches.match(r).then((x) => x || caches.match('/'))));
});
