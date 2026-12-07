# Barranquilla Previene · Plan de prevención por zona

> Tether Caribe Hack · Hackathon de Ciudades Inteligentes · Barranquilla, 9 y 10 de diciembre de 2026

Herramienta web que cruza datos de **amenaza, inmuebles y hogares** para responder las dos preguntas del reto:

1. **¿Qué zonas atiendo primero, con qué medida y por qué?**
2. **¿Cuántos inmuebles críticos bajarían de nivel si se ejecuta el plan?**

---

## 1. El problema

En Barranquilla, tres amenazas afectan viviendas y familias:

| Amenaza | Dónde | Contexto (verificar fechas antes del pitch) |
|---|---|---|
| **Inundación por desbordamiento** | Arroyos del suroccidente y del suroriente, ribera del Magdalena | Se han canalizado 9 de los 15 arroyos más peligrosos. El de la calle 85 fue adjudicado en 2024. |
| **Deslizamiento** | Ladera suroccidental, muchas veces con ocupación informal | 68 barrios sobre la ladera. 19 tienen amenaza alta o muy alta (Nueva Colombia, Campo Alegre, Loma Roja, Villa del Rosario…). En Nueva Colombia colapsaron cerca de 300 viviendas. |
| **Incendio de cobertura vegetal** | Lotes con vegetación en temporada seca; Isla Salamanca | En 2024 hubo varios incendios en Salamanca, uno de ~480 ha. Hay incendios recurrentes en lotes urbanos. |

**Nuestra respuesta:** una ciudad inteligente no reacciona a la emergencia, **se anticipa**. Para eso necesita saber dónde intervenir, con qué medida y en qué orden, y poder explicarlo.

---

## 2. La solución

Una SPA con tres piezas:

### 01 · Mapa interactivo
- Cada inmueble aparece como un punto coloreado por nivel de riesgo: bajo, medio, alto o crítico.
- Las zonas se rotulan con su orden de prioridad.
- Al hacer clic en una zona o un inmueble se abre su explicación.

### 02 · Riesgo explicable (0 a 100)

```
Riesgo = 100 × A × ( w · Vf + (1 − w) · Vs )
```

| Factor | Qué mide | Componentes |
|---|---|---|
| **A** – Amenaza | Nivel de amenaza 0–1 según el tipo | Inundación, deslizamiento, incendio |
| **Vf** – Vulnerabilidad física | Qué tan frágil es la construcción | 45% material precario · 30% ocupación informal · 25% pisos (una casa de un piso no tiene refugio ante la inundación) |
| **Vs** – Vulnerabilidad social | Qué tan frágil es el hogar | 35% pobreza (IPM) · 25% niños y adultos mayores · 20% hacinamiento · 20% estrato |

- **Niveles:** bajo < 25 · medio 25–50 · alto 50–75 · **crítico ≥ 75**.
- Cada inmueble muestra su fórmula con números reales, por ejemplo `72 = 100 × 0.90 × (0.5·0.80 + 0.5·0.60)`, el aporte de cada componente y el factor dominante.
- El peso `w` entre lo físico y lo social se ajusta con un slider. El jurado puede probar sus propios supuestos.

### 03 · Plan por zona
**Regla de medida.** Cada barrio recibe una medida según el factor que domina su riesgo:

| Medida | Cuándo | Efecto declarado |
|---|---|---|
| **Reubicar** | Deslizamiento con A ≥ 0.7 y ≥ 35% de informalidad (o ≥ 30% de críticos), o viviendas informales sobre el cauce (A ≥ 0.85). Solo se reubican los inmuebles **críticos**; el resto de la zona se mitiga. | −95% de exposición |
| **Mitigar** | Amenaza alta (A ≥ 0.55): canalización de arroyos, muros de contención, limpieza de lotes y franjas cortafuego | Amenaza −55% (inundación), −45% (deslizamiento), −60% (incendio); Vf −15% |
| **Comunicar** | Amenaza media con vulnerabilidad social alta: alerta temprana, simulacros, plan comunitario | Vs −40% |
| **Vigilar** | Amenaza baja | Solo monitoreo |

**Orden de intervención.** Las zonas se ordenan por *personas-equivalentes en riesgo* = Σ (riesgo/100 × personas). Primero va donde más gente está en más peligro.

**Presupuesto.** Con un slider se fija el presupuesto. Las zonas se financian en orden de prioridad hasta agotarlo, con costos referenciales por inmueble: reubicar $180 M, mitigar $25 M, comunicar $0,6 M COP.

**Ejecutar plan.** El botón recalcula el riesgo con las medidas aplicadas y muestra:
- **cuántos críticos bajan de nivel** (pregunta 2),
- la inversión y el porcentaje de reducción de personas en riesgo,
- el mapa antes y después.

Se puede exportar el plan completo en CSV.

> Todos los porcentajes y costos son **supuestos explícitos**, visibles en la UI («Supuestos del modelo») y editables en [`src/model/measures.ts`](src/model/measures.ts).

---

## 3. Datos

| Capa | Fuente | Estado |
|---|---|---|
| Inmuebles | Huellas de edificios (Google Open Buildings / Microsoft / OSM) | Pipeline `scripts/build_data.py` en curso |
| Hogares y vulnerabilidad social | DANE CNPV 2018 por manzana (MGN) | Pipeline en curso |
| Inundación | Arroyos y río de OSM + DEM (Copernicus/SRTM) + planos de amenaza del POT | Pipeline en curso |
| Deslizamiento | Pendiente del DEM + zonificación del SGC / Plan de Laderas | Pipeline en curso |
| Incendio | Focos de calor NASA FIRMS + cobertura vegetal (ESA WorldCover) | Pipeline en curso |
| **Semilla de demostración** | `scripts/seed.mjs`: 2.780 inmuebles sintéticos en 30 barrios, distribuidos según la geografía documentada | ✅ Listo |

La app carga `public/data/real/inmuebles.geojson` si existe y, si no, la semilla. El encabezado indica qué fuente se está usando.

**Funciona con cualquier dataset.** [`src/data/adapter.ts`](src/data/adapter.ts) normaliza GeoJSON o CSV con nombres de columna distintos, por ejemplo `NOMBRE_BARRIO`, `NIVEL_AMENAZA = "Alta"` o `AMENAZA = "Remoción en masa"`. Desde la UI se puede cargar un archivo nuevo con «⬆ Cargar datos».

---

## 4. Arquitectura

```
src/
  data/schema.ts        Esquema interno (Inmueble, niveles, medidas)
  data/adapter.ts       Normaliza cualquier GeoJSON/CSV al esquema
  model/risk.ts         Riesgo 0–100 y su desglose explicable
  model/measures.ts     Reglas de decisión, efectos y costos de las medidas
  model/prioritize.ts   Agregación por zona, prioridad, presupuesto y antes/después
  model/model.test.ts   Tests unitarios (15)
  components/Map.tsx         Mapa MapLibre (puntos por nivel, rótulos de zona)
  components/KeyAnswers.tsx  Tarjetas de las dos preguntas del reto
  components/ZonePanel.tsx   Detalle de zona y desglose por inmueble
  App.tsx               Estado, controles, ranking, exportación
scripts/
  seed.mjs              Generador de datos semilla
  build_data.py         Pipeline de datos reales (en curso)
```

**Stack:** Vite · React 19 · TypeScript · MapLibre GL (basemap CARTO Dark Matter, sin API key) · Vitest. Todo corre en el cliente, sin backend. Se despliega como sitio estático en Vercel.

### Correr localmente

```bash
npm install
npm run seed      # genera public/data/seed/inmuebles.geojson
npm run dev       # http://localhost:5173
npm test          # tests del modelo
npm run build     # build de producción en dist/
```

---

## 5. Equipo y reparto

| Integrante | Rol | Responsabilidades | Archivos principales |
|---|---|---|---|
| **Luis** | Líder técnico · Modelo de riesgo e integración | Calibrar pesos, umbrales, efectos y costos. Integrar los datos reales con la app. Revisar y unir el trabajo del equipo en `main`. Defender la metodología ante el jurado y mantener los tests en verde. | `src/model/*`, `src/data/*` |
| **Ronaldo** | Datos / GIS | Descargar y limpiar las fuentes abiertas (edificios, DANE, DEM, OSM, FIRMS), recortarlas a Barranquilla y producir `public/data/real/inmuebles.geojson` con el esquema. Documentar las fuentes en `FUENTES.md`. | `scripts/build_data.py`, `public/data/real/` |
| **Maxy** | Frontend | Mapa, panel de zona, tarjetas, responsive, exportación, carga de archivos y deploy en Vercel. | `src/components/*`, `src/App.tsx`, `src/styles.css` |
| **Steven** | Validación, pitch y producto | Cruzar los resultados con los planos de amenaza del POT y del Plan de Laderas. Validar que los barrios críticos coincidan con la realidad (Nueva Colombia, Rebolo, La Chinita, Las Flores…) y verificar las cifras del pitch. Preparar el guion de 5 minutos y las slides, ensayar la demo y subir el proyecto a DoraHacks. | `docs/pitch.md` (por crear), `README.md` (sección 1) |

**Puntos de cruce:**
- Ronaldo le entrega a Luis el GeoJSON real con el esquema de `src/data/schema.ts`.
- Luis le pasa a Steven los números finales: ranking y críticos que bajan de nivel.
- Maxy y Steven acuerdan qué se muestra en la demo.

---

## 6. Cronograma

| Cuándo | Qué |
|---|---|
| **Lun 7 – Mar 8 dic** | ✅ Esqueleto, adapter, semilla, modelo, motor de medidas, mapa y UI. 🔄 Pipeline de datos reales. |
| **Mié 9 dic, mañana** (9:00, registro) | Integrar los datos reales y ajustar el mapeo y los umbrales. |
| **Mié 9 dic, tarde y noche** | Pulir la UI, el antes/después y la explicabilidad. Primer ensayo del pitch. |
| **Jue 10 dic, 1:00 p. m.** | **Congelar el código.** Deploy final en Vercel. |
| **Jue 10 dic, 3:00 p. m.** | **Cierre de entregas en DoraHacks.** |
| **Jue 10 dic, 4:00 p. m.** | Pitch: 5 min + 2 min de preguntas. |

### Guion del pitch (5 min)
1. **(45 s) Problema:** las tres amenazas, con un dato real verificado por cada una.
2. **(2 min 30 s) Demo:**
   - Pregunta 1: el ranking y la razón de la zona #1.
   - Clic en un inmueble: «este 72 sale de…».
   - **Ejecutar plan:** «con $20 mil M, 32 de 49 críticos bajan de nivel».
   - Mover el presupuesto y el peso social para mostrar que la herramienta sirve para decidir.
3. **(1 min) Cómo funciona:** fórmula, datos abiertos y que acepta cualquier dataset.
4. **(45 s) Impacto y siguiente paso:** integración con la Oficina de Gestión del Riesgo, datos catastrales oficiales y alertas.

---

## 7. Próximos pasos
- Reemplazar la semilla por datos reales y los costos referenciales por costos oficiales.
- Polígonos reales de barrios y manzanas en el mapa.
- Escenarios por temporada (lluvias o seca) y fenómeno de La Niña o El Niño.
- Exportar el plan en PDF para la Oficina de Gestión del Riesgo.
