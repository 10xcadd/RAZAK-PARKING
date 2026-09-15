const CACHE = 'rmwa-parking-v10'; // bump this number on every future deploy to force old caches to clear
const SHELL = ['./index.html', './manifest.json', './logo.png', './icon-192.png', './icon-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
  );
  self.clients.claim();
});

self.addEventListener('fetch', (e) => {
  const url = e.request.url;

  // Never intercept Firebase/Firestore calls - let the SDK's own offline sync handle those
  if (url.includes('firestore') || url.includes('googleapis') || url.includes('gstatic') || url.includes('identitytoolkit')) {
    return;
  }

  // Network-first for the app shell: always fetch the latest deployed version when
  // online (so updates show up immediately), fall back to cache only when offline.
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        const resClone = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, resClone));
        return res;
      })
      .catch(() => caches.match(e.request))
  );
});

