# Bitácora · Ronaldo

**Rol:** Datos reales · **Rama:** `pulido/ronaldo`

Registro de todo lo que Ronaldo agrega o cambia. Cada PR suma **una entrada arriba de todo** (la más reciente primero), con este formato:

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

## 2026-12-10 09:58 · «Escuchar todo» y guía del cursor, solo en la consulta ciudadana
- **Qué:** se quita el botón flotante de la herramienta de funcionarios (`App.tsx`, rama principal). «🔊 Escuchar todo», «🧭 Guía del cursor» y los botones «Escuchar …» por barrio quedan únicamente en la consulta ciudadana (`/consulta`, rama `SOLO_CONSULTA` y `VistaPublica`). En Planeación y Campo ya no aparece ningún control de voz.
- **Por qué:** pedido expreso: la ayuda de voz es para la ciudadanía, no para el funcionario.
- **Archivos:** `src/App.tsx`, `src/components/LecturaVoz.tsx`
- **Cómo probarlo:** `npm test` (154/154) y `npm run build`; `npm run dev` → `/consulta` muestra los botones flotantes y `/` (funcionario) ya no.
- **PR:** https://github.com/Enryuuh/tetherhackaton/pull/6

## 2026-12-10 09:08 · Prosodia por estructura (títulos/párrafos/listas) y acentuación en titulares
- **Qué:** la voz respeta la estructura tipo Markdown del contenido, según el tono del proyecto (`AGENTS.md`: español, lenguaje claro, términos fijos; `docs/qvac.md`: tono cotidiano colombiano y cercano). «Escuchar todo» extrae segmentos (`extraerSegmentosVisible`): h1/h2 → título, h3-h6/summary → subtítulo, p → párrafo, li de lista ordenada → ítem numerado («Primero, … Segundo, …»), celdas → nota. Cada tipo tiene su prosodia (`SpeechSynthesisUtterance`): título grave y más lento con pausa, subtítulo intermedio, párrafo normal, ítem pausado, nota ligeramente más rápida/aguda; las frases que terminan en «?» suben el tono al final. La ficha ciudadana se arma por segmentos equivalentes (antes era un solo párrafo corrido). Acentuación: los titulares en MAYÚSCULAS por diseño se locutan en caso normal conservando las tildes («ESTÁ» → «está», también «ÁRBOLES») porque las voces tienden a deletrear las mayúsculas; se conservan siglas (DANE, POT, NASA, QVAC, FIRMS, IDEAM, GPS) y los signos «¿?» y «¡!» para la entonación.
- **Por qué:** pedido expreso de tener en cuenta el `.md` / la estructura de títulos y párrafos y sus tonos y acentuaciones al dictar.
- **Archivos:** `src/accesibilidad/voz.ts`, `src/accesibilidad/voz.test.ts`, `src/components/LecturaVoz.tsx`, `src/components/VistaPublica.tsx`
- **Cómo probarlo:** `npm test` (154/154, 5 tests nuevos de titulares/acentos/segmentos) y `npm run build`; en `npm run dev` → `/consulta` → elegir barrio → «Escuchar todo sobre…» (título grave, recomendaciones «primero, segundo…») y «Escuchar todo» en cualquier pantalla.
- **README actualizado:** fila «Bonus» y conteo de tests (149 → 154).
- **PR:** https://github.com/Enryuuh/tetherhackaton/pull/6

## 2026-12-10 09:00 · Locutor humano y guía del cursor por voz
- **Qué:** la lectura ya no lee la pantalla tal cual. `humanizarParaLocutor` quita barras, rutas, símbolos y emojis, explica abreviaturas («Ej.», «km», «mm») y dice cada número en palabras (123 → «ciento veintitrés», 60,3 → «sesenta coma tres», 50% → «cincuenta por ciento»). «Escuchar todo» abre con una presentación hablada según la pantalla (consulta ciudadana / campo / planeación). Nuevo modo **🧭 Guía del cursor** (persistente): al posar el cursor ~650 ms sobre un botón, enlace, caja, lista o tarjeta —o al llegar con Tab— dice una explicación breve y humana («Botón. Ejecutar plan. Si lo pulsas, la app aplica el plan…»), con textos curados `data-guia` en barrios, mapa y controles clave. La guía no interrumpe una lectura en curso.
- **Por qué:** la voz anterior leía «/» y símbolos de la interfaz, ininteligible; se pidió un guía-ayuda de voz con tono humano tipo locutor.
- **Archivos:** `src/accesibilidad/voz.ts`, `src/accesibilidad/voz.test.ts`, `src/components/LecturaVoz.tsx`, `src/components/VistaPublica.tsx`, `src/App.tsx`
- **Cómo probarlo:** `npm test` (149/149, 8 tests nuevos de números/humanización/guía) y `npm run build`; en `npm run dev` → `/consulta` → «Escuchar todo» (presentación + lectura limpia) y «🧭 Guía del cursor» pasando el cursor sobre un barrio o botón.
- **README actualizado:** fila «Bonus» y conteo de tests (141 → 149).
- **PR:** https://github.com/Enryuuh/tetherhackaton/pull/6

## 2026-12-10 08:44 · Lectura por voz y dictado para personas con discapacidad
- **Qué:** opción de audio en toda la app. Botón flotante «🔊 Escuchar todo» (lee el texto visible de la página) en la consulta ciudadana y en Planeación; botón «🔊 Escuchar todo sobre {barrio}» en la ficha ciudadana, que lee en lenguaje claro nivel de riesgo, temporada, qué hacer antes/durante/después y qué hará la Alcaldía; controles de pausa/seguir, detener y velocidad (lenta/normal/rápida); dictado por voz 🎙 en el buscador de barrio. Voz en español (es-CO → es-419 → es-ES) del navegador con Web Speech API, sin dependencias ni servidor nuevos.
- **Por qué:** accesibilidad para personas con discapacidad visual o baja lectura, pedida para el proyecto por Ronaldo. Los modelos de voz locales de QVAC (Parakeet/Supertonic en `.qvac/models`) son del runtime de escritorio y no pueden cargarse desde el navegador; en la web se usa `speechSynthesis`.
- **Archivos:** `src/accesibilidad/voz.ts`, `src/accesibilidad/voz.test.ts`, `src/components/LecturaVoz.tsx`, `src/components/VistaPublica.tsx`, `src/App.tsx`, `src/styles.css`
- **Cómo probarlo:** `npm test` (141/141, incluye 8 tests nuevos de voz/troceo) y `npm run build`; `npm run dev` → `/consulta` → elegir barrio → «🔊 Escuchar todo sobre…»; botón flotante «Escuchar todo» en `/` y `/consulta`.
- **README actualizado:** fila «Bonus», árbol de arquitectura (sección 4) y conteo de tests (133 → 141).
- **Pendiente / avisos:** toca `src/` (rol Maxy) y `App.tsx` por petición expresa de Ronaldo el 10 dic.; queda en `main` local sin commit, para revisión de Luis/Maxy antes del PR. La voz sintética depende del navegador (Chrome/Edge recomendado); sin `speechSynthesis` el botón queda deshabilitado con explicación.
- **PR:** https://github.com/Enryuuh/tetherhackaton/pull/6

## 2026-12-08 15:00 · Amenazas oficiales del POT (U-10/U-11), barrios U-17 y semilla con coords reales
- **Qué:**
  - `scripts/build_data.py` usa las **amenazas oficiales del Distrito** (inundación U-11 y remoción en masa U-10, servicio `miciudad`, Decreto 0893/2024) como autoridad sobre el proxy raster: manzana fuera de zona oficial = amenaza 0 (sin relleno).
  - `barrio` desde el POT (capa 91, U-17); `localidad` desde el DANE (`NMB_LC_CM`). Respaldo: OSM.
  - Incendio atenuado (solo cuenta con señal ≥ 0,25). PISO de amenaza dominante a 0,15.
  - `scripts/seed.mjs` usa coordenadas reales (centroide POT) de 25 de 30 barrios.
  - Regenera `inmuebles.geojson` (7.812 manzanas, 5,7 MB) y `barrios.geojson` (179 barrios).
- **Por qué:** completar las tareas de datos reales del README: reemplazar proxies por amenazas oficiales, barrios oficiales y revisar la calidad.
- **Archivos:** `scripts/build_data.py`, `scripts/seed.mjs`, `public/data/real/inmuebles.geojson`, `public/data/real/barrios.geojson`, `public/data/real/FUENTES.md`, `public/data/seed/inmuebles.geojson`
- **Cómo probarlo:** `python scripts/build_data.py --validate` (OK: 7.812 inmuebles, 1.114.754 personas, 5,7 MB, 179 barrios); `node scripts/seed.mjs`; `npm test` y `npm run build`.
- **README actualizado:** sección 3 (tabla de Datos y «Estado de los datos reales») y tareas de la sección 5.
- **Pendiente / avisos:** la microzonificación sísmica de Barranquilla y el estudio geotécnico por lote **no** son datos abiertos (documentado en `FUENTES.md`). Riesgo/edificabilidad del POT (U-12/U-16) requieren cambios de esquema/UI de Luis.
- **PR:** rama subida a `origin/pulido/ronaldo` (commit `efe4897`). Abrir PR: https://github.com/Enryuuh/tetherhackaton/pull/new/pulido/ronaldo

## 2026-12-07 · Pipeline completo: manzanas DANE y barrios OSM (subido por Luis, por revisar)
- **Qué:**
  - `scripts/build_data.py` corre de punta a punta y valida el esquema al final.
  - Genera `public/data/real/inmuebles.geojson`: 7.812 manzanas censales con hogares, personas, estrato, IPM, pisos y amenaza; pesa 5,7 MB.
  - Genera `public/data/real/barrios.geojson`: 212 barrios OSM con totales del censo.
  - Actualiza `FUENTES.md` con cada fuente, licencia y fórmula.
  - La unidad es la **manzana**, no el predio: el censo solo publica hogares por manzana, y 237.000 huellas pasarían de 15 MB.
- **Por qué:** reemplazar la semilla sintética por datos abiertos reales (tareas de Ronaldo en el README).
- **Archivos:** `scripts/build_data.py`, `public/data/real/inmuebles.geojson`, `public/data/real/barrios.geojson`, `public/data/real/FUENTES.md`
- **Cómo probarlo:**
  1. `pip install -r scripts/requirements.txt && python scripts/build_data.py`.
  2. `npm run dev`: el encabezado debe decir «Datos reales · 7.812 manzanas».
- **README actualizado:** sección 3 (Datos), con el estado de cada capa, y sección 4 (Arquitectura).
- **Pendiente / avisos:**
  - Lo generó un agente y Luis lo subió a esta rama para revisión. **Ronaldo:** revisa la calidad antes del PR:
    - barrios bien asignados;
    - amenazas en el sur, la ladera y la ribera;
    - valores raros.
  - Las amenazas son **indicativas**: la de inundación subestima los arroyos urbanos que no están mapeados en OSM, y la de deslizamiento usa solo la pendiente.

## 2026-12-07 · Arranque del pipeline de datos reales
- **Qué:** primera versión de `scripts/build_data.py` (DANE CNPV 2018 por manzana, OSM, DEM, FIRMS, WorldCover) y `FUENTES.md`. Hecha con IA; aún no genera `inmuebles.geojson` completo.
- **Por qué:** reemplazar los datos semilla por datos abiertos reales.
- **Archivos:** `scripts/build_data.py`, `scripts/requirements.txt`, `public/data/real/FUENTES.md`
- **Cómo probarlo:** `pip install -r scripts/requirements.txt && python scripts/build_data.py`
- **README actualizado:** sección 3 (Datos), estado «en curso».
- **Pendiente / avisos:** revisar, correr y terminar (tareas de Ronaldo en el README).
