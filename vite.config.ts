import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { resolve } from 'node:path'

export default defineConfig({
  plugins: [react()],
  // maplibre-gl 6 carga su worker con una URL relativa al módulo; el pre-bundle de Vite la rompe.
  optimizeDeps: { exclude: ['maplibre-gl'] },
  // IA local: el servidor QVAC (npm run ia) se llama por el mismo origen. QVAC no manda CORS en las
  // respuestas en streaming, así que el navegador solo puede leerlas a través de este proxy local.
  server: { proxy: { '/qvac': { target: 'http://127.0.0.1:11435', rewrite: (p) => p.replace(/^\/qvac/, '') } } },
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        publico: resolve(__dirname, 'publico.html'),
      },
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/maplibre-gl')) return 'maplibre'
          if (id.includes('node_modules/react-dom') || id.includes('node_modules/react/')) return 'react'
        },
      },
    },
  },
})
