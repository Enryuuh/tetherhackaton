# Barranquilla Previene · Plan de prevención por zona

> Tether Caribe Hack · Hackathon de Ciudades Inteligentes · Barranquilla, 9 y 10 de diciembre de 2026

Herramienta web que cruza datos de **amenaza, inmuebles y hogares** para responder las dos preguntas del reto:

1. **¿Qué zonas atiendo primero, con qué medida y por qué?**
2. **¿Cuántos inmuebles críticos bajarían de nivel si se ejecuta el plan?**

> **«Barranquilla Previene le dice a la ciudad dónde intervenir primero, con qué medida y por qué, y cuántas familias dejan de estar en riesgo crítico con el presupuesto que tiene.»**

---

## Resumen

### El problema del reto
En Barranquilla, tres amenazas afectan viviendas y familias:
- **Inundación por desbordamiento** en los arroyos del suroccidente, del suroriente y en la ribera del río.
- **Deslizamiento** en las laderas del suroccidente, muchas veces con ocupación informal.
- **Incendio de cobertura vegetal** en lotes con vegetación durante la temporada seca.

La pregunta clave es **dónde intervenir, con qué medida y en qué orden**.

### Qué construimos
Una herramienta web que cruza datos de **amenaza, inmuebles y hogares** y arma un **plan de prevención por zona**. Cumple los tres requisitos del reto:

| Requisito | Cómo lo resolvemos |
|---|---|
| **01 · Mapa interactivo** | Cada inmueble expuesto aparece en el mapa de Barranquilla, coloreado por nivel de riesgo. Las zonas se rotulan con su orden de prioridad. |
| **02 · Riesgo explicable** | Puntaje de 0 a 100 por inmueble: **Riesgo = 100 × Amenaza × (peso · Vul. física + peso · Vul. social)**. Al hacer clic en un inmueble se ve su fórmula con números reales y qué factor pesa más. |
| **03 · Plan por zona** | Cada barrio recibe una medida, un orden de intervención, su costo y cuánto bajaría el riesgo. |

**Qué entra en cada factor del riesgo:**
- **Amenaza:** el tipo y su nivel.
- **Vulnerabilidad física:** material de la construcción, informalidad y número de pisos. Una casa de un piso no tiene refugio ante una inundación.
- **Vulnerabilidad social:** pobreza, niños y adultos mayores, hacinamiento y estrato.

El riesgo es **explicable**: la herramienta no solo dice «este inmueble es crítico», muestra por qué.

### Pregunta 1: ¿Qué zonas atiendo primero, con qué medida y por qué?

**Orden.** Las zonas se ordenan por *personas en riesgo*: el riesgo de cada inmueble multiplicado por la gente que vive en él. Primero va donde hay más personas en más peligro.

**Medida.** Se decide con reglas claras según lo que domina el riesgo de la zona:

| Medida | Cuándo se elige |
|---|---|
| **Reubicar** | Deslizamiento muy alto con ocupación informal, o viviendas informales sobre el cauce. Se reubican solo los críticos y el resto se mitiga. |
| **Mitigar** | Amenaza alta. Se baja en la fuente: canalización de arroyos, muros de contención, limpieza de lotes y franjas cortafuego. |
| **Comunicar** | Amenaza media con hogares muy vulnerables: alerta temprana, simulacros y plan comunitario. |
| **Vigilar** | Amenaza baja: monitoreo. |

**Por qué.** Cada zona trae su razón escrita, por ejemplo: *«Amenaza muy alta por deslizamiento con 54% de ocupación informal: una obra no garantiza la seguridad, se reubican los inmuebles críticos y el resto se mitiga»*.

### Pregunta 2: ¿Cuántos inmuebles críticos bajarían de nivel?

1. Se fija un **presupuesto** con un slider.
2. La herramienta financia las zonas en orden de prioridad hasta agotarlo.
3. Al pulsar **«Ejecutar plan»** aplica a cada inmueble el efecto de su medida y recalcula el riesgo. Por ejemplo, mitigar una inundación baja la amenaza 55% y comunicar baja la vulnerabilidad social 40%.
4. Muestra cuántos críticos bajan de nivel, la inversión, el porcentaje de personas en riesgo que se reduce y el mapa antes y después.

Con los datos de demostración y $20 mil millones, **32 de 49 inmuebles críticos bajan de nivel** y las personas en riesgo bajan **28%**.

### Lo que nos diferencia
- **Sirve para decidir, no solo para mostrar.** Moviendo el presupuesto o el peso entre lo físico y lo social, el plan se recalcula al instante. El jurado o la Alcaldía pueden probar sus propios criterios.
- **Transparente.** Pesos, efectos y costos son supuestos visibles en la app y documentados. Nada es una caja negra.
- **Funciona con cualquier dato.** Acepta GeoJSON o CSV con columnas distintas, así que se pueden cargar datos oficiales sin tocar código.
- **Datos abiertos reales.** El script cruza el censo del DANE 2018 por manzana (ya descargado: 8.984 manzanas), edificios de OpenStreetMap, elevación del terreno, focos de calor de la NASA y cobertura vegetal.
- **Rápido y sin dependencias:** web estática, sin servidor, publicable en Vercel con un link.

### Estado actual
- ✅ App completa y funcionando: modelo, mapa, plan, antes/después, exportar en CSV. Tiene 15 tests que pasan.
- ✅ Repositorio con README completo y reglas para agentes. Cada integrante tiene su rama y su bitácora: Luis, Ronaldo, Maxy, Steven y Pimienta.
- 🔄 Datos reales: el script de Ronaldo está en curso. Hoy la app usa **datos de demostración**, sintéticos pero ubicados según la geografía real, y la app lo indica.
- ⏳ Pendiente: calibrar los costos con referencias reales, verificar las cifras del pitch, publicar en Vercel y ensayar la demo antes del congelamiento del 10 de diciembre a la 1:00 p. m.

> El detalle técnico de cada parte está en las secciones siguientes.

---

## 1. El problema

En Barranquilla, tres amenazas afectan viviendas y familias:

| Amenaza | Dónde | Contexto (con fuente y fecha) |
|---|---|---|
| **Inundación por desbordamiento** | Arroyos del suroccidente y del suroriente, ribera del Magdalena | Se han canalizado **9 de los 15 arroyos más peligrosos** (**>70 km lineales**) (El Heraldo, jun. 2024). El arroyo de la **calle 85** fue adjudicado el **9 de octubre de 2024** por **$117 mil millones** (SECOP / El Heraldo) y en **noviembre de 2025** avanzó a su segundo tramo subterráneo (El Tiempo). |
| **Deslizamiento** | Ladera suroccidental, muchas veces con ocupación informal | **68 barrios** sobre la ladera (**30,8% del área urbana**), **19 de ellos priorizados** con amenaza alta o muy alta por la Oficina de Gestión del Riesgo (El Heraldo, abr. 2017). En **noviembre de 2022** colapsaron cerca de **300 viviendas** en Nueva Colombia (Noticias Caracol, nov. 2022). |
| **Incendio de cobertura vegetal** | Lotes con vegetación en temporada seca; Vía Parque Isla de Salamanca | El incendio de **abr.–may. 2024** en la Vía Parque Isla de Salamanca quemó **244 ha** (Parques Nacionales / Gobernación del Magdalena, may. 2024); en **10 años** se acumulan **más de 1.130 ha** (El Heraldo, sep. 2025). Además hay incendios urbanos recurrentes: **190 estructurales** atendidos por Bomberos en 2025. |

**Nuestra respuesta:** una ciudad inteligente no reacciona a la emergencia, **se anticipa**. Para eso necesita saber dónde intervenir, con qué medida y en qué orden, y poder explicarlo.

**Fuentes de esta sección:** El Heraldo (jun. 2024) · SECOP / El Heraldo (adjudicación calle 85, 9 oct. 2024) · El Tiempo (nov. 2025) · El Heraldo (abr. 2017) · Noticias Caracol (nov. 2022) · Parques Nacionales / Gobernación del Magdalena (may. 2024) · El Heraldo (sep. 2025) · Bomberos de Barranquilla (2025).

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
docs/
  bitacora/             Registro de cambios por rol (uno por integrante)
AGENTS.md               Reglas de trabajo para agentes de IA (CLAUDE.md lo importa)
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

## 5. Equipo: pulir por partes

La base ya funciona de punta a punta: modelo, mapa, plan y antes/después. **Cada integrante toma una parte de lo que ya existe y la pule.** No se construye nada desde cero: se mejora, se valida y se deja lista para la demo.

### Ramas

| Integrante | Rama |
|---|---|
| Luis | `pulido/luis` |
| Ronaldo | `pulido/ronaldo` |
| Maxy | `pulido/maxy` |
| Steven | `pulido/steven` |
| Pimienta | `pulido/pimienta` |

`main` es la versión estable, la que se presenta. **Nadie hace commit directo a `main`**: todo entra por Pull Request.

#### Primera vez (cada integrante)
```bash
git clone https://github.com/Enryuuh/tetherhackaton.git
cd tetherhackaton
git checkout pulido/<tu-nombre>      # ej: git checkout pulido/maxy
npm install
npm run seed                         # datos de demostración
npm run dev                          # http://localhost:5173
```

#### Ciclo de trabajo
```bash
# 1. Antes de empezar: traer lo último de main a tu rama
git checkout pulido/<tu-nombre>
git pull origin main

# 2. Trabajar SOLO en los archivos de tu parte (ver «Reparto»)

# 3. Verificar antes de subir
npm test
npm run build

# 4. Documentar: entrada en docs/bitacora/<tu-nombre>.md + README actualizado

# 5. Guardar y subir
git add <archivos>
git commit -m "Qué cambiaste, en una línea"
git push origin pulido/<tu-nombre>
```

#### Pull Request
1. En GitHub, **Compare & pull request**: de `pulido/<tu-nombre>` hacia `main`.
2. En la descripción: qué cambiaste, cómo probarlo y una captura si es visual. Incluye el link a tu entrada de bitácora.
3. Luis revisa, prueba en el navegador y une. Después del merge, todos hacen `git pull origin main` en su rama.
4. Marca tus tareas como hechas (`[x]`) en este README dentro del mismo PR.

#### Reglas
- **Documenta cada cosa que agregues** en el mismo PR: una entrada en tu bitácora [`docs/bitacora/<tu-nombre>.md`](docs/bitacora/README.md) (qué, por qué, archivos, cómo probarlo) y la sección del README que cambie. Así todo queda unificado y rastreable por rol. **Un PR sin esto no se une.**
- **Si usas un agente de IA** (Claude Code, Cursor, Copilot…), debe leer y seguir [`AGENTS.md`](AGENTS.md) antes de tocar código. Ahí están las reglas de cada rol.
- **Toca solo tus archivos.** Si necesitas un cambio en la parte de otro, pídeselo o avísale antes.
- **PR pequeños y seguidos** (uno por tarea): son más fáciles de revisar y de deshacer.
- **Si hay conflicto** al hacer `git pull origin main`, resuélvelo en tu rama, no en `main`. Si dudas, pregunta antes.
- **No subir** `node_modules/`, `dist/`, `scripts/.cache/` ni archivos con claves (ya están en `.gitignore`).
- **10 de diciembre, 1:00 p. m.:** congelamiento. Después de esa hora solo entran arreglos críticos.

### Reparto

| Integrante | Parte que pule | Archivos |
|---|---|---|
| **Luis** | Modelo de riesgo, integración, tests, y **todo el diseño visual y UX** (mapa incluido) | `src/model/*`, `src/data/*`, `src/components/*`, `src/styles.css`, `index.html` |
| **Ronaldo** | Datos reales | `scripts/*`, `public/data/*` |
| **Maxy** | Funcionalidad del frontend, rendimiento y deploy | `src/App.tsx` (lógica), `src/components/format.ts`, `vite.config.ts`, `package.json`, configuración de Vercel |
| **Steven** | Validación, contenido y pitch | `docs/pitch.md`, `docs/jurado.md`, `README.md` (sección 1) |
| **Pimienta** | Investigación de referencias y plan de respaldo | `docs/investigacion/*`, `public/data/referencia/*` |

#### Luis · Modelo, integración, tests, diseño visual y UX
- [ ] Revisar pesos y umbrales en `src/model/risk.ts`. Con datos reales, ¿quedan pocos o demasiados críticos? Ajustar con criterio y documentarlo.
- [ ] Calibrar efectos y costos de cada medida en `src/model/measures.ts` con referencias reales (costo de canalización por km, subsidio de reubicación, VIS).
- [ ] Revisar las reglas de `decidirMedida`: casos borde y textos de «por qué» claros para el jurado.
- [ ] Integrar el GeoJSON real de Ronaldo y ajustar `src/data/adapter.ts` si cambian las columnas.
- [ ] Agregar tests por cada ajuste en `src/model/model.test.ts`.
- [ ] Revisar y unir los PR del equipo.

**Tests** (`src/model/model.test.ts`, `npm test`)
- [ ] Ampliar los tests del modelo: cada regla de `decidirMedida`, cada efecto de medida y los umbrales de nivel.
- [ ] Tests del adapter con archivos reales: GeoJSON de Ronaldo, CSV con `;` y comas decimales, columnas faltantes o vacías.
- [ ] Test de invariantes del plan con los datos reales: los conteos cuadran, el riesgo nunca sube, presupuesto 0 → nada cambia, más presupuesto → nunca menos críticos que bajan.
- [ ] Prueba completa en el navegador antes de cada PR grande: cargar app → «Ejecutar plan» → seleccionar zona → clic en inmueble → mover sliders → exportar CSV → cargar archivo.
- [ ] Probar el deploy de Vercel en otro computador y en celular el 10 de diciembre en la mañana.

**Diseño visual y UX** (`src/components/*`, `src/styles.css`)
- [ ] Sistema visual: paleta, tipografía, espaciados y jerarquía coherentes con la marca del hackathon (navy, verde, amarillo).
- [ ] Tarjetas de las dos preguntas: que se lean en 3 segundos desde el fondo de la sala.
- [ ] Ranking, panel de zona y controles (presupuesto, pesos, amenazas): claridad, estados hover y selección, microinteracciones.
- [ ] Flujo de la demo: que el recorrido «ver ranking → elegir zona → clic en inmueble → Ejecutar plan» sea obvio sin explicarlo.
- [ ] Responsive: proyector (1280×720), laptop y celular. Que el panel de zona no tape el mapa.
- [ ] Estados de carga, vacío y error con diseño propio.
- [ ] Accesibilidad básica: contraste, tamaños mínimos y foco con teclado.

**Diseño del mapa** (`src/components/Map.tsx`)
- [ ] Estilo del mapa base, colores por nivel, tamaño y opacidad de los puntos, y rótulos de zona legibles en el proyector.
- [ ] Animación de «Ejecutar plan»: transición de colores en el mapa, no solo en las tarjetas.
- [ ] Dibujar polígonos de barrios (cuando Ronaldo los tenga) y resaltar la zona seleccionada.
- [ ] Tooltip al pasar el mouse sobre un inmueble (nivel y puntaje).
- [ ] Leyenda clara y, si da tiempo, una capa opcional por tipo de amenaza.

#### Ronaldo · Datos reales
- [ ] Revisar el pipeline `scripts/build_data.py` (lo arrancamos con IA): correrlo, entender cada paso y corregir lo que falle.
- [ ] Verificar que `public/data/real/inmuebles.geojson` cumpla el esquema de `src/data/schema.ts` y pese menos de 15 MB.
- [ ] Revisar la calidad: barrios bien asignados, amenazas donde corresponde (arroyos del sur, ladera suroccidental, ribera), sin valores vacíos raros.
- [ ] Mejorar `scripts/seed.mjs` con coordenadas reales de barrios, por si los datos reales no alcanzan.
- [ ] Documentar fuentes, licencias y supuestos en `public/data/real/FUENTES.md`.

#### Maxy · Funcionalidad del frontend, rendimiento y deploy
- [ ] **Deploy en Vercel** conectado a `main` (cada merge se publica solo) y link probado desde otro computador.
- [ ] Exportar el plan también en **PDF** (hoy solo hay CSV).
- [ ] Carga de archivos: mensajes claros cuando el archivo no sirve y mostrar cuántas filas se leyeron o descartaron.
- [ ] Rendimiento con los datos reales (miles de inmuebles): que mover los sliders no se trabe (memoización, *debounce*).
- [ ] Separar el bundle: cargar MapLibre aparte para que la página abra más rápido (hoy pesa > 500 kB).
- [ ] Guardar en la URL el presupuesto, los pesos y la zona elegida, para compartir un escenario con un link.
- [ ] Coordinar con Luis cualquier cambio en `App.tsx` que toque diseño o estructura visual.

#### Steven · Validación, contenido y pitch
- [x] Verificar con fuente y fecha cada dato de la sección 1 (68 barrios, ~300 casas en Nueva Colombia, 9 de 15 arroyos, Salamanca 2024). Quitar lo que no se pueda confirmar.
- [x] Comparar el ranking de la app con la realidad: ¿las zonas #1 a #5 tienen sentido? Reportar a Luis lo que no cuadre.
- [x] Revisar todos los textos de la app (títulos, botones, razones de cada medida, «Supuestos del modelo»): ortografía y claridad para alguien no técnico. Pasar los cambios a Luis (interfaz y razones en `src/model/measures.ts`).
- [x] Escribir `docs/pitch.md` con el guion de 5 minutos y preparar las slides.
- [x] Preparar respuestas para el jurado: «¿de dónde salen los datos?», «¿por qué esos pesos?», «¿cómo lo usaría la Alcaldía?».
- [ ] Ensayar la demo con el equipo y subir el proyecto a DoraHacks antes de las 3:00 p. m. del 10 de diciembre.

#### Pimienta · Investigación de referencias y plan de respaldo
- [ ] **Costos reales** para reemplazar los referenciales de `src/model/measures.ts`: canalización de arroyos (por km o por obra: calle 85, Hospital, calles 75–76), muros de contención en ladera, subsidio de reubicación/VIS, campañas de alerta temprana. Con fuente y fecha → `docs/investigacion/costos.md`. Entregar a Luis.
- [ ] **Efectividad de las medidas**: evidencia de cuánto reduce el riesgo cada una (canalización vs. inundación, obras en ladera, sistemas de alerta temprana). Sirve para defender los % del modelo → `docs/investigacion/efectividad.md`.
- [ ] **Capas de referencia oficiales**: lista de arroyos y puntos críticos de la Alcaldía, barrios priorizados del Plan de Laderas, límites de localidades. Si se consiguen como GeoJSON → `public/data/referencia/`. Entregar a Ronaldo.
- [ ] **Caso de uso real**: cómo usaría esto la Oficina de Gestión del Riesgo de Barranquilla (qué decisiones toma hoy, con qué herramientas). Entregar a Steven para el pitch.
- [ ] **Plan de respaldo para la demo**: grabar un video de 2 minutos de la demo funcionando y capturas clave por si falla internet o el proyector. Guardar el link en `docs/investigacion/respaldo.md`.
- [ ] Redactar la ficha del proyecto para DoraHacks (descripción, problema, solución, stack, equipo) y pasársela a Steven para que la suba.

### Entregas entre partes
- **Ronaldo → Luis:** GeoJSON real con el esquema → integración en la app.
- **Luis → Steven:** números finales (ranking, críticos que bajan de nivel) → pitch.
- **Steven → Luis:** qué se muestra en la demo y en qué orden, y correcciones de texto → ajustes de diseño y UX.
- **Luis ↔ Maxy:** `App.tsx` es compartido. Luis cambia lo visual y Maxy la lógica; avisarse antes de tocarlo.
- **Pimienta → Luis:** costos y efectividad con fuentes → calibración del modelo.
- **Pimienta → Ronaldo:** capas oficiales de referencia → validación de los datos.
- **Pimienta → Steven:** caso de uso real, ficha de DoraHacks y video de respaldo → pitch y entrega.
- **Todos → Luis:** antes de cada PR, `npm test` y `npm run build` pasan. Luis corre la prueba completa en el navegador antes de unir.
- **Todos:** congelar el código el 10 de diciembre a la 1:00 p. m.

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
