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
| **Bonus** | Alerta por lluvia sobre el umbral de cada zona, con envío simulado por canal; ficha imprimible para la familia; costeo con `costos_referencia.csv` y comparación mitigar vs. reubicar; detección de construcciones nuevas con control de la ocupación; **vista minimalista de Funcionario de Campo** (`?vista=campo`) con agendamiento **por inmueble y por zona**, agente determinista de canal (Ley 1581 + estrato + SISBÉN + riesgo), persistencia en `public.citas` (Supabase) y **chat interactivo simulado** (WhatsApp, SMS, llamada o visita presencial con número del sample, bot escribiendo y respuesta afirmativa/negativa con reagendamiento); **API REST en FastAPI** (`api/`) sobre Supabase |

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
| **01 · Mapa interactivo** | Los 179 barrios oficiales del POT (capa U-17) se pintan según su riesgo promedio, así que ninguna zona queda en blanco: el único sin manzanas censadas (Villa San Carlos II) se marca como «sin datos». Encima va cada manzana expuesta, coloreada por nivel y con tamaño según sus personas. Las zonas se rotulan con su orden de prioridad. |
| **02 · Riesgo explicable** | Puntaje de 0 a 100 por inmueble: **Riesgo = 100 × Amenaza × (peso · Vul. física + peso · Vul. social)**. Al hacer clic en un inmueble se ve su fórmula con números reales, qué factor pesa más y **de dónde sale cada dato** (oficial, dato abierto o estimado, con el código DANE de la manzana). Además se **contrasta con el mapa oficial de «Áreas en riesgo» del Distrito**: 22 de las 31 manzanas críticas caen en un área en riesgo oficial, 16 de ellas en riesgo alto o muy alto. |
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
| **Mitigar** | Amenaza alta. Se baja en la fuente: canalización de arroyos, muros de contención, limpieza de lotes y franjas cortafuego. Si el arroyo de la zona ya está canalizado según el Distrito, se propone mantenimiento del canal y no una canalización nueva. |
| **Comunicar** | Amenaza media con hogares muy vulnerables: alerta temprana, simulacros y plan comunitario. |
| **Vigilar** | Amenaza baja: monitoreo comunitario, sin costo para el plan (la app lo marca «Monitoreo sin costo»). |

**Por qué.** Cada zona trae su razón escrita en lenguaje simple, sin fórmulas. Por ejemplo: *«Ladera muy inestable y 54% de las viviendas son informales: una obra no garantiza la seguridad. Se reubican los hogares en riesgo crítico y el resto de la zona se protege con obras»*. Los números de cada factor están en el panel de la zona.

### Pregunta 2: ¿Cuántos inmuebles críticos bajarían de nivel?

1. Se fija un **presupuesto** como porcentaje de lo que costaría atender todo, con atajos de 10, 25, 50 y 100%. La app dice para cuántas zonas alcanza y cuánto cuesta la siguiente.
2. La herramienta financia las zonas en orden estricto de prioridad hasta que la siguiente no alcance. Así más presupuesto nunca da peor resultado.
3. Al pulsar **«Ejecutar plan»** aplica a cada inmueble el efecto de su medida y recalcula el riesgo. Por ejemplo, mitigar una inundación baja la amenaza 55% y comunicar baja la vulnerabilidad social 40%.
4. Muestra cuántos críticos bajan de nivel, la inversión, el porcentaje de personas en riesgo que se reduce y el mapa antes y después.

Con los **datos reales** (7.812 manzanas del censo DANE 2018, amenazas oficiales del POT) hay **31 manzanas críticas, con 4.254 personas**. Atender todo costaría ≈ $120,6 mil M (costos referenciales). La primera zona, Villas de San Pablo, cuesta $35,3 mil M; por eso con 10 % o 25 % no se financia ninguna, y la app arranca en el primer atajo que sí la cubre (50 %). La Pregunta 1 muestra igual las 3 zonas prioritarias, porque el orden no depende del presupuesto.

| Presupuesto | Zonas | Críticas que bajan de nivel | Personas que salen de crítico | Personas en riesgo |
|---|---|---|---|---|
| 10% ($12,1 mil M) | 0 | 0 de 31 | 0 | 0% |
| 25% ($30,1 mil M) | 0 | 0 de 31 | 0 | 0% |
| **50% ($60,3 mil M)** | **6** | **11 de 31** | **1.218** | **−15%** |
| 100% ($120,6 mil M) | 51 | 31 de 31 | 4.254 | −37% |

Con la semilla sintética (si no está el GeoJSON real) y 25% del presupuesto: 3 zonas, 40 de 89 críticos bajan de nivel y −14% de personas en riesgo. Cifras calculadas el 9 dic. 2026 con los pesos por defecto, año normal y todas las amenazas.

### El clima real cambia el plan (NASA POWER)
La amenaza de cada inmueble es **estructural** (dónde está). El **clima es el detonante**: con 25 años de datos diarios de NASA POWER para Barranquilla (lluvia, temperatura, humedad y viento, 2001–2026), la herramienta ajusta la amenaza según la fecha:
- **Inundación** sube con la lluvia de los últimos 3 días (crecientes súbitas de los arroyos).
- **Deslizamiento** sube con la lluvia acumulada de 30 días (suelo saturado en la ladera).
- **Incendio** sube con la racha de días secos, el calor y el aire seco.

Se elige la temporada con tres botones: **Año normal**, **Lluvias** (el mes más lluvioso, octubre típico, 233 mm) y **Sequía** (el mes más seco, marzo típico). En «Elegir otro mes o una fecha real» están las barras de lluvia mensual, una fecha exacta y los atajos «Peor aguacero» y «Más reciente». El plan y el ranking se recalculan solos.

**Proyección a años futuros (2030, 2035, 2040, 2050).** Con la tendencia de los 25 años completos (2001–2025), el aguacero más fuerte de 3 días sube **+23 mm por década** y la lluvia máxima de 30 días **+78 mm por década** (ambas significativas, Mann–Kendall 90 %); la racha seca más larga se acorta 22 días por década. Proyectado a **2050**: inundación ×1,07 y deslizamiento ×1,08, y los inmuebles críticos pasan de **45 a 58** con el mismo sample. Es una extrapolación estadística (Theil–Sen), no un escenario oficial del IDEAM; detalle en «02c · Proyección climática».

### Alertas y reportes ciudadanos (prototipos)
- **¿A quién avisar?** Cuando el clima real supera lo normal, la app dice qué barrios y cuántas personas hay que alertar, y deja listo el mensaje para la comunidad. Con el peor aguacero registrado (30 de abril de 2026, 316 mm en 3 días): la amenaza sube 39 %. Hay alerta roja por inundación en 15 barrios (5.356 personas en manzanas de riesgo alto o crítico) y por deslizamiento en 22 barrios (25.979 personas), porque el suelo queda saturado tras 375 mm en 30 días.
- **Reportes ciudadanos.** Cualquiera marca en el mapa un arroyo creciendo, una grieta o humo. El reporte aparece en la zona para que se inspeccione. Es una demostración: se guarda solo en el navegador.

### ¿Quién paga? Financiamiento mixto
No se le pide todo a la Alcaldía. En el paso 3, la app reparte el costo del plan elegido entre **público directo**, **banca de desarrollo y cooperación** (BID, FDN, Fondo Adaptación), **beneficiarios** (valorización, que ya pagó arroyos en Barranquilla) y **privado** (APP, operador de alcantarillado, cajas de compensación, aseguradoras).

Con el plan completo (≈ $1,1 billones), solo ≈ 28% sale del presupuesto público. Prevenir ahorra ≈ $4 por cada $1 invertido (NIBS 2019; Banco Mundial 2019).

Como la app **mide el resultado** (críticos que bajan de nivel), permite **pagar por resultados**: Colombia hizo el primer bono de impacto social de un país en desarrollo en 2017. Y su índice de lluvia de NASA POWER podría activar un **seguro paramétrico**. Detalle, fuentes y lo que falta verificar en [`docs/financiamiento.md`](docs/financiamiento.md).

### Lo que nos diferencia
- **Sirve para decidir, no solo para mostrar.** Moviendo el presupuesto o el peso entre lo físico y lo social, el plan se recalcula al instante. El jurado o la Alcaldía pueden probar sus propios criterios.
- **Transparente.** Pesos, efectos y costos son supuestos visibles en la app y documentados. Nada es una caja negra.
- **Funciona con cualquier dato.** Acepta GeoJSON o CSV con columnas distintas, así que se pueden cargar datos oficiales sin tocar código.
- **Datos abiertos reales.** El script cruza el censo del DANE 2018 por manzana (7.812 manzanas habitadas), edificios de OpenStreetMap, las **amenazas oficiales del POT** (inundación U-11 y remoción en masa U-10), elevación del terreno, focos de calor de la NASA y cobertura vegetal.
- **IA soberana:** el asistente corre con QVAC en hardware del Distrito, sin APIs en la nube; los datos de los hogares nunca salen del equipo.
- **Rápido y sin dependencias:** web estática, sin servidor, publicable en Vercel con un link.

### Estado actual
**Documentos para el jurado (9 dic.):** [`docs/Previene-Quilla-respuestas-evaluacion.pdf`](docs/Previene-Quilla-respuestas-evaluacion.pdf) responde punto por punto los criterios del reto y del track QVAC (fuente editable en `docs/pdf/respuestas-evaluacion.html`, se exporta con Edge o Chrome «Imprimir a PDF»). Análisis de datos y líneas causales: [`docs/analisis-datos.md`](docs/analisis-datos.md). Importación de datos nuevos con IA local (lista, sin conectar a la interfaz): [`docs/importacion-datos.md`](docs/importacion-datos.md).

- ✅ **App completa y funcionando (132 tests en verde):** identidad visual **Previene Quilla** (logo vectorial claro/oscuro en `public/marca/`), dos vistas principales independientes (**Planeación del riesgo** y **Funcionario de campo** en `?vista=campo`), tema claro por defecto (Positron) con selector Claro/Oscuro, **code-splitting por vista con `React.lazy` + `Suspense`** (`index.js` reducido −56 % a **99,8 kB**, 33,8 kB gzip; `/consulta` y `?vista=campo` no descargan MapLibre GL hasta abrir el mapa) y **responsive revisado en todas las pestañas** (`content-visibility: auto` y `overscroll-behavior: contain`), mapa optimizado (carga bajo demanda y caché en memoria para GeoJSON pesados del POT, `preconnect` a CARTO y escape HTML contra DOM XSS) aislado a Barranquilla con **179 barrios oficiales (POT U-17)** y 3 modos (**Hexágonos**, **Puntos**, **Calor y cauces**), presupuesto editable por monto o porcentaje siempre a la vista, amenaza y calendario climático NASA POWER (con proyección a años futuros) plegados en «Escenario», detalle inmediato por inmueble al hacer clic, desglose «Qué mejoró» al ejecutar el plan y exportación CSV. **Interfaz sobria (9 dic.):** panel izquierdo plegable, «Metas» como desplegable, peso Vf/Vs y supuestos dentro de «Escenario», panel de zona minimalista con «Mostrar detalle del plan», y al ejecutar el plan una tarjeta de resultado más una tarjeta encima de cada zona atendida. **Alertas por temporada** (`src/model/temporadas.ts`): panel «Temporada» con mensaje por zona y herramienta `alertas_temporada` del asistente QVAC. **Consulta ciudadana (`/consulta`):** buscador grande por barrio, calle o carrera (sin exponer direcciones individuales), botón **Desplegar mapa** junto al buscador (mapa cargado bajo demanda), modo claro/oscuro, responsive móvil y recomendaciones en letra grande (Atkinson Hyperlegible Next). **Roles (reto: dos roles con accesos distintos):** la herramienta interna (`/` y `?vista=campo`) siempre pide acceso de funcionario («Entrar como funcionario de prueba» en un clic o Supabase Auth); las filas de hogares solo llegan con sesión real (RLS). **Funcionario de campo minimalista:** selector **`Por inmueble` | `Por zona`** (agendamiento individual, en lote o de toda una zona por críticos, sin visita previa o pendientes), historial real de **`fecha_ultima_visita`** del sample (620 ya visitados y 290 sin visita previa con filtro directo), agente determinista de canal que respeta Ley 1581, y **chat interactivo simulado** estilo WhatsApp/SMS/llamada/presencial usando el número del sample, con indicador del bot escribiendo, distinción entre primera visita y seguimiento, y simulación de respuesta del hogar (confirmación inmediata, negativa con reagendamiento editable o escalamiento al canal de respaldo).
- ✅ **Sample del reto 100% ubicado en barrios reales:** los 910 inmuebles limpios (14 zonas) caen al 100% dentro de barrios reales de Barranquilla (`public/data/reto/ubicacion_barranquilla.json`).
- ✅ **Supabase + FastAPI (`api/`):** base instalada en `miclpsqgufsnvmuoqtzk` con 1.220 hogares, `visitas`, `envios_alerta` y `citas` protegidas por RLS (`privado.es_funcionario()`), más servicio FastAPI (`/api/v1/*`, Swagger en `/docs`) y agente determinista de recomendación de canal para citas de campo.
- ✅ **IA 100 % local con QVAC (track QVAC by Tether):** «✦ Asistente IA local» con Qwen3 4B corriendo en el portátil (`npm run ia`, servidor QVAC compatible con OpenAI). Responde sobre el plan usando el modelo de la app como herramientas (no inventa cifras) y se comparte P2P con **Holesail** (Pears) a equipos de campo. Arquitectura, ruta de datos e instalación: [`docs/qvac.md`](docs/qvac.md).
- ✅ **Datos reales de Barranquilla:** 7.812 manzanas DANE 2018 con amenazas oficiales del POT (U-10/U-11) y barrios U-17.
- ⏳ Pendiente: conectar Vercel al repo desde `main`, verificar cifras finales del pitch y ensayar la demo antes del congelamiento del 10 de diciembre a la 1:00 p. m.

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

**Identidad visual:** una sola familia tipográfica, Archivo (Google Fonts; sin internet se usa la del sistema). Va condensada y pesada en titulares y cifras, de ancho normal en el texto, siempre en minúscula de oración. Usa los colores del hackathon (navy, verde, amarillo) y curvas de nivel tenues de fondo. La pieza distintiva es una **regla de nivel** junto a la Pregunta 2, como las que miden los arroyos: el agua marca las manzanas críticas que quedan y baja al ejecutar el plan. En el celular el mapa va primero, luego las dos preguntas y después el panel.

**Panel lateral en tres pasos**, con preguntas simples:
1. **¿Qué temporada?** Año normal / Lluvias / Sequía, o un mes o una fecha real.
2. **¿Qué amenaza?** Todas / Inundación / Deslizamiento / Incendio. Una sola opción a la vez, con el número de manzanas expuestas a cada una.
3. **¿Cuánto presupuesto hay?** En porcentaje del costo total, con lo que alcanza.

Debajo está el **orden de intervención**, con buscador de barrio, filtro por localidad y exportación a CSV. Los pesos, la carga de archivos y los supuestos están en «Ajustes avanzados».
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
- El peso `w` entre lo físico y lo social se ajusta en «Ajustes avanzados» («¿Qué pesa más? Estado de la vivienda ↔ Condición del hogar»).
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

### 02c · Alertas tempranas y reportes ciudadanos (prototipos)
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

> Todos los porcentajes y costos son **supuestos explícitos**, visibles en la UI («Ajustes avanzados y supuestos») y editables en [`src/model/measures.ts`](src/model/measures.ts).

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
- Verificado con `npm test` (67/67) y `npm run build`.

**Funciona con cualquier dataset.** [`src/data/adapter.ts`](src/data/adapter.ts) normaliza GeoJSON o CSV con nombres de columna distintos, por ejemplo `NOMBRE_BARRIO`, `NIVEL_AMENAZA = "Alta"` o `AMENAZA = "Remoción en masa"`. Desde la UI se puede cargar un archivo nuevo en «Ajustes avanzados» → «⬆ Cargar otros datos».

---

## 4. Arquitectura

```
src/
  data/schema.ts        Esquema interno (Inmueble, niveles, medidas)
  data/adapter.ts       Normaliza cualquier GeoJSON/CSV al esquema
  model/risk.ts         Riesgo 0–100 y su desglose explicable
  model/measures.ts     Reglas de decisión, efectos y costos de las medidas
  model/prioritize.ts   Agregación por zona, prioridad, presupuesto y antes/después
  model/clima.ts        Cruce con NASA POWER: acumulados, percentiles y multiplicadores por fecha
  components/ClimaPanel.tsx  Selector de escenario climático (mes típico, fecha, atajos)
  model/model.test.ts   Tests unitarios (27)
  components/Map.tsx         Mapa MapLibre (barrios, puntos por nivel, insignias de zona, alertas, reportes)
  components/iconos.tsx      Iconos propios (amenaza, medida, reportes) para el mapa y la interfaz
  components/KeyAnswers.tsx  Tarjetas de las dos preguntas del reto
  components/ZonePanel.tsx   Detalle de zona y desglose por inmueble
  App.tsx               Estado, controles, ranking, exportación
  data/reto.ts          Lectura y limpieza del sample del reto, zonas, resumen de hogares, visitas
  data/supabase.ts      Cliente Supabase (Auth + PostgREST con fetch, sin SDK)
  data/reto.test.ts     Tests del sample del reto
  model/costeoReto.ts   Costeo con costos_referencia.csv
  model/lluvia.ts       Alerta temprana por lluvia sobre el umbral de cada zona
  components/Login.tsx       Acceso de funcionario (Supabase Auth)
  components/AlertaLluvia.tsx  ¿A quién avisar? + envío simulado con auditoría
public/data/reto/       Sample oficial del reto (+ hogares_resumen.csv, agregado y público)
data/privado/           hogares.csv con filas por hogar: NO se publica (tests y semilla)
supabase/
  migrations/           Esquema con RLS (funcionarios, hogares, hogares_resumen, visitas, envios_alerta)
  seed.sql              Los 1.220 hogares del sample
  instalar.sql          Migración + semilla en un solo archivo para el SQL Editor
docs/
  bitacora/             Registro de cambios por rol (uno por integrante)
  investigacion/        Costos, efectividad de las medidas, caso de uso y respaldo de la demo
  arquitectura-demo.md  Propuesta de arquitectura y flujo para la presentación
  motor-decisiones.md   Explicación técnica del modelo y sus límites
bot/                    Diseño y contratos del servicio de alertas (sin código ejecutable)
AGENTS.md               Reglas de trabajo para agentes de IA (CLAUDE.md y GEMINI.md lo importan)
scripts/
  seed.mjs              Generador de datos semilla
  build_data.py         Pipeline de datos reales → public/data/real/
```

**Stack:** Vite · React 19 · TypeScript · MapLibre GL (basemap CARTO Dark Matter, sin API key) · Vitest · Supabase (Postgres + Auth + RLS). El modelo corre en el cliente; Supabase solo guarda lo protegido (hogares, visitas, auditoría de alertas). Se despliega como sitio estático en Vercel.

### Base de datos (Supabase) y privacidad

- **Proyecto:** `miclpsqgufsnvmuoqtzk` (`https://miclpsqgufsnvmuoqtzk.supabase.co`).
- **Dos roles:** consulta pública (sin cuenta: zonas y agregados) y funcionario (inicia sesión; ve inmuebles, hogares, registra visitas y envía alertas).
- **Ley 1581 de 2012:** las filas por hogar (teléfono enmascarado, canal, autorización) solo se leen con sesión de funcionario (RLS). Al público solo llega `hogares_resumen` (tabla de solo lectura), agregado por inmueble; da los mismos puntajes que las filas completas (test en `src/data/reto.test.ts`).
- **Mensajes** solo a hogares con `acepta_notificaciones = true`; cada envío queda en `envios_alerta` (quién, cuándo, cuántos, canal). El envío es simulado: los teléfonos del sample son ficticios.
- **Estado:** instalado y cargado (1.220 hogares). Security Advisor de Supabase sin errores ni avisos; sin sesión, las tablas protegidas responden 401.
- **Instalar en un proyecto nuevo:** pegar `supabase/instalar.sql` en Supabase → SQL Editor → Run. Crear la cuenta del funcionario en Authentication (con el registro abierto apagado) y autorizarla:
  `insert into public.funcionarios (user_id) select id from auth.users where email = '<correo>';`
- **Sin Supabase** (sin variables o sin internet) la app sigue funcionando con los datos estáticos y el funcionario entra en modo demo, sin filas de hogares.

### Correr localmente

```bash
npm install
cp .env.example .env.local   # y pon la clave publicable (sb_publishable_…) de Supabase
npm run seed      # genera public/data/seed/inmuebles.geojson
npm run dev       # http://localhost:5173
npm test          # tests del modelo y del sample del reto
npm run entregables  # regenera hogares_resumen.csv, supabase/seed.sql y docs/entregables/
npm run build     # build de producción en dist/
```

Requiere Node 22.12 o superior. En Vercel, configura `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY`. Nunca uses la clave secreta (`sb_secret_…`) ni la contraseña de la base de datos en el frontend.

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
| **Luis** | Modelo de riesgo, integración, tests y **diseño del mapa** | `src/model/*`, `src/data/*`, `src/components/Map.tsx`, estilos del mapa en `src/styles.css` |
| **Ronaldo** | Datos reales | `scripts/*`, `public/data/*` |
| **Maxy** | Funcionalidad del frontend, **diseño visual y UX (salvo el mapa)**, rendimiento y deploy | `src/App.tsx`, `src/components/*` (menos `Map.tsx`), `src/styles.css` (menos los estilos del mapa), `index.html`, `vite.config.ts`, `package.json`, configuración de Vercel |
| **Steven** | Validación, contenido y pitch | `docs/pitch.md`, `docs/jurado.md`, `README.md` (sección 1) |
| **Pimienta** | Investigación de referencias y plan de respaldo | `docs/investigacion/*`, `public/data/referencia/*` |

#### Luis · Modelo, integración, tests y diseño del mapa
- [x] Revisar pesos y umbrales en `src/model/risk.ts`. Con datos reales, ¿quedan pocos o demasiados críticos? Ajustar con criterio y documentarlo.
- [ ] Calibrar efectos y costos de cada medida en `src/model/measures.ts` con referencias reales (costo de canalización por km, subsidio de reubicación, VIS).
- [x] Revisar las reglas de `decidirMedida`: casos borde y textos de «por qué» claros para el jurado.
- [x] Integrar el GeoJSON real de Ronaldo y ajustar `src/data/adapter.ts` si cambian las columnas.
- [x] Agregar tests por cada ajuste en `src/model/model.test.ts`.
- [ ] Revisar y unir los PR del equipo.

**Tests** (`src/model/model.test.ts`, `npm test`)
- [x] Ampliar los tests del modelo: cada regla de `decidirMedida`, cada efecto de medida y los umbrales de nivel.
- [x] Tests del adapter con archivos reales: GeoJSON de Ronaldo, CSV con `;` y comas decimales, columnas faltantes o vacías. *(El GeoJSON real se prueba en `src/data/datos.test.ts`: esquema exacto, tipos, rangos, fuentes y campos opcionales `arroyo` y `riesgo_pot`.)*
- [x] Test de invariantes del plan con los datos reales: los conteos cuadran, el riesgo nunca sube, presupuesto 0 → nada cambia, más presupuesto → nunca menos críticos que bajan, y el gasto nunca supera el presupuesto. *(En `src/data/datos.test.ts`, con 0 %, 10 %, 25 %, 50 %, 75 % y 100 % del costo total.)*
- [x] Prueba completa en el navegador antes de cada PR grande: cargar app → «Ejecutar plan» → seleccionar zona → clic en inmueble → mover sliders → exportar CSV → cargar archivo. *(9 dic.: todo verificado. El CSV, capturado en el navegador, da 178 zonas y 15 columnas con totales iguales al plan. «Cargar otros datos» acepta el GeoJSON semilla y un CSV con `;` y coma decimal; un JSON roto o vacío muestra error y conserva los datos anteriores.)*
- [ ] Probar el deploy de Vercel en otro computador y en celular el 10 de diciembre en la mañana.

**Diseño visual y UX** (`src/components/*`, `src/styles.css`) · *desde el 9 de diciembre lo decide Maxy; Luis conserva el mapa*
- [x] Sistema visual: paleta, tipografía, espaciados y jerarquía coherentes con la marca del hackathon (navy, verde, amarillo). *(Archivo como única familia, minúscula de oración, regla de nivel en la Pregunta 2.)*
- [x] Tarjetas de las dos preguntas: que se lean en 3 segundos desde el fondo de la sala.
- [x] Ranking, panel de zona y controles (presupuesto, pesos, amenazas): claridad, estados hover y selección, microinteracciones. *(Más la fuente de cada amenaza en el panel y el contraste con el mapa oficial del Distrito.)*
- [x] Flujo de la demo: que el recorrido «ver ranking → elegir zona → clic en inmueble → Ejecutar plan» sea obvio sin explicarlo.
- [x] Responsive: proyector (1280×720), laptop y celular. Que el panel de zona no tape el mapa. *(Proyector y celular listos: en celular el mapa va antes del panel.)*
- [x] Estados de carga, vacío y error con diseño propio.
- [ ] Accesibilidad básica: contraste, tamaños mínimos y foco con teclado. *(Foco visible listo.)*

**Diseño del mapa** (`src/components/Map.tsx`)
- [x] Estilo del mapa base, colores por nivel, tamaño y opacidad de los puntos, y rótulos de zona legibles en el proyector.
- [x] Animación de «Ejecutar plan»: transición de colores en el mapa, no solo en las tarjetas.
- [x] Dibujar polígonos de barrios (cuando Ronaldo los tenga) y resaltar la zona seleccionada.
- [x] Tooltip al pasar el mouse sobre un inmueble (nivel y puntaje).
- [x] Leyenda clara y, si da tiempo, una capa opcional por tipo de amenaza. *(Leyenda con iconos de medida y amenaza; cada zona y cada manzana muestran el icono de su amenaza.)*
- [x] Iconos relevantes en el mapa: medida y amenaza por zona, alertas, reportes por tipo, arroyos resaltados.
- [x] Que el efecto de «Ejecutar plan» se note: contorno verde en las zonas del plan, «−X % en riesgo» en su rótulo y cámara hacia ellas en 3D.

**Clima real** (`src/model/clima.ts`, `src/components/ClimaPanel.tsx`)
- [x] Cruzar la amenaza con NASA POWER por fecha: lluvia, calor, humedad y días secos.
- [ ] Validar con eventos reales conocidos (por ejemplo, aguaceros fuertes en Barranquilla) que el índice sube en esas fechas.

#### Ronaldo · Datos reales
- [x] Revisar el pipeline `scripts/build_data.py` (lo arrancamos con IA): correrlo, entender cada paso y corregir lo que falle.
- [x] Verificar que `public/data/real/inmuebles.geojson` cumpla el esquema de `src/data/schema.ts` y pese menos de 15 MB.
- [x] Revisar la calidad: barrios bien asignados, amenazas donde corresponde (arroyos del sur, ladera suroccidental, ribera), sin valores vacíos raros.
- [x] Mejorar `scripts/seed.mjs` con coordenadas reales de barrios, por si los datos reales no alcanzan.
- [x] Documentar fuentes, licencias y supuestos en `public/data/real/FUENTES.md`.

#### Maxy · Funcionalidad del frontend, rendimiento y deploy
- [ ] **Deploy en Vercel** conectado a `main` (cada merge se publica solo) y link probado desde otro computador.
- [ ] Exportar el plan también en **PDF** (hoy solo hay CSV).
- [ ] Carga de archivos: mensajes claros cuando el archivo no sirve y mostrar cuántas filas se leyeron o descartaron.
- [ ] Rendimiento con los datos reales (miles de inmuebles): que mover los sliders no se trabe (memoización, *debounce*).
- [ ] Separar el bundle: cargar MapLibre aparte para que la página abra más rápido (hoy pesa > 500 kB).
- [ ] Guardar en la URL el presupuesto, los pesos y la zona elegida, para compartir un escenario con un link.
- [ ] Diseño visual y UX con libertad (colores, tipografía, layout, tarjetas, paneles, controles), **salvo el mapa** (`Map.tsx` y sus estilos, que siguen con Luis). Verificar en proyector, laptop y celular.
- [ ] Pedirle a Luis cualquier cambio de diseño que necesite tocar el mapa.

#### Steven · Validación, contenido y pitch
- [x] Verificar con fuente y fecha cada dato de la sección 1 (68 barrios, ~300 casas en Nueva Colombia, 9 de 15 arroyos, Salamanca 2024). Quitar lo que no se pueda confirmar.
- [x] Comparar el ranking de la app con la realidad: ¿las zonas #1 a #5 tienen sentido? Reportar a Luis lo que no cuadre.
- [x] Revisar todos los textos de la app (títulos, botones, razones de cada medida, «Supuestos del modelo»): ortografía y claridad para alguien no técnico. Pasar los cambios a Luis (interfaz y razones en `src/model/measures.ts`).
- [x] Escribir `docs/pitch.md` con el guion de 5 minutos y preparar las slides.
- [x] Preparar respuestas para el jurado: «¿de dónde salen los datos?», «¿por qué esos pesos?», «¿cómo lo usaría la Alcaldía?».
- [ ] Ensayar la demo con el equipo y subir el proyecto a DoraHacks antes de las 3:00 p. m. del 10 de diciembre.

#### Pimienta · Investigación de referencias y plan de respaldo
- [x] Documentar la arquitectura propuesta para la demo, el motor de decisiones y el plano del bot en `docs/arquitectura-demo.md`, `docs/motor-decisiones.md` y `bot/`. El desarrollo del bot sigue sin asignar.
- [ ] **Costos reales** para reemplazar los referenciales de `src/model/measures.ts`: canalización de arroyos (por km o por obra: calle 85, Hospital, calles 75–76), muros de contención en ladera, subsidio de reubicación/VIS, campañas de alerta temprana. Con fuente y fecha → `docs/investigacion/costos.md`. Entregar a Luis.
- [ ] **Efectividad de las medidas**: evidencia de cuánto reduce el riesgo cada una (canalización vs. inundación, obras en ladera, sistemas de alerta temprana). Sirve para defender los % del modelo → `docs/investigacion/efectividad.md`.
- [ ] **Capas de referencia oficiales**: lista de arroyos y puntos críticos de la Alcaldía, barrios priorizados del Plan de Laderas, límites de localidades. Si se consiguen como GeoJSON → `public/data/referencia/`. Entregar a Ronaldo.
- [ ] **Caso de uso real**: cómo usaría esto la Oficina de Gestión del Riesgo de Barranquilla (qué decisiones toma hoy, con qué herramientas). Entregar a Steven para el pitch.
- [ ] **Plan de respaldo para la demo**: grabar un video de 2 minutos de la demo funcionando y capturas clave por si falla internet o el proyector. Guardar el link en `docs/investigacion/respaldo.md`.
- [ ] Redactar la ficha del proyecto para DoraHacks (descripción, problema, solución, stack, equipo) y pasársela a Steven para que la suba.

### Entregas entre partes
- **Ronaldo → Luis:** GeoJSON real con el esquema → integración en la app.
- **Luis → Steven:** números finales (ranking, críticos que bajan de nivel) → pitch.
- **Steven → Maxy:** qué se muestra en la demo y en qué orden, y correcciones de texto de la interfaz → ajustes de diseño y UX (las razones de cada medida en `src/model/measures.ts` y el mapa siguen con Luis).
- **Luis ↔ Maxy:** Maxy decide el diseño de toda la app salvo el mapa; Luis mantiene `Map.tsx`, sus estilos y los colores de nivel. Si un cambio de diseño toca el mapa, Maxy se lo pide a Luis.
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
   - Pregunta 1: el top 3 (Villas de San Pablo, El Bosque, Villanueva) y la razón de cada una.
   - Clic en una manzana crítica de Me Quejo: «este 75,5 sale de amenaza 0,85 × vulnerabilidad…, y el mapa oficial del Distrito también la pone en riesgo alto».
   - **Ejecutar plan:** «con $60,3 mil M (el 50 %), 11 de 31 manzanas críticas bajan de nivel y las personas en riesgo bajan 15 %».
   - **Clima:** clic en «Lluvias» → «en temporada de lluvias las manzanas críticas pasan de 31 a 53 (de 4.254 a 8.259 personas); el plan se reordena solo».
   - Mover el presupuesto y el peso social para mostrar que la herramienta sirve para decidir.
3. **(1 min) Cómo funciona:** fórmula, datos abiertos y que acepta cualquier dataset.
4. **(45 s) Impacto y siguiente paso:** integración con la Oficina de Gestión del Riesgo, datos catastrales oficiales y alertas.

---

## 7. Próximos pasos
- Reemplazar la semilla por datos reales y los costos referenciales por costos oficiales.
- Polígonos reales de barrios y manzanas en el mapa.
- Escenarios de La Niña o El Niño y pronóstico (no solo histórico) para anticipar la próxima temporada.
- Exportar el plan en PDF para la Oficina de Gestión del Riesgo.
