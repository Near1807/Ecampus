# Ecampus : frontend

Application React 19 + Vite + TypeScript + Tailwind CSS 4.

```bash
cp .env.example .env.local   # VITE_USE_MOCK=false : utiliser l'API plutôt que les données de démo
npm install
npm run dev                  # http://localhost:5173, /api/* relayé vers http://localhost:8080
```

| Commande | Rôle |
| -------- | ---- |
| `npm run dev` | Serveur de développement Vite |
| `npm run build` | Vérifie les types TypeScript puis construit `dist/` |
| `npm run lint` | Analyse du code avec Oxlint |
| `npm run preview` | Sert localement le build de `dist/` |

Le reste de la documentation :

- installation complète, Docker, comptes de test : [README principal](../README.md) ;
- pages, cartes, placement sur la grille, mode démo : [docs/ARCHITECTURE-FRONTEND.md](docs/ARCHITECTURE-FRONTEND.md) ;
- déploiement sur Cloudflare Pages : [Docs-Ecampus/Deploiement.md](../Docs-Ecampus/Deploiement.md) et [.env.prod.example](.env.prod.example).
