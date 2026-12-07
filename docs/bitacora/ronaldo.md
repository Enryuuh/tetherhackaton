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

## 2026-12-07 · Arranque del pipeline de datos reales
- **Qué:** primera versión de `scripts/build_data.py` (DANE CNPV 2018 por manzana, OSM, DEM, FIRMS, WorldCover) y `FUENTES.md`. Hecha con IA; aún no genera `inmuebles.geojson` completo.
- **Por qué:** reemplazar los datos semilla por datos abiertos reales.
- **Archivos:** `scripts/build_data.py`, `scripts/requirements.txt`, `public/data/real/FUENTES.md`
- **Cómo probarlo:** `pip install -r scripts/requirements.txt && python scripts/build_data.py`
- **README actualizado:** sección 3 (Datos), estado «en curso».
- **Pendiente / avisos:** revisar, correr y terminar (tareas de Ronaldo en el README).
