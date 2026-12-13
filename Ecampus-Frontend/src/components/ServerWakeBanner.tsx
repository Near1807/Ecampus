import { useSyncExternalStore } from "react";
import { isServerWaking, subscribeServerStatus } from "../api/serverStatus";

const CLASSES =
  "rounded-sm bg-mustard-light px-4 py-2.5 font-mono text-[12px] font-medium text-mustard-ink shadow-lg";

/**
 * Message affiché en haut de l'écran pendant que le backend se réveille
 * (offre gratuite de Render, voir api/serverStatus.ts). Rien n'est affiché le reste du temps.
 * Rôle "status" : les lecteurs d'écran l'annoncent sans interrompre l'utilisateur.
 *
 * @returns Le message, ou null si le serveur répond normalement.
 */
export function ServerWakeBanner() {
  const waking = useSyncExternalStore(subscribeServerStatus, isServerWaking);
  if (!waking) return null;

  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-50 flex justify-center p-3">
      <div role="status" className={CLASSES}>
        Le serveur se réveille, cela peut prendre jusqu'à deux minutes…
      </div>
    </div>
  );
}
