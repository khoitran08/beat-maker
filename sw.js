'use strict';
// App files come from the network first, so updates show at once; the saved copy is used offline. Recordings never change, so they come from the saved copy.
const CACHE = 'beat-maker-1', APP = ['./', 'style.css', 'js/sounds.js', 'js/project.js', 'js/engine.js', 'js/export.js', 'js/widgets.js', 'js/grid.js', 'js/views.js', 'js/extras.js', 'js/main.js', 'js/lame.min.js', 'manifest.webmanifest', 'icons/icon-192.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(APP)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('beat-maker-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url), own = u.origin === location.origin, font = /^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname);
  if (e.request.method !== 'GET' || !(own || font)) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE), hit = () => c.match(e.request, { ignoreSearch: own }), keep = r => { if (r.ok && r.status === 200) c.put(own ? u.origin + u.pathname : e.request, r.clone()).catch(() => {}); return r; };
    if (font || u.pathname.includes('/audio/')) return await hit() || keep(await fetch(e.request));
    try { return keep(await fetch(e.request)); } catch (x) { const r = await hit(); if (r) return r; throw x; }
  })());
});
