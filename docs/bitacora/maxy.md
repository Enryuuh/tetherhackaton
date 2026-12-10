# Bitácora - Maxy

**Rol:** Funcionalidad del frontend, diseño visual y UX (salvo el mapa), rendimiento y deploy · **Rama:** `pulido/maxy`

Registro de lo que Maxy agrega o cambia. Cada PR suma una entrada arriba de todo.

---

## 2026-12-09 - Vista pública para ciudadanía
- **Qué:** Creé una página nueva de vista pública (`publico.html`) para consulta ciudadana: búsqueda de barrio, nivel de riesgo, recomendación simple, mapa y reporte ciudadano. Reutiliza el mismo CSS y los datos/modelo existentes, sin controles de planeación (presupuesto/ejecutar plan). Además simplifiqué la vista de planeación: panel "Barrios" superpuesto al mapa (overlay izquierdo) con top 3 y lista seleccionable; se quitaron presupuesto/ajustes avanzados y las tarjetas superiores.
- **Por qué:** La app principal es para planeación de riesgos; se necesitaba una versión más clara para el público.
- **Archivos:** `publico.html`, `src/publico-main.tsx`, `src/PublicoApp.tsx`, `src/App.tsx`, `src/styles.css`, `vite.config.ts`, `vercel.json`, `docs/bitacora/maxy.md`
- **Cómo probarlo:** `npm run dev` y abrir `/publico.html` (o `/publico` en build/Vercel). Desde la vista de planeación hay enlace “Vista pública”.
- **README actualizado:** no (pendiente de mencionar la ruta pública si se aprueba).
- **Pendiente / avisos:** No toca modelo/datos/mapa interno; usa MapView existente. El deploy en Vercel sigue bloqueado por permisos del equipo.
- **PR:** (pendiente de crear por el integrante)

---

## 2026-12-09 - Panel izquierdo desplegable y mapa debajo
- **Qué:** Reorganicé la vista para que el resumen y controles queden en un panel desplegable desde la izquierda (arriba) y el mapa se vea debajo. Las tarjetas "¿Qué zonas atiendo primero...?" y "¿Cuántos inmuebles críticos bajarían de nivel?" ahora son desplegables, y la tabla comparativa antes/después se movió al mismo panel como sección desplegable.
- **Por qué:** Hacer la página más limpia, estilo app de mapas, dejando el mapa como protagonista y evitando acumulación de tarjetas.
- **Archivos:** `src/App.tsx`, `src/components/KeyAnswers.tsx`, `src/styles.css`, `docs/bitacora/maxy.md`
- **Cómo probarlo:** `npm test` y `npx vite build`. Luego `npm run dev`: abrir/cerrar "Panel", desplegar cada tarjeta/tabla y confirmar que el mapa queda debajo y sigue interactivo.
- **README actualizado:** no (cambio visual de distribución, sin cambio de funcionalidad/contrato).
- **Pendiente / avisos:** No se tocó `src/components/Map.tsx` ni estilos propios del mapa (rol de Luis). Vercel sigue bloqueado por permisos del equipo; preview local verificado.
- **PR:** (pendiente de crear por el integrante)

---

## 2026-12-10 - Vista de demostración: solo el mapa
- **Qué:** La página principal (`/`) muestra solo el mapa, sin encabezado, paneles, tarjetas ni pantalla de acceso (`soloMapa = true`). La vista ciudadana de `/consulta` queda igual.
- **Por qué:** Pedido para la demo: dejar el mapa como única pieza visible.
- **Archivos:** `src/App.tsx`, `docs/bitacora/maxy.md`
- **Cómo probarlo:** `npm run dev` → http://localhost:5173/ (solo mapa) y `/consulta` (vista ciudadana). `npm test` y `npm run build`.
- **README actualizado:** no aplica (vista de demostración; el código de la app completa queda intacto y se reactiva cambiando `soloMapa`).
- **Pendiente / avisos:** Es temporal para la demo; no borra los paneles.
- **PR:** (pendiente)

---

## 2026-12-09 - Solo mapa con lista de barrios plegable
- **Qué:** Modo `?solo=mapa` con únicamente el mapa a pantalla completa; lista de barrios plegable (inicia cerrada) centrada a la izquierda y más pequeña (260 px), con buscador y filtro por localidad. En este modo se oculta la leyenda «Situación actual» y se eliminó la tabla comparativa antes/después que estaba debajo del mapa.
- **Por qué:** Pedido de Maxy para mostrar solo el mapa en la demo local, conservando la selección de barrio.
- **Archivos:** `src/App.tsx`, `src/styles.css`, `docs/bitacora/maxy.md`
- **Cómo probarlo:** `npm test` (77/77) y `npm run build`; `npm run dev` → http://localhost:5173/?solo=mapa (botón «Barrios ▸» despliega la lista; clic en un barrio lo selecciona).
- **README actualizado:** no aplica (vista temporal por parámetro, sin cambio en la demo principal).
- **Pendiente / avisos:** Sin PR todavía; la vista normal conserva leyenda y paneles.
- **PR:** pendiente

---

---

## 2026-12-09 - Distribución: tarjetas a la izquierda y mapa a la derecha
- **Qué:** Reorganicé el layout para que el panel de respuestas/controles quede en la columna izquierda y el mapa en la derecha (columna principal), con tarjetas más livianas.
- **Por qué:** Mejorar lectura y distribución visual sin que se vea pesado.
- **Archivos:** `src/App.tsx`, `src/styles.css`
- **Cómo probarlo:** `npm run dev` y verificar en desktop (izquierda controles/tarjetas, derecha mapa) y en móvil (mapa primero).
- **README actualizado:** no aplica (cambio de distribución visual, sin cambio funcional documentado en README).
- **Pendiente / avisos:** Ajuste visual fuera del mapa; coordinar con Luis si quiere afinar detalles.
- **PR:** (pendiente de crear por el integrante)

---

## 2026-12-08 - Funcionalidad frontend: PDF, carga, rendimiento, bundle y URL
- **Qué:** Exportación del plan a PDF (ventana de impresión con resumen y tabla de zonas). Carga de archivos con validación de formato y mensaje claro de filas leídas/descartadas o error. Rendimiento: debounce (180 ms) en sliders de presupuesto/peso para evitar recálculos por pixel; evaluación memoizada. Bundle separado: MapLibre se carga con `lazy()`/chunk propio y `manualChunks` en Vite (el mapa ya no entra en el bundle inicial). Estado compartido por URL (`p`, `f`, `z`) para presupuesto, peso físico y zona seleccionada. Se agregó `vercel.json` (SPA rewrite) para deploy estático en Vercel.
- **Por qué:** Resuelve tareas de Maxy en README (PDF, carga de archivos, rendimiento, separar bundle, URL compartible, base de deploy Vercel).
- **Archivos:** `src/App.tsx`, `src/components/format.ts`, `vite.config.ts`, `vercel.json`, `README.md`, `docs/bitacora/maxy.md`
- **Cómo probarlo:** `npm test` y `npm run build`. Luego `npm run dev`: mover sliders (respuesta fluida), cargar un `.csv/.geojson` inválido (muestra error) y uno válido (muestra filas leídas/descartadas), pulsar "Exportar plan (PDF)", copiar la URL y abrirla en otra pestaña (restaura presupuesto/peso/zona). En build, verificar chunks separados (`maplibre-*.js` aparte).
- **README actualizado:** sección 4 (exporta CSV y PDF) y casillas de Maxy en sección 5.
- **Pendiente / avisos:** Conectar el repo en Vercel (dashboard) apuntando a `main` y probar el link público; queda pendiente la casilla de deploy. `App.tsx` se tocó solo en lógica/estado (sin cambios de layout/colores); coordinar con Luis antes de mezclar cambios visuales.
- **PR:** (pendiente de crear por el integrante)
