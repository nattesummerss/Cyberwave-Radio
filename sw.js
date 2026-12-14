/* Cyberwave Radio — app instalável (v48) e downloads para ouvir sem internet (v49).
 * Casca do site: guarda a página, a ANDRA-18 e os ícones para o app abrir mesmo com a internet ruim. Sempre tenta a internet
 * primeiro: uma versão nova publicada no GitHub aparece na hora. Não mexe no áudio das rádios nem nos arquivos .json.
 * v49:
 *  - ./offline/<id>: downloads de servidores que não deixam o site ler o arquivo ficam no cache "cyberwave-offline" e tocam daqui,
 *    mesmo sem internet (o resto dos downloads fica na biblioteca do aparelho, IndexedDB).
 *  - "Compartilhar → Cyberwave" (Android com o app instalado): recebe arquivos de áudio (e links) de outros apps, guarda numa área
 *    temporária e abre a seção Músicas, que guarda os arquivos para ouvir offline. */
const CACHE = "cyberwave-casca-v49";
const OFFLINE_CACHE = "cyberwave-offline";
const SHARED_CACHE = "cyberwave-compartilhados";
const SHELL = ["./", "./index.html", "./host.css", "./host.js", "./host-rig.js", "./manifest.webmanifest",
  "./assets/host.png", "./assets/host_closed.png", "./icons/icon-192.png", "./icons/icon-512.png", "./privacidade.html"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => Promise.all(SHELL.map((u) => c.add(u).catch(() => undefined)))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith("cyberwave-casca-") && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

const OFFLINE_PAGE = `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Cyberwave Radio</title><body style="background:#050505;color:#ececec;font-family:ui-monospace,monospace;text-align:center;padding:20vh 1rem">
<p style="color:#fcee0a">CYBERWAVE RADIO</p><p>Sem internet agora. As rádios precisam de conexão.</p>
<p><button onclick="location.reload()" style="background:#fcee0a;border:0;padding:.6rem 1rem;font:inherit">Tentar de novo</button></p></body></html>`;

const scopeUrl = () => new URL(self.registration.scope);
/** Caminho relativo ao app ("offline/abc", "index.html"); null fora do app. */
function rel(url) {
  const scope = scopeUrl();
  if (url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return null;
  return url.pathname.slice(scope.pathname.length);
}
const isShell = (url) => {
  const r = rel(url);
  return r !== null && SHELL.includes("./" + r);
};

/** "Compartilhar → Cyberwave": guarda os arquivos de áudio e manda para a seção Músicas. */
async function receiveShare(req) {
  const dest = new URL("./", scopeUrl());
  dest.hash = "musicas";
  try {
    const form = await req.formData();
    const files = form.getAll("arquivos").filter((f) => f && typeof f === "object" && f.size > 0).slice(0, 50);
    const c = await caches.open(SHARED_CACHE);
    let i = 0;
    for (const f of files) {
      const key = new URL(`compartilhado/${Date.now()}-${i++}?nome=${encodeURIComponent(f.name || "audio")}`, scopeUrl()).href;
      await c.put(key, new Response(f, { headers: { "content-type": f.type || "application/octet-stream" } }));
    }
    const text = `${form.get("url") || ""} ${form.get("text") || ""}`;
    const link = (text.match(/https?:\/\/[^\s"'<>]+/) || [""])[0];
    dest.searchParams.set("compartilhado", String(files.length));
    if (link) dest.searchParams.set("link", link.slice(0, 2000));
  } catch {
    dest.searchParams.set("compartilhado", "0");
  }
  return Response.redirect(dest.href, 303);
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  const url = new URL(req.url);
  const r = rel(url);
  // v49: compartilhamento recebido do Android (POST para ./?compartilhar=1)
  if (req.method === "POST" && r !== null && url.searchParams.has("compartilhar")) {
    e.respondWith(receiveShare(req));
    return;
  }
  // v49: download guardado no cache do app (toca mesmo sem internet)
  if (req.method === "GET" && r !== null && r.startsWith("offline/")) {
    e.respondWith(
      caches
        .open(OFFLINE_CACHE)
        .then((c) => c.match(url.href))
        .then((hit) => hit || new Response("Este download não está mais guardado neste aparelho.", { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } })),
    );
    return;
  }
  if (req.method !== "GET" || req.headers.has("range")) return;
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
        if (nav) return new Response(OFFLINE_PAGE, { headers: { "content-type": "text/html; charset=utf-8" } });
        return Response.error();
      }),
  );
});
