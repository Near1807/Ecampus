import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // En développement, les appels /api sont redirigés vers le backend Spring Boot
    // (même comportement que le proxy Nginx en Docker).
    proxy: {
      // En local : localhost:8080. Dans Docker : http://backend:8080 (nom du service)
      '/api': process.env.API_PROXY_TARGET ?? 'http://localhost:8080',
    },
  },
})
