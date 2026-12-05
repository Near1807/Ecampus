/**
 * Mode démo : actif tant que VITE_USE_MOCK n'est pas défini à 'false'.
 * Pour brancher le backend : VITE_USE_MOCK=false dans .env.local
 * (les appels /api/* sont proxyfiés vers Spring Boot par vite.config.ts et nginx.conf).
 */
export const USE_MOCK = import.meta.env.VITE_USE_MOCK !== "false";
