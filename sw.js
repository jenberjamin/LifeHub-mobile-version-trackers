const CACHE_NAME = 'lifehub-suite-v1'; 
const ASSETS_TO_CACHE = [
  '/',
  
  // 1. The Views (HTML)
  '/LifeHub-mobile-hydration.html',
  '/LifeHub-mobile-self-upkeep.html',
  '/LifeHub-mobile-sleep.html',
  '/LifeHub-mobile-flo.html',
  '/LifeHub-mobile-home-upkeep.html',
  '/index.html'

  // 2. The Logic (JS)
  'js/tracker-hydration.js',
  'js/tracker-self-upkeep.js',
  'js/tracker-sleep.js',
  'js/tracker-flo.js',
  'js/tracker-home-upkeep.js',
  'js/lifehub-core-prestige-system.js',
  'js/lifehub-transactions-viewer'

  // 3. The Manifests (JSON)
  '/manifest.json',
  '/manifest-mobile-flo.json',
  '/manifest-mobile-home-upkeep.json',
  '/manifest-mobile-hydration.json',
  '/manifest-mobile-self-upkeep.json',
  '/manifest-mobile-sleep.json',

  // 4. The Icons (Images)
  '/icons/Hydration-tracker.png',
  '/icons/Self-Upkeep.png',
  '/icons/Sleep-tracker.png',
  '/icons/Flo-tracker.png',
  '/icons/Home-Upkeep.png'
];

// --- INSTALL (Cache everything) ---
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      console.log('LifeHub: Caching the entire ecosystem...');
      return cache.addAll(ASSETS_TO_CACHE);
    })
  );
});

// --- ACTIVATE (Clean up old versions) ---
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keyList) => {
      return Promise.all(keyList.map((key) => {
        if (key !== CACHE_NAME) {
          return caches.delete(key);
        }
      }));
    })
  );
});

// --- FETCH (Offline Magic) ---
self.addEventListener('fetch', (event) => {
  // Ignore Firebase/Google API calls (let the live app handle data)
  if (event.request.url.includes('firebase') || event.request.url.includes('googleapis')) {
    return; 
  }

  event.respondWith(
    caches.match(event.request).then((cachedResponse) => {
      // 1. Return cached file if found
      if (cachedResponse) {
        return cachedResponse;
      }

      // 2. If not in cache, fetch from network and update cache
      return fetch(event.request).then((networkResponse) => {
        return caches.open(CACHE_NAME).then((cache) => {
          cache.put(event.request, networkResponse.clone());
          return networkResponse;
        });
      });
    })
  );
});