'use strict';

// Офлайн-кэш: при изменении файлов приложения увеличьте версию.
const CACHE = 'kommunalka-v6';
const ASSETS = ['./', 'index.html', 'style.css', 'app.js', 'manifest.webmanifest', 'icon.svg', 'icon-180.png', 'icon-192.png', 'icon-512.png'];

self.addEventListener('install', e => {
    e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
    e.waitUntil(
        caches.keys()
            .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
            .then(() => self.clients.claim())
    );
});

self.addEventListener('notificationclick', e => {
    e.notification.close();
    e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
        const open = list.find(c => 'focus' in c);
        return open ? open.focus() : self.clients.openWindow('./');
    }));
});

// stale-while-revalidate для своих файлов
self.addEventListener('fetch', e => {
    const req = e.request;
    if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
    e.respondWith(
        caches.open(CACHE).then(async cache => {
            const cached = await cache.match(req);
            const network = fetch(req).then(res => {
                if (res.ok) cache.put(req, res.clone());
                return res;
            }).catch(() => cached);
            return cached || network;
        })
    );
});
