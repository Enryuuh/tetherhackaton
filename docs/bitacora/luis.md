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

## 2026-12-10 00:40 · Mapa en blanco tras el code-splitting
- **Qué:** el mapa quedaba con altura 0 (en blanco). Al cargar `Map.tsx` aparte, `maplibre-gl.css` llega después de `styles.css` y su `.maplibregl-map { position: relative }` pisaba `.map { position: absolute }`. Se sube la especificidad: `.map-wrap > .map.maplibregl-map`.
- **Por qué:** con el mapa en blanco no hay demo.
- **Archivos:** `src/styles.css` (bloque «Mapa»).
- **Cómo probarlo:** abrir http://localhost:5173/, entrar como funcionario de prueba: el mapa ocupa todo su panel.
- **README actualizado:** no aplica.

## 2026-12-10 00:40 · Chat natural en Campo conectado al bot local QVAC y fuentes reales en Barranquilla
- **Qué:**
  - **Bot local QVAC en el chat de agendamiento de campo (`src/model/chatCampo.ts`, `src/components/VistaCampo.tsx`, `e259e13`):**
    - **Para qué se usa QVAC aquí:** cuando el servidor local QVAC (`npm run ia`, Qwen3 4B en hardware propio) está encendido, el chat simulado de citas (WhatsApp/SMS/Llamada/Presencial) detecta `estadoQvac()` automáticamente, muestra la insignia **`✦ QVAC`** y usa el modelo local para **redactar en vivo las respuestas conversacionales del bot** al hogar (confirmación de visita, propuesta empática de reagendamiento y cierre de nueva fecha) manteniendo un tono cercano y sin enviar datos personales a la nube. La lógica de fechas, canal óptimo, Ley 1581 y cambio de estado de la cita (`confirmada`/`reprogramada`/`no_contactado`) sigue siendo 100 % determinista en código.
    - **Respuestas naturales (sin sonar robótico):** si QVAC no está encendido (o tarda >4,5 s), responde al instante con un banco de variaciones cotidianas por inmueble (`chatCampo.ts`) y fechas humanas (*«viernes 11 de dic en la mañana»* en lugar de ISO), además de interpretar texto libre escrito por la familia (por ejemplo, si pide cambiar a la tarde).
  - **Fuentes abiertas reales visibles solo en la vista «Barranquilla» (`76c6fd1`):** bloque desplegable «Ejemplo real · Datos abiertos oficiales (DANE · POT .gov.co · NASA)» con enlace a `FUENTES.md`, dejando intacta la vista **Sample** del reto.
- **Por qué:** aprovechar el bot local QVAC también en el flujo de atención a familias del funcionario de campo, hacer la conversación de la demo realista y natural, y dejar trazabilidad visible de las fuentes abiertas reales en la pestaña Barranquilla.
- **Archivos:** `src/model/chatCampo.ts`, `src/components/VistaCampo.tsx`, `src/model/model.test.ts`, `src/App.tsx`, `src/styles.css`, `docs/qvac.md`, `README.md`.
- **Cómo probarlo:** `npm test` (133/133 en verde), `npm run build`; abrir `?vista=campo` con y sin `npm run ia` encendido y probar confirmar/reagendar o escribir libremente en el chat; cambiar el selector a `Barranquilla` para ver el bloque de fuentes reales.
- **README actualizado:** «Estado actual» (133 tests, QVAC en planeación + chat de campo, y bloque de fuentes reales en Barranquilla) y `docs/qvac.md`.
- **PR:** directo a `main` (`76c6fd1`, `e259e13`).

## 2026-12-10 00:25 · Historial de visitas del sample, responsive por pestaña y code-splitting
- **Qué:**
  - **Historial de visitas previas (`fecha_ultima_visita`) en Campo (`9f756b1`):** en el sample oficial, 620 de 910 inmuebles ya tenían visita técnica previa (2021–2026) y 290 nunca habían sido visitados. Ahora `VistaCampo` muestra `Visitado AAAA-MM-DD` o **`Sin visita previa`** en cada fila y ficha, agrega filtro rápido **`Sin visita previa (290)`**, suma el alcance **`Sin visita (N)`** en el agendamiento por zona y adapta el texto del bot (primera visita preventiva vs. visita de seguimiento).
  - **Corrección de recorte del chat y responsive en todas las pestañas (`f614188`):** se corrigió el recorte inferior de `.chat-sim` (un solo scroll en `.vc-der-body` y `flex: 0 0 auto; overflow: visible;` en el chat), se corrigió `color-scheme: light` en modo claro para inputs de fecha, se unificó el salto tablet/móvil de **Planeación** en `<= 900px`, y se ajustó el scroll y los menús de **Campo** (`<= 960px` / `<= 640px`) y **Consulta ciudadana** (`/consulta`).
  - **Code-splitting por vista y limpieza estructural (`f614188`):** carga diferida con `React.lazy` + `Suspense` para `MapView`, `VistaCampo`, `VistaPublica`, `Asistente`, `ZonePanel`, `AlertaLluvia`, `AlertaTemporada` y `AlertasPanel`. El bundle inicial `index.js` bajó **−56 %** (de 225,35 kB a **99,78 kB**, 33,77 kB gzip), y `/consulta` o `?vista=campo` ya no descargan MapLibre GL (1,1 MB) hasta abrir el mapa. Se agregó `content-visibility: auto` y `overscroll-behavior: contain` en tablas y paneles largos, y se eliminó el componente sin uso `src/components/CampoPanel.tsx`.
- **Por qué:** reflejar el historial real de visitas del sample al agendar, resolver el recorte del chat en pantalla y dejar todas las pestañas responsivas y rápidas de cargar.
- **Archivos:** `src/components/VistaCampo.tsx`, `src/components/VistaPublica.tsx`, `src/App.tsx`, `src/styles.css`, `src/components/CampoPanel.tsx` (eliminado), `README.md`.
- **Cómo probarlo:** `npm test` (132/132 en verde), `npm run build` (596 ms, `index.js` 99,78 kB); probar en escritorio y móvil las 3 vistas (`Planeación`, `Campo` con el chat hasta el input inferior y filtro `Sin visita previa`, y `/consulta`).
- **README actualizado:** «Estado actual».
- **PR:** directo a `main` (`9f756b1`, `f614188`).

## 2026-12-10 00:10 · PDF: el modelo explicado en un minuto
- **Qué:** nueva sección 1 del PDF de evaluación: fórmula en una línea, los tres pasos (amenaza, vulnerabilidad física y social, personas en riesgo por zona), ejemplo real calculado a mano (INM-00656: 100 × 0,987 × (0,5 × 0,959 + 0,5 × 0,942) = 93,8), por qué la zona se ordena por personas en riesgo (ZI-01 primera con 207 aunque ZI-07 tiene el promedio más alto, 44,8, y va quinta) y respuestas cortas a las preguntas probables del jurado. El PDF pasa a 9 páginas.
- **Por qué:** el puntaje y la prioridad por zona no estaban explicados de forma sencilla, y es lo que más preguntará el jurado.
- **Archivos:** `docs/pdf/respuestas-evaluacion.html`, `docs/Previene-Quilla-respuestas-evaluacion.pdf`.
- **Cómo probarlo:** abrir el PDF, sección 1.
- **README actualizado:** no aplica (el enlace al PDF ya estaba).

## 2026-12-09 23:55 · Vista de campo minimalista, agendamiento por zona y chat interactivo simulado
- **Qué:**
  - **Vista de Funcionario de Campo rediseñada (`src/components/VistaCampo.tsx`):** interfaz minimalista con barra superior limpia (`Por inmueble` | `Por zona`, niveles rápidos, buscador y filtros avanzados plegables), tabla simplificada a 4 columnas y panel derecho de 2 pestañas (`Agendar` | `Citas`).
  - **Agendamiento por inmueble y por zona:** además de seleccionar uno o varios inmuebles (`Top 5`), el modo **`Por zona`** muestra las 14 zonas en tarjetas y permite agendar en bloque (`Críticos`, `Crít. + Altos` o `Pendientes`) con un clic y cambiar entre hogares del lote para probar cada chat.
  - **Simulador de chat interactivo (WhatsApp, SMS, Llamada y Presencial):** al agendar, abre un chat estilo WhatsApp (o canal elegido) con el número enmascarado del hogar del sample (`hogares.telefono_enmascarado` con sesión Supabase o `telefonoSimulado(id)` en demo), animación del bot escribiendo (`•••`) y respuesta simulada del hogar con botones o texto libre: **`✓ Sí, confirmo`** (pasa la cita a `confirmada`), **`✕ No puedo (reagendar)`** (el bot propone nueva fecha/franja editable y pasa a `reprogramada`) o **`📵 No responde`** (escala al canal de respaldo en un clic).
  - **Cierre de mejoras previas de hoy:** nuevo logo vectorial **Previene Quilla** claro/oscuro (`public/marca/`), consulta ciudadana (`/consulta`) con búsqueda por calle/carrera sin exponer direcciones exactas, botón de mapa desplegable al lado del buscador, responsive móvil y modo oscuro; corrección de seguridad DOM XSS en marcador HTML de `Map.tsx`; y optimización de arranque del mapa (carga bajo demanda y caché en memoria `CACHE_GEO` de ~1,7 MB de GeoJSON del POT, `preconnect` a CARTO y spinner desbloqueado en `render`).
- **Por qué:** hacer el flujo del funcionario de campo sencillo e intuitivo para la demo en vivo, mostrar de forma realista la comunicación automatizada por canal con confirmación/reagendamiento, reforzar seguridad y acelerar la carga inicial del mapa.
- **Archivos:** `src/components/VistaCampo.tsx`, `src/App.tsx`, `src/styles.css`, `src/components/VistaPublica.tsx`, `src/components/Map.tsx`, `src/data/reto.ts`, `src/data/schema.ts`, `public/marca/*`, `index.html`, `README.md`.
- **Cómo probarlo:** `npm test` (132/132 en verde) y `npm run build`; en `http://localhost:5173/?vista=campo` probar **Por inmueble** y **Por zona** → agendar → responder «Sí» y «No puedo (reagendar)» en el chat; abrir `/consulta` y probar búsqueda por calle/carrera, «Desplegar mapa» y modo oscuro.
- **README actualizado:** tabla «Reto «Territorio Previene»: cómo cumplimos» (Privacidad y Bonus) y «Estado actual».
- **PR:** directo a `main` (`7334c96`).

## 2026-12-09 23:40 · La herramienta interna siempre pide acceso de funcionario
- **Qué:** se quitó el modo público de la herramienta de la Alcaldía. Sin sesión se muestra una pantalla de acceso con el logo y el botón «Entrar como funcionario de prueba» (un clic, guardado en `sessionStorage`) o «Tengo cuenta de funcionario» (Supabase Auth). Se quitó el aviso «Modo público» del mapa. Lo público queda solo en `/consulta`, enlazado desde la pantalla de acceso.
- **Por qué:** la herramienta es siempre del funcionario; pedido de Luis. Un acceso de prueba sin credenciales para la demo.
- **Archivos:** `src/App.tsx`, `src/components/Login.tsx`, `src/styles.css`, `README.md`, `AGENTS.md`.
- **Cómo probarlo:** abrir http://localhost:5173/ → pantalla de acceso → «Entrar como funcionario de prueba»; «Salir» vuelve a la pantalla de acceso.
- **README actualizado:** roles.

## 2026-12-09 23:10 · Revisión punto por punto, líneas causales, importación con IA y PDF para el jurado
- **Qué:** revisión del Word del reto y del PDF del track QVAC contra la app (todo cubierto; Pears solo vía Holesail, dicho con honestidad). `docs/analisis-datos.md`: relaciones entre tablas y cadena causal medida en el sample (temporadas concentran el 79 % de eventos; umbral ρ 0,92; cauce ρ −0,24; pendiente ρ 0,15; muro −24 % eventos; 41 construcciones 2026 informales). Módulo de importación `src/data/importar.ts` + `src/ia/importarIA.ts` (la IA propone el mapeo de columnas, el código valida, normaliza y fusiona registrando conflictos) con 5 tests, sin conectar a la interfaz. PDF `docs/Previene-Quilla-respuestas-evaluacion.pdf` (7 páginas).
- **Por qué:** pedido de verificar cobertura, analizar los datos, dejar lista la escalabilidad y entregar un documento para la evaluación.
- **Archivos:** `docs/analisis-datos.md`, `docs/importacion-datos.md`, `docs/pdf/respuestas-evaluacion.html`, `docs/Previene-Quilla-respuestas-evaluacion.pdf`, `src/data/importar.ts`, `src/data/importar.test.ts`, `src/ia/importarIA.ts`, `README.md`.
- **Cómo probarlo:** `npm test` (132).
- **README actualizado:** enlaces a los documentos y conteo de tests.

## 2026-12-09 21:45 · Consulta ciudadana en su propio link y agenda de campo por zonas
- **Qué:** la consulta ciudadana sale de la app interna y vive en `/consulta` (también `?vista=publica`), con su propio encabezado y sin menú. En la app interna, «Consulta ciudadana ↗» abre ese link en otra pestaña. El encabezado muestra «Entrar como funcionario» o «Funcionario (demo) · Salir». El botón «Funcionario de campo» abre el inicio de sesión directamente (con modo demo) en vez de dejar una tarjeta bloqueada. La agenda de campo tiene tarjetas por zona (críticos y pendientes por visitar) que filtran los inmuebles.
- **Por qué:** pedido de separar la vista pública y de planear visitas por zona; el reto exige dos roles con accesos distintos y vistas públicas solo con agregados, así que el rol funcionario se mantiene.
- **Archivos:** `src/App.tsx`, `src/components/VistaPublica.tsx`, `src/components/VistaCampo.tsx`, `src/styles.css`.
- **Cómo probarlo:** abrir `/consulta`; en `/`, «Funcionario de campo» → «Entrar en modo demo» → elegir una zona → «Agendar … y simular envío» → pestaña «Envíos».
- **README actualizado:** estado de la app (roles y campo).

## 2026-12-09 21:00 · Interfaz sobria, alertas por temporada con IA y consulta ciudadana sencilla
- **Qué:** funcionario siempre puede entrar en modo demo (antes solo sin red y quedaba bloqueado); panel izquierdo plegable; «Metas» como desplegable; se quita la pestaña «Datos» (peso Vf/Vs y supuestos pasan a «Escenario»); panel de zona minimalista con «Mostrar detalle del plan»; al ejecutar el plan, tarjeta de resultado y tarjetas encima de cada zona atendida en el mapa. Alertas por temporada (`src/model/temporadas.ts` + panel «Temporada» + herramienta `alertas_temporada` del asistente QVAC con envío simulado). Consulta ciudadana sencilla con recomendaciones grandes. Tipografía por tarea (Inter, Inter Tight, JetBrains Mono, Atkinson Hyperlegible Next).
- **Por qué:** pedido de interfaz limpia tipo Apple, alertas por temporalidad con recomendaciones según la amenaza de cada zona, y lectura rápida para cualquier ciudadano.
- **Archivos:** `src/model/temporadas.ts`, `src/model/temporadas.test.ts`, `src/components/AlertaTemporada.tsx`, `src/components/{AlertaLluvia,Asistente,Login,VistaPublica,ZonePanel,Map}.tsx`, `src/ia/herramientas.ts`, `src/App.tsx`, `src/styles.css`, `index.html`.
- **Cómo probarlo:** `npm test` (127). En la app: Funcionario → «Entrar en modo demo»; «Ejecutar plan»; «Alertas» → Temporada; asistente → «Envía las alertas de temporada de este mes…»; «Consulta ciudadana» → buscar «garz».
- **README actualizado:** estado de la app y conteo de tests.

## 2026-12-09 19:20 · Evaluación del modelo de riesgo
- **Qué:** `src/model/evaluacion.ts` (reconstrucción de variables, puntajes con otros pesos, Spearman, Kendall, AUC, Jaccard, Monte Carlo reproducible, sensibilidad a datos vacíos) y `src/model/evaluacion.test.ts` (9 tests). Documento `docs/evaluacion-modelo.md` con resultados e interpretación.
- **Hallazgos:** reconstrucción exacta de los 910 puntajes; monotonía; sin amenaza alta no hay críticos; top 3 de zonas estable en el 100 % de 1.000 simulaciones (±30 % y ±50 % en los pesos); datos vacíos 0,4/0,6/0,8 → 43/45/44 críticos. El historial sintético del sample no tiene señal (AUC 0,58 sin historial; Spearman por zona 0,15–0,43): se reporta como limitación.
- **Por qué:** el modelo es lo que más pesa en la evaluación (uso de datos y calidad técnica, 25 %).
- **Archivos:** `src/model/evaluacion.ts`, `src/model/evaluacion.test.ts`, `docs/evaluacion-modelo.md`, `docs/modelo-riesgo.md`, `docs/respuestas-reto.md`, `README.md`.
- **Cómo probarlo:** `npm test` (123).
- **README actualizado:** fila del modelo y conteo de tests.

## 2026-12-09 18:40 · Consulta ciudadana y salida del modo «solo mapa»
- **Qué:** nueva vista «Consulta ciudadana» (`src/components/VistaPublica.tsx`, `?vista=publica`, tercera pestaña del encabezado; el botón «Público» la abre). Buscador de barrios con sugerencias y teclado (↑ ↓ Enter, sin tildes), filtro por amenaza, orden por riesgo o nombre, tarjeta por barrio y detalle: nivel del barrio, viviendas y personas, el problema (amenaza alta, cercanía al cauce, pendiente, informalidad, construcciones de 2026, emergencias desde 2015), población vulnerable, qué hará la Alcaldía (medida, prioridad, razón y umbral de lluvia de la zona) y qué hacer antes, durante y después. En el modo `?solo=mapa` se agregó el botón «← Volver a la app completa».
- **Por qué:** el reto pide que la familia entienda su nivel de riesgo y qué hacer, con vistas públicas solo agregadas (Ley 1581). El modo solo mapa no tenía salida.
- **Nivel del barrio:** crítico si ≥ 10 % de sus viviendas son críticas; alto si ≥ 25 % son altas o críticas; medio si ≥ 10 %; bajo en otro caso (con el promedio, las casas críticas quedaban escondidas).
- **Archivos:** `src/components/VistaPublica.tsx`, `src/App.tsx`, `src/styles.css`, `README.md`.
- **Cómo probarlo:** http://localhost:5173/?vista=publica → escribir «garz» → Enter.
- **README actualizado:** fila de privacidad en «Reto «Territorio Previene»: cómo cumplimos».

## 2026-12-09 18:00 · Unión de pulido/maxy en main (modo «solo mapa»)
- **Qué:** se unió `da0bb7d` de Maxy (modo `?solo=mapa` con lista de barrios plegable). Conflictos en `src/App.tsx` y `src/styles.css` resueltos conservando todo lo de `main` (panel izquierdo limpio, vista de campo cerrada al público, asistente IA) y agregando solo el cambio de Maxy; se quitaron los estilos sobrantes de la tabla comparativa, que ya no existe.
- **Por qué:** dejar todo el trabajo en `main` antes del congelamiento.
- **Archivos:** `src/App.tsx`, `src/styles.css`, `docs/bitacora/maxy.md`.
- **Cómo probarlo:** `npm test` (114), `npm run build`; http://localhost:5173/?solo=mapa → «Barrios ▸» → clic en una zona abre su panel; la vista normal sigue igual.
- **README actualizado:** no aplica (vista por parámetro).

## 2026-12-09 17:30 · Revisión contra el documento del reto: vista de campo cerrada al público
- **Qué:** la vista «Funcionario de campo» (`?vista=campo`) ya no se abre en consulta pública: muestra «Vista solo para funcionarios» con botón para iniciar sesión. El diálogo de acceso se movió fuera de la vista de planeación para que funcione desde ahí. Con el panel de zona abierto, el botón del asistente IA pasa a la izquierda para no tapar el panel.
- **Por qué:** el reto pide que las vistas públicas muestren solo agregados por zona y nunca datos de hogares (Ley 1581); la agenda de campo mostraba inmuebles con estrato y SISBÉN sin iniciar sesión.
- **Archivos:** `src/App.tsx`, `src/styles.css`.
- **Cómo probarlo:** en rol «Público», abrir `http://localhost:5173/?vista=campo` → aviso y botón «Entrar como funcionario».
- **README actualizado:** no cambia lo descrito (la privacidad ya decía que la consulta pública no ve inmuebles).

## 2026-12-09 17:00 · Panel izquierdo más limpio
- **Qué:** el presupuesto queda arriba y siempre visible; el filtro de amenaza y el clima (calendario y proyección) se pliegan en «Escenario», cuya línea muestra lo activo (ej.: «Todas las amenazas · Año normal»); el resumen «Qué mejoró» pasa a una línea (críticos y personas antes → después), una línea de población vulnerable y dos barras cortas (se quitan la caja «Altos» y la lista de zonas intervenidas, que ya se ven en el ranking); las filas del ranking van en una línea (la localidad queda en el filtro y en el tooltip).
- **Por qué:** pedido de Luis: a 1280×720 el ranking mostraba 1 zona sin desplazar; ahora muestra 7.
- **Archivos:** `src/App.tsx`, `src/components/KeyAnswers.tsx`, `src/styles.css`, `README.md` (archivos de Maxy, cambio pedido por Luis para el cierre).
- **Cómo probarlo:** abrir a 1280×720; «Escenario ▾» abre amenaza y clima; «Ejecutar plan» muestra el resumen corto.
- **README actualizado:** «Estado» (línea de la app completa).

## 2026-12-09 16:40 · Documento «Cómo responde Previene Quilla al reto»
- **Qué:** `docs/respuestas-reto.md` con cada requisito del reto y dónde se cumple, las dos preguntas con cifras del sample (tabla de presupuesto 10/25/50/100 %), el modelo explicado con el ejemplo de INM-00656, la calificación (puntaje → nivel → posición → prioridad → financiación), clima, IA local, privacidad, preguntas probables del jurado y limitaciones.
- **Por qué:** tener en un solo lugar las respuestas para el pitch y las preguntas.
- **Archivos:** `docs/respuestas-reto.md`, `README.md`.
- **Cómo probarlo:** las cifras salen de `evaluar()` con el sample y pesos por defecto (iguales a `docs/entregables/resumen.json`); con 25 % la app muestra 8 de 45.
- **README actualizado:** enlace en «Reto «Territorio Previene»: cómo cumplimos».

## 2026-12-09 16:10 · Animaciones del mapa: ola del plan, pulso, flujo de cauces y reproducción de la lluvia
- **Qué:** al «Ejecutar plan», las áreas (hexágonos, manchas, polígonos) cambian de color en el orden de prioridad del plan (`colorOla`, `interpolate-lab` por figura con su `orden`); pulso suave de los críticos; guiones animados sobre los cauces (`reto-cauce-flujo`); botón «▶ Reproducir el mes» en la alerta por lluvia (rápido en horas sin alerta, 1,1 s en cada alerta). Todo respeta `prefers-reduced-motion`.
- **Por qué:** mejorar las animaciones del mapa para la demo.
- **Archivos:** `src/components/Map.tsx`, `src/components/AlertaLluvia.tsx`, `src/styles.css`, `README.md`.
- **Cómo probarlo:** presupuesto 100 % → «Ejecutar plan» (la ola dura ~6,5 s con 14 zonas); modo «Calor y cauces» y acercar a un cauce; «Alertas» → «▶ Reproducir el mes».
- **README actualizado:** fila del mapa en «Reto «Territorio Previene»: cómo cumplimos».

## 2026-12-09 15:30 · Proyección climática a años futuros (2030–2050)
- **Qué:** tendencias anuales de NASA POWER 2001–2025 con Theil–Sen y Mann–Kendall (aguacero de 3 días +23 mm/década, lluvia de 30 días +78 mm/década, racha seca −22 días/década, significativas). Botones 2030/2035/2040/2050 en el panel de clima, gráfica con banda de confianza y tabla; el plan se recalcula con el clima proyectado (2050: críticos 45 → 58). El asistente de IA tiene la herramienta `proyeccion_clima`.
- **Por qué:** pedido de proyecciones del clima a años futuros según los datos del pasado.
- **Archivos:** `src/model/proyeccion.ts`, `src/model/proyeccion.test.ts`, `src/components/ClimaPanel.tsx`, `src/ia/herramientas.ts`, `src/components/Asistente.tsx`, `src/App.tsx`, `src/styles.css`, `README.md`, `docs/qvac.md`.
- **Cómo probarlo:** `npm test` (114), panel de clima → «Proyección a años futuros» → 2050; o preguntar al asistente «¿Cómo cambia el riesgo en 2050 con el clima?».
- **README actualizado:** «El clima real cambia el plan» y nueva sección «02c · Proyección climática a años futuros».

## 2026-12-09 14:30 · Asistente con IA local (QVAC) y P2P con Holesail; nombre «Previene Quilla»
- **Qué:** asistente del plan con Qwen3 4B servido por QVAC en el portátil (`qvac serve --openai`), que responde llamando como herramientas al modelo determinista de la app (resumen, ranking, ficha de zona, simulación de presupuesto, alertas de lluvia). La IA del equipo central se comparte P2P con Holesail. La app pasa a llamarse **Previene Quilla**.
- **Por qué:** track QVAC by Tether del Tether Caribe Hack 2026 (IA 100 % local, Pears/Holesail).
- **Archivos:** `src/ia/qvac.ts`, `src/ia/herramientas.ts`, `src/components/Asistente.tsx`, `src/App.tsx`, `src/styles.css`, `qvac/qvac.config.json`, `package.json` (scripts `ia`, `ia:compartir`, `ia:conectar`), `.env.example`, `docs/qvac.md`.
- **Cómo probarlo:** `npm install -g @qvac/cli holesail`, `npm run ia`, `npm run dev`, botón «✦ Asistente IA local». P2P: `npm run ia:compartir` y en el otro equipo `npm run ia:conectar -- <llave>`.
- **README actualizado:** «Estado actual» y «Lo que nos diferencia»; detalle en `docs/qvac.md`.
- **Pendiente / avisos:** respaldo con el servidor de la organización (Qwen 27B) pendiente del token.

## 2026-12-09 13:45 · Vista independiente de Campo (?vista=campo), detalle inmediato e impacto del plan
- **Qué:**
  - **Vista separada de Funcionario de Campo (`VistaCampo.tsx`, `?vista=campo`):** pantalla completa con filtros por calificación (`0–100` y nivel), zona y «solo sin cita», selección individual o múltiple (`Top 5` / `Top 10`), agendamiento con método óptimo del agente o manual y simulador de envíos en vivo.
  - **Detalle inmediato por inmueble (`ZonePanel.tsx`):** al hacer clic en un inmueble aparece arriba de inmediato su explicación completa, recomendación de contacto del agente y botones de ficha y agendamiento.
  - **Desglose «Qué mejoró» al ejecutar el plan (`KeyAnswers.tsx`):** muestra antes → después de críticos, personas críticas, niveles altos, proporción `X de Y` de niños menores de 5 años / adultos mayores / discapacidad, doble barra visual y zonas intervenidas.
  - **Cauces y KPIs:** en `Calor y cauces` se muestran los cauces del sample (`reto-cauce`) + arroyos reales del POT (U-11); se corrigió el recorte tipográfico en las 3 tarjetas de KPIs.
- **Por qué:** mejorar la demostración en vivo frente al jurado y cumplir al 100% los 7 requisitos, privacidad y bonus del PDF oficial del reto.
- **Archivos:** `src/components/VistaCampo.tsx`, `src/components/ZonePanel.tsx`, `src/components/KeyAnswers.tsx`, `src/components/Map.tsx`, `src/App.tsx`, `src/styles.css`, `README.md`.
- **Cómo probarlo:** `npm test` (109/109), `npm run build`, abrir `http://localhost:5173/` (probar «Ejecutar plan» y clic en inmueble) y `http://localhost:5173/?vista=campo`.
- **README actualizado:** sección «Estado actual».
- **PR:** directo a `main`.

## 2026-12-09 · Vista de Funcionario de Campo, agente de canal, FastAPI, UX clara y mapa hexagonal
- **Qué:**
  - **Funcionario de Campo y agente determinista:** nueva vista `CampoPanel.tsx` + motor puro `src/model/agendamiento.ts` (sin LLM) que ordena la cola por riesgo total, vulnerabilidad social/física o falta de visita, recomienda el canal óptimo (`Visita presencial`, `Llamada`, `WhatsApp`, `SMS`) según riesgo, estrato, SISBÉN, demografía y Ley 1581, agenda citas en `public.citas` (Supabase con RLS) y simula el envío de mensajes al celular ante cada cambio de estado.
  - **API REST en FastAPI (`api/`):** endpoints `/api/v1` sobre Supabase y todos los archivos oficiales del reto (`zonas`, `inmuebles`, `campo/cola`, `campo/recomendar`, `campo/citas`, `campo/simular-envio`, `alertas`, `eventos`, `costos`, `datos/diccionario`), con Swagger en `/docs`.
  - **Unificación `pulido/maxy` + limpieza UX:** tema claro por defecto con mapa CARTO Positron y botón Claro/Oscuro, header limpio con las 2 vistas principales, presupuesto editable por monto en millones, calendario climático NASA POWER activo en ambos datasets, y `maxBounds` aislado a Barranquilla con botón `⌖ Centrar`.
  - **Mapa detallado y 100% en barrios reales:** malla hexagonal de ~115 m por celda con selector (`Hexágonos` | `Puntos` | `Calor y cauces`), capa base de los 179 barrios oficiales (POT U-17) en el sample, y ajuste de `ZF-01`/`ZF-02` para que los 910 inmuebles (100%) caigan dentro de barrios reales.
- **Por qué:** dar flujo completo a los dos usuarios principales (Planeación y Funcionario de Campo), mejorar claridad visual en proyector/laptop y exponer una API unificada sobre Supabase.
- **Archivos:** `src/model/agendamiento.ts`, `src/model/model.test.ts`, `src/components/CampoPanel.tsx`, `src/components/KeyAnswers.tsx`, `src/components/Map.tsx`, `src/App.tsx`, `src/styles.css`, `src/data/supabase.ts`, `supabase/migrations/20261209140000_citas_campo.sql`, `supabase/instalar.sql`, `api/*`, `scripts/ubicar_reto.py`, `public/data/reto/ubicacion_barranquilla.json`, `README.md`, `AGENTS.md`.
- **Cómo probarlo:** `npm test` (109/109 pasan), `npm run build` (sin errores), `npm run dev` (`http://localhost:5173`) y `uvicorn api.main:app --app-dir . --port 8001` (`http://localhost:8001/docs`).
- **README actualizado:** tabla «Reto «Territorio Previene»: cómo cumplimos» (fila Bonus) y «Estado actual».
- **PR:** directo a `main`.

## 2026-12-09 · Mapa: zonas afectadas como manchas de riesgo, no como líneas
- **Qué:** con el sample, cada zona se dibuja como una mancha del color de su nivel de riesgo:
  - polígono suavizado (Chaikin, solo para dibujar);
  - halo difuso;
  - núcleo más intenso en la franja de amenaza alta;
  - cauce fino.
  
  Se quitaron los bordes punteados y la línea gris de barrio. Nueva capa `reto-calor` (heatmap, peso = (puntaje/100)²), que de lejos convierte las franjas en áreas y se apaga desde zoom 15,5. Con el plan ejecutado, mancha y calor pasan al nivel de después. La leyenda dice «Zona afectada».
- **Por qué:** las zonas de inundación del sample miden ~150 m × 2 km, unos 4 px de ancho a escala de ciudad; con borde punteado se veían como líneas.
- **Archivos:** `src/components/Map.tsx`, `src/styles.css` (`.ley-zona-alta`), `src/App.tsx` (texto de la leyenda).
- **Cómo probarlo:** `npm run dev` → vista de la ciudad (manchas de calor), clic en ZI-01 (mancha redondeada con cauce), «Ejecutar plan» (la zona pasa a verde), tema oscuro.
- **README actualizado:** tabla «Reto «Territorio Previene»: cómo cumplimos», fila del mapa.
- **PR:** directo a `main`.

## 2026-12-09 · Supabase instalado y cargado, sin alertas de seguridad
- **Qué:** se instaló el esquema en el proyecto `miclpsqgufsnvmuoqtzk` y se cargaron los 1.220 hogares (4.560 personas, 887 inmuebles). Segunda migración para dejar el Security Advisor en cero:
  - `hogares_resumen` pasa de vista *security definer* a tabla con RLS de solo lectura, recalculada por `privado.refrescar_resumen()`.
  - `es_funcionario()` pasa al esquema `privado` (fuera de la API). La app comprueba el rol leyendo su propia fila de `funcionarios`.
- **Por qué:** el reto pide proteger los datos personales y el Security Advisor marcaba 1 error y 1 aviso.
- **Archivos:** `supabase/migrations/20261209130000_resumen_tabla_esquema_privado.sql`, `supabase/seed.sql`, `supabase/instalar.sql`, `scripts/supabase_datos.ts`, `src/data/supabase.ts`, `AGENTS.md`, `README.md`, `docs/integracion.md`.
- **Cómo probarlo:** con la clave publicable, `GET /rest/v1/hogares` debe dar 401 y `GET /rest/v1/hogares_resumen` 887 filas iguales a `public/data/reto/hogares_resumen.csv`. Security Advisor: 0 errores, 0 avisos.
- **README actualizado:** «Base de datos (Supabase) y privacidad».
- **Pendiente / avisos:** crear la cuenta del funcionario en Authentication y autorizarla en `funcionarios`; apagar el registro abierto.
- **PR:** directo a `main`.

## 2026-12-09 · Supabase: hogares protegidos, acceso de funcionario, visitas y auditoría
- **Qué:** conexión con el proyecto Supabase `miclpsqgufsnvmuoqtzk`:
  - Esquema con RLS: `funcionarios`, `es_funcionario()`, `hogares` (solo funcionarios), vista pública `hogares_resumen`, `visitas` y `envios_alerta`.
  - Cliente con `fetch` (sin dependencias nuevas) en `src/data/supabase.ts`; inicio de sesión, lectura de hogares, registro de visitas y de envíos.
  - El sitio ya no publica `hogares.csv`: publica `hogares_resumen.csv` (agregado) y las filas quedan en `data/privado/` y en Supabase.
  - Modo demo sin conexión.
  - AGENTS.md, README, `docs/integracion.md` y GEMINI.md actualizados para que cualquier agente (Claude, Gemini) tenga el contexto.
- **Por qué:** el reto pide proteger los datos personales (Ley 1581 de 2012) y dos roles; antes la protección era solo de interfaz.
- **Archivos:** `src/data/supabase.ts`, `src/components/Login.tsx`, `src/components/AlertaLluvia.tsx`, `src/components/ZonePanel.tsx`, `src/App.tsx`, `src/data/reto.ts`, `scripts/supabase_datos.ts`, `supabase/*`, `data/privado/hogares.csv`, `.env.example`, `.gitignore`, `AGENTS.md`, `GEMINI.md`, `README.md`, `docs/integracion.md`.
- **Cómo probarlo:** pegar `supabase/instalar.sql` en el SQL Editor; crear la cuenta y autorizarla en `funcionarios`; `.env.local` con la clave publicable; `npm run dev`; entrar como funcionario, abrir una zona, registrar una visita y simular un envío. Sin sesión, `hogares` debe responder vacío o 401 con la clave publicable.
- **README actualizado:** «Arquitectura», «Base de datos (Supabase) y privacidad», «Correr localmente».
- **Pendiente / avisos:** Maxy debe poner `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY` en Vercel. Apagar el registro abierto en Authentication.
- **PR:** pendiente.

## 2026-12-09 · Sample oficial del reto «Territorio Previene» de punta a punta
- **Qué:** la app abre con el sample del reto. Partes:
  - Limpieza con informe: duplicados, coordenadas invertidas, barrios en mayúsculas, vacíos y construcciones de 2026.
  - Modelo con las variables del sample: distancia al cauce, pendiente, estado, alcantarillado, muro, eventos previos, SISBÉN, tenencia, menores de 5, adultos mayores y discapacidad.
  - Plan por `id_zona`, con grupos de inmuebles y control de la ocupación.
  - Indicadores de población vulnerable y meta de reducción.
  - Lista de inmuebles con filtros.
  - Roles funcionario y consulta pública.
  - Alerta por lluvia sobre el umbral, ficha para la familia y costeo con `costos_referencia.csv`.
  - Resultados en CSV y los entregables 2, 3 y 4.
- **Por qué:** el reto exige usar el sample y entregar el modelo, el plan y el documento de integración.
- **Regla nueva:** una ladera con amenaza ≥ 0,6 y más de la mitad de viviendas informales pasa a «reubicar» (antes pedía amenaza ≥ 0,7). Con los datos de Barranquilla los resultados no cambian (31 críticos, los tests pasan).
- **Archivos:**
  - Datos y modelo: `public/data/reto/*`, `src/data/reto.ts`, `src/data/schema.ts`, `src/data/adapter.ts`, `src/model/risk.ts`, `src/model/prioritize.ts`, `src/model/measures.ts`, `src/model/costeoReto.ts`, `src/model/lluvia.ts`.
  - Interfaz: `src/components/{Indicadores,ListaInmuebles,LimpiezaPanel,AlertaLluvia,ZonePanel,Map}.tsx`, `src/components/{ficha,etiquetas}.ts`, `src/App.tsx`, `src/styles.css`.
  - Entregables y scripts: `scripts/entregables.ts`, `vitest.entregables.config.ts`, `docs/modelo-riesgo.md`, `docs/plan-prevencion.md`, `docs/integracion.md`, `docs/entregables/*`.
- **Cómo probarlo:**
  - `npm test` pasa 101 tests (24 nuevos del sample) y `npm run build` compila.
  - En el navegador: datos del sample → «Ejecutar plan» → pestaña Inmuebles → abrir un inmueble → Alertas → Rol «Consulta pública» → Datos «Barranquilla real».
- **README actualizado:** nueva sección «Reto Territorio Previene: cómo cumplimos».
- **Avisos:**
  - Toqué archivos de Maxy (`App.tsx`, componentes, estilos) por pedido de Luis.
  - Para Steven: el pitch del reto oficial es de 5 minutos más 5 de preguntas.
- **PR:** pendiente.

## 2026-12-09 · Roles: Maxy decide el diseño salvo el mapa
- **Qué:** Maxy puede cambiar con libertad el diseño visual y la UX de la app (colores, tipografía, layout, tarjetas, paneles, controles, `index.html`, `App.tsx` completo). Luis conserva el mapa: `src/components/Map.tsx`, sus estilos en `src/styles.css` y los colores de nivel (`NIVEL_COLOR`).
- **Por qué:** decisión de Luis para repartir el pulido visual antes del congelamiento.
- **Archivos:** `AGENTS.md` (tabla de roles y secciones de Luis y Maxy), `README.md`, esta bitácora.
- **Cómo probarlo:** no cambia código; revisar la tabla de roles en `AGENTS.md`.
- **README actualizado:** «Reparto», tareas de Luis (diseño visual) y de Maxy, y «Entregas entre partes».
- **PR:** pendiente.

## 2026-12-09 13:45 · Alertas: mensaje para la comunidad en líneas y con el total de barrios
- **Problema:** el mensaje era un solo bloque de unos 290 caracteres que empezaba «ALERTA ROJA por inundación (Clima del 30 abr 2026)». Terminaba la lista en «y 9 más», sin decir cuántos barrios eran en total, y la caja lo cortaba (138 px de texto en 96 px).
- **Qué:**
  - Mensaje en 4 líneas: «ALERTA ROJA POR INUNDACIÓN · Clima del 30 abr 2026» / «Barrios: Siape, La Chinita… y 9 más (15 en total).» / la recomendación / «Emergencias: línea 123.». Se lee igual por WhatsApp que por perifoneo.
  - La caja crece con el texto (`field-sizing: content`, entre 6 y 14 líneas).
- **Prueba nueva:** primera línea, total de barrios y cierre con la línea 123 (77/77).
- **Probado:** en el navegador con «Simular el peor aguacero registrado»: el mensaje se ve completo.
- **Archivos:** `src/model/alertas.ts`, `src/components/AlertasPanel.tsx`, `src/styles.css`, `src/model/model.test.ts`, esta bitácora.
- **PR:** pendiente.

## 2026-12-09 12:55 · Alertas: cifras del README al día y multiplicador en palabras
- **Hallazgo:** el README decía que con el peor aguacero (30 abr. 2026, 316 mm en 3 días) había alerta roja por inundación en **92 barrios, 212.160 personas**. La app hoy muestra **15 barrios y 5.356 personas** por inundación, y **22 barrios y 25.979 personas** por deslizamiento: el suelo queda saturado tras 375 mm en 30 días. La cifra vieja venía de los datos anteriores al POT.
- **Qué:**
  - README (pregunta «¿A quién avisar?») con las cifras actuales.
  - En el panel de alertas, «×1.39» pasa a decir «amenaza +39 %», sin partir la línea y con explicación al pasar el cursor.
  - El aviso sin alerta dice «ninguna amenaza sube más de X % sobre lo normal».
  - En el panel de clima, los multiplicadores usan coma decimal (×1,39).
- **Para Steven:** si el pitch o `jurado.md` citan 92 barrios o 212.160 personas en el peor aguacero, cambiar por «alerta roja por inundación en 15 barrios (5.356 personas) y por deslizamiento en 22 (25.979 personas)».
- **Probado:** en el navegador, con «Simular el peor aguacero registrado». Build OK, 76/76.
- **Archivos:** `src/components/AlertasPanel.tsx`, `src/components/ClimaPanel.tsx`, `src/styles.css`, `README.md` (sección 1, ¿A quién avisar?), esta bitácora.
- **PR:** pendiente.

## 2026-12-09 12:40 · Texto: las razones de cada medida, más directas
- **Problema:** las razones del top 3 encadenaban dos puntos y repetían «con» («…hay que bajar el peligro en la fuente con limpieza de lotes con vegetación…»), y sonaban a plantilla.
- **Qué (sin cambiar ninguna regla):**
  - **Mitigar:** «Amenaza alta de incendio de vegetación y viviendas frágiles (material precario, pocos pisos). La obra ataca la causa: limpieza de lotes con vegetación y franjas cortafuego.»
  - **Mitigar con arroyo canalizado:** «…El arroyo ya está canalizado (zonificación del Distrito): toca mantener y limpiar el canal, destapar sumideros y elevar viviendas.»
  - **Comunicar:** «Amenaza media de … y hogares vulnerables. Una obra no se justifica; sí alerta temprana, simulacros y un plan comunitario.»
  - **Casos puntuales:** «…reciben mitigación puntual, para que ninguno quede solo vigilado.»
- **También:** se actualizaron las plantillas citadas en `docs/motor-decisiones.md`.
- **Probado:** top 3 en el navegador. Build OK, 76/76 (las pruebas de canalización siguen pasando).
- **Archivos:** `src/model/measures.ts`, `src/model/prioritize.ts`, `docs/motor-decisiones.md`, esta bitácora.
- **PR:** pendiente.

## 2026-12-09 12:25 · Tests: coherencia de los datos reales
- **Revisión:** las 7.812 manzanas no tienen valores imposibles. No hay IDs ni coordenadas repetidos, ni hogares sin personas, y el promedio va de 1 a 8 personas por hogar (rango real: 5–3.551 personas y 3–860 hogares por manzana; pisos de 1 a 25).
- **Qué:** 3 pruebas nuevas en `src/data/datos.test.ts` para que una regeneración del pipeline no rompa esto sin aviso:
  - en cada manzana, personas ≥ hogares y como mucho 8 personas por hogar;
  - los totales de manzanas y personas de cada barrio en `barrios.geojson` cuadran con las manzanas;
  - la población total es la del README: 1.114.754 personas en 7.812 manzanas.
- **Resultado:** 76/76.
- **Para Ronaldo:** si regeneras los datos y cambia la población total, actualiza el README y esta prueba.
- **Archivos:** `src/data/datos.test.ts`, esta bitácora.
- **PR:** pendiente.

## 2026-12-09 12:10 · Modelo: la localidad de cada zona es la de la mayoría de su gente
- **Hallazgo:**
  - 273 manzanas tienen una localidad distinta a la de su barrio, porque 22 barrios cruzan el límite entre dos localidades.
  - El modelo tomaba la localidad de la **primera manzana del archivo** (`items[0]`), así que era arbitraria. Ejemplos: el barrio **Riomar** salía en «Norte - Centro Histórico», y Alto Prado, El Recreo, Cevillar y Chiquinquirá en una localidad distinta a la de `barrios.geojson`.
  - Los totales de manzanas y personas por barrio sí cuadran con `barrios.geojson` (0 diferencias).
- **Qué:** `localidadPrincipal()` en `prioritize.ts` elige la localidad donde vive la mayoría de las personas de la zona. Cambian 9 zonas (Juan Mina, La Alboraya, Zona Franca, Riomar, Alto Prado, El Recreo, Chiquinquirá, San José y Cevillar), y todas quedan como en `barrios.geojson`. No cambia ningún puntaje, costo ni orden: solo la etiqueta y el filtro «Todas las localidades».
- **Prueba nueva:** en un barrio limítrofe gana la localidad con más gente, no la del primer inmueble (73/73).
- **Archivos:** `src/model/prioritize.ts`, `src/model/model.test.ts`, esta bitácora.
- **PR:** pendiente.

## 2026-12-09 11:55 · Rendimiento: el GeoJSON pesa 5,8 MB sin comprimir y 225 KB con gzip
- **Medición (build de producción, `vite preview`):** HTML listo en 130 ms. Lo que más pesa:

| Archivo | Sin comprimir | Con gzip -9 |
|---|---|---|
| `data/real/inmuebles.geojson` | 5.770 KB | 225 KB |
| `data/real/inundacion_pot.geojson` | 869 KB | 61 KB |
| `data/real/arroyos_estado.geojson` | 806 KB | 145 KB |
| `data/real/barrios.geojson` | 157 KB | 30 KB |
| JS (`index-*.js`) | 1.368 KB | 385 KB (transferido) |

- **Riesgo para la demo:** si el servidor no comprime los `.geojson`, en la red del evento se bajan 5,8 MB antes de ver el mapa, 25 veces más que comprimido. `vite preview` no los comprime y el repo no tiene `vercel.json`.
- **Para Maxy (deploy):** en el deploy de Vercel, revisar que `/data/real/inmuebles.geojson` llegue comprimido: en las DevTools del navegador, pestaña Red, columna «Content-Encoding» = `br` o `gzip`. Si llega sin comprimir, servirlo como `.json` (Vercel siempre comprime `application/json`) o fijar en `vercel.json` el encabezado `Content-Type: application/json` para `/data/(.*).geojson`. Por verificar el día del deploy.
- **Archivos:** solo esta bitácora.
- **PR:** pendiente.

## 2026-12-09 11:40 · Contraste: todo el texto pasa WCAG AA
- **Cómo:** script en el navegador que calcula la relación de contraste de cada texto visible contra su fondo real (incluye el panel de zona abierto y los desplegables abiertos), con umbral AA: 4,5:1 para texto normal y 3:1 para grande.
- **Fallaban 2:**
  - el «¿?» de la pregunta 2 (`#2b4766`, 1,97:1) pasa a `#4a6b8f`, 3,3:1;
  - el número de críticas de la fila seleccionada del ranking (`.crit`, `#ef4444` sobre la fila resaltada, 4,18:1, 13 px) pasa a `#f87171`, más de 5:1.
- **Resultado:** 0 textos por debajo de AA. Build OK, 72/72.
- **Archivos:** `src/styles.css`, esta bitácora.
- **PR:** pendiente.

## 2026-12-09 11:25 · Prueba de «Cargar otros datos»: funciona y conserva los datos si el archivo falla
- **Cómo:** en el navegador se entregaron archivos al `input[type=file]` sin usar el selector.
- **Resultado:**
  - GeoJSON semilla (`prueba.geojson`): el encabezado dice «Archivo prueba.geojson: 2.780 inmuebles» y el plan se recalcula (89 críticos; top 3: Nueva Colombia, Rebolo y La Chinita).
  - CSV con `;` y coma decimal (2 filas): carga bien, «Archivo mini.csv: 2 inmuebles».
  - JSON roto y GeoJSON vacío: aviso «No se pudo leer el archivo…» y se conservan los datos anteriores.
- **Detalle menor (para Maxy, lógica de carga en `src/App.tsx`):** con un JSON roto el aviso muestra el texto técnico del navegador en inglés («Expected property name or '}' in JSON at position 1…»). Debería decir «No se pudo leer el archivo: no es un GeoJSON, JSON o CSV válido».
- **README:** la tarea «Prueba completa en el navegador» queda marcada.
- **Archivos:** `README.md` (sección 5), esta bitácora.
- **PR:** pendiente.

## 2026-12-09 11:10 · Prueba del CSV del plan: cuadra con la app, salvo las zonas de monitoreo
- **Cómo:** en el navegador se capturó el archivo que genera «⬇ CSV» (`plan-barranquilla-previene.csv`, `text/csv;charset=utf-8`), sin descargarlo.
- **Resultado:** 178 zonas, 15 columnas. Con el 50 %: 6 zonas con `en_plan = si`, costo $54.269 M (la app dice $54,3 mil M) y críticas de 31 a 20 (bajan 11). Todo cuadra con la pregunta 2.
- **Inconsistencia encontrada:** 126 de las 127 zonas «vigilar» traen `costo_millones` mayor que 0 (3.730 M en total) y `en_plan = no`, pero la app las marca como «Monitoreo sin costo» y las deja fuera del costo total ($120,6 mil M). Quien sume la columna en Excel obtiene $124,3 mil M y cree que esas zonas quedaron fuera del plan por falta de dinero.
- **Para Maxy (lógica del CSV en `src/App.tsx`, función que arma `cab`):** en las zonas donde `soloMonitoreo(z)` es verdadero, escribir `en_plan = monitoreo` y `costo_millones = 0`, para que el CSV cuadre con la app. Así la suma de la columna da $120,6 mil M.
- **README:** la tarea de prueba completa queda con el CSV verificado; solo falta «Cargar otros datos», a mano.
- **Archivos:** `README.md` (sección 5), esta bitácora.
- **PR:** pendiente.

## 2026-12-09 10:55 · Accesibilidad: el top 3 de la pregunta 1 se usa con teclado
- **Problema:** las tres zonas de «¿Qué zonas atiendo primero?» solo respondían al clic: no se podía llegar a ellas con Tab ni abrirlas con Enter. La lista «Orden de intervención» ya era accesible.
- **Qué:** cada zona del top 3 recibe `tabIndex=0`, se abre con Enter o Espacio y muestra el contorno amarillo de foco (`.top li:focus-visible`), igual que el ranking.
- **Probado:** con foco en El Bosque, Enter abre su panel («Prioridad 2…»). Build OK, 72/72.
- **Archivos:** `src/components/KeyAnswers.tsx`, `src/styles.css`, esta bitácora.
- **PR:** pendiente.

## 2026-12-09 10:40 · Pregunta 2: la barra «Después del plan» no aparenta un resultado antes de ejecutar
- **Problema:** antes de pulsar «Ejecutar plan», la barra «Después del plan» mostraba los mismos colores que «Antes», lo que se leía como «el plan no cambia nada».
- **Qué:** hasta que se ejecuta el plan, la barra sale en gris tenue (`.barra-sin-ejecutar`) y la etiqueta dice «Después del plan · sin ejecutar». Al ejecutarlo vuelve a sus colores.
- **Probado:** en el navegador, antes y después de «Ejecutar plan». Build OK, 72/72.
- **Archivos:** `src/components/KeyAnswers.tsx`, `src/styles.css`, esta bitácora.
- **PR:** pendiente.

## 2026-12-09 10:25 · README: el mapa muestra 179 barrios oficiales, no 212
- **Qué:** el README (funcionalidad «01 · Mapa interactivo») decía «212 barrios», la cifra de la capa OSM anterior. Desde que el pipeline usa el POT (capa U-17) son **179 barrios oficiales**. 178 tienen manzanas censadas y el único sin datos es Villa San Carlos II, por eso el encabezado de la app dice «en 178 barrios».
- **Para Pimienta:** `docs/arquitectura-demo.md` (líneas 47, 170 y 576) y `docs/investigacion/respaldo.md` (líneas 35, 89 y 150) siguen diciendo «212 barrios». Debe decir «179 barrios oficiales del POT (178 con manzanas censadas)». Además, la fuente de `barrios.geojson` ya no es «OSM admin9» sino el «POT, capa 91 (U-17)».
- **Para Steven:** si el pitch o `jurado.md` mencionan 212 barrios, aplica la misma corrección (hoy no aparece).
- **Archivos:** `README.md` (sección 2), esta bitácora.
- **PR:** pendiente.

## 2026-12-09 10:10 · Mapa: en tableta la zona se encuadra en el espacio libre
- **Problema:** el encuadre al elegir una zona solo dejaba lugar al panel con el mapa a 760 px o más. En tableta (mapa de unos 720 px) la zona quedaba centrada y la tapaba el panel de 360 px.
- **Qué:** con el mapa entre 560 y 760 px se reservan 420 px a la derecha para el panel. En celular sigue igual: allí el panel ocupa todo el ancho.
- **Probado:** tableta con El Bosque: la zona queda en la mitad izquierda, a la vista. Build OK, 72/72.
- **Archivos:** `src/components/Map.tsx`, esta bitácora.
- **PR:** pendiente.

## 2026-12-09 09:55 · Tableta: el panel de zona deja ver el mapa
- **Problema (768×1024):** con la regla de celular, el panel ocupaba todo el ancho del mapa y tapaba la zona seleccionada.
- **Qué:** entre 600 y 900 px de ancho, el panel mide 360 px y queda a la derecha, y la mitad izquierda del mapa queda libre. En celular (< 600 px) sigue a todo el ancho.
- **Probado:** tableta con Villanueva (se ven Barlovento, el Centro y la zona), celular sin cambios. Build OK, 72/72.
- **Archivos:** `src/styles.css`, esta bitácora.
- **PR:** pendiente.

## 2026-12-09 09:40 · Celular: el panel de zona aparece a la vista y sin tapar los botones
- **Problema (375×812):**
  - Al tocar una zona de la lista «¿Qué zonas atiendo primero?», el panel se abría dentro del mapa, que quedaba más arriba fuera de la vista (borde superior en −247 px): parecía que no pasaba nada.
  - Además, los botones del mapa («Ejecutar plan», «Reportar», «Colorear por») tapaban el título del panel.
- **Qué:**
  - En celular el panel flota dentro del mapa debajo de esos botones (`top: 152px`, ancho completo, con desplazamiento interno).
  - Al elegir una zona, la página se desplaza hasta el panel (`scrollIntoView`, solo con ancho ≤ 900 px y si el panel está fuera de la vista).
- **Probado:** en celular, al tocar El Bosque en la lista se ve el panel completo («Prioridad 2…», título y cifras). Escritorio sin cambios. Build OK, 72/72.
- **Archivos:** `src/components/ZonePanel.tsx`, `src/styles.css`, esta bitácora.
- **PR:** pendiente.

## 2026-12-09 09:20 · Panel de zona: en el proyector las cifras se ven sin desplazar
- **Problema:** a 1280×720 el panel de zona mide unos 300 px. Las notas de fuente (barrio por cercanía, POT o FIRMS) iban justo después de la razón y empujaban las cifras clave (manzanas, personas, críticas, costo) fuera de la vista.
- **Qué:** las notas pasan al final del panel, después de las barras de riesgo antes/después, bajo un título «De dónde sale» con una línea separadora. El texto no cambia.
- **Probado:** a 1280×720 en Villas de San Pablo, las cifras se ven sin desplazar y las notas aparecen al bajar. Build OK, 72/72.
- **Archivos:** `src/components/ZonePanel.tsx`, `src/styles.css`, esta bitácora.
- **PR:** pendiente.

## 2026-12-09 09:05 · Simulación: cómo cambiaría el plan con la asignación de barrio POT → OSM
- **Qué:** simulación sobre una copia temporal fuera del repo; no se tocaron los datos. Las 81 manzanas asignadas por cercanía que caen en un polígono de barrio OSM (`admin_level=9`) se reasignaron a ese barrio, y se corrió el plan con los parámetros por defecto.
- **Resultado:**

| | Actual | Con POT → OSM |
|---|---|---|
| Top 3 | Villas de San Pablo, El Bosque, Villanueva | **igual** |
| Villas de San Pablo | 20.428 personas expuestas, 3 críticas | 9.628 personas, 1 crítica |
| 25 % del costo total | 0 de 31 críticas bajan | 6 de 31 (890 personas), −9 % |
| 50 % del costo total | 6 zonas, 11 de 31 (1.218 personas), −15 % | 13 zonas, 15 de 31 (2.020 personas), −21 % |
| 100 % | 31 de 31, −37 % | 31 de 31, −37 % |

- **Lectura:** el orden de las zonas prioritarias no cambia. Las cifras del plan con presupuesto parcial mejoran, porque las zonas quedan más pequeñas y homogéneas y el presupuesto alcanza para más. Si se aplica, hay que actualizar el README, el guion del pitch (Steven) y el pipeline (Ronaldo).
- **Archivos:** solo esta bitácora.
- **PR:** pendiente.

## 2026-12-09 08:45 · Datos: la zona #1 «Villas de San Pablo» mezcla varias urbanizaciones (verificado con OSM)
- **Qué se revisó:** las manzanas que el pipeline asigna al barrio del POT más cercano, porque no caen en ningún polígono U-17. Se contrastaron con OpenStreetMap (Overpass, consultado el 9 dic. 2026): la relación `boundary=administrative`, `admin_level=9` «Villas de San Pablo», de 0,57 km², y los polígonos de barrio de OSM que el pipeline ya tiene en caché (`osm_admin.json`, 120 barrios).
- **Resultado:**
  - El límite OSM de Villas de San Pablo contiene **53 de las 98 manzanas** de la zona, con 6.090 de sus 20.428 personas.
  - **Las 3 manzanas críticas de la zona #1 quedan fuera** de ese límite.
  - Las manzanas asignadas por cercanía que sí caen en un polígono OSM se reparten así: Villas de San Pablo 26 (4.214 personas), **Caribe Verde 3 (7.123 personas)**, **Villas de la Cordialidad 1 (3.246)**, Ciudad Caribe 2 (331) y Ciudadela de Paz 5 (100). De Las Granjas salen Urbanización Sevilla Real 17 (819) y Sinaí Etapa II 7 (485); de 7 de Abril, Villa Valery 9 (449).
  - En total, los polígonos OSM resolverían **81 de las 176** manzanas asignadas por cercanía.
- **Propuesta (no aplicada):** en `build_data.py`, asignar el barrio en este orden: polígono POT → **polígono de barrio OSM** → POT más cercano. La zona #1 perdería unas 11.000 personas a favor de barrios nuevos (Caribe Verde, Villas de la Cordialidad…). Probablemente cambie el top 3 y las cifras del plan.
- **Por qué no se aplicó:** cambia el ranking y las cifras del pitch la noche antes del congelamiento, y toca el pipeline de Ronaldo. Queda para que Luis decida. Mientras tanto, el panel de zona ya avisa que 71 de 98 manzanas se asignaron por cercanía (entrada de las 08:20).
- **Archivos:** solo esta bitácora.
- **PR:** pendiente.

## 2026-12-09 08:20 · Trazabilidad: la zona avisa cuántas manzanas se asignaron al barrio por cercanía
- **Hallazgo:** 177 manzanas (26.326 personas) no caen dentro de ningún polígono de barrio del POT (U-17), y el pipeline les asigna el más cercano (`POT-U17-cercano`). Estaba documentado en FUENTES y en la trazabilidad de cada manzana, pero no a nivel de zona.
  - En la **zona #1, Villas de San Pablo**, son 71 de 98 manzanas y 18.552 de sus 20.428 personas. Su polígono oficial mide 0,13 km², y las manzanas asignadas quedan a una mediana de 476 m (máximo 1,9 km).
  - Es probable que sea la expansión de la urbanización, que el mapa de barrios no incluye, pero el jurado debe saber que el nombre es una asignación.
- **Qué:** `Zona` gana los campos `fueraDeBarrio` y `personasFueraDeBarrio` (conteo; no cambia ningún puntaje ni el orden). Cuando afecta al 10 % o más de las manzanas, el panel de zona dice: «71 manzanas de 98 (18.552 personas) quedan fuera del polígono oficial del barrio (POT, U-17) y se asignaron al barrio más cercano…». Zonas afectadas: Villas de San Pablo, Juan Mina, Las Granjas, El Pueblo, Siape, Los Ángeles I y El Golfo.
- **Prueba nueva:** la suma por zona cuadra con las manzanas marcadas en el GeoJSON (72/72).
- **Para Ronaldo (opcional):** revisar si hay una capa más reciente de barrios o de urbanizaciones (por ejemplo el catastro) que cubra la expansión de Villas de San Pablo.
- **Archivos:** `src/model/prioritize.ts`, `src/components/ZonePanel.tsx`, `src/data/datos.test.ts`, `README.md` (estado de los datos), esta bitácora.
- **PR:** pendiente.

## 2026-12-09 08:00 · Prueba completa de la demo en el navegador (build de producción)
- **Recorrido:** cargar → «Ejecutar plan» → atajos de presupuesto → pesos → zona y manzana (iteraciones anteriores) → clima, alertas, reporte y 3D (iteraciones anteriores). Sin errores en la consola.
  - **Presupuesto:** con 10 % y 25 %, 0 de 31; con 50 %, 11 de 31, 1.218 de 4.254 personas y −15 %; con 100 %, 31 de 31. Coincide con la tabla del README.
  - **Pesos:** con 80 % para la condición del hogar, el puesto 2 pasa de El Bosque a Las Gardenias. Al volver al 50 %, el orden se restablece.
- **Falta probar a mano:** «⬇ CSV» y «Cargar otros datos», porque abren una descarga o un selector de archivos.
- **Archivos:** `README.md` (nota en la tarea de prueba completa), esta bitácora.
- **PR:** pendiente.

## 2026-12-09 07:45 · Tests: invariantes del plan con los datos reales
- **Qué:** en `src/data/datos.test.ts` hay 4 pruebas nuevas que corren el plan con los datos reales (7.812 manzanas) al 0 %, 10 %, 25 %, 50 %, 75 % y 100 % del costo total:
  - con presupuesto 0 no cambia nada;
  - más presupuesto nunca deja más críticos ni más personas en riesgo;
  - el riesgo de ninguna manzana sube, y los conteos por nivel suman el total;
  - el gasto nunca supera el presupuesto.
  - Antes solo estaban probados con datos sintéticos.
- **Resultado:** todas pasan, 71/71.
- **README:** quedan marcadas tres tareas de Luis: invariantes con datos reales, adapter con el GeoJSON real, y ranking y panel.
- **Archivos:** `src/data/datos.test.ts`, `README.md` (sección 5), esta bitácora.
- **PR:** pendiente.

## 2026-12-09 07:25 · Panel de zona: fuente oficial también en inundación y deslizamiento
- **Qué:** las zonas con inundación o deslizamiento como amenaza dominante (datos reales) muestran bajo la razón: «Amenaza tomada del mapa oficial del POT de Barranquilla (U-11, inundación / U-10, remoción en masa; Decreto 0893 de 2024)». Así las tres amenazas dicen de dónde salen, y el contraste con la nota de incendio (indicador satelital) queda explícito.
- **Pruebas:** 67/67 y build. Verificado en el navegador con El Bosque.
- **Archivos:** `src/components/ZonePanel.tsx`, esta bitácora.
- **PR:** pendiente.

## 2026-12-09 07:10 · README: sección de datos al día con las capas del Distrito
- **Qué:** en la tabla de capas de la sección 3 del README:
  - se agregaron las filas «Arroyos canalizados y sin canalizar» (`riesgos/influencia`) y «Áreas en riesgo» (`riesgos/riesgos`), con el papel de cada una: contexto o contraste, ninguna entra en la fórmula;
  - la fila de incendio dice que no hay mapa oficial y que la app lo avisa.
- En «Estado de los datos reales» se sumó el contraste (22 de 31 críticas en áreas en riesgo oficiales; las 9 restantes son de incendio), y el conteo de pruebas pasó de 15/15, que era viejo, a 67/67.
- **Archivos:** `README.md`, esta bitácora.
- **PR:** pendiente.

## 2026-12-09 06:55 · Tooltip de manzana con el nivel oficial del Distrito
- **Qué:** al pasar el cursor por una manzana, el tooltip suma «Mapa oficial del Distrito: riesgo alto» (o el nivel que corresponda) cuando cae en un «Área en riesgo» oficial. Antes eso solo se veía al hacer clic. Ejemplo verificado: la manzana crítica de Villa del Rosario (75) está en riesgo alto según el Distrito.
- **Revisado sin cambios:**
  - La consola no muestra errores.
  - Pesos de carga: JS 385 KB comprimido, `inmuebles.geojson` 5,8 MB sin comprimir y las capas de contexto bajo demanda.
- **Archivos:** `src/components/Map.tsx`, esta bitácora.
- **PR:** pendiente.

## 2026-12-09 06:40 · Supuestos: párrafo «Datos» con qué es oficial y qué es estimado
- **Qué:** en «Ajustes avanzados y supuestos», con datos reales, hay un párrafo nuevo, «Datos»:
  - inundación y deslizamiento salen del POT (U-11 y U-10, Decreto 0893 de 2024);
  - el incendio es un indicador (NASA FIRMS + ESA WorldCover) porque no hay mapa oficial;
  - personas y hogares vienen del censo DANE 2018 por manzana, y el estado de la vivienda y la informalidad son estimados del censo y OSM;
  - las «Áreas en riesgo» y los arroyos canalizados solo son contraste y contexto.
  - Remite a `FUENTES.md`.
- **También:** «Prioridad: Σ riesgo × personas (personas-equivalentes)» pasa a «primero va la zona con más gente en más peligro (suma de riesgo × personas de sus manzanas)».
- **Por qué:** el reto pide trazabilidad. El jurado debe poder ver en la app, en un solo lugar, qué parte del resultado es oficial y qué parte es estimada.
- **Archivos:** `src/App.tsx` (solo texto de supuestos), esta bitácora.
- **PR:** pendiente.

## 2026-12-09 06:25 · Vista 3D: la leyenda explica la altura en palabras
- **Qué:** la nota de la leyenda en 3D decía «Altura: personas-equivalentes en riesgo del barrio (Σ riesgo × personas)». Ahora dice «Altura: cuánta gente hay en riesgo en el barrio (más personas y más riesgo, columna más alta) · color: riesgo promedio · al ejecutar el plan, las columnas bajan». El cálculo no cambia.
- **Revisado sin cambios:**
  - Los modos «Amenaza» y «Medida» del mapa coinciden con su leyenda.
  - En 3D, la columna más alta es Villas de San Pablo (20.428 personas expuestas), lo que cuadra con el ranking.
- **Archivos:** `src/App.tsx` (solo el texto de la leyenda), esta bitácora.
- **PR:** pendiente.

## 2026-12-09 06:10 · Reportar: la leyenda se pliega mientras se llena el reporte
- **Qué:** el formulario «Nuevo reporte ciudadano» aparecía encima de la leyenda desplegada y la tapaba a medias. Ahora la leyenda se pliega mientras el formulario está abierto, igual que con el panel de zona o el de alertas, y vuelve a abrirse al cerrarlo.
- **Revisado sin cambios:** el flujo de reporte. Se toca el mapa, se elige el tipo, el texto es opcional y la nota dice que es una demostración que no cambia el puntaje.
- **Archivos:** `src/App.tsx` (solo la condición visual `open` de la leyenda, una línea; parte visual de Luis), esta bitácora.
- **PR:** pendiente.

## 2026-12-09 05:55 · Alertas: el panel ya no queda bajo la leyenda
- **Qué:** con «Simular el peor aguacero registrado», el panel de alertas (a la izquierda del mapa) llegaba hasta abajo, y la barra plegada «Situación actual» de la leyenda tapaba su última tarjeta. Ahora el panel deja libre esa franja (`max-height: calc(100% - 124px)`). Se desplaza por dentro como antes.
- **Revisado sin cambios:** el contenido de las alertas del 30 abr. 2026, que coincide con las fuentes:
  - roja por inundación: ×1,39, 5.356 personas en 15 barrios;
  - roja por deslizamiento: 25.979 personas en 22 barrios.
- **Archivos:** `src/styles.css`.
- **PR:** pendiente.

## 2026-12-09 05:40 · «¿Quién paga?»: la relación 4:1 se marca como referencia junto a la cifra
- **Qué:** la línea «Pérdidas evitadas estimadas: ≈ $217,1 mil M» ahora dice al lado «4 por cada $1 invertido, referencia internacional, no un estudio local». Antes esa aclaración solo estaba dentro del desplegable «Ver fuentes y supuestos».
- **Por qué:** es la cifra más llamativa del panel y viene de una referencia externa (NIBS 2019; Banco Mundial, *Lifelines* 2019), no de un cálculo con datos de Barranquilla. Debe leerse así sin abrir nada.
- **Revisado sin cambios:** los demás bloques del panel izquierdo (temporada, amenaza, presupuesto y orden de intervención).
- **No tocado:** el CSV del plan no trae la fuente de la amenaza de cada zona, pero `exportarCSV` es lógica de `App.tsx` (Maxy). Propuesta para Maxy: agregar una columna `fuente_amenaza` («POT U-11/U-10» para inundación y deslizamiento, «indicador NASA FIRMS + ESA WorldCover» para incendio).
- **Archivos:** `src/components/QuienPaga.tsx`.
- **PR:** pendiente.

## 2026-12-09 05:20 · README: guion de la demo con las cifras que muestra la app hoy
- **Qué:** el guion del pitch en el README (sección 6) decía «con $20 mil M, 32 de 49 críticos bajan» y «en lluvias los críticos se multiplican por 4». Se comprobó en la app con datos reales:
  - en año normal hay 31 manzanas críticas (4.254 personas);
  - con «Lluvias», 53 (8.259 personas), es decir ×1,7, no ×4;
  - con «Sequía», 34.
- El guion ahora usa el top 3 actual, el ejemplo de la manzana de Me Quejo (75,5, que el Distrito también pone en riesgo alto), «50 % = $60,3 mil M → 11 de 31, −15 %» y «lluvias: de 31 a 53».
- **Aviso a Steven:** si `docs/pitch.md` usa el «×4» de lluvias, cambiarlo por «de 31 a 53 manzanas críticas».
- **Archivos:** `README.md` (sección 6, guion).
- **PR:** pendiente.

## 2026-12-09 05:05 · Panel de zona: el incendio se presenta como indicador satelital, no como mapa oficial
- **Qué:** en las zonas con incendio como amenaza dominante (datos reales), el panel agrega una nota bajo la razón: Barranquilla no publica un mapa oficial de amenaza por incendio. El nivel es un indicador hecho con focos de calor satelitales (NASA FIRMS, 2001–2025) y vegetación de ESA WorldCover; cada foco tiene ~375 m de precisión y puede ser una quema de lote o de basura.
- **Por qué:** dos de las tres primeras zonas son de incendio (Villas de San Pablo y Villanueva). El jurado debe ver en la app, no solo en `FUENTES.md`, qué tan firme es esa amenaza frente a las de inundación y deslizamiento, que sí son oficiales (POT).
- **También:** la aclaración «contados por manzana del censo» del título de la Pregunta 2 ahora fluye con el texto del título; en pantallas medianas se partía en pedazos al lado.
- **Pruebas:** 67/67 y build. Verificado en el navegador con el panel de Villanueva, y el título a 1133 px y a 1280×720.
- **Archivos:** `src/components/ZonePanel.tsx`, `src/components/KeyAnswers.tsx`, `src/styles.css`.
- **PR:** pendiente.

## 2026-12-09 04:45 · Datos: revisión de las críticas por incendio que el mapa oficial no cubre
- **Qué:** se revisaron una por una las 31 manzanas críticas (fuente de la amenaza, nivel oficial y vulnerabilidad).
  - Las 22 que caen en áreas en riesgo oficiales son de deslizamiento (POT U-10) o incendio.
  - Las **9 que quedan fuera son todas de incendio** (FIRMS + WorldCover): Villanueva (4), Juan Mina (4) y Barlovento (1). El mapa oficial no cubre incendios. Esto corrige la entrada de las 03:40, que solo daba los barrios.
- **Comprobación en Villanueva:** 55 focos FIRMS a menos de 1 km y 15 a menos de 300 m de la manzana de muestra. Se repiten cada año (15 en 2025) y la mayoría está a unos 100 m de manzanas habitadas, sobre vegetación. La señal es real.
- **Cambio:** `FUENTES.md` documenta los dos límites de esta fuente: la precisión de ~375 m de VIIRS, y que «incendio presunto de vegetación» puede incluir quemas de basura o de lotes.
- **Aviso a Steven (pitch y jurado):** dos de las tres primeras zonas (Villas de San Pablo y Villanueva) son de incendio. Si el jurado pregunta, decir que es un indicador de susceptibilidad hecho con focos satelitales de la NASA y cobertura vegetal de la ESA, no un mapa oficial de amenaza, y que Barranquilla no publica ese mapa (servidor del Distrito revisado el 9 dic. 2026).
- **Archivos:** `public/data/real/FUENTES.md`, esta bitácora.
- **PR:** pendiente.

## 2026-12-09 04:25 · Revisión en celular y proyector; aclaración de unidad en la Pregunta 2
- **Revisado:**
  - Celular (375×812): la leyenda abierta, con los elementos nuevos (zonas que se inundan y arroyo sin canalizar), queda por encima de los créditos, sin taparse.
  - Proyector (1280×720): con el plan ejecutado se leen el «11 de 31», el −15 % y los rótulos de cambio por zona.
- **Cambio:** el título de la Pregunta 2 conserva la redacción del reto («¿Cuántos inmuebles críticos…?») y, con datos reales, agrega «· contados por manzana del censo». Al pasar el cursor explica que el DANE publica por manzana, no por inmueble. Antes el título decía «inmuebles» y la cifra, «manzanas», sin explicar la diferencia.
- **Archivos:** `src/components/KeyAnswers.tsx`, `src/styles.css`.
- **PR:** pendiente.

## 2026-12-09 04:05 · Trazabilidad: cada manzana se contrasta con el mapa oficial de riesgo
- **Qué:**
  - `build_data.py` agrega a cada manzana el campo opcional `riesgo_pot`, con el nivel de las «Áreas en riesgo» del Distrito (servicio `riesgos/riesgos`): bajo, medio, alto, muy alto o «ninguna». 663 manzanas caen en un área en riesgo oficial.
  - El esquema (`Inmueble.riesgo_pot?`), el adapter y la prueba de contrato aceptan el campo.
  - Al hacer clic en una manzana, debajo de la fórmula aparece: «Contraste: el mapa oficial de riesgo del Distrito la pone en riesgo alto», con la fuente. Si cae fuera, lo dice, y aclara si su amenaza es incendio, que ese mapa no cubre.
- **Por qué:** el jurado puede comparar en cada punto el nivel del modelo con el de la autoridad, sin que el dato oficial entre en la fórmula. Los números del plan no cambian. La validación completa está en la entrada de las 03:40.
- **Pruebas:** 67/67 y build sin errores. Verificado en el navegador: en Me Quejo, una manzana crítica (75,5) aparece en riesgo **alto** según el Distrito.
- **Archivos:** `scripts/build_data.py`, `public/data/real/inmuebles.geojson` (5,9 MB), `src/data/schema.ts`, `src/data/adapter.ts`, `src/data/datos.test.ts`, `src/components/ZonePanel.tsx`, `src/styles.css`, `public/data/real/FUENTES.md`, `README.md` (fila «02 · Riesgo explicable»).
- **Avisos:** Ronaldo: tu pipeline tiene una nueva función, `marcar_riesgo_pot()`, y `OPCIONALES` ganó `riesgo_pot`.
- **PR:** pendiente.

## 2026-12-09 03:40 · Validación: el modelo contra las «Áreas en riesgo» oficiales del Distrito
- **Qué:** se cruzaron los niveles del modelo (pesos por defecto, año normal y todas las amenazas) con la capa oficial «Áreas en riesgo» del Distrito: servicio `riesgos/riesgos`, 1.568 polígonos de riesgo bajo a muy alto, consultado el 9 dic. 2026.
  - URL: https://miciudad.barranquilla.gov.co/gis/rest/services/riesgos/riesgos/MapServer/1
  - Asignación por centroide de la manzana. Si caen varios polígonos, se toma el nivel más alto.
- **Resultado (manzanas):**

| Modelo \ POT | Muy alto | Alto | Medio | Bajo | Fuera |
|---|---|---|---|---|---|
| Crítico | 7 | 9 | 6 | 0 | 9 |
| Alto | 25 | 46 | 20 | 3 | 39 |
| Medio | 43 | 82 | 37 | 14 | 243 |
| Bajo | 92 | 169 | 72 | 38 | 6.858 |

  - **Para el jurado:** 22 de las 31 manzanas críticas caen en un área de riesgo oficial, 16 de ellas en riesgo alto o muy alto, y ninguna en riesgo bajo.
  - De las 9 que quedan fuera, 4 son de Villanueva (incendio de vegetación, que el mapa oficial no cubre), 4 del corregimiento Juan Mina y 1 de Barlovento.
- **Discrepancia encontrada:** 92 manzanas que el Distrito pone en riesgo muy alto salen «bajo» en el modelo. 74 de ellas no tienen ninguna amenaza en nuestros datos. Están en La Esmeralda, Carlos Meisel, El Bosque, Me Quejo y Cuchilla de Villate. La causa:
  - el pipeline puntúa remoción «Media» igual que «Baja» (0,10), por debajo del umbral, porque `FUENTES.md` la trata como «fondo de susceptibilidad»;
  - pero el fondo es «Baja» (6.570 manzanas): «Media» son solo 245, y las 245 caen en áreas de riesgo oficiales, 187 de ellas en riesgo alto o muy alto.
- **Aviso a Ronaldo (no aplicado):** se probó subir «Media» a 0,35.
  - Las 245 manzanas pasan a tener deslizamiento.
  - El costo total baja de $120,6 a $100,6 mil M.
  - El top 3 cambia: Villanueva sale y entra Las Gardenias.
  - El Bosque pasa de «mitigar» a «comunicar». Esto último es menos fiel, no más: la amenaza de la zona es el promedio de sus manzanas expuestas, y las de amenaza media lo diluyen.
  - No se aplicó: contradice una decisión documentada de Ronaldo y cambiaría las cifras del pitch la noche antes. Si se aplica, hay que cambiar a la vez la forma de agregar la amenaza por zona (tarea de Luis), recalcular la tabla del README y rehacer las notas para Steven.
- **Archivos:** solo esta bitácora.
- **PR:** pendiente.

## 2026-12-09 03:10 · Modelo: la razón de la medida sabe si el arroyo ya está canalizado
- **Qué:**
  - `build_data.py` marca cada manzana con el campo opcional `arroyo` («canalizado» o «sin canalizar») según la zonificación por influencia de arroyos del Distrito: 1.580 canalizadas, 306 sin canalizar y 5.926 sin el campo.
  - El esquema (`Inmueble.arroyo?`), el adapter y la prueba de contrato aceptan el campo.
  - `decidirMedida` recibe qué fracción de la zona tiene el arroyo canalizado o sin canalizar:
    - en **mitigar** por inundación, si ≥ 50 % está canalizado, propone mantenimiento del canal y sumideros en vez de «canalización»;
    - en **comunicar**, agrega «parte del arroyo sigue sin canalizar: esa es la obra pendiente» (≥ 25 %) o «el arroyo ya está canalizado: el peligro que queda es el agua por las calles» (≥ 50 %).
- **Efecto con datos reales:** ninguna zona de inundación llega hoy a mitigar (amenaza media), así que el cambio se ve en comunicar:
  - «ya está canalizado» en La Chinita, Santo Domingo de Guzmán, Evaristo Sourdis, 7 de Agosto, Siape, Los Rosales y La Alboraya;
  - «sin canalizar» en Los Olivos I.
  - Los números del plan no cambian: el campo no entra en la fórmula.
- **También:** la leyenda deja libre la escala del mapa, y la última línea ya no queda bajo los créditos de OSM. Ambas se tapaban en pantalla ancha.
- **Pruebas:** 67/67, con 3 pruebas nuevas en `model.test.ts`. Verificado en el navegador con el panel de La Chinita.
- **Archivos:** `scripts/build_data.py`, `public/data/real/inmuebles.geojson`, `src/data/schema.ts`, `src/data/adapter.ts`, `src/data/datos.test.ts`, `src/model/measures.ts`, `src/model/prioritize.ts`, `src/model/model.test.ts`, `src/styles.css`, `public/data/real/FUENTES.md`, `README.md`.
- **Avisos:**
  - Ronaldo: tu pipeline tiene una nueva función, `marcar_arroyo()`, y `validate()` acepta la clave opcional `arroyo`.
  - El esquema ganó un campo opcional; decisión de Luis.
- **PR:** pendiente.

## 2026-12-09 02:45 · Datos: arroyos canalizados y sin canalizar (zonificación oficial del Distrito)
- **Qué:**
  - En el servidor GIS del Distrito (`miciudad`, carpeta `riesgos`) apareció la capa «Zonificación por influencia de arroyos», con tres clases: canalizado, no canalizado y sin influencia.
  - `build_data.py` exporta `public/data/real/arroyos_estado.geojson` (0,8 MB) con las zonas canalizada y no canalizada.
  - El mapa marca con línea blanca punteada la zona de arroyos sin canalizar, y el tooltip de cada zona que se inunda dice si su arroyo ya está canalizado.
  - Hay leyenda nueva, prueba nueva (64/64), y quedaron actualizados FUENTES y el README.
- **Por qué:** la app recomienda «canalización del arroyo» sin saber si ya se hizo. Cruce con las 305 manzanas de inundación: 123 bajo arroyo canalizado, 32 bajo arroyo sin canalizar y 150 fuera de la zonificación (ribera y corregimientos).
  - Sin canalizar: Las Américas (9), Por Fin (5), Evaristo Sourdis (3).
  - Canalizado: La Chinita (26), Santo Domingo de Guzmán (24).
- **También revisado:**
  - `riesgos/riesgos` («Áreas en riesgo», 1.568 polígonos, bajo a muy alto) queda para una próxima iteración.
  - El servidor no tiene una capa oficial de amenaza por incendio: solo inundación y remoción en masa. El incendio sigue saliendo de FIRMS y WorldCover.
- **Siguiente:** usar el estado en la medida. Donde el arroyo ya está canalizado, mitigar debería decir «mantenimiento y limpieza del canal» en vez de «canalización».
- **Archivos:** `scripts/build_data.py`, `public/data/real/arroyos_estado.geojson` (nuevo), `src/components/Map.tsx`, `src/App.tsx` (leyenda), `src/styles.css`, `src/data/datos.test.ts`, `public/data/real/FUENTES.md`, `README.md`.
- **Pendiente / avisos:** Ronaldo: nueva función `write_arroyos_estado()` en tu pipeline.
- **PR:** pendiente.

## 2026-12-09 02:25 · Aviso para Steven: el guion del pitch no coincide con la app actual
No se editó `docs/pitch.md`, porque es de Steven. Correcciones sugeridas, con los datos reales que carga la app por defecto (9 dic. 2026):
- **Línea 51.** Dice: «El Top 3 es Nueva Colombia, Rebolo y La Chinita. Nueva Colombia recibe reubicar…». Debe decir: «El Top 3 es Villas de San Pablo (mitigar, incendio de vegetación), El Bosque (mitigar, deslizamiento en ladera) y Villanueva (comunicar, incendio de vegetación)». Ninguna de las tres es «reubicar»: la única zona con reubicación es El Valle, en el puesto 44.
- **Línea 54.** Dice: «Con $20.000 millones… 32 de 49 inmuebles críticos bajan de nivel, 30 zonas, −28 %». Debe decir: «Con $60,3 mil M (el 50 %, el presupuesto con que arranca la app) bajan de nivel 11 de 31 manzanas críticas, entran 6 zonas y las personas en riesgo bajan 15 %».
- **Líneas 103, 105 y 131.** Cambiar «32 de 49» por «11 de 31 manzanas críticas con $60,3 mil M» y la fuente «datos semilla» por «datos reales: censo DANE 2018 y POT».
- La tabla completa por presupuesto está en el README, Pregunta 2.
- **`docs/jurado.md` (Steven):**
  - Respuesta 1: ya no se usa la semilla por defecto. El encabezado dice «Datos reales: 7.812 manzanas del censo DANE 2018».
  - Respuestas 3 y 9 (líneas 37 y 105): «$20.000 M, 30 zonas, 32 de 49, Top 3 Nueva Colombia, Rebolo y La Chinita» → «50 % = $60,3 mil M, 6 zonas, 11 de 31; Top 3 Villas de San Pablo, El Bosque y Villanueva».
  - Línea 109: el ranking ya sale de datos reales (DANE y POT), no solo de la semilla.
- **`docs/arquitectura-demo.md` y `docs/motor-decisiones.md` (Pimienta):** cambiar «270 críticas / 29.107 personas / 25 % → 8 zonas, 56 de 270» por «31 críticas / 4.254 personas / 50 % → 6 zonas, 11 de 31». La baja de 270 a 31 viene de usar las amenazas oficiales del POT en vez del proxy raster, de excluir la licuefacción y de cruzar la inundación con margen de calle (bitácora de Luis, 8 dic.).

## 2026-12-09 02:15 · README al día con los cambios del 8 y 9 de diciembre
- **Qué:** se actualizaron en el README:
  - la tabla de la Pregunta 2, recalculada con los datos actuales: 31 manzanas críticas, total $120,6 mil M y 50 % → 6 zonas, 11 de 31, −15 %. La tabla anterior decía 270 críticas.
  - el texto de por qué 10 % y 25 % no financian ninguna zona;
  - los rótulos por escalones de zoom;
  - la capa «Zonas que se inundan (POT)»;
  - la leyenda plegada en el proyector;
  - «Vigilar» como monitoreo sin costo;
  - los costos marcados «por verificar», con el tope VIS.
- **Por qué:** el README debe describir la app tal como queda. La tabla vieja contradecía lo que el jurado ve en pantalla.
- **Cómo se calculó:** `evaluar` con `PESOS_DEFAULT`, `SIN_CLIMA`, todas las amenazas y vulnerabilidad relativa, igual que la app (script temporal de vitest, borrado después).
- **Archivos:** `README.md`.
- **PR:** pendiente.

## 2026-12-09 02:00 · Alertas: la lluvia se compara con la historia en vez de decir «percentil 100»
- **Qué:** en el detalle del clima y de las alertas, «(percentil 100)» pasa a «(el mayor desde 2001)». Los demás casos dicen «mayor que el 87 % de los días desde 2001», y el mínimo dice «el menor desde 2001». El año sale de la primera fecha de la serie NASA POWER.
- **Por qué:** «percentil 100» es jerga y se lee como texto generado. El jurado entiende de inmediato «el mayor desde 2001».
- **Verificado:** panel de Alertas → «Simular el peor aguacero registrado» (30 abr. 2026): «Lluvia de 3 días 316 mm (el mayor desde 2001)», con alerta roja por inundación en 15 barrios.
- **Archivos:** `src/model/clima.ts` (solo el texto: índices y multiplicadores sin cambios, 63/63 pruebas).
- **README actualizado:** no aplica.
- **PR:** pendiente.

## 2026-12-09 01:50 · Supuestos: los costos por hogar dicen que no están verificados y citan el tope VIS oficial
- **Qué:** en «Ajustes avanzados y supuestos»:
  - los costos por hogar se presentan como supuestos del equipo, no presupuesto oficial, con enlace a `docs/investigacion/costos.md` (0 de 7 verificados);
  - se cita como referencia el tope de la VIS en Barranquilla: 150 SMMLV, Decreto 1467 de 2019, que con el mínimo de 2026 ($1.750.905, Decreto 1469 de 2025) son unos $263 M;
  - «comunicar $0 M», que salía así por redondeo, se muestra como «$150.000».
- **Por qué:** el AGENTS pide fuente y fecha para toda cifra, o marcarla «por verificar». El costo de reubicar ($180 M) quedó por debajo del tope VIS 2026.
- **Fuentes:**
  - Decreto 1469 de 2025 (salario mínimo 2026); Decreto 0159 de 2026 lo ratificó: https://normograma.mintic.gov.co/mintic/compilacion/docs/decreto_0159_2026.htm
  - Decreto 1467 de 2019 (VIS 150 SMMLV en la aglomeración de Barranquilla): https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=99353
  - Decreto 1607 de 2022 (lo condiciona a demostrar presión del suelo): https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=192813
  - Consultadas el 9 dic. 2026.
- **Archivos:** `src/App.tsx` (texto de supuestos), `src/model/measures.ts` (comentario de `COSTO_UNITARIO`; el valor no cambia).
- **Pendiente / decisión de Luis:** subir `reubicar` de 180 a unos 263 cambia los costos del plan. Pimienta puede añadir la fila a `docs/investigacion/costos.md`.
- **README actualizado:** no aplica (no cambió ningún valor del modelo).
- **PR:** pendiente.

## 2026-12-09 01:35 · Flujo de la demo verificado; el panel ya no queda bajo el crédito del mapa
- **Qué:** el panel de zona y de manzana deja 40 px abajo (`max-height` en `.panel` y en la regla de contenedor ≤ 980 px).
- **Por qué:** la última línea de la trazabilidad, el enlace a `FUENTES.md` y el código DANE, quedaba tapada por el crédito de OpenStreetMap/CARTO.
- **Verificado a 1280×720 con datos reales:**
  - ranking → Nueva Colombia → clic en una manzana: el panel muestra la fórmula y la sección «De dónde sale cada dato» (7 medidos, 3 estimados) se despliega;
  - «Ejecutar plan» en El Bosque: 11 de 31 manzanas críticas bajan de nivel, −15 % de personas en riesgo y $54,3 mil M.
- **Archivos:** `src/styles.css`.
- **README actualizado:** no aplica.
- **PR:** pendiente.

## 2026-12-09 01:20 · Mapa: margen lateral para que los rótulos de zona no se corten en el celular
- **Qué:** el encuadre deja a cada lado el 26 % del ancho del mapa, con un máximo de 90 px, para los rótulos de zona.
- **Por qué:** en el celular (375 px), «3. Villanueva», en la ribera este, quedaba cortado en el borde.
- **Revisado sin cambios:**
  - La poca amenaza de Centro, Modelo, Zona Franca y Barrio Abajo viene de manzanas junto al caño o al río (U-11 bajo, vegetación de orilla). Es coherente con las fuentes.
  - El panel de El Bosque se ve correcto a 1280×720.
- **Archivos:** `src/components/Map.tsx` (`margenesOcupados`).
- **Cómo probarlo:** en vista de celular, al abrir se lee completo «3. Villanueva».
- **README actualizado:** no aplica.
- **PR:** pendiente.

## 2026-12-09 01:05 · Pregunta 1: el «por qué» abre con la cifra que fija el orden
- **Qué:** cada zona de la Pregunta 1 empieza su razón con las personas expuestas y las manzanas críticas, en negrita. Por ejemplo: «20.428 personas expuestas, 3 manzanas críticas. Amenaza alta de incendio…».
- **Por qué:** la razón era solo texto de plantilla y no decía por qué esa zona va antes que otra. El orden sale de las personas en riesgo, y ahora la cifra se ve.
- **Archivos:** `src/components/KeyAnswers.tsx`, `src/styles.css` (`.top .cifra`).
- **Cómo probarlo:** al abrir la app, las 3 zonas de la Pregunta 1 empiezan con su cifra en negrita.
- **README actualizado:** no aplica.
- **PR:** pendiente.

## 2026-12-09 00:55 · Textos: concordancia real en vez de «zona(s)», «hogar(es)», «piso(s)»
- **Qué:** nueva función `plural()` en `src/components/plural.ts`. Cambia estos textos:
  - presupuesto: «Alcanza para 6 zona(s) con 11 manzana(s) crítica(s)» → «Alcanza para 6 zonas con 11 manzanas críticas»;
  - tooltip: «N crítico(s)» → «1 crítico» o «3 críticos»;
  - detalle de manzana: «hogar(es)», «piso(s)» → la forma correcta en cada caso.
- **Por qué:** los paréntesis de plural se leen como texto generado automáticamente.
- **Archivos:** `src/components/plural.ts` (nuevo), `src/App.tsx` (un texto), `src/components/Map.tsx`, `src/components/ZonePanel.tsx`.
- **Cómo probarlo:** el texto bajo el presupuesto dice «Alcanza para 6 zonas con 11 manzanas críticas».
- **README actualizado:** no aplica.
- **PR:** pendiente.

## 2026-12-09 00:45 · Mapa: insignias de zona por escalones de zoom, sin amontonarse
- **Qué:** con la ciudad entera a la vista (zoom < 12,5) se rotulan solo las zonas del plan y las 6 primeras. Desde 12,5 se ven las 12 primeras, y desde zoom 14 todas.
- **Por qué:** desde que las insignias se dibujan siempre (para que «2. El Bosque» no desapareciera), a zoom bajo se amontonaban unas sobre otras.
- **Archivos:** `src/components/Map.tsx` (filtro de `zonas-label`).
- **Cómo probarlo:** a 1280×720 se ven las zonas 1 a 7 con su rótulo y sin superponerse; al acercar aparecen las demás.
- **Medido:** con el panel visible, el mapa carga en menos de 8 s. Los 30–40 s que se vieron antes eran del navegador de pruebas oculto, que frena el dibujado.
- **README actualizado:** no aplica.
- **PR:** pendiente.

## 2026-12-09 00:35 · Mapa: tooltip con nivel, lámina de agua y fuente en cada zona que se inunda
- **Qué:**
  - Al pasar el cursor por una franja del U-11, el tooltip muestra «Zona que se inunda», el nivel de amenaza, la lámina de agua (por ejemplo, 1,5–3 m), el barrio y la fuente: POT de Barranquilla, mapa U-11, Decreto 0893 de 2024.
  - La leyenda pasa de «Calles que se inundan» a «Zonas que se inundan (POT)», porque la capa incluye la ribera además de los corredores de arroyo.
- **Por qué:** trazabilidad. El jurado puede ver de dónde sale cada franja azul y cuánta agua llega, sin abrir `FUENTES.md`.
- **Archivos:** `src/components/Map.tsx`, `src/App.tsx` (texto de la leyenda), `README.md`.
- **Cómo probarlo:** `npm run build && npm run preview`. Acerca el mapa a La Chinita y pasa el cursor sobre lo azul.
- **README actualizado:** «Estado de los datos reales» (nombre de la capa).
- **PR:** pendiente.

## 2026-12-09 00:25 · Mapa: «Calles que se inundan», capa oficial del POT (U-11)
- **Qué:**
  - `build_data.py` exporta `public/data/real/inundacion_pot.geojson`: las 2.301 zonas oficiales de inundación del U-11, simplificadas a 2 m (0,9 MB), con nivel, profundidad y código de fuente.
  - El mapa las dibuja con relleno azul por nivel y un borde claro, desde zoom 11, bajo los puntos. En la leyenda aparecen como «Calles que se inundan (POT)», con la fuente en el título.
- **Por qué:**
  - En Barranquilla el arroyo corre por la calle, y OSM casi no tiene esos tramos: la capa de arroyos de OSM mostraba muy poco.
  - Ahora se ve por qué calle pasa el agua y por qué una manzana sale con inundación. Es la misma capa que usa el modelo, así que el mapa coincide con el dato.
- **Archivos:** `scripts/build_data.py`, `public/data/real/inundacion_pot.geojson` (nuevo), `src/components/Map.tsx`, `src/App.tsx` (leyenda), `src/styles.css`, `src/data/datos.test.ts` (prueba nueva), `README.md`, `public/data/real/FUENTES.md`.
- **Cómo probarlo:** `npm test` (63/63). En la app, acerca el mapa a La Luz, La Chinita o Villanueva: se ven las franjas azules de la ribera y de los arroyos.
- **README actualizado:** «Estado de los datos reales».
- **Pendiente / avisos:** Ronaldo: nueva función `write_inundacion_pot()` en tu pipeline.
- **PR:** pendiente.

## 2026-12-09 00:10 · Mapa: vista inicial más cerca y las 3 zonas prioritarias siempre rotuladas
- **Qué:**
  - El encuadre inicial usa el núcleo urbano (`nucleo(…, 0.02)`) más las manzanas de las 3 zonas prioritarias, en vez de todas las manzanas. Las rurales sueltas del oeste ya no alejan la vista: la escala pasa de 5 km a 3 km a 1280×720.
  - Los rótulos de zona usan anclaje variable (`text-variable-anchor`) y la insignia siempre se dibuja (`icon-allow-overlap`).
- **Por qué:** a zoom bajo, el rótulo «1. Villas de San Pablo» tapaba la insignia de «2. El Bosque», que desaparecía del mapa aunque era la respuesta #2 de la Pregunta 1.
- **Archivos:** `src/components/Map.tsx`.
- **Cómo probarlo:** `npm run build && npm run preview` a 1280×720. Al cargar deben verse rotuladas las zonas 1, 2 y 3, y la ciudad más grande.
- **README actualizado:** no aplica.
- **PR:** pendiente.

## 2026-12-08 23:55 · Proyector: el mapa encuadra la ciudad entera sin que la tapen los controles
- **Qué:**
  - El encuadre inicial y la vuelta a 2D del mapa miden en pantalla los botones de arriba y la leyenda de abajo (`margenesOcupados` en `Map.tsx`), en vez de usar márgenes fijos.
  - En pantallas de poca altura (≤ 760 px, como el proyector de 1280×720), la leyenda arranca plegada, igual que en el celular. Se abre con «Leyenda».
- **Por qué:** a 1280×720 la leyenda abierta ocupaba cerca del 25 % del alto del mapa y tapaba la ladera suroccidental, donde está El Bosque, la zona #2 de la Pregunta 1.
- **Archivos:** `src/components/Map.tsx`, `src/App.tsx` (estado inicial de la leyenda).
- **Cómo probarlo:** `npm run build && npm run preview`. Con la ventana a 1280×720, debe verse la ciudad completa de norte a sur y la leyenda plegada.
- **README actualizado:** no aplica.
- **PR:** pendiente.

## 2026-12-08 23:45 · Las zonas «Vigilar» ya no salen como «Sin presupuesto»
- **Qué:**
  - Nueva función `soloMonitoreo(z)` en `src/model/prioritize.ts`. La usan el modelo, `App.tsx`, la Pregunta 1 y el panel de zona.
  - Una zona «Vigilar» sin casos críticos puntuales ahora muestra «Monitoreo sin costo», en vez de «Sin presupuesto» o «Fuera de presupuesto».
- **Por qué:** «Vigilar» es monitoreo comunitario y nunca consume presupuesto del plan. Con el filtro Inundación, el Corregimiento La Playa aparecía «Sin presupuesto» mientras zonas más caras sí entraban. Parecía un error del plan, cuando era solo una etiqueta mal puesta.
- **Archivos:** `src/model/prioritize.ts`, `src/model/model.test.ts` (prueba nueva), `src/App.tsx`, `src/components/KeyAnswers.tsx`, `src/components/ZonePanel.tsx`.
- **Cómo probarlo:** `npm test` (62/62). Filtra por «Inundación»: La Playa debe mostrar «Vigilar · Monitoreo sin costo».
- **README actualizado:** no aplica, porque la regla de financiación ya estaba descrita.
- **PR:** pendiente.

## 2026-12-08 23:35 · Fidelidad: las casas con frente a un arroyo cuentan como inundación
- **Qué:** en `build_data.py`, la inundación oficial (U-11) se cruza ahora con la manzana ampliada 10 m hacia la calle (`FRENTE_CALLE_M`), en vez de con el polígono exacto de la manzana.
- **Por qué:** los corredores de arroyo del U-11 miden unos 7 m de ancho (mediana) porque el arroyo corre por la calle, y la manzana DANE termina en el andén. Sin el margen, las casas con frente al arroyo quedaban sin amenaza. Se usa media calzada (10 m) para no contar la manzana del otro lado de una avenida ancha.
- **Resultado:**
  - Inundación como amenaza dominante: de 222 a 305 manzanas.
  - Aparecen los arroyos del suroccidente: Evaristo Sourdis, Por Fin, La Manga, Las Américas, Santo Domingo de Guzmán.
  - Distribución: ninguna 83,5 %, incendio 9,8 %, inundación 3,9 %, deslizamiento 2,8 %.
- **Archivos:** `scripts/build_data.py`, `public/data/real/inmuebles.geojson`, `public/data/real/FUENTES.md`, `README.md`.
- **Cómo probarlo:** `python scripts/build_data.py` y `npm test` (61/61). En la app, filtra por «Inundación»: deben verse 305 manzanas a lo largo de los arroyos del suroccidente y la ribera.
- **README actualizado:** «Estado de los datos reales» (método de asignación y distribución).
- **Pendiente / avisos:** Ronaldo: el cambio está en tu pipeline.
- **PR:** pendiente.

## 2026-12-08 23:25 · Nombres de barrio legibles y Pregunta 1 que no queda vacía
- **Qué:**
  - Los nombres del POT llegaban en MAYÚSCULAS y sin tildes («SIMON BOLIVAR»). `build_data.py` ahora los escribe con mayúscula inicial, los conectores en minúscula y las tildes restituidas: «Simón Bolívar», «Villas de San Pablo», «Paseo de la Castellana», «Los Ángeles II». Se regeneraron los datos; las amenazas no cambian.
  - La Pregunta 1 muestra siempre las 3 zonas de mayor prioridad y marca «Sin presupuesto» en las que no alcanzan. Antes, si el presupuesto no cubría la primera zona, la respuesta quedaba vacía.
  - Si el 25 % inicial no financia ni la primera zona, la app arranca en el primer atajo que sí la cubre (50 % con los datos actuales).
- **Por qué:**
  - Tras corregir la licuefacción bajó el costo total, y el 25 % ($30,8 mil M) ya no cubría la primera zona ($35,3 mil M), así que la demo arrancaba sin plan.
  - Los nombres en mayúsculas se leían como datos crudos.
- **Archivos:** `scripts/build_data.py`, `public/data/real/*.geojson`, `src/components/KeyAnswers.tsx`, `src/App.tsx` (efecto del presupuesto inicial).
- **Cómo probarlo:** `npm test` (61/61). Al abrir la app, la Pregunta 1 muestra 3 zonas y el presupuesto arranca en 50 %. Con el atajo 10 %, las zonas aparecen con «Sin presupuesto».
- **README actualizado:** no aplica.
- **Pendiente / avisos:**
  - Maxy: se tocó la lógica de `App.tsx`, solo el efecto del presupuesto inicial.
  - Ronaldo: `nombre_legible()` en tu pipeline.
  - Revisado y descartado: el incendio en Rebolo y Villanueva viene de focos FIRMS en la vegetación de la orilla y de las islas del Magdalena. Los focos más persistentes de la ciudad son lotes del suroccidente que arden casi cada temporada seca, que es justo la amenaza del reto, así que no se filtran por persistencia.
- **PR:** pendiente.

## 2026-12-08 23:15 · Fidelidad: la licuefacción del POT ya no se cuenta como deslizamiento
- **Qué:** en `build_data.py`, la categoría «Licuefacción» de la capa oficial U-10 (remoción en masa) pesaba 0.60 como deslizamiento. Ahora vale 0. Se regeneraron los datos reales.
- **Por qué:** unas 305 manzanas planas de la ribera (La Luz, Rebolo, La Chinita, Las Flores, Primero de Mayo, Villanueva) salían como «deslizamiento en ladera», y el panel recomendaba muros de contención en zonas sin ladera. La licuefacción es una amenaza sísmica del suelo, no de ladera, y el reto no pide sismo.
- **Resultado:**
  - El deslizamiento queda solo en la ladera suroccidental: El Bosque, Me Quejo, La Esmeralda, Nueva Colombia, Carlos Meisel y 7 de Abril.
  - La ribera conserva la inundación oficial U-11 donde la tiene: La Chinita, La Luz, Rebolo y Villanueva.
  - Distribución de amenaza dominante: ninguna 84,5 %, incendio 9,9 %, deslizamiento 2,8 %, inundación 2,8 %.
- **Archivos:** `scripts/build_data.py`, `public/data/real/inmuebles.geojson`, `public/data/real/FUENTES.md`, `README.md`, `src/data/datos.test.ts`.
- **Cómo probarlo:** `python scripts/build_data.py` (con caché, unos 30 s) y `npm test` (61/61). Hay dos pruebas nuevas: la ribera sin deslizamiento y la ladera con deslizamiento. En la app, filtra por «Deslizamiento»: solo debe aparecer la franja suroccidental.
- **README actualizado:** «Estado de los datos reales» (distribución).
- **Pendiente / avisos:**
  - Ronaldo: el cambio está en tu archivo. Te lo explico para que lo revises en tu PR.
  - Revisar el incendio en Rebolo y Villanueva, zonas urbanas de ribera.
- **PR:** pendiente.

## 2026-12-08 23:05 · Trazabilidad por manzana y panel que no tapa los botones del mapa
- **Qué:**
  - El adapter ya no descarta los campos `fuente_*`: los guarda en `Inmueble.fuentes`, un campo opcional, así que el esquema sigue igual para otros datasets.
  - El desglose de cada manzana trae «De dónde sale cada dato». Muestra las 10 variables con su origen en lenguaje simple, etiquetado como Oficial, Dato abierto o Estimado, junto con el código DANE de la manzana y un enlace a `FUENTES.md`.
  - Con el mapa angosto (menos de 980 px, por container query), el panel de zona baja y deja visibles los botones del mapa, que antes lo tapaban.
- **Por qué:** el reto pide un riesgo explicable y trazable. Antes la app no mostraba de dónde salía cada dato ni cuáles eran estimados.
- **Archivos:** `src/data/fuentes.ts` (nuevo), `src/data/adapter.ts`, `src/data/schema.ts`, `src/components/ZonePanel.tsx`, `src/styles.css`, `src/data/datos.test.ts`, `README.md`.
- **Cómo probarlo:** abre una zona, haz clic en una manzana y despliega «De dónde sale cada dato». `npm test` (59/59), `npm run build`.
- **README actualizado:** fila «02 · Riesgo explicable» de la tabla de requisitos.
- **Pendiente / avisos:**
  - Ronaldo: si agregas un código `fuente_*` nuevo, tradúcelo en `src/data/fuentes.ts`. La prueba falla si queda sin texto.
  - La Luz, Rebolo y La Chinita salen con «deslizamiento» dominante aunque son zonas planas de ribera. Hay que revisar el cruce con el POT U-10.
- **PR:** pendiente.

## 2026-12-08 22:45 · Integración en main y prueba de contrato de datos
- **Qué:**
  - Se unieron en `main` las ramas `pulido/luis` (PR #1), `pulido/ronaldo` (datos reales), `pulido/steven` (PR #3) y `pulido/pimienta` (PR #2). Único conflicto: el README (datos), resuelto con la versión POT de Ronaldo, conservando la fila de clima NASA POWER y el texto de la UI de Luis.
  - Nueva prueba `src/data/datos.test.ts` (19 casos) que revisa que lo generado en `public/data` encaje con el esquema, el adapter, el modelo y el mapa:
    - campos exactos;
    - tipos y rangos;
    - ids únicos;
    - coordenadas dentro del Distrito;
    - el adapter lee los datos sin usar valores por defecto;
    - las localidades válidas;
    - puntajes finitos;
    - cada barrio de las manzanas tiene polígono;
    - menos de 15 MB;
    - las series de clima tienen un valor por fecha.
  - La prueba encontró dos desajustes, ya arreglados:
    - La semilla usaba «Norte-Centro Histórico» y los datos reales «Norte - Centro Histórico».
    - Un barrio del POT sin manzanas habitadas (Villa San Carlos II) salía como «Sin localidad». Ahora toma la localidad de la manzana más cercana.
- **Por qué:** unificar el trabajo del equipo en `main` sin desajustes entre datos, semilla y app.
- **Archivos:** `src/data/datos.test.ts`, `scripts/seed.mjs`, `scripts/build_data.py`, `public/data/seed/inmuebles.geojson`, `public/data/real/barrios.geojson`.
- **Cómo probarlo:** `npm test` (57/57), `npm run build`, `python scripts/build_data.py --validate`. En la app: ranking → zona → manzana → «Ejecutar plan».
- **README actualizado:** no aplica (la prueba no cambia funcionalidad).
- **Pendiente / avisos:**
  - Ronaldo: los datos regenerados son idénticos salvo esos dos arreglos.
  - Con las amenazas oficiales del POT, el 82 % de las manzanas queda sin amenaza y solo el 2 % con inundación. Revisar si es lo que se quiere mostrar.
- **PR:** integración directa en `main`.

## 2026-12-08 · Segunda pasada de diseño con la skill frontend-design: regla de nivel y menos «cara de IA»
- **Qué:**
  - Se revisó el rediseño anterior con la skill oficial `frontend-design` de Anthropic y se quitó lo que ella marca como señal de diseño generado:
    - Mayúsculas en titulares y etiquetas.
    - El color de acento en una sola palabra del título.
    - La fuente monoespaciada en etiquetas pequeñas.
    - Los textos unidos con «·».
    - La numeración «04» en algo que no es un paso.
    - Las marcas de esquina del mapa.
  - Queda una sola familia, Archivo: condensada para titulares y cifras, normal para el texto.
  - Pieza distintiva: una **regla de nivel** junto a la Pregunta 2, como las reglas de los arroyos. El agua marca las manzanas críticas que quedan y baja al ejecutar el plan.
  - Títulos de las preguntas más grandes en el proyector. Cabecera: «Barranquilla Previene», con el reto como subtítulo.
- **Por qué:** pedido de Luis de que la interfaz tenga identidad propia y no parezca hecha con IA.
- **Archivos:** `src/styles.css`, `src/components/KeyAnswers.tsx`, `src/components/ZonePanel.tsx`, `src/App.tsx` (solo textos de cabecera, fuente de datos, numeración y leyenda), `index.html`, `README.md`.
- **Cómo probarlo:** `npm run dev` → «Ejecutar plan»: la regla de la Pregunta 2 baja de lleno a ~79 %. Probar en 1280×720 y 375 px. `npm test` (38/38) y `npm run build`.
- **README actualizado:** «Identidad visual» en la sección 01 y nota en la tarea «Sistema visual».
- **Pendiente / avisos:** Maxy, en `App.tsx` solo cambiaron textos visibles; no se tocó ninguna lógica.
- **PR:** pendiente.

## 2026-12-07 · Rediseño de la interfaz («atlas de protección civil») y resultado del plan visible en el mapa
- **Qué:**
  - **Mapa:**
    - Al ejecutar el plan, las zonas atendidas se encienden con un contorno verde y su rótulo suma «−X % en riesgo».
    - En 3D, la cámara se acerca a las zonas del plan mientras bajan sus columnas, y vuelve al núcleo al deshacerlo. El encuadre 3D deja aire arriba y abajo para los botones y los rótulos.
    - Al elegir una zona, el mapa encuadra el polígono completo del barrio en el espacio libre a la izquierda del panel (en celular, sin ese margen).
  - **Cifras:**
    - El panel de zona usa separador de miles («28.210»).
    - «pers.-riesgo menos / $1.000 M» ahora dice «personas menos en riesgo por cada $1.000 M».
    - Antes de ejecutar el plan, la Pregunta 2 muestra «¿?» y «—» en lugar de «0» y «−0 %».
  - **Identidad visual:**
    - Tipografía: Archivo condensada para titulares, IBM Plex Mono para cifras. Antes se pedía DM Sans, que nunca se cargaba, y caía en Segoe UI.
    - Se cambiaron las cajas redondeadas por reglas finas. Las preguntas pasan a ser una franja editorial con «P1»/«P2», y los pasos llevan numeración «01–04».
    - Fondo tenue de curvas de nivel, marcas de registro cartográfico en las esquinas del mapa, logo propio y esquinas más rectas.
  - **Celular:** el orden pasa a ser mapa → preguntas → panel; antes las preguntas quedaban a ~1.400 px antes del mapa.
- **Por qué:** en la revisión con capturas, el efecto del plan casi no se notaba, el panel tapaba la zona elegida y la interfaz se veía genérica, «hecha con IA». También cierra la tarea «Sistema visual».
- **Archivos:** `src/components/Map.tsx`, `src/components/KeyAnswers.tsx`, `src/components/ZonePanel.tsx`, `src/App.tsx` (solo estructura visual: cabecera y numeración de pasos), `src/styles.css`, `index.html`, `README.md`.
- **Cómo probarlo:**
  - `npm run dev`, ver ranking → zona: el barrio queda a la izquierda del panel.
  - Pulsar «Vista 3D» y luego «Ejecutar plan»: la cámara va a las zonas del plan, que se encienden en verde con «−X % en riesgo».
  - Probar en 1280×720 y 375 px.
  - `npm test` (38/38) y `npm run build`.
- **README actualizado:** sección 01 (vista 3D, resultado del plan, zona seleccionada, identidad visual) y tareas de diseño de Luis.
- **Pendiente / avisos:**
  - Maxy: en `App.tsx` solo cambió el marcado de la cabecera y los números de los pasos; no se tocó ninguna lógica.
  - Las fuentes vienen de Google Fonts. Sin internet se usa la fuente del sistema, y el mapa base igual necesita conexión.
- **PR:** pendiente.

## 2026-12-07 · Mapa: vista 3D por personas en riesgo y «Colorear por»
- **Qué:**
  - **Vista 3D** (botón «Vista 3D» sobre el mapa):
    - Cada barrio se levanta como una columna. La altura sale de sus personas-equivalentes en riesgo (Σ riesgo/100 × personas, el mismo criterio de prioridad) y el color, de su riesgo promedio.
    - Al pulsar «Ejecutar plan», las columnas bajan y cambian de color en ~1 s.
    - La cámara se inclina y encuadra el núcleo urbano, ignorando barrios sueltos lejanos. Los puntos se ocultan para que se lean las columnas, y la leyenda se pliega.
  - **«Colorear por»** Riesgo / Amenaza / Medida: cambia el color de las manzanas para ver dónde está cada amenaza o qué medida le toca a cada una. El resplandor de críticos solo se muestra en «Riesgo», y la leyenda marca qué grupo da el color.
  - Brújula con inclinación y escala métrica en el mapa. El tooltip de barrio ahora muestra sus personas-equivalentes en riesgo.
  - Clic y tooltip también funcionan sobre las columnas 3D.
- **Por qué:** pedido de Luis («sigue mejorándola»). La vista 3D hace visible de un vistazo dónde se concentra la gente en riesgo y cuánto baja con el plan: buen momento para la demo.
- **Archivos:** `src/components/Map.tsx`, `src/components/iconos.tsx`, `src/App.tsx`, `src/styles.css`
- **Cómo probarlo:**
  1. `npm run dev`.
  2. «Vista 3D», luego «Ejecutar plan» para ver bajar las columnas; «Vista plana» para volver.
  3. Prueba «Colorear por» Amenaza y Medida.
  4. Verificado en 1280×720 y en celular (375 px).
- **README actualizado:** sección 01 (Mapa interactivo).
- **PR:** pendiente.

## 2026-12-07 · Mapa: iconos de medida y amenaza, mapa base propio y leyenda nueva
- **Qué:**
  - **Iconos propios** (`src/components/iconos.tsx`, sin librerías) para amenazas, medidas, tipos de reporte y alertas. Se pintan como imágenes de MapLibre y como SVG en la interfaz.
  - **Zonas:** insignia con el icono y el color de la medida y una mini-insignia de la amenaza dominante. Las del plan son más grandes.
  - **Manzanas:** las de riesgo bajo son semitransparentes y un poco más chicas; los críticos tienen resplandor rojo, que se apaga al ejecutar el plan. Desde zoom 15 se ve el icono de la amenaza sobre cada punto.
  - **Alertas:** triángulo rojo o naranja, relleno suave y contorno que late (respeta `prefers-reduced-motion`).
  - **Reportes:** pin violeta con el icono del tipo de reporte.
  - **Mapa base:** fondo navy, agua azul, arroyos y caños resaltados, menos etiquetas. Resaltado al pasar el mouse por un barrio y viñeta suave en los bordes.
  - **Leyenda** agrupada (riesgo, medida, amenaza) con los mismos iconos; se pliega con el panel de zona o de alertas y arranca plegada en el celular.
  - Iconos también en los botones del mapa, en el ranking, en el panel de zona y en el formulario de reporte (reemplazan los emoji).
  - Arreglo: al desmontar el mapa se vacía la cola de cambios pendientes, que antes podía aplicarse sobre un mapa ya eliminado.
  - **Arroyos:** capa propia sobre los barrios con los arroyos y caños de OSM (Lipaya, La Esmeralda, Rosales, Manga-Olivos, Caño Soledad…) y su nombre desde zoom 13,5. Los arroyos chicos solo aparecen al acercarse.
  - El latido de las alertas dura 8 s y luego queda fijo, para no repintar el mapa durante toda la demo.
  - En el celular la leyenda sube para no quedar debajo de la atribución de OSM/CARTO.
- **Por qué:** pedido de Luis: que el mapa se vea bonito y con iconos relevantes para la demo.
- **Archivos:** `src/components/iconos.tsx`, `src/components/Map.tsx`, `src/components/ZonePanel.tsx`, `src/App.tsx`, `src/styles.css`
- **Cómo probarlo:**
  1. `npm run dev`. Revisa las insignias de zona y la leyenda.
  2. Acércate a una zona hasta ver los iconos de amenaza en las manzanas.
  3. Pulsa «Ejecutar plan» y mira cómo se apaga el resplandor.
  4. En «Alertas», pulsa «Simular el peor aguacero» y revisa los triángulos.
  5. Pulsa «Reportar» y mira el pin.
  6. Verificado en 1280×720 y en celular (375 px): ranking → zona → clic en manzana → «Ejecutar plan», tooltips y resaltado de barrio.
- **README actualizado:** sección 01 (Mapa interactivo), árbol de archivos y casillas de diseño del mapa.
- **PR:** pendiente.

## 2026-12-07 · Justificación económica y bloque «¿Quién paga?»
- **Qué:**
  - **`docs/financiamiento.md`:** justificación económica con fuentes.
    - Prevenir ahorra entre $4 y $6 por cada $1 (NIBS 2019; Banco Mundial, *Lifelines* 2019), y las alertas tempranas tienen una relación de 1:9.
    - Precedentes en Barranquilla: valorización, créditos FDN y BID, y $1,2 billones invertidos en arroyos.
    - Mezcla público-privada por medida.
    - Pago por resultados y seguro paramétrico, que la app hace posibles.
    - Qué no se usa (obras por impuestos) y por qué, y una lista de lo que falta verificar.
  - **App** (`src/model/financiamiento.ts`, `QuienPaga.tsx`), en el paso 3:
    - El costo del plan elegido se reparte entre público, banca de desarrollo y cooperación, beneficiarios y privado.
    - Muestra las pérdidas evitadas estimadas (4:1) y una tabla de fuentes.
    - La mezcla cambia al mover el presupuesto: al 25% es 20% público; con el plan completo, ≈ 28%.
- **Por qué:** pedido de Luis. Decir «lo paga la Alcaldía» no suma en el jurado; hace falta mostrar una mezcla de financiamiento público y privado.
- **Archivos:** `docs/financiamiento.md`, `src/model/financiamiento.ts`, `src/model/model.test.ts`, `src/components/QuienPaga.tsx`, `src/App.tsx`, `src/styles.css`
- **Cómo probarlo:**
  1. `npm test` (38 tests).
  2. `npm run dev` → paso 3 → «¿Quién paga?».
  3. Mueve el presupuesto y abre «Ver fuentes y supuestos».
- **README actualizado:** Resumen (justificación económica), sección 03 (financiamiento mixto) y casillas de Luis.
- **Pendiente / avisos:**
  - **Steven:** pasar las cifras y fuentes de `docs/financiamiento.md` al pitch.
  - **Pimienta:** verificar subsidio VIS 2026, si Barranquilla es ZOMAC, el estudio de Fenalco y el informe de la Comisión Global de Adaptación.
  - Los porcentajes son una propuesta del equipo y deben presentarse así.

## 2026-12-07 · Alertas tempranas «¿A quién avisar?» y reportes ciudadanos (prototipos)
- **Qué:**
  - **Alertas** (`src/model/alertas.ts`, `AlertasPanel.tsx`):
    - Cuando el clima de NASA POWER supera lo normal para una amenaza, se activa una alerta: naranja con multiplicador ≥ 1,15 y roja con ≥ 1,3.
    - Lista los barrios con manzanas en riesgo alto o crítico y las personas a avisar.
    - Prepara un mensaje listo para copiar (WhatsApp, SMS, perifoneo) con recomendaciones y la línea 123. No envía nada.
    - En el mapa, los barrios en alerta llevan contorno rojo o naranja.
    - El botón «Simular el peor aguacero registrado» pone el 30 de abril de 2026 (316 mm en 3 días): alerta roja por inundación en 92 barrios, con 212.160 personas.
  - **Reportes ciudadanos** (`src/data/reportes.ts`):
    - Botón «📍 Reportar» → toca el mapa → tipo (arroyo creciendo, calle inundada, grieta, deslizamiento, humo, vivienda en peligro) y texto opcional.
    - Aparece como punto violeta en el mapa y en el panel de la zona, con opción de borrar.
    - Se guarda **solo en el navegador** (localStorage), sin servidor ni datos personales. No cambia el puntaje: marca la zona para inspección.
- **Por qué:** se tomaron de la propuesta «Barranquilla Resiliente 360» las ideas que se pueden construir sin backend: responden «¿qué podría pasar, dónde y a quién avisar?». IoT, blockchain, centro de operaciones y gemelo digital quedan como visión futura en el pitch.
- **Archivos:** `src/model/alertas.ts`, `src/model/model.test.ts`, `src/data/reportes.ts`, `src/components/AlertasPanel.tsx`, `src/components/ClimaPanel.tsx`, `src/components/Map.tsx`, `src/components/ZonePanel.tsx`, `src/App.tsx`, `src/styles.css`
- **Cómo probarlo:**
  1. `npm test` (35 tests).
  2. `npm run dev` → «🔔 Alertas» → «Simular el peor aguacero registrado».
  3. Clic en un barrio de la lista y luego «Copiar mensaje».
  4. «📍 Reportar» → toca el mapa → «Enviar reporte».
- **README actualizado:** Resumen (alertas y reportes), sección 2 (02c Alertas y reportes) y casillas de Luis.
- **Pendiente / avisos:**
  - **Steven:** en el pitch, presentar los dos como prototipos de demostración y usar la narrativa «Detectar → Analizar → Prevenir → Actuar».
  - **Maxy:** nuevos estados en `App.tsx`: alertas, modo reporte y reportes.

## 2026-12-07 · Razones en lenguaje simple y tarjetas legibles en el proyector
- **Qué:**
  - **Razones de cada zona sin números técnicos.** Ejemplo: «Amenaza alta de inundación por arroyos sobre viviendas frágiles: hay que bajar el peligro en la fuente con…». Los valores A, Vf y Vs siguen en el panel de zona.
  - **Casos borde explicados en la razón:**
    - zona a reubicar donde ningún caso cumple el criterio: se protege con obras;
    - críticos con mitigación puntual en zonas de vigilar o comunicar.
  - **Unidad correcta:** el panel y las tarjetas dicen «manzana» con datos reales e «inmueble» con la semilla, con la concordancia de género correcta.
  - **Tarjetas de las dos preguntas:** letra más grande para leerlas desde el fondo de la sala.
- **Por qué:** tareas de Luis «textos de por qué claros para el jurado» y «tarjetas legibles en 3 segundos».
- **Archivos:** `src/model/measures.ts`, `src/model/prioritize.ts`, `src/components/ZonePanel.tsx`, `src/components/KeyAnswers.tsx`, `src/App.tsx`, `src/styles.css`
- **Cómo probarlo:**
  1. `npm test` (32 tests).
  2. `npm run dev` a 1280×720.
  3. Abre «Ciudadela 20 de Julio»: es vigilar y dice que sus 2 casos críticos reciben mitigación puntual.
- **README actualizado:** ejemplo de razón en el Resumen y casillas de Luis.

## 2026-12-07 · Todos los barrios en el mapa, filtros más simples y calibración con datos reales
- **Qué:**
  - **Mapa:** se dibujan los 212 barrios (polígonos OSM), pintados por riesgo promedio, antes y después del plan. Los barrios sin datos tienen borde punteado: ya no quedan zonas de Barranquilla «sin marcar».
    - Los puntos crecen con las personas.
    - A zoom bajo solo se rotulan las zonas del plan y las 12 primeras.
    - El tooltip funciona sobre barrios y sobre puntos.
    - El mapa arranca encuadrando toda la ciudad.
    - «Ejecutar plan» quedó flotando sobre el mapa.
  - **Filtros:** panel en 3 pasos con preguntas: temporada (Año normal / Lluvias / Sequía), amenaza (una opción, con conteos) y presupuesto en % del costo total («alcanza para N zonas», costo de la siguiente).
    - El ranking tiene buscador, filtro por localidad y la línea «Hasta aquí alcanza el presupuesto».
    - Pesos, carga de archivos y supuestos pasaron a «Ajustes avanzados», con etiquetas simples.
  - **Modelo:** con los datos reales (agregados por manzana) solo había 1 crítico.
    - Vf y Vs pasan a percentil frente a la ciudad (`normalizadorRelativo`).
    - Los costos se cuentan **por hogar**.
    - Los críticos de zonas en vigilar o comunicar reciben mitigación puntual.
    - Los totales incluyen personas críticas y personas que bajan de nivel.
  - **Celular:** el mapa va antes del panel y el ranking tiene scroll propio.
- **Por qué:** pedido de Luis («zonas de Barranquilla que no marcaba nada, filtros más sencillos de entender, mejorar mucho el UX») y tarea de calibrar con datos reales.
- **Archivos:** `src/model/risk.ts`, `src/model/measures.ts`, `src/model/prioritize.ts`, `src/model/model.test.ts`, `src/components/Map.tsx`, `src/components/ClimaPanel.tsx`, `src/components/KeyAnswers.tsx`, `src/App.tsx`, `src/styles.css`
- **Cómo probarlo:**
  1. `npm test` (32 tests).
  2. `npm run dev`. Con `public/data/real/*.geojson` presentes, el mapa muestra toda la ciudad.
  3. Pulsa «Ejecutar plan»: con 25% de presupuesto, 56 de 270 manzanas críticas bajan de nivel (6.339 personas) en 8 zonas.
  4. Prueba la búsqueda y la localidad en el ranking.
- **README actualizado:**
  - Resumen: mapa, tabla de cifras reales por presupuesto, temporadas y estado.
  - Secciones 01 (mapa y panel en 3 pasos), 02 (vulnerabilidad relativa) y 03 (costos por hogar y mitigación puntual).
  - Sección 3, Datos (carga de archivos).
  - Casillas de Luis.
- **Pendiente / avisos:**
  - **Ronaldo:** `public/data/real/inmuebles.geojson`, `barrios.geojson`, `FUENTES.md` y `scripts/build_data.py` los generó el pipeline, pero **no van en este PR** (son de tu rol). Revísalos y súbelos en el tuyo: la app los usa apenas estén en `main`.
  - **Steven:** cambiaron las cifras del pitch. Ahora son reales: 270 manzanas críticas con 29.107 personas; con 25% del presupuesto, 56 bajan de nivel. Ver la tabla del Resumen.
  - **Maxy:** toqué `App.tsx` en estructura y estado: presupuesto en %, filtro de amenaza único, carga de barrios y buscador.
  - **Pimienta:** los costos por hogar (reubicar $180 M, mitigar $6 M, comunicar $0,15 M) siguen siendo referenciales: hacen falta fuentes.

## 2026-12-07 · Clima real NASA POWER, mapa animado y corrección del presupuesto
- **Qué:**
  - **Clima:** 25 años de datos diarios de NASA POWER (lluvia, temperatura, humedad, viento) ajustan la amenaza según la fecha (×0,6 a ×1,4). Panel con barras de lluvia mensual, selector de fecha y atajos «Peor aguacero», «Peor sequía» y «Más reciente».
  - **Mapa:** fundido antes/después al ejecutar el plan, anillo verde en los críticos que bajan de nivel, tooltip al pasar el mouse, tolerancia de clic, halo en la zona seleccionada, leyenda completa y pantallas de carga, error y sin datos.
  - **Corrección:** el presupuesto saltaba zonas caras y financiaba otras menos prioritarias; subir el presupuesto podía bajar los críticos que bajan de nivel. Ahora se financia en orden estricto de prioridad.
  - **Deploy:** el worker de MapLibre no se copiaba al build de producción (el mapa no habría cargado en Vercel). Ahora se importa como asset.
  - **Proyector:** cabecera y tarjetas compactas en pantallas bajas (1280×720). Foco visible con teclado.
- **Por qué:** pedido del equipo (datos reales de NASA POWER por fecha) y tareas de mapa, tests y UX del README.
- **Archivos:** `scripts/clima_nasa_power.mjs`, `public/data/clima/barranquilla.json`, `src/model/clima.ts`, `src/model/risk.ts`, `src/model/prioritize.ts`, `src/model/model.test.ts`, `src/components/ClimaPanel.tsx`, `src/components/Map.tsx`, `src/components/ZonePanel.tsx`, `src/App.tsx`, `src/styles.css`, `.claude/launch.json`, `.gitignore`
- **Cómo probarlo:** `npm test` (27 tests) → `npm run dev` → clic en «O» (octubre) en el panel de clima: los críticos suben de 49 a 205 → «Ejecutar plan». Build de producción: `npm run build && npx vite preview`.
- **README actualizado:** Resumen (cifras nuevas y clima), sección 02b «Escenario climático», presupuesto en 03, tabla de datos, arquitectura, guion del pitch, próximos pasos y casillas de Luis.
- **Pendiente / avisos:**
  - Las cifras con presupuesto de $20 mil M cambiaron: ahora son 32 de 49 críticos, 7 zonas, $18,1 mil M y −25%. **Steven:** actualizar el pitch.
  - **Ronaldo:** `scripts/clima_nasa_power.mjs` está en `scripts/`. Si lo integras a tu pipeline, avísame.
  - **Maxy:** toqué `App.tsx` solo para conectar el panel de clima y el mapa.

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

## 2026-12-09 · Video de presentación y guía para arrancar la IA

- Video de presentación (3:48, 1920×1080) con capturas reales de todas las vistas, fórmula, costos, plan, alertas, asistente QVAC y bot de campo. Vive en el estudio de videos, fuera de este repo (233 MB).
- `docs/INICIAR-IA.md`: pasos para encender QVAC y la app antes de la demo (`npm run ia` + `npm run dev`), cómo comprobar que responde y dónde se ve la IA.

## 2026-12-09 · Logo nuevo en la pantalla de acceso

- `Login.tsx` usaba todavía el PNG viejo (`previene-quilla.png`); ahora muestra el logo vectorial nuevo (`previene-quilla.svg` o `-dark.svg` según el tema), igual que la cabecera. Aviso a Maxy: toca `Login.tsx` y `.login-logo` en `styles.css`.

## 2026-12-10 · Logo de la Alcaldía de Barranquilla

- **Qué:** sello «Prototipo para el reto de la Alcaldía de Barranquilla» con el escudo, en la pantalla de acceso y al pie de la consulta ciudadana. Lleva versión azul para el tema claro y blanca para el oscuro (`public/marca/alcaldia-barranquilla*.png`, fondo transparente, 25 y 42 kB).
- **Por qué:** muestra para quién es el reto. La frase deja claro que no es una app oficial de la Alcaldía.
- **Archivos:** `src/components/SelloAlcaldia.tsx` (nuevo), `Login.tsx`, `VistaPublica.tsx`, `styles.css` (de Maxy: avisado).
- **Verificado:** claro, oscuro y celular (375 px) sin desbordes; 133 tests y build.

## 2026-12-10 · Optimización para la publicación

- **Qué:**
  - `vercel.json`: caché de un año para `/assets/*` (los nombres llevan hash), de 1 hora con revalidación para `/data/*` y de 1 día para `/marca/*`, más las cabeceras `nosniff` y `Referrer-Policy`.
  - `index.html`: descripción y etiquetas Open Graph, para que el enlace se vea bien al compartirlo.
  - `vite.config.ts`: el aviso de chunks de más de 500 kB queda en 1.200 kB, porque MapLibre ya va en su propio chunk y se carga en diferido con el mapa.
- **Medido:** el build no da avisos. Al abrir se cargan `index` (100 kB) y `react` (218 kB); MapLibre (1,1 MB) y el GeoJSON de Barranquilla (5,9 MB, unos 230 kB comprimido) solo se piden cuando se usan. Los fetch dobles que se ven en `npm run dev` vienen de `StrictMode`, que React aplica solo en desarrollo.
- **Archivos:** `vercel.json`, `index.html`, `vite.config.ts` (de Maxy: avisado).

## 2026-12-10 · Guía de instalación paso a paso

- **Qué:** `GUIA-INSTALACION.md` en la raíz explica qué hace falta para que funcione todo:
  - obligatorio: Node, `npm install` y `npm run dev`, más un recorrido de prueba;
  - opcional: IA local QVAC, Supabase (proyecto propio con `instalar.sql` y alta de funcionarios), API FastAPI y Vercel;
  - comandos útiles, problemas frecuentes y privacidad.

  También va en PDF en `1-prototipo/` del paquete de entrega.
- **Por qué:** el entregable 1 pide «ejecutable en local con instrucciones claras».
- **Cómo se verificó:** desde `proyecto.zip` limpio, `npm ci`, 133 tests y build; la API importa y expone `/docs` y `/health`.

## 2026-12-10 · Auditoría de la entrega, limpieza del repo y mejoras de la vista

- **Auditoría:** tres agentes revisaron por separado el paquete de entrega, el repo y la app, y otros agentes comprobaron cada hallazgo antes de aplicarlo. Se aplicaron los seguros:
  - `respuestas-evaluacion.html`: 133 tests, fecha 10-dic, la fila del pitch apunta al pptx y a `pitch.mp4`, y cada entregable dice su carpeta en el paquete.
  - `README.md`: la organización interna (ramas, reparto, cronograma) pasó a `docs/equipo.md`; se quitó el guion viejo con cifras de la semilla, el pendiente de Vercel y la promesa de «Cargar otros datos», que no existe en la interfaz.
  - `docs/archivo/`: ahí quedan `bot/` (plano sin código), `arquitectura-demo.md` y `motor-decisiones.md`, con una nota de que son históricos.
  - `docs/pitch.md` y `docs/jurado.md`: nota de que usan cifras de la semilla.
  - `AGENTS.md`: 915 filas en bruto y 910 tras limpiar; las tareas ahora están en `docs/equipo.md`.
  - El paquete npm se llama `previene-quilla` y `FUENTES.md` usa la marca actual.
  - El PNG de 1,3 MB que la app no usaba pasó de `public/` a `docs/pdf/`, así que ya no se publica.
  - Se quitó la función de carga `subir`, que nadie llamaba.
  - Se agregaron `aria-label` a los buscadores.
  - La vista de campo consulta QVAC solo al abrir el chat, no al montarse.
- **Zona tras ejecutar el plan:** el panel de la zona muestra el recuadro «Qué se hizo en esta zona», con la medida, la obra concreta, los críticos antes y después, el riesgo medio antes y después y la inversión. Si la zona quedó fuera del presupuesto, lo dice.
- **Menú izquierdo:** quedó en 4 secciones numeradas: 1 Presupuesto (abierta, con el resumen en el título), 2 Escenario, 3 Metas y 4 Orden de atención.
- **Responsive:** en celular, las tres vistas del menú superior caben sin scroll horizontal. Revisado sin desbordes en 375, 768 y 1280 px, en `/`, `/consulta` y `?vista=campo`.
- **Archivos:** `src/App.tsx`, `src/components/ZonePanel.tsx`, `src/components/VistaCampo.tsx` y `src/styles.css` (de Maxy: avisado); `README.md`, `AGENTS.md`, `docs/equipo.md`, `docs/archivo/`, `docs/pdf/` y `package.json`.
- **Cómo probar:** ejecutar el plan y abrir ZI-01; ver el recuadro «Qué se hizo». Probar también en vista de celular.

## 2026-12-10 · Detalle del inmueble más liviano y ficha técnica en PDF

- **Qué:** la tarjeta del inmueble ahora muestra solo lo esencial:
  - nivel y puntaje;
  - amenaza, personas, estrato y pisos;
  - «Lo que más pesa» (los 3 factores principales);
  - factor dominante y medida;
  - contacto óptimo y botones.

  La fórmula, el desglose de la amenaza, los datos del sample, las barras de vulnerabilidad física y social, el contraste con el POT, la trazabilidad y el porqué del canal quedan dentro de «Ver detalle del puntaje». Hay un botón nuevo, «Ficha técnica (PDF)», que abre la ficha completa del inmueble lista para imprimir o guardar en PDF (tamaño carta, sin nombres ni teléfonos). La fórmula ya se lee en tema claro.
- **Por qué:** la tarjeta se veía sobrecargada; el funcionario necesita primero la decisión y después el porqué.
- **Archivos:** `src/components/ZonePanel.tsx`, `src/components/ficha.ts` (`imprimirFichaTecnica`), `src/styles.css`. Son archivos de Maxy: avisado.
- **Cómo probar:** pestaña Inmuebles → clic en un inmueble → «Ver detalle del puntaje» y «Ficha técnica (PDF)» → «Guardar como PDF».

## 2026-12-10 · Lunita SVG y panel izquierdo más liviano

- **Qué:**
  - El botón de tema es un icono SVG redondo: luna en claro y sol en oscuro, con `aria-label`. Glifos `luna` y `sol` nuevos en `src/components/iconos.tsx`.
  - Panel izquierdo:
    - Cifras de arriba sin cajas.
    - Atajos de presupuesto planos y monto subrayado.
    - Escenario y Metas como texto en una línea; se quitó el tag que repetía los críticos.
    - Ranking con un punto de color y el nombre de la medida en vez de chips sólidos, y sin rayas entre filas.
    - Separador «Límite del presupuesto» discreto.
    - Pestañas más bajas y botón CSV discreto.
  - No se quitó ninguna función.
- **Cómo se decidió:** tres propuestas independientes (minimalismo, divulgación progresiva y foco en la demo) y un juez que eligió 6 cambios de bajo riesgo. Una revisión doble (regresiones, y responsive y contraste) pidió ajustes que ya están aplicados:
  - `.btn-ghost` también en tema claro.
  - Contraste del teal y de los críticos.
  - Área táctil de los atajos en celular.
  - Línea de corte con `--yellow`.
  - `title` en la etiqueta de clima.
  - Vuelve el conteo «45 crít. · 162 altos».
- **Archivos:** `src/App.tsx`, `src/components/KeyAnswers.tsx`, `src/components/iconos.tsx`, `src/styles.css` (bloque «Panel izquierdo aligerado» al final). Son archivos de Maxy: avisado.
- **Cómo probar:** `npm run dev` → funcionario de prueba, en 1280×720, en celular y en los dos temas.

## 2026-12-10 · Mapa: zoom animado al elegir una zona

- **Qué:** al elegir una zona (clic en el mapa o en el ranking) la cámara vuela a ella con `flyTo` (1,7 s, se aleja un poco y acerca) en vez del encuadre corto de 0,9 s, y al llegar el borde de la zona late dos veces. Con «movimiento reducido» el salto es inmediato y sin pulso.
- **Por qué:** el acercamiento anterior casi no se notaba; ahora se ve a dónde va la atención en la demo.
- **Archivos:** `src/components/Map.tsx` (efecto «Volar a la zona»).
- **Cómo probar:** `npm run dev` → funcionario de prueba → clic en una zona del mapa o del ranking.

## 2026-12-10 · Paquete de entrega

- **Qué:** `docs/ENTREGA.md`, el índice de la entrega final: qué archivo responde cada uno de los 5 entregables, cifras principales y cómo correr el proyecto. El ZIP (`Previene-Quilla-entrega.zip`) se arma fuera del repo con los PDF de modelo, plan, integración (3 páginas) e instrucciones, los CSV de resultados, el deck, el video y el código (`git archive` de `main`).

## 2026-12-10 · Listo para publicar en Vercel

- **Qué:** guía `docs/DESPLIEGUE-VERCEL.md` (crear el proyecto, variables, dominio en Supabase Auth, QVAC con la app publicada y comprobación final). `.gitignore` ignora los archivos de bloqueo de Office (`~$*`).
- **Verificado:** clon limpio del repo con `npm ci`, `npm run build` y 133 tests en verde; `dist/` pesa unos 13 MB y solo trae `hogares_resumen.csv` (agregado, sin teléfonos). `vercel.json` ya tenía build, salida y la regla para `/consulta`.
- **README:** sección de instalación enlaza la guía.

## 2026-12-10 · Números de emergencia en la consulta ciudadana y deck de 8 diapositivas

- **Qué:** la tarjeta de cada barrio en `/consulta` muestra 123 (línea única), 144 Defensa Civil, 119 Bomberos y 132 Cruz Roja como enlaces `tel:`. El 123 va destacado; si el barrio tiene amenaza de incendio, Bomberos pasa antes que Defensa Civil.
- **Por qué:** la familia necesita a quién llamar sin buscarlo. Son líneas nacionales que funcionan en toda Barranquilla (Defensa Civil: defensacivil.gov.co; guía de líneas de emergencia de la Universidad de Barranquilla; consultado el 10 dic. 2026). No se agregaron teléfonos fijos por localidad porque no se pudieron verificar en una fuente oficial actual.
- **Archivos:** `src/components/VistaPublica.tsx`, `src/styles.css` (bloque `.pub-123` / `.pub-lineas`; avisado a Maxy), `README.md`.
- **Deck:** `docs/Previene-Quilla-evaluacion.pptx` pasa a 8 diapositivas: explica cuándo se reubica, mitiga, comunica o vigila; marca el POT como conectado (solo en el modo Barranquilla real; el sample no se toca) y catastro, SISBÉN y emergencias como listos para conectar; agrega una diapositiva de cierre.
- **Cómo probar:** `npm run dev` → `/consulta` → elegir un barrio.

## 2026-12-10 · Deck rehecho en 7 diapositivas

- `docs/Previene-Quilla-evaluacion.pptx` ahora responde «¿dónde intervenir, con qué medida y en qué orden?»: portada con el logo, el riesgo según la Ley 1523 (amenaza, exposición y vulnerabilidad, la única diapositiva detallada), personas en riesgo y por qué, la zona con su medida y orden, los tres actores (equipo de prevención, funcionario de campo y familia), la conexión con catastro, SISBÉN, POT y emergencias con formatos y actualización, y los canales de aviso con la protección de datos (Ley 1581). Menos texto y notas para el presentador en cada diapositiva.

## 2026-12-09 · Deck de 5 diapositivas para el jurado

- `docs/Previene-Quilla-evaluacion.pptx`: portada con cifras clave, datos (limpieza y hallazgos), el modelo explicado (fórmula, pesos, por qué multiplicar, ejemplo INM-00656), mapa y plan (preguntas 1 y 2, costos del CSV, gráfico por presupuesto) y dónde está integrada la IA QVAC (asistente, bot de campo, importador, Holesail). Cada diapositiva lleva notas para el presentador.
