# Previene Quilla · Plan de prevención por zona

> Tether Caribe Hack · Hackathon de Ciudades Inteligentes · Barranquilla, 9 y 10 de diciembre de 2026

Herramienta web que cruza datos de **amenaza, inmuebles y hogares** para responder las dos preguntas del reto:

1. **¿Qué zonas atiendo primero, con qué medida y por qué?**
2. **¿Cuántos inmuebles críticos bajarían de nivel si se ejecuta el plan?**

> **«Previene Quilla le dice a la ciudad dónde intervenir primero, con qué medida y por qué, y cuántas familias dejan de estar en riesgo crítico con el presupuesto que tiene.»**

---

## Reto «Territorio Previene»: cómo cumplimos

Guía para el pitch y las preguntas del jurado (requisitos, modelo, calificación y cifras): [`docs/respuestas-reto.md`](docs/respuestas-reto.md).

La app abre con el **sample oficial del reto** (`public/data/reto/`, sintético: 910 inmuebles, 1.220 hogares, 4.560 personas, 14 zonas). El botón **Datos** del encabezado cambia a los datos reales de Barranquilla.

| Lo que pide el reto | Dónde está |
|---|---|
| Cargar y limpiar el sample (duplicados, coordenadas invertidas, vacíos, barrios inconsistentes) | Paso 1 de la app, con el informe de cada error. Código en [`src/data/reto.ts`](src/data/reto.ts) y tests en [`src/data/reto.test.ts`](src/data/reto.test.ts). Detecta y trata 5 duplicados, 3 coordenadas invertidas, 6 barrios en mayúsculas, 37 vacíos y 41 construcciones de 2026 |
| Mapa con zonas de amenaza (polígonos y cauces) e inmuebles por nivel | Cada zona es una **mancha de afectación** del color de su riesgo: borde redondeado, halo difuso, núcleo más intenso en la franja de amenaza alta y el cauce como línea fina. De lejos, un **calor de riesgo** (puntaje² de cada inmueble expuesto) hace que las zonas se lean como áreas y no como franjas de 4 px; se apaga al acercarse. Al ejecutar el plan, las zonas cambian al color de después **una a una en el orden de prioridad** (una ola: la #1 primero), los críticos laten suavemente, el agua corre por los cauces (guiones animados) y en «Alertas» el botón **▶ Reproducir el mes** recorre septiembre hora por hora y se detiene en cada alerta. Si el sistema pide menos movimiento, no hay animaciones. Los puntos se colorean por riesgo, amenaza o medida |
| Modelo que combina amenaza, vulnerabilidad física y social (0–100 y nivel) | [`docs/modelo-riesgo.md`](docs/modelo-riesgo.md) (entregable 2). **Evaluación** en [`docs/evaluacion-modelo.md`](docs/evaluacion-modelo.md): cada puntaje se reconstruye exacto, monotonía, sin amenaza alta no hay críticos, y en 1.000 simulaciones con los pesos ±30 % las 3 zonas prioritarias no cambian nunca (tests en `src/model/evaluacion.test.ts`) |
| Lista priorizada con filtros por localidad, barrio, zona y amenaza | Pestaña **Inmuebles** (rol funcionario) |
| Explicación por inmueble | Al abrir un inmueble se ve la amenaza descompuesta, las barras de cada variable, los datos sin dato y la medida |
| Plan por zona: medida, inmuebles, personas, orden y regla | Pestaña **Zonas**, panel de zona y [`docs/plan-prevencion.md`](docs/plan-prevencion.md) (entregable 3) |
| Indicadores: personas por nivel, menores de 5, adultos mayores y discapacidad en crítico, meta de reducción | Sección **Indicadores y metas** |
| Documento de integración | [`docs/integracion.md`](docs/integracion.md) (entregable 4) |
| Resultados `id_inmueble, puntaje, nivel, posicion` | Botón **⬇ Resultados** o [`docs/entregables/`](docs/entregables/). Para regenerarlos: `npm run entregables` |
| Privacidad: dos roles, vistas públicas agregadas, mensajes solo a quienes autorizaron | **Roles separados:** la herramienta de la Alcaldía (`/` y `?vista=campo`) siempre pide acceso de funcionario (sesión Supabase o acceso de prueba) y nunca expone hogares al público. **Consulta ciudadana** (`/consulta` o `?vista=publica`): buscador por barrio, calle o carrera (sin direcciones exactas ni datos personales), botón **Desplegar mapa** junto al buscador, modo claro/oscuro y diseño móvil; tarjeta por barrio con su nivel, el problema, emergencias registradas, lo que hará la Alcaldía, el umbral de lluvia y qué hacer antes, durante y después (solo cifras agregadas; grupos <5 personas no se publican con número exacto). El envío simulado respeta `acepta_notificaciones = True` (Ley 1581) |
| **Bonus** | Alerta por lluvia sobre el umbral de cada zona, con envío simulado por canal; ficha imprimible para la familia y ficha técnica del inmueble en PDF (detalle del puntaje plegado en «Ver detalle»); costeo con `costos_referencia.csv` y comparación mitigar vs. reubicar; detección de construcciones nuevas con control de la ocupación; **vista minimalista de Funcionario de Campo** (`?vista=campo`) con agendamiento **por inmueble y por zona**, agente determinista de canal (Ley 1581 + estrato + SISBÉN + riesgo), persistencia en `public.citas` (Supabase) y **chat interactivo simulado** (WhatsApp, SMS, llamada o visita presencial con número del sample, bot escribiendo y respuesta afirmativa/negativa con reagendamiento); **API REST en FastAPI** (`api/`) sobre Supabase |

---

## Resumen ejecutivo

Una herramienta web que cruza datos de **amenaza, inmuebles y hogares** para responder las dos preguntas del reto con **riesgo explicable**, **plan priorizado por zona**, **agenda de campo con chat simulado + IA local QVAC** y **consulta ciudadana separada (`/consulta`)**.

### Pregunta 1: ¿Qué zonas atiendo primero, con qué medida y por qué?

- **Orden:** por *personas-equivalentes en riesgo* (`Σ riesgo/100 × personas`), para intervenir primero donde más gente corre mayor peligro.
- **Medida:** decidida por reglas transparentes (**Reubicar**, **Mitigar**, **Comunicar** o **Vigilar**; ver tabla técnica en la sección 2 · «03 · Plan por zona»).
- **Por qué:** cada zona y cada inmueble explican su razón en lenguaje claro y muestran el peso de cada variable.

### Pregunta 2: ¿Cuántos inmuebles críticos bajarían de nivel?

El presupuesto se ajusta por porcentaje o monto en millones (atajos `10 %`, `25 %`, `50 %`, `100 %`) y financia las zonas en orden estricto de prioridad. Al pulsar **«Ejecutar plan»** se aplica el efecto de cada medida y se compara el antes y el después en cifras y en el mapa.

Con los **datos abiertos reales de Barranquilla** (7.812 manzanas DANE 2018 + amenazas oficiales POT) hay **31 manzanas críticas (4.254 personas)** y atender todo costaría ≈ $120,6 mil M (costos referenciales):

| Presupuesto | Zonas | Críticas que bajan de nivel | Personas que salen de crítico | Personas en riesgo |
|---|---|---|---|---|
| 10% ($12,1 mil M) | 0 | 0 de 31 | 0 | 0% |
| 25% ($30,1 mil M) | 0 | 0 de 31 | 0 | 0% |
| **50% ($60,3 mil M)** | **6** | **11 de 31** | **1.218** | **−15%** |
| 100% ($120,6 mil M) | 51 | 31 de 31 | 4.254 | −37% |

*(Las cifras del **sample oficial del reto** —910 inmuebles, 45 críticos, 14 zonas— están desglosadas por presupuesto en [`docs/respuestas-reto.md`](docs/respuestas-reto.md).)*

### Lo que nos diferencia
- **Sirve para decidir, no solo para mostrar:** al mover el presupuesto, el clima (NASA POWER + proyección 2030–2050) o el peso físico/social, el plan se recalcula al instante.
- **Transparente y sin caja negra:** pesos, efectos, fuentes y costos son visibles en la interfaz y probados con 133 tests unitarios.
- **Privacidad real (Ley 1581):** hogares protegidos por RLS en Supabase, consulta ciudadana separada en `/consulta` solo con agregados, y notificaciones respetando `acepta_notificaciones = True`.
- **IA 100 % local y soberana (QVAC):** Qwen3 4B corre en el portátil del Distrito sin APIs en la nube (asistente de planeación con herramientas + bot conversacional en Campo), compartible P2P con **Holesail**.
- **Dos datasets separados:** **Sample** conserva intacto el dataset oficial del reto; **Barranquilla** demuestra el mismo modelo sobre datos abiertos reales (DANE, POT `barranquilla.gov.co`, NASA POWER/FIRMS, Copernicus y OSM).

### Estado actual
**Documentos para el jurado:** [`docs/Previene-Quilla-respuestas-evaluacion.pdf`](docs/Previene-Quilla-respuestas-evaluacion.pdf) (9 páginas, fuente en `docs/pdf/respuestas-evaluacion.html`), [`docs/respuestas-reto.md`](docs/respuestas-reto.md), [`docs/analisis-datos.md`](docs/analisis-datos.md), [`docs/evaluacion-modelo.md`](docs/evaluacion-modelo.md) e [`docs/importacion-datos.md`](docs/importacion-datos.md).

- ✅ **App web completa y optimizada (133 tests en verde):** identidad **Previene Quilla** (`public/marca/`), tema claro por defecto (Positron) + modo oscuro, **code-splitting con `React.lazy` + `Suspense`** (`index.js` reducido −56 % a **101 kB**, `/consulta` y `?vista=campo` no cargan MapLibre GL hasta abrir el mapa), responsive en escritorio/tablet/móvil y mapa con carga bajo demanda de capas POT.
- ✅ **Planeación del riesgo (`/`):** presupuesto editable por monto o %, escenario climático NASA POWER + proyección 2030–2050, 3 vistas del mapa (**Hexágonos**, **Puntos**, **Calor y cauces**), detalle inmediato por inmueble, alertas por lluvia/temporada, tarjetas de impacto «Qué mejoró» al ejecutar el plan, recuadro «Qué se hizo en esta zona» (obra, críticos y riesgo antes → después, inversión), menú lateral en 4 secciones desplegables (Presupuesto, Escenario, Metas, Orden de atención) y exportación CSV.
- ✅ **Funcionario de campo minimalista (`?vista=campo`):** agendamiento **Por inmueble** y **Por zona** (críticos, sin visita previa o pendientes), historial real de `fecha_ultima_visita` del sample (620 ya visitados y 290 sin visita previa), agente determinista de canal (Ley 1581 + estrato + SISBÉN + riesgo) y **chat interactivo simulado** (`src/model/chatCampo.ts`) con respuestas naturales, confirmación/reagendamiento y **conexión en vivo al bot local `✦ QVAC`**.
- ✅ **Consulta ciudadana independiente (`/consulta`):** buscador por barrio, calle o carrera (sin direcciones exactas ni datos personales), botón **Desplegar mapa** bajo demanda, modo claro/oscuro, recomendaciones en letra grande (`Atkinson Hyperlegible Next`) y los números de emergencia que se pueden marcar desde el celular: 123 (línea única), 144 Defensa Civil, 119 Bomberos y 132 Cruz Roja, con Bomberos antes si el barrio tiene amenaza de incendio.
- ✅ **Acceso por rol, Supabase + FastAPI (`api/`):** `/` y `?vista=campo` piden acceso de funcionario (Supabase Auth o acceso de prueba en un clic); base instalada en `miclpsqgufsnvmuoqtzk` (`hogares`, `visitas`, `envios_alerta` y `citas` con RLS) + API REST FastAPI (`/api/v1/*`, Swagger en `/docs`).
- ✅ **IA 100 % local con QVAC + Holesail:** Qwen3 4B local (`npm run ia`) en el **Asistente de planeación** (tool calling sobre el modelo determinista) y en el **chat de agendamiento de Campo** (`✦ QVAC`, redacción natural de respuestas con respaldo instantáneo sin QVAC). Detalle en [`docs/qvac.md`](docs/qvac.md); para arrancarla antes de la demo: [`docs/INICIAR-IA.md`](docs/INICIAR-IA.md).
- ✅ **Sample + Barranquilla real:** 910 inmuebles del sample ubicados 100 % en barrios reales (`ubicacion_barranquilla.json`) y vista separada **Barranquilla** con 7.812 manzanas reales y bloque desplegable de fuentes abiertas ([`FUENTES.md`](public/data/real/FUENTES.md)).
- ✅ **Listo para publicar:** `vercel.json` configurado y guía paso a paso en [`docs/DESPLIEGUE-VERCEL.md`](docs/DESPLIEGUE-VERCEL.md).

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
- **Barrios:** cada polígono se pinta con el nivel de su riesgo promedio (manzanas expuestas), antes o después del plan. Gris = sin amenaza registrada; borde punteado = sin datos del censo. Así ninguna parte de la ciudad queda en blanco.
- **Puntos:** cada manzana (o inmueble) expuesta se colorea por nivel: bajo, medio, alto o crítico. El tamaño depende de las personas. Las de riesgo bajo quedan semitransparentes y los críticos tienen un resplandor rojo, que se apaga al ejecutar el plan. Al acercarse, cada punto muestra el icono de su amenaza.
- **Iconos de zona:** cada zona lleva una insignia con el icono y el color de su medida (reubicar, mitigar, comunicar, vigilar) y una mini-insignia de su amenaza dominante (inundación, deslizamiento, incendio), más «orden. barrio». Las zonas del plan se ven más grandes. Con la ciudad entera a la vista se rotulan las zonas del plan y las 6 primeras; desde zoom 12,5, las 12 primeras, y desde zoom 14, todas. El rótulo cambia de lado si choca con otro, para que ninguna de las 3 primeras desaparezca.
- **Alertas y reportes:** los barrios en alerta llevan un triángulo rojo o naranja y un contorno que late unos segundos y luego queda fijo (sin animación si el sistema pide menos movimiento). Los reportes ciudadanos son pines violetas con el icono del tipo de reporte.
- **Mapa base** en los colores del hackathon: fondo navy, agua azul y **arroyos y caños de OSM resaltados** sobre los barrios, con su nombre al acercarse (los arroyos chicos solo aparecen de cerca). Encima van las **zonas que se inundan según el POT** (U-11), en azul por nivel. Al pasar el cursor se ve el nivel, la lámina de agua y la fuente. En Barranquilla el arroyo corre por la calle, y OSM casi no tiene esos tramos. Una línea blanca punteada marca la zona de **arroyos sin canalizar** según la zonificación por influencia de arroyos del Distrito (`arroyos_estado.geojson`). El tooltip dice si el arroyo de esa franja ya está canalizado.
- **Leyenda** con los mismos iconos del mapa (riesgo, medida, amenaza, alertas, reportes). Se pliega sola cuando se abre el panel de zona o el de alertas, y arranca plegada en el celular y en pantallas de poca altura (proyector de 1280×720). El encuadre inicial mide los botones y la leyenda para que no tapen la ciudad.
- **Vista 3D:** cada barrio se levanta según sus personas-equivalentes en riesgo (Σ riesgo/100 × personas, el criterio de prioridad), coloreado por su riesgo promedio. Al ejecutar el plan, las columnas bajan en ~1 s y la cámara se acerca a las zonas atendidas.
- **Resultado del plan en el mapa:** al ejecutarlo, las zonas del plan se encienden con un contorno verde y su rótulo suma «−X % en riesgo» (cuánto bajan sus personas-equivalentes en riesgo).
- **Zona seleccionada:** el mapa encuadra el barrio completo en el espacio libre a la izquierda del panel de zona, para que el panel no lo tape.
- **«Colorear por»:** las manzanas se colorean por riesgo (por defecto), por tipo de amenaza o por la medida que les toca. El mapa tiene escala métrica y brújula.
- Los iconos son propios (`src/components/iconos.tsx`), sin librerías: la misma definición se usa en el mapa, la leyenda, el ranking y el panel de zona.
- Al pasar el mouse sobre un barrio o un punto se ve su resumen. Al hacer clic se abre su explicación.
- El botón **«Ejecutar plan»** está sobre el mapa para que siempre quede a la vista. Antes de pulsarlo, la Pregunta 2 muestra «¿?» en lugar de un 0.

**Identidad visual:** marca **Previene Quilla** (`public/marca/`), tema claro por defecto (Positron) con selector Claro/Oscuro, y tipografía por tarea: **Inter** (interfaz), **Inter Tight** (títulos y cifras), **JetBrains Mono** (fórmulas y códigos) y **Atkinson Hyperlegible Next** (lectura ciudadana). En móvil el mapa va primero, luego los controles y el panel.

**Panel lateral compacto:** presupuesto siempre visible (editable por porcentaje o monto en millones), **«Escenario»** desplegable (amenaza, calendario climático NASA POWER con proyección 2030–2050, peso Vf/Vs y supuestos), **«Metas»** desplegable e índice de **Zonas / Inmuebles** con buscador, filtro por localidad y exportación CSV. Al hacer clic en una zona o inmueble se abre su explicación inmediata.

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
- El peso `w` entre lo físico y lo social se ajusta en «Escenario» → «Peso de vulnerabilidad física vs. social».
- **Vulnerabilidad relativa.** Los datos reales vienen agregados por manzana y eso comprime los valores: casi nada llega a crítico. Por eso Vf y Vs se expresan como **percentil frente al resto de manzanas expuestas de la ciudad** (rango medio, de 0 a 1). Una manzana con Vs 0,9 es más vulnerable que el 90% de la ciudad. El percentil se calcula siempre sobre toda la ciudad, así que filtrar por amenaza no lo cambia ([`normalizadorRelativo`](src/model/risk.ts)).

### 02b · Escenario climático (NASA POWER)

```
Amenaza efectiva = Amenaza estructural × multiplicador climático   (0,6 a 1,4)
multiplicador    = 0,6 + 0,8 × índice      (índice 0,5 = año típico = ×1)
```

| Amenaza | Índice (percentil histórico 2001–2026) |
|---|---|
| Inundación | 75% lluvia de 3 días + 25% lluvia de 30 días |
| Deslizamiento | 60% lluvia de 30 días + 40% lluvia de 3 días |
| Incendio | 45% días seguidos sin lluvia + 30% temperatura máxima + 25% (1 − humedad) |

- Los datos vienen de la API pública de NASA POWER (`scripts/clima_nasa_power.mjs` → `public/data/clima/barranquilla.json`, 9.462 días). No requiere clave.
- En el panel de zona, cada inmueble muestra «Amenaza 0,80 (estructural) × 1,25 (clima) = 1,00».
- Los pesos de cada índice son supuestos explícitos en [`src/model/clima.ts`](src/model/clima.ts).

### 02c · Proyección climática a años futuros

En el panel de clima, «Proyección a años futuros» (`src/model/proyeccion.ts`, tests en `src/model/proyeccion.test.ts`):

1. Por cada año completo de NASA POWER (2001–2025) se calculan: lluvia anual, mayor aguacero de 3 días, mayor lluvia de 30 días, temperatura máxima media, racha seca más larga y el **índice medio de cada amenaza** (el mismo índice de la tabla de arriba).
2. **Tendencia de Theil–Sen** (mediana de las pendientes entre todos los pares de años): no la arrastran los años extremos de La Niña (2010–2011) o El Niño (2020–2021).
3. **Mann–Kendall** dice si la tendencia es significativa (90 %) y da el intervalo de la pendiente.
4. El índice proyectado = 0,5 + (cambio de la tendencia entre el último año completo y el año elegido); pasa por el mismo multiplicador (0,6–1,4). Hoy queda en ×1 y la proyección mide solo el cambio.

| Indicador (por década) | Tendencia | ¿Significativa? |
|---|---|---|
| Mayor aguacero de 3 días | +23 mm | Sí |
| Mayor lluvia de 30 días | +78 mm | Sí |
| Racha seca más larga | −22 días | Sí |
| Lluvia anual | +211 mm | No |
| Temperatura máxima media | +0,2 °C | No |

| Año | Inundación | Deslizamiento | Incendio | Críticos (sample) |
|---|---|---|---|---|
| Hoy | ×1,00 | ×1,00 | ×1,00 | 45 |
| 2050 | ×1,07 (0,99–1,14) | ×1,08 (1,00–1,15) | ×0,98 (0,92–1,05) | 58 |

Limitación: es una extrapolación de la historia local, no un escenario de emisiones (IPCC / IDEAM). La gráfica muestra la banda de confianza y la tabla marca qué tendencias son significativas. El asistente de IA local también responde con esta proyección (herramienta `proyeccion_clima`).

### 02d · Alertas tempranas y reportes ciudadanos (prototipos)
- **Regla de alerta** ([`src/model/alertas.ts`](src/model/alertas.ts)):
  - Una amenaza entra en alerta cuando su multiplicador climático es ≥ 1,15 (**naranja**) o ≥ 1,3 (**roja**), es decir, cuando la lluvia o la sequía están muy por encima de lo normal.
  - Se avisa a los barrios con inmuebles en riesgo **alto o crítico** para esa amenaza, ordenados por críticos y personas.
  - Se genera un mensaje con recomendaciones y la línea 123. **No envía mensajes**: prepara a quién avisar y el texto.
- **Reportes ciudadanos** ([`src/data/reportes.ts`](src/data/reportes.ts)):
  - Tipos: arroyo creciendo, calle inundada, grieta, deslizamiento, humo o fuego, vivienda en peligro.
  - Se guardan solo en el navegador (localStorage), sin servidor ni datos personales.
  - No cambian el puntaje: marcan la zona para inspección.

### 03 · Plan por zona
**Regla de medida.** Cada barrio recibe una medida según el factor que domina su riesgo:

| Medida | Cuándo | Efecto declarado |
|---|---|---|
| **Reubicar** | Deslizamiento con A ≥ 0.7 y ≥ 35% de informalidad (o ≥ 30% de críticos), o viviendas informales sobre el cauce (A ≥ 0.85). Solo se reubican los inmuebles **críticos**; el resto de la zona se mitiga. | −95% de exposición |
| **Mitigar** | Amenaza alta (A ≥ 0.55): canalización de arroyos (o mantenimiento del canal si ya está canalizado: campo opcional `arroyo` de cada manzana), muros de contención, limpieza de lotes y franjas cortafuego | Amenaza −55% (inundación), −45% (deslizamiento), −60% (incendio); Vf −15% |
| **Comunicar** | Amenaza media con vulnerabilidad social alta: alerta temprana, simulacros, plan comunitario | Vs −40% |
| **Vigilar** | Amenaza baja | Solo monitoreo |

**Orden de intervención.** Las zonas se ordenan por *personas-equivalentes en riesgo* = Σ (riesgo/100 × personas). Primero va donde más gente está en más peligro.

**Presupuesto.** Con un slider se fija el presupuesto. Las zonas se financian en orden estricto de prioridad hasta que la siguiente no alcance (no se salta a zonas menos prioritarias más baratas; así más presupuesto nunca da peor resultado), con costos referenciales **por hogar**: reubicar $180 M, mitigar $6 M, comunicar $0,15 M COP. Son supuestos del equipo, **por verificar** (`docs/investigacion/costos.md`); como referencia, el tope de la VIS en Barranquilla es 150 SMMLV (Decreto 1467 de 2019), ≈ $263 M con el mínimo de 2026. En los datos reales cada punto es una manzana (≈ 39 hogares en promedio), así que el costo se multiplica por sus hogares. Las zonas en vigilar sin críticos no consumen presupuesto. En el ranking, una línea marca «Hasta aquí alcanza el presupuesto».

**Ningún crítico queda solo vigilado.** Si una zona recibe vigilar o comunicar pero tiene inmuebles críticos, esos críticos reciben **mitigación puntual**, y su costo suma al de la zona.

**Ejecutar plan.** El botón recalcula el riesgo con las medidas aplicadas y muestra:
- **cuántos críticos bajan de nivel** (pregunta 2),
- la inversión y el porcentaje de reducción de personas en riesgo,
- el mapa antes y después.

Se puede exportar el plan completo en CSV.

**Financiamiento mixto** ([`src/model/financiamiento.ts`](src/model/financiamiento.ts)). El costo de cada medida en el plan se reparte con una mezcla propuesta:
- **Mitigar:** 30% valorización, 35% banca de desarrollo, 20% fondo distrital y presupuesto, 15% APP y privados.
- **Reubicar:** 50% subsidio de vivienda, 20% cajas de compensación, 15% constructoras y hogar, 15% Fondo Adaptación y cooperación.
- **Comunicar:** 70% aseguradoras, operadores y RSE; 30% Distrito.

Las pérdidas evitadas se estiman con la referencia internacional de 4:1.

> Todos los porcentajes y costos son **supuestos explícitos**, visibles en la UI («Escenario» → «Supuestos del modelo») y editables en [`src/model/measures.ts`](src/model/measures.ts).

---

## 3. Datos

| Capa | Fuente | Estado |
|---|---|---|
| Inmuebles | Manzanas censales DANE (MGN 2018 + CNPV 2018), con pisos y tipologías de los edificios OSM | ✅ Generado: 7.812 manzanas en `public/data/real/inmuebles.geojson` (5,7 MB) |
| Hogares y vulnerabilidad social | DANE CNPV 2018 por manzana (MGN) + IPM por manzana | ✅ Generado |
| Inundación | **Mapa oficial de amenaza del POT** (U-11, Decreto 0893/2024) vía `miciudad` | ✅ Oficial (localizada en corredores de arroyo) |
| Deslizamiento | **Mapa oficial de remoción en masa del POT** (U-10); pendiente del DEM como respaldo | ✅ Oficial |
| Incendio | Focos de calor NASA FIRMS + cobertura vegetal (ESA WorldCover), atenuado. No hay mapa oficial de incendio: la app lo dice en el panel de cada zona de incendio | ✅ Indicativa |
| Arroyos canalizados y sin canalizar | Distrito: zonificación por influencia de arroyos (`riesgos/influencia`) → `arroyos_estado.geojson` y campo opcional `arroyo` por manzana | ✅ Oficial (contexto: cambia la razón de la medida, no la fórmula) |
| Áreas en riesgo | Distrito: «Áreas en riesgo» del POT vigente (`riesgos/riesgos`) → campo opcional `riesgo_pot` por manzana | ✅ Oficial (contraste: se muestra al lado del nivel del modelo, no entra en la fórmula) |
| Barrios y localidades | **POT** (U-17, 179 barrios); localidad DANE `NMB_LC_CM` | ✅ Oficial |
| Clima (lluvia, temperatura, humedad, viento) | NASA POWER, diario 2001–2026, punto 10,96 N −74,80 O | ✅ Listo (`scripts/clima_nasa_power.mjs`) |
| **Semilla de demostración** | `scripts/seed.mjs`: 2.780 inmuebles sintéticos en 30 barrios (25 con coordenadas reales del POT) | ✅ Listo |

La app carga `public/data/real/inmuebles.geojson` si existe y, si no, la semilla. El encabezado indica qué fuente se está usando.

### Estado de los datos reales (actualizado)

`scripts/build_data.py` corre de punta a punta y genera `public/data/real/inmuebles.geojson` (**7.812 manzanas habitadas, 1.114.754 personas, 5,7 MB**, bajo el límite de 15 MB) y `public/data/real/barrios.geojson` (**179 barrios oficiales del POT**). También genera `public/data/real/inundacion_pot.geojson` (2.301 zonas oficiales de inundación del U-11, 0,9 MB), que el mapa dibuja como «Zonas que se inundan (POT)» (corredores de arroyo por las calles y ribera): en Barranquilla el arroyo corre por la calle y OSM casi no tiene esos tramos. Se validó contra `src/data/schema.ts` con `python scripts/build_data.py --validate`; el detalle de fuentes, mapeos y licencias está en [`public/data/real/FUENTES.md`](public/data/real/FUENTES.md).

- **Amenazas oficiales del Distrito (POT, Decreto 0893 de 2024).** Inundación (U-11) y remoción en masa (U-10) se toman del servicio `riesgos/amenazas` (`miciudad`), que es la autoridad: una manzana fuera de zona oficial queda con amenaza 0 y **no** se rellena con el proxy raster (que sobre-clasificaba). Inundación por intersección de polígonos con la manzana ampliada 10 m hacia la calle (los corredores de arroyo miden unos 7 m y corren por la vía); deslizamiento por centroide.
- **Incendio** sigue saliendo del raster FIRMS + WorldCover, **atenuado**: solo cuenta con señal ≥ 0,25.
- **Barrios** desde el POT (capa 91, U-17); **localidad** desde el DANE (`NMB_LC_CM`). Respaldo: OSM.
- **Semilla** (`scripts/seed.mjs`) usa el centroide real de **25 de 30 barrios**, leído de `barrios.geojson`.
- **Distribución de amenaza (manzanas):** ninguna 83,5 % · incendio 9,8 % · inundación 3,9 % · deslizamiento 2,8 %. La licuefacción del U-10 no cuenta como deslizamiento, porque es una amenaza sísmica de los suelos de ribera, no de ladera.
- **No disponibles como dato abierto:** microzonificación sísmica de Barranquilla y estudio geotécnico por lote. Se documentan como límite; no se ingieren.
- **Barrio por cercanía:** 177 manzanas (26.326 personas) no caen dentro de ningún polígono de barrio del POT y se asignan al más cercano (`fuente_barrio = POT-U17-cercano`). El panel de zona lo avisa cuando pasa en el 10 % o más de sus manzanas: Villas de San Pablo (71 de 98, 18.552 personas), Las Granjas (38 de 54), Juan Mina, El Pueblo, Siape, Los Ángeles I y El Golfo.
- **Contraste con el Distrito:** 22 de las 31 manzanas críticas caen en «Áreas en riesgo» oficiales, 16 de ellas en riesgo alto o muy alto. Las 9 restantes son de incendio, que el mapa oficial no cubre.
- Verificado con `npm test` (133/133) y `npm run build`.

**Funciona con cualquier dataset.** [`src/data/adapter.ts`](src/data/adapter.ts) normaliza GeoJSON o CSV con nombres de columna distintos, por ejemplo `NOMBRE_BARRIO`, `NIVEL_AMENAZA = "Alta"` o `AMENAZA = "Remoción en masa"`. La carga de archivos nuevos desde la interfaz está en «Próximos pasos».

---

## 4. Arquitectura

```
src/
  data/schema.ts         Esquema interno (Inmueble, niveles, medidas)
  data/adapter.ts        Normaliza cualquier GeoJSON/CSV al esquema
  data/reto.ts           Lectura y limpieza del sample, zonas, resumen de hogares, vías y visitas
  data/importar.ts       Módulo de importación y fusión con validación y conflictos
  data/supabase.ts       Cliente Supabase (Auth + PostgREST con fetch, sin SDK)
  model/risk.ts          Riesgo 0–100 y desglose explicable
  model/measures.ts      Reglas de decisión, efectos y costos
  model/prioritize.ts    Agregación por zona, prioridad, presupuesto y antes/después
  model/evaluacion.ts    Evaluación estadística (Monte Carlo, Spearman, sensibilidad)
  model/clima.ts         Cruce con NASA POWER (acumulados, percentiles, multiplicadores)
  model/proyeccion.ts    Proyección climática 2030–2050 (Theil–Sen y Mann–Kendall)
  model/temporadas.ts    Alertas por temporada climática (seca / lluvias)
  model/costeoReto.ts    Costeo con costos_referencia.csv
  model/lluvia.ts        Alerta temprana por lluvia horaria sobre umbral
  model/agendamiento.ts  Agente determinista de canal (Ley 1581, estrato, SISBÉN, riesgo)
  model/chatCampo.ts     Respuestas naturales del chat de campo + conexión opcional a QVAC
  ia/qvac.ts             Cliente local de QVAC (Qwen3 4B, OpenAI-compatible con streaming)
  ia/herramientas.ts     Herramientas del asistente de planeación sobre el modelo determinista
  components/Map.tsx           Mapa MapLibre (hexágonos, puntos, calor/cauces, POT, 3D)
  components/VistaCampo.tsx    Vista minimalista del Funcionario de Campo (por inmueble/zona + chat)
  components/VistaPublica.tsx  Consulta ciudadana (/consulta, búsqueda por calle/barrio + mapa)
  components/Asistente.tsx     Panel flotante del Asistente IA local (QVAC)
  components/ZonePanel.tsx     Detalle de zona e inmueble + registro de visitas
  components/KeyAnswers.tsx    Tarjetas de las dos preguntas y desglose «Qué mejoró»
  components/ClimaPanel.tsx    Calendario climático y proyección a años futuros
  components/Login.tsx         Pantalla de acceso de funcionario (Supabase Auth + modo prueba)
  App.tsx                Orquestador principal con code-splitting (React.lazy + Suspense)
api/                     Servicio REST en FastAPI (/api/v1/*, Swagger en /docs) sobre Supabase
public/marca/            Logos vectoriales oficiales Previene Quilla (claro/oscuro/icono)
public/data/reto/        Sample oficial del reto (+ hogares_resumen.csv público)
public/data/real/        Datos abiertos reales de Barranquilla (DANE, POT, NASA, OSM)
data/privado/            hogares.csv con filas por hogar: NO se publica (solo tests y semilla)
supabase/
  migrations/            Esquema con RLS (funcionarios, hogares, hogares_resumen, visitas, envios_alerta, citas)
  seed.sql               Los 1.220 hogares del sample
  instalar.sql           Migración completa + semilla en un solo archivo para SQL Editor
docs/                    Entregables, evaluación, análisis causal, QVAC, PDF jurado y bitácoras
scripts/                 seed.mjs, build_data.py, clima_nasa_power.mjs y generadores de entregables
```

**Stack:** Vite 8 (Rolldown) · React 19 · TypeScript 7 · MapLibre GL 6 (CARTO Positron claro por defecto + Dark Matter en modo oscuro, sin API key) · Vitest 5 · Supabase (Postgres + Auth + RLS) · FastAPI (`api/`) · QVAC + Holesail (IA local). El modelo corre en el cliente; Supabase guarda lo protegido (`hogares`, `visitas`, `envios_alerta`, `citas`). Se despliega como sitio estático en Vercel.

### Base de datos (Supabase) y privacidad

- **Proyecto:** `miclpsqgufsnvmuoqtzk` (`https://miclpsqgufsnvmuoqtzk.supabase.co`).
- **Dos roles separados:** la **consulta ciudadana** vive en `/consulta` (sin cuenta, solo agregados por barrio); la herramienta interna (`/` y `?vista=campo`) siempre pide acceso de **funcionario** (sesión Supabase o acceso de prueba en un clic).
- **Ley 1581 de 2012:** las filas por hogar (teléfono enmascarado, canal, autorización) solo se leen con sesión real de funcionario (RLS). Al público solo llega `hogares_resumen` (tabla agregada de solo lectura), que produce los mismos puntajes (verificado en `src/data/reto.test.ts`).
- **Mensajes y citas:** las notificaciones digitales solo se permiten para hogares con `acepta_notificaciones = true`; las citas quedan en `public.citas` y los envíos en `public.envios_alerta`. Todo envío es simulado con teléfonos ficticios del sample.
- **Estado:** instalado y cargado (1.220 hogares). Security Advisor de Supabase sin errores ni avisos; sin sesión, las tablas protegidas responden `401`.
- **Instalar en un proyecto nuevo:** pegar `supabase/instalar.sql` en Supabase → SQL Editor → Run. Crear la cuenta del funcionario en Authentication (con el registro abierto apagado) y autorizarla:
  `insert into public.funcionarios (user_id) select id from auth.users where email = '<correo>';`
- **Sin Supabase** (sin variables o sin internet) la app funciona igual con datos estáticos y acceso de prueba, sin filas de hogares.

### Correr localmente

**Guía paso a paso desde cero** (requisitos, IA local, Supabase, API y problemas frecuentes): [`GUIA-INSTALACION.md`](GUIA-INSTALACION.md).

```bash
npm install
cp .env.example .env.local   # y pon la clave publicable (sb_publishable_…) de Supabase
npm run seed      # genera public/data/seed/inmuebles.geojson
npm run dev       # http://localhost:5173
npm test          # tests del modelo y del sample del reto
npm run entregables  # regenera hogares_resumen.csv, supabase/seed.sql y docs/entregables/
npm run build     # build de producción en dist/
```

Requiere Node 22.12 o superior. En Vercel, configura `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY`; pasos completos en [docs/DESPLIEGUE-VERCEL.md](docs/DESPLIEGUE-VERCEL.md). Nunca uses la clave secreta (`sb_secret_…`) ni la contraseña de la base de datos en el frontend.

---

## 5. Equipo

Luis, Maxy, Ronaldo, Steven y Pimienta. El reparto de tareas por integrante, las ramas y el cronograma están en [`docs/equipo.md`](docs/equipo.md); el registro de cada uno, en [`docs/bitacora/`](docs/bitacora/). El paquete de entrega se describe en [`docs/ENTREGA.md`](docs/ENTREGA.md).

---

## 6. Próximos pasos
- Calibrar los costos referenciales de la vista Barranquilla con obras reales del SECOP.
- Conectar a la interfaz el módulo de importación con IA local (`src/data/importar.ts` + `src/ia/importarIA.ts`) para ingestar nuevos catastros/censos sin código.
- Empaquetar capas pesadas del POT en **PMTiles** y habilitar modo **PWA offline-first** para brigadas de campo en zonas sin señal.
- Exportar el plan en PDF para la Oficina de Gestión del Riesgo e integrar pronóstico meteorológico a 72 h (Open-Meteo / IDEAM).
