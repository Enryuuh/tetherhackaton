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
