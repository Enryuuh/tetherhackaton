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
