# Bitácora · Luis

**Rol:** Modelo, integración, tests, diseño visual y UX · **Rama:** `pulido/luis`

Registro de todo lo que Luis agrega o cambia. Cada PR suma **una entrada arriba de todo** (la más reciente primero), con este formato:

```markdown
## AAAA-MM-DD HH:MM · Título corto del cambio
- **Qué:** lo que se agregó o cambió, en 1–3 líneas.
- **Por qué:** qué tarea del README resuelve o qué problema arregla.
- **Archivos:** `ruta/archivo1`, `ruta/archivo2`
- **Cómo probarlo:** pasos o comando para verificarlo.
- **README actualizado:** sección(es) que se modificaron, o «no aplica» y por qué.
- **Pendiente / avisos:** lo que falta o lo que otro rol debe saber (opcional).
- **PR:** link al Pull Request.
```

---

<!-- Nuevas entradas aquí, arriba de las anteriores -->

## 2026-12-07 · Clima real NASA POWER, mapa animado y corrección del presupuesto
- **Qué:**
  - **Clima:** 25 años de datos diarios de NASA POWER (lluvia, temperatura, humedad, viento) ajustan la amenaza según la fecha (×0,6 a ×1,4). Panel con barras de lluvia mensual, selector de fecha y atajos «Peor aguacero», «Peor sequía» y «Más reciente».
  - **Mapa:** fundido antes/después al ejecutar el plan, anillo verde en los críticos que bajan de nivel, tooltip al pasar el mouse, tolerancia de clic, halo en la zona seleccionada, leyenda completa y pantallas de carga, error y sin datos.
  - **Corrección:** el presupuesto saltaba zonas caras y financiaba otras menos prioritarias; subir el presupuesto podía bajar los críticos que bajan de nivel. Ahora se financia en orden estricto de prioridad.
  - **Deploy:** el worker de MapLibre no se copiaba al build de producción (el mapa no habría cargado en Vercel). Ahora se importa como asset.
  - **Proyector:** cabecera y tarjetas compactas en pantallas bajas (1280×720). Foco visible con teclado.
- **Por qué:** pedido del equipo (datos reales de NASA POWER por fecha) y tareas de mapa, tests y UX del README.
- **Archivos:** `scripts/clima_nasa_power.mjs`, `public/data/clima/barranquilla.json`, `src/model/clima.ts`, `src/model/risk.ts`, `src/model/prioritize.ts`, `src/model/model.test.ts`, `src/components/ClimaPanel.tsx`, `src/components/Map.tsx`, `src/components/ZonePanel.tsx`, `src/App.tsx`, `src/styles.css`, `.claude/launch.json`, `.gitignore`
- **Cómo probarlo:** `npm test` (27 tests) → `npm run dev` → clic en «O» (octubre) en el panel de clima: los críticos suben de 49 a 205 → «Ejecutar plan». Build de producción: `npm run build && npx vite preview`.
- **README actualizado:** Resumen (cifras nuevas y clima), sección 02b «Escenario climático», presupuesto en 03, tabla de datos, arquitectura, guion del pitch, próximos pasos y casillas de Luis.
- **Pendiente / avisos:**
  - Las cifras con presupuesto de $20 mil M cambiaron: ahora son 32 de 49 críticos, 7 zonas, $18,1 mil M y −25%. **Steven:** actualizar el pitch.
  - **Ronaldo:** `scripts/clima_nasa_power.mjs` está en `scripts/`. Si lo integras a tu pipeline, avísame.
  - **Maxy:** toqué `App.tsx` solo para conectar el panel de clima y el mapa.

## 2026-12-07 · Resumen del proyecto en el README
- **Qué:** sección «Resumen» al inicio del README: problema, solución, cómo responde las dos preguntas, diferenciales y estado actual.
- **Por qué:** que cualquiera (equipo, jurado, agentes) entienda el proyecto en 2 minutos.
- **Archivos:** `README.md`
- **Cómo probarlo:** leer el README en GitHub.
- **README actualizado:** nueva sección «Resumen».

## 2026-12-07 · Base del proyecto
- **Qué:** app completa de punta a punta: modelo de riesgo explicable, reglas de medidas, priorización con presupuesto, antes/después, mapa MapLibre, panel de zona, tarjetas de las dos preguntas, adapter para cualquier GeoJSON/CSV y datos semilla.
- **Por qué:** punto de partida para que cada rol pula su parte.
- **Archivos:** `src/*`, `scripts/seed.mjs`, `public/data/seed/*`, `README.md`, `AGENTS.md`
- **Cómo probarlo:** `npm install && npm run seed && npm test && npm run dev`
- **README actualizado:** todas las secciones (versión inicial).
