# Bitácora — Maxy

**Rol:** Funcionalidad del frontend, rendimiento y deploy · **Rama:** `pulido/maxy`

Registro de todo lo que Maxy agrega o cambia. Cada PR suma **una entrada arriba de todo** (la más reciente primero).

---

## 2026-12-08 - Funcionalidad frontend: PDF, carga, rendimiento, bundle y URL
- **Qué:** Exportación del plan a PDF (ventana de impresión con resumen y tabla de zonas). Carga de archivos con validación de formato y mensaje claro de filas leídas/descartadas o error. Rendimiento: debounce (180 ms) en sliders de presupuesto/peso para evitar recálculos por pixel; evaluación memoizada. Bundle separado: MapLibre se carga con `lazy()`/chunk propio y `manualChunks` en Vite (el mapa ya no entra en el bundle inicial). Estado compartido por URL (`p`, `f`, `z`) para presupuesto, peso físico y zona seleccionada. Se agregó `vercel.json` (SPA rewrite) para deploy estático en Vercel.
- **Por qué:** Resuelve tareas de Maxy en README (PDF, carga de archivos, rendimiento, separar bundle, URL compartible, base de deploy Vercel).
- **Archivos:** `src/App.tsx`, `src/components/format.ts`, `vite.config.ts`, `vercel.json`, `README.md`, `docs/bitacora/maxy.md`
- **Cómo probarlo:** `npm test` y `npm run build`. Luego `npm run dev`: mover sliders (respuesta fluida), cargar un `.csv/.geojson` inválido (muestra error) y uno válido (muestra filas leídas/descartadas), pulsar "Exportar plan (PDF)", copiar la URL y abrirla en otra pestaña (restaura presupuesto/peso/zona). En build, verificar chunks separados (`maplibre-*.js` aparte).
- **README actualizado:** sección 4 (exporta CSV y PDF) y casillas de Maxy en sección 5.
- **Pendiente / avisos:** Conectar el repo en Vercel (dashboard) apuntando a `main` y probar el link público; queda pendiente la casilla de deploy. `App.tsx` se tocó solo en lógica/estado (sin cambios de layout/colores); coordinar con Luis antes de mezclar cambios visuales.
- **PR:** (pendiente de crear por el integrante)
