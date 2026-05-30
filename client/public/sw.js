const CACHE_NAME = 'knock-v3';
const STATIC_ASSETS = [
  '/',
  '/favicon.png',
  '/icon-192.png',
  '/icon-512.png',
  '/knock-sound.mp3'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(STATIC_ASSETS);
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames
          .filter((name) => name !== CACHE_NAME)
          .map((name) => caches.delete(name))
      );
    })
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  
  const url = new URL(event.request.url);
  
  if (url.pathname.startsWith('/api/')) {
    return;
  }
  
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response.status === 200) {
          const responseClone = response.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(event.request, responseClone);
          });
        }
        return response;
      })
      .catch(() => {
        return caches.match(event.request);
      })
  );
});

self.addEventListener('push', (event) => {
  if (!event.data) return;

  const data = event.data.json();
  
  const options = {
    body: data.body,
    icon: data.icon || '/icon-192.png',
    badge: '/favicon.png',
    tag: data.tag || 'knock-notification',
    data: data.data,
    vibrate: [200, 100, 200],
    requireInteraction: true,
    actions: []
  };

  event.waitUntil(
    Promise.all([
      self.registration.showNotification(data.title, options),
      notifyClientsToPlaySound(data.type),
      updateBadge()
    ])
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true })
      .then((clientList) => {
        for (const client of clientList) {
          if (client.url.includes(self.registration.scope) && 'focus' in client) {
            return client.focus();
          }
        }
        if (clients.openWindow) {
          return clients.openWindow('/');
        }
      })
  );
});

async function notifyClientsToPlaySound(notificationType) {
  const allClients = await clients.matchAll({ type: 'window', includeUncontrolled: true });
  
  for (const client of allClients) {
    client.postMessage({
      type: 'PLAY_KNOCK_SOUND',
      notificationType: notificationType
    });
  }
}

async function updateBadge() {
  if ('setAppBadge' in self.registration) {
    try {
      const response = await fetch('/api/notifications', {
        credentials: 'include'
      });
      if (response.ok) {
        const data = await response.json();
        const count = 
          (data.hangoutRequests?.length || 0) +
          (data.acceptedHangouts?.length || 0) +
          (data.specificEvents?.length || 0) +
          (data.eventChanges?.length || 0) +
          (data.availabilityKnocks?.length || 0) +
          (data.eventJoins?.length || 0) +
          (data.friendRequests?.length || 0) +
          (data.acceptedFriends?.length || 0);
        
        if (count > 0) {
          await self.registration.setAppBadge(count);
        } else {
          await self.registration.clearAppBadge();
        }
      }
    } catch (e) {
      console.log('Could not update badge:', e);
    }
  }
}

self.addEventListener('message', (event) => {
  if (event.data === 'UPDATE_BADGE') {
    updateBadge();
  }
  if (event.data === 'CLEAR_BADGE') {
    if ('clearAppBadge' in self.registration) {
      self.registration.clearAppBadge();
    }
  }
  if (event.data?.type === 'SET_BADGE_COUNT') {
    const count = event.data.count;
    if ('setAppBadge' in self.registration) {
      if (count > 0) {
        self.registration.setAppBadge(count);
      } else {
        self.registration.clearAppBadge();
      }
    }
  }
});
