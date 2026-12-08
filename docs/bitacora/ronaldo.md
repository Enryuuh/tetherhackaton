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
