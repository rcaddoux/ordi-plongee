import react from '@vitejs/plugin-react'
import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string }

// https://vite.dev/config/
export default defineConfig({
  base: './',
  // Version affichée sur l'écran de l'ordinateur (celle de package.json)
  define: { __APP_VERSION__: JSON.stringify(version) },
  plugins: [
    react(),
    // Application installable (PWA) et utilisable hors ligne : tous les fichiers du build sont mis en cache.
    // Une nouvelle version publiée est téléchargée en arrière-plan et utilisée au chargement suivant.
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'auto',
      manifest: {
        name: 'Déco·Sim – simulateur d’ordinateur de plongée',
        short_name: 'Déco·Sim',
        description:
          'Simulateur pédagogique d’ordinateur de plongée (Bühlmann ZH-L16C + facteurs de gradient) : profil, paliers, compartiments et désaturation.',
        lang: 'fr',
        start_url: './',
        scope: './',
        display: 'standalone',
        background_color: '#0e1114',
        theme_color: '#0e1114',
        icons: [
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'pwa-maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          { src: 'icon.svg', sizes: 'any', type: 'image/svg+xml' },
        ],
      },
      workbox: {
        // Le comparatif PDF (mode d'emploi) est aussi disponible hors ligne
        globPatterns: ['**/*.{js,css,html,svg,png,woff,woff2,pdf}'],
        cleanupOutdatedCaches: true,
      },
    }),
  ],
})
