/**
 * Détecte quand le backend « dort », pour afficher un message d'attente (ServerWakeBanner).
 *
 * En production, le backend tourne sur l'offre gratuite de Render : il s'endort après 15 min
 * sans requête et met environ deux minutes à redémarrer (Spring Boot sur 0,1 CPU). Le serveur est considéré comme
 * « en train de se réveiller » quand :
 * - une requête met plus de SLOW_MS à répondre (Render la garde en attente pendant le réveil) ;
 * - ou la réponse est un 502/503/504 qui ne vient pas de notre API, c'est-à-dire pas en JSON :
 *   page d'erreur de Render, ou du relais Cloudflare (functions/api/[[path]].ts).
 *   Les erreurs de notre API (JSON), comme un 503 « impossible d'envoyer le code », ne comptent pas.
 *
 * Après une telle erreur, /api/health est interrogé toutes les POLL_MS jusqu'à ce que le serveur
 * réponde : le message disparaît alors tout seul.
 */

const SLOW_MS = 5_000;
const POLL_MS = 5_000;

type Listener = () => void;

let waking = false;
let pollTimer: ReturnType<typeof setInterval> | undefined;
const listeners = new Set<Listener>();

function setWaking(value: boolean): void {
  if (waking === value) return;
  waking = value;
  if (!value) stopPolling();
  listeners.forEach((listener) => listener());
}

/** Pour useSyncExternalStore : s'abonner aux changements. */
export function subscribeServerStatus(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Pour useSyncExternalStore : le serveur est-il en train de se réveiller ? */
export function isServerWaking(): boolean {
  return waking;
}

/** Erreur de passerelle sans JSON : le backend n'a pas encore répondu lui-même. */
function isWakeUpResponse(res: Response): boolean {
  if (res.status !== 502 && res.status !== 503 && res.status !== 504) return false;
  return !(res.headers.get("Content-Type") ?? "").includes("json");
}

function startPolling(): void {
  if (pollTimer !== undefined) return;
  pollTimer = setInterval(() => {
    fetch("/api/health")
      .then((res) => {
        if (res.ok) setWaking(false);
      })
      .catch(() => {
        // Toujours en train de démarrer : on réessaie au prochain tour.
      });
  }, POLL_MS);
}

function stopPolling(): void {
  if (pollTimer === undefined) return;
  clearInterval(pollTimer);
  pollTimer = undefined;
}

/** Comme fetch, mais signale un serveur lent ou en train de redémarrer. */
export async function trackedFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const slowTimer = setTimeout(() => setWaking(true), SLOW_MS);
  try {
    const res = await fetch(input, init);
    if (isWakeUpResponse(res)) {
      setWaking(true);
      startPolling();
    } else {
      setWaking(false);
    }
    return res;
  } finally {
    clearTimeout(slowTimer);
  }
}
