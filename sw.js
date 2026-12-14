/* Cyberwave Radio — app instalável (v48).
 * Só guarda a "casca" do site (página, ANDRA-18 e ícones) para o app abrir mesmo com a internet ruim.
 * Sempre tenta a internet primeiro: uma versão nova publicada no GitHub aparece na hora.
 * Não mexe no áudio das rádios, nos podcasts nem nos arquivos .json (notícias, rádios, podcasts). */
const CACHE = "cyberwave-casca-v48";
const SHELL = ["./", "./index.html", "./host.css", "./host.js", "./host-rig.js", "./manifest.webmanifest",
  "./assets/host.png", "./assets/host_closed.png", "./icons/icon-192.png", "./icons/icon-512.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => Promise.all(SHELL.map((u) => c.add(u).catch(() => undefined)))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith("cyberwave-casca-") && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

const OFFLINE = `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Cyberwave Radio</title><body style="background:#050505;color:#ececec;font-family:ui-monospace,monospace;text-align:center;padding:20vh 1rem">
<p style="color:#fcee0a">CYBERWAVE RADIO</p><p>Sem internet agora. As rádios precisam de conexão.</p>
<p><button onclick="location.reload()" style="background:#fcee0a;border:0;padding:.6rem 1rem;font:inherit">Tentar de novo</button></p></body></html>`;

function isShell(url) {
  const scope = new URL(self.registration.scope);
  if (url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return false;
  const rel = "./" + url.pathname.slice(scope.pathname.length);
  return SHELL.includes(rel);
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET" || req.headers.has("range")) return;
  const url = new URL(req.url);
  const nav = req.mode === "navigate";
  if (!nav && !isShell(url)) return; // tudo o mais vai direto para a internet, sem passar por aqui
  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok && res.type === "basic") {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(nav ? "./index.html" : req, copy)).catch(() => undefined);
        }
        return res;
      })
      .catch(async () => {
        const hit = await caches.match(nav ? "./index.html" : req, { ignoreSearch: true });
        if (hit) return hit;
        if (nav) return new Response(OFFLINE, { headers: { "content-type": "text/html; charset=utf-8" } });
        return Response.error();
      }),
  );
});
