/**
 * Relais /api/* de Cloudflare Pages vers le backend Spring Boot hébergé chez Render.
 *
 * Joue en production le rôle que tient Nginx en Docker (nginx.conf) et Vite en développement
 * (vite.config.ts) : le front appelle toujours des URL relatives (/api/...), sans CORS.
 *
 * - Ce fichier est une « Pages Function » : Cloudflare l'exécute pour toute requête dont le
 *   chemin commence par /api ([[path]] capte tous les segments qui suivent).
 * - Il est déployé avec le site par `wrangler pages deploy dist`, lancé depuis Ecampus-Frontend
 *   (voir .github/workflows/cd.yml). Il n'est pas inclus dans le build Vite.
 * - BACKEND_URL (ex. https://ecampus-backend.onrender.com) se règle dans Cloudflare :
 *   projet Pages → Settings → Variables and Secrets.
 * - Si Render ne répond pas, la réponse est un 502 en texte brut : le front reconnaît ce cas
 *   et affiche « Le serveur se réveille… » (voir src/api/serverStatus.ts).
 */

interface Env {
  BACKEND_URL?: string;
}

interface PagesContext {
  request: Request;
  env: Env;
}

export async function onRequest({ request, env }: PagesContext): Promise<Response> {
  if (!env.BACKEND_URL) {
    return new Response("BACKEND_URL n'est pas configurée dans Cloudflare Pages.", { status: 500 });
  }

  const incoming = new URL(request.url);
  const target = new URL(incoming.pathname + incoming.search, env.BACKEND_URL);

  const headers = new Headers(request.headers);
  // Render choisit le service d'après l'en-tête Host : il doit être celui de BACKEND_URL.
  headers.delete("Host");
  headers.set("X-Forwarded-Host", incoming.host);
  headers.set("X-Forwarded-Proto", incoming.protocol.replace(":", ""));

  const init: RequestInit = { method: request.method, headers, redirect: "manual" };
  if (request.method !== "GET" && request.method !== "HEAD") {
    // Corps lu en entier (15 Mo max côté Spring) : plus simple et plus fiable qu'un flux.
    init.body = await request.arrayBuffer();
  }

  try {
    return await fetch(target, init);
  } catch {
    return new Response("Le serveur ne répond pas encore.", {
      status: 502,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }
}
