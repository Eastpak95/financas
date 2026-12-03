// Service worker: guarda o "esqueleto" da aplicação para abrir depressa e
// funcionar como app instalada. Os dados vêm sempre do Supabase (rede).
// Ao alterar ficheiros da app, sobe a versão abaixo para forçar a atualização.
const VERSION = 'financas-v9-1';
const SHELL = ['./', './index.html', './styles.css', './app.js', './bancos.js', './config.js', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// Rede primeiro (para receberes sempre a versão mais recente); se não houver rede, usa a cópia guardada.
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(
    // cache:'no-cache' obriga o browser a confirmar com o servidor, para as atualizações chegarem logo
    fetch(e.request.url, {cache: 'no-cache', credentials: 'same-origin'}).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(e.request, copy)); }
      return res;
    }).catch(() => caches.match(e.request, {ignoreSearch: true}).then(r => r || caches.match('./index.html')))
  );
});
