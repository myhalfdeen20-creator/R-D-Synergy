import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  const base = process.env.VITE_BASE_PATH || '/';

  return {
    base,
    plugins: [react(), tailwindcss()],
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
