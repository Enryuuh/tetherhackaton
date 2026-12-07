import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  // maplibre-gl 6 carga su worker con una URL relativa al módulo; el pre-bundle de Vite la rompe.
  optimizeDeps: { exclude: ['maplibre-gl'] },
})
