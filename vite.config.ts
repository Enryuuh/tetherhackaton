import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  // maplibre-gl 6 carga su worker con una URL relativa al módulo; el pre-bundle de Vite la rompe.
  optimizeDeps: { exclude: ['maplibre-gl'] },
  // IA local: el servidor QVAC (npm run ia) se llama por el mismo origen. QVAC no manda CORS en las
  // respuestas en streaming, así que el navegador solo puede leerlas a través de este proxy local.
  server: { proxy: { '/qvac': { target: 'http://127.0.0.1:11435', rewrite: (p) => p.replace(/^\/qvac/, '') } } },
  build: {
    // MapLibre (~1,1 MB) ya va en su propio chunk y se carga en diferido con el mapa: el aviso de 500 kB no aplica.
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/maplibre-gl')) return 'maplibre'
          if (id.includes('node_modules/react-dom') || id.includes('node_modules/react/')) return 'react'
        },
      },
    },
  },
})
