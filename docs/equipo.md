# Organización del equipo · Previene Quilla

Ramas, reparto de tareas por integrante, entregas entre partes y cronograma del hackatón. Las reglas para agentes de IA están en [`AGENTS.md`](../AGENTS.md); el registro de cada integrante, en [`docs/bitacora/`](bitacora/).

## Equipo: pulir por partes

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
- **Documenta cada cosa que agregues** en el mismo PR: una entrada en tu bitácora [`docs/bitacora/<tu-nombre>.md`](bitacora/README.md) (qué, por qué, archivos, cómo probarlo) y la sección del README que cambie. Así todo queda unificado y rastreable por rol. **Un PR sin esto no se une.**
- **Si usas un agente de IA** (Claude Code, Cursor, Copilot…), debe leer y seguir [`AGENTS.md`](../AGENTS.md) antes de tocar código. Ahí están las reglas de cada rol.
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
- [x] Separar el bundle: cargar MapLibre aparte para que la página abra más rápido (code-splitting con `React.lazy` + `Suspense`, `index.js` bajó −56 % a 101 kB).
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
- [x] Documentar la arquitectura propuesta para la demo, el motor de decisiones y el plano del bot en `docs/archivo/arquitectura-demo.md`, `docs/archivo/motor-decisiones.md` y `docs/archivo/bot/`. El desarrollo del bot sigue sin asignar.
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

## Cronograma

| Cuándo | Qué |
|---|---|
| **Lun 7 – Mar 8 dic** | ✅ Esqueleto, adapter, semilla, modelo, motor de medidas, mapa y UI. 🔄 Pipeline de datos reales. |
| **Mié 9 dic, mañana** (9:00, registro) | Integrar los datos reales y ajustar el mapeo y los umbrales. |
| **Mié 9 dic, tarde y noche** | Pulir la UI, el antes/después y la explicabilidad. Primer ensayo del pitch. |
| **Jue 10 dic, 1:00 p. m.** | **Congelar el código.** Deploy final en Vercel. |
| **Jue 10 dic, 3:00 p. m.** | **Cierre de entregas en DoraHacks.** |
| **Jue 10 dic, 4:00 p. m.** | Pitch: 5 min + 2 min de preguntas. |
