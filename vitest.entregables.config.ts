import { defineConfig } from 'vitest/config'

// Genera los archivos de entrega (docs/entregables/) con el mismo código de la app: npm run entregables
export default defineConfig({ test: { include: ['scripts/supabase_datos.ts', 'scripts/entregables.ts'] } })
