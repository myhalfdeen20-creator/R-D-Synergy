import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

export default defineConfig(() => {
  const base = process.env.VITE_BASE_PATH || '/';

  return {
    base,
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['favicon.ico', 'favicon.png', 'apple-touch-icon.png'],
        manifest: {
          id: '/',
          name: 'R&D Synergy 2.0',
          short_name: 'R&D Synergy',
          description:
            'Professional Project Manager & Performance Tracker Software for R&D Department.',
          theme_color: '#D9232E',
          background_color: '#F7F8FA',
          display: 'standalone',
          start_url: '/',
          scope: '/',
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          cleanupOutdatedCaches: true,
          globPatterns: ['**/*.{js,css,html,ico,png,svg,webp,woff,woff2}'],
          globIgnores: [
            '**/vendor-excel-*.js',
            '**/vendor-pdf-*.js',
            '**/vendor-pptx-*.js',
            '**/exportPdf-*.js',
            '**/exportUtils-*.js',
            '**/ipp*Export-*.js',
            '**/dashboardPpt*-*.js',
            '**/pptExport-*.js',
          ],
          navigateFallbackDenylist: [/^\/api\//],
          maximumFileSizeToCacheInBytes: 2 * 1024 * 1024,
          runtimeCaching: [
            {
              urlPattern: /\/assets\/(vendor-excel|vendor-pdf|vendor-pptx|exportPdf|exportUtils|ipp.*Export|dashboardPpt.*|pptExport)-[^/]+\.js$/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'ondemand-export-chunks',
                expiration: {
                  maxEntries: 20,
                  maxAgeSeconds: 60 * 60 * 24 * 30,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: false,
          type: 'module',
        },
      }),
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    build: {
      chunkSizeWarningLimit: 1000,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (!id.includes('node_modules')) return;
            if (/\/node_modules\/(react|react-dom|scheduler)\//.test(id)) {
              return 'vendor-react';
            }
            if (/\/node_modules\/(recharts|d3-[^/]+|victory-vendor|decimal\.js-light|internmap|robust-predicates)\//.test(id)) {
              return 'vendor-recharts';
            }
            if (/\/node_modules\/lucide-react\//.test(id)) {
              return 'vendor-icons';
            }
            if (/\/node_modules\/(exceljs|jszip|fast-csv|saxes|tmp|archiver)\//.test(id)) {
              return 'vendor-excel';
            }
            if (/\/node_modules\/(jspdf|jspdf-autotable|fflate|html2canvas|canvg)\//.test(id)) {
              return 'vendor-pdf';
            }
            if (/\/node_modules\/pptxgenjs\//.test(id)) {
              return 'vendor-pptx';
            }
          },
        },
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modifyâfile watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
