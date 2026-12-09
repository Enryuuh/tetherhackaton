# Bitácora · Steven

**Rol:** Validación, contenido y pitch · **Rama:** `pulido/steven`

Registro de todo lo que Steven agrega o cambia. Cada PR suma **una entrada arriba de todo** (la más reciente primero), con este formato:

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

## 2026-12-08 11:30 · Pitch y banco de preguntas del jurado
- **Qué:** Creé `docs/pitch.md` (guion cronometrado de 5 min: gancho con cifras verificadas, demo de las dos preguntas, rigor del modelo e impacto) y `docs/jurado.md` (8 preguntas difíciles con respuesta corta, respaldo técnico y lo que no se debe decir). Marqué `[x]` las tareas de pitch y preguntas en el checklist de Steven.
- **Por qué:** Completa las dos tareas finales del rol de validación, contenido y pitch (sección 5 del README) y deja al equipo listo para los 5 min + 2 min de preguntas.
- **Archivos:** `docs/pitch.md`, `docs/jurado.md`, `README.md` (checklist de Steven)
- **Cómo probarlo:** Leer `docs/pitch.md` con cronómetro (debe dar 5:00) y verificar que cada cifra del anexo tenga fuente y fecha. Abrir `docs/jurado.md` y comprobar que cada respuesta coincide con las constantes de `src/model/measures.ts` y `prioritize.ts`. En el README, las casillas 4 y 5 de Steven deben estar en `[x]`.
- **README actualizado:** Checklist de Steven en la sección 5 (pitch y preguntas del jurado).
- **Pendiente / avisos:** Antes del pitch hay que adjuntar el enlace estable de cada fuente externa (hoy se citan medio y fecha). Ensayar la demo con cronómetro y grabar el video de respaldo. No se hizo commit.
- **PR:** pendiente de abrir.

## 2026-12-08 10:30 · Verificación de cifras de la sección 1 y validación territorial del plan
- **Qué:** Verifiqué con fuente y fecha cada cifra de la Sección 1 del `README.md` (`9 de 15` arroyos, `68` barrios de ladera, `~300` viviendas en Nueva Colombia) y **corregí el incendio de Salamanca de «~480 ha» a 244 ha**, con el acumulado de >1.130 ha en 10 años y los 190 incendios estructurales de 2025. También validé el Top 5 del plan exportado en `plan-barranquilla-previene.csv`.
- **Por qué:** Cierra las tareas de verificación de datos (sección 1), comparación del ranking #1 a #5 y revisión de textos de la app en la sección 5 del README. Ninguna cifra del pitch puede quedar sin fuente.
- **Archivos:** `README.md` (sección 1)
- **Cómo probarlo:** Abrir `README.md` → sección «1. El problema»: cada amenaza trae fuente y fecha, y ya no aparece «~480 ha». Verificar el checklist de Steven en la sección 5 (3 primeras casillas en `[x]`).
- **README actualizado:** Sección 1 («El problema») y checklist de Steven en la sección 5.
- **Validación territorial del Top 5** (`plan-barranquilla-previene.csv`: 30 zonas, $20.000 M, **32 de 49 críticos bajan de nivel**):
  - #1 Nueva Colombia, #2 Rebolo y #3 La Chinita: coherentes con la realidad de ladera y arroyos del suroccidente/suroriente.
  - Top 5 en general consistente con el Plan de Laderas y los focos de arroyos documentados.
- **Hallazgos reportados a Luis y Ronaldo:**
  - **(a)** 5 barrios del Suroccidente aparecen etiquetados como «Metropolitana»: Campo Alegre, Loma Roja, Villa del Rosario, Ciudad Modesto y Carlos Meisel.
  - **(b)** Las Malvinas (#4, 2 críticos) queda por encima de focos más críticos de ladera como Loma Roja y Villa San Pedro II.
  - **(c)** Bug de «vulnerabilidad social alta» en El Prado (#30) y Altos de Riomar (#28).
  - **(d)** Campo Alegre (#10) recibe medida *reubicar* con 0 reubicados.
  - **(e)** Aclarar el saldo remanente: incluye a El Prado y deja fuera a Barlovento (#8).
  - **(f)** Mejoras de claridad de textos en `App.tsx`, `KeyAnswers.tsx`, `ZonePanel.tsx` y `measures.ts` (lista «dice X → debe decir Y» enviada a Luis).
- **Pendiente / avisos:** Luis debe corregir en el modelo/adapter las etiquetas de localidad (a), el orden relativo (b), el bug de vulnerabilidad social (c) y la lógica de reubicación/saldo (d, e). Ronaldo debe revisar la asignación de localidad en el GeoJSON. Los cambios de texto (f) los aplica Luis porque `src/` no es mío.
- **PR:** pendiente de abrir.
