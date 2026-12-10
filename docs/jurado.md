# Preguntas difíciles del jurado · Previene Quilla

> **Versión del 8 de diciembre con datos de la semilla.** Las cifras vigentes (sample oficial: 910 inmuebles, 45 críticos, 14 zonas) están en el pitch final `docs/Previene-Quilla-evaluacion.pptx`, en el video de la entrega y en [`docs/respuestas-reto.md`](respuestas-reto.md).

Banco de respuestas para los 2 minutos de preguntas. Cada respuesta tiene: **lo que se dice (30–40 s)**, el **respaldo técnico** y **lo que no se debe decir**. Las cifras externas llevan fuente y fecha; los valores del modelo son los que están hoy en el código y en «Supuestos del modelo».

> **Regla:** si no sabes una cifra, no la inventes. Di: «Ese dato lo tenemos marcado como *por verificar*; prefiero no darlo sin fuente». Eso suma credibilidad.

---

## 1. ¿Por qué usan datos semilla sintéticos y cómo se conecta con datos oficiales del Distrito?

**Se dice:**
«Porque el reto se resuelve con el **método**, no con un dataset perfecto que no teníamos el día 1. La semilla es sintética pero está ubicada según la geografía real —arroyos, ladera, ribera— y la app lo declara en el encabezado: “Datos semilla (sintéticos de demostración)”. Nunca la presentamos como real. El motor es **agnóstico al dataset**: `src/data/adapter.ts` normaliza GeoJSON o CSV con nombres de columna distintos y desde la UI se carga un archivo con “⬆ Cargar datos”. Con datos del DANE por manzana, catastro, POT y la Oficina de Gestión del Riesgo, el mismo motor produce el plan real sin cambiar una línea de código.»

**Respaldo técnico:**
- La carga elige `public/data/real/inmuebles.geojson` si existe; si no, la semilla. El encabezado muestra «Datos abiertos reales» o «Datos semilla».
- El adapter acepta `NOMBRE_BARRIO`, `NIVEL_AMENAZA = "Alta"`, `AMENAZA = "Remoción en masa"`, CSV con `,` o `;`.
- El pipeline de datos reales (`scripts/build_data.py`) cruza DANE CNPV 2018 por manzana, edificios de OSM/Open Buildings, DEM, NASA FIRMS y cobertura vegetal; está en curso (rol de Ronaldo).

**No decir:** «Son datos reales», «el Distrito nos dio los datos» o «los datos oficiales no existen».

---

## 2. ¿Por qué La Chinita tiene amenaza A = 0,85 y sale «Mitigar» en lugar de «Reubicar»?

**Se dice:**
«Porque la regla de reubicación por inundación exige **dos** condiciones: amenaza muy alta (A ≥ 0,85) **y** al menos **50 % de ocupación informal** sobre el cauce. La Chinita cumple la amenaza, pero no alcanza el umbral de informalidad en los datos de la semilla: es un barrio consolidado, en buena parte formal. Si lo mandáramos a reubicar, moveríamos a unas pocas familias y dejaríamos el arroyo igual. **Canalizar ataca la causa para toda la zona**: baja la amenaza 55 % y protege a los que se quedan. La regla no premia la amenaza más alta: premia la medida que reduce más riesgo por peso.»

**Respaldo técnico (`src/model/measures.ts`):**
- `if (tipo === 'inundacion' && A >= 0.85 && informal >= 0.5)` → reubicar. Si no, cae en `A >= 0.55` → mitigar.
- Mitigar inundación: amenaza **−55 %** y Vf **−15 %**; reubicar: exposición **−95 %**, pero solo para los críticos que cumplen `informal || A >= 0.8` dentro de la zona.
- La razón que muestra la app es explícita: «Amenaza muy alta (A=0.85) y la vulnerabilidad física es la que más pesa: canalización y limpieza del arroyo, elevación de viviendas».

**No decir:** «La Chinita no es tan grave». Es una de las zonas más críticas; la discusión es **qué medida** reduce más riesgo, no si importa.

---

## 3. ¿Por qué el presupuesto de $20.000 M incluye a El Prado (#30) al final y deja por fuera a Barlovento (#8)?

**Se dice:**
«Es una consecuencia del algoritmo de financiación, no de una decisión de política. El plan recorre las zonas **en orden de prioridad** y financia la que cabe en el saldo; si una zona no cabe, **no se detiene**: sigue mirando las siguientes. El Prado entra al final porque su medida es de bajo costo unitario —comunicar, $0,6 M por inmueble— y su costo total cabe en lo que sobra. Barlovento es una zona grande de mitigación —$25 M por inmueble— y su costo total supera el saldo, así que se salta. Lo tenemos identificado y reportado: la versión de producción debería permitir financiar **parcialmente** una zona o resolver el saldo con optimización, en vez de “todo o nada”.»

**Respaldo técnico (`src/model/prioritize.ts`, líneas 157–165):**
```
for (const z of zonas) {
  if (z.medida === 'vigilar') continue
  if (gastado + z.costo <= opts.presupuesto) { z.enPlan = true; gastado += z.costo }
}
```
- Es un *greedy* por prioridad, con costo por zona = suma de costos unitarios de sus inmuebles.
- El CSV expone `en_plan`, `costo_millones` y `orden`, así que la decisión es auditable fila por fila.

**No decir:** «El Prado es más prioritario que Barlovento». Es lo contrario: Barlovento es #8 y El Prado #30; la diferencia es el **costo**, no la prioridad.

**Mejora propuesta:** financiar por fracción de zona (los inmuebles más críticos primero), o un knapsack con el saldo, y mostrar explícitamente «zona omitida por saldo insuficiente».

---

## 4. ¿De dónde salen los costos unitarios de $180 M (reubicar) y $25 M (mitigar)?

**Se dice:**
«Son **costos referenciales por inmueble**, no presupuesto oficial, y están declarados como supuesto en la app y en “Supuestos del modelo”. Sirven para **ordenar y comparar escenarios**, no para licitar. El orden de magnitud de reubicar —$180 M— corresponde a una solución de vivienda con subsidio y traslado; el de mitigar —$25 M— es la parte alícuota de una obra de canalización o de muro de contención repartida entre los inmuebles beneficiados. Nuestro ancla verificada es la calle 85: **$117 mil millones** por una canalización. El siguiente paso es reemplazarlos por costos oficiales por km y por obra, con fuente y fecha; eso está asignado a Pimienta.»

**Respaldo técnico (`src/model/measures.ts`):**
```
COSTO_UNITARIO = { reubicar: 180, mitigar: 25, comunicar: 0.6, vigilar: 0.1 }  // millones de COP
```
- Los costos **no entran en el puntaje de riesgo**: solo en el costo de zona y en la selección bajo presupuesto. Cambiarlos no altera quién es crítico; altera qué alcanza a financiarse.
- Son editables en un solo archivo y visibles en la UI, que es exactamente lo que un municipio necesita para calibrar.

**No decir:** «Son costos oficiales» ni «los validó el Distrito». Son supuestos explícitos **por calibrar**.

---

## 5. ¿Cómo evitan que los pesos del modelo sean arbitrarios?

**Se dice:**
«No decimos que sean la verdad: decimos que son **explícitos, documentados y ajustables**. Cada factor tiene componentes con peso declarado —Vf: 45 % material, 30 % informalidad, 25 % pisos; Vs: 35 % pobreza, 25 % dependientes, 20 % hacinamiento, 20 % estrato— y el peso entre lo físico y lo social es un slider con valor por defecto 0,5. El jurado puede moverlo y ver cómo cambia el plan: eso convierte un supuesto en un **experimento**. La transparencia no es un adorno: es lo que permite que la Alcaldía discuta los pesos con su propio criterio y no con una caja negra.»

**Respaldo técnico:**
- `PESOS_DEFAULT = { fisica: 0.5 }`; `R = 100 · A · (w·Vf + (1−w)·Vs)`; niveles bajo <25, medio 25–50, alto 50–75, crítico ≥75.
- Los **19 tests** del modelo (`src/model/model.test.ts`) verifican umbrales de nivel, cada regla de medida, que las medidas nunca suban factores y que el plan no suba el riesgo.
- Próximo paso de calibración: contrastar con inventarios históricos de emergencias de la OGR (¿qué inmuebles se vieron afectados?) y ajustar w y componentes por validación estadística, no por intuición.

**No decir:** «Están calibrados con datos históricos». Hoy son supuestos técnicos documentados; la calibración es trabajo posterior.

---

## 6. ¿Qué pasa social y jurídicamente con las familias marcadas para reubicación?

**Se dice:**
«La herramienta **no reubica a nadie**: prioriza y estima costo. La reubicación es un proceso de la Oficina de Gestión del Riesgo, con censo social, verificación de tenencia, participación y debido proceso. En el modelo, “reubicar” significa que la familia sale a una solución segura y el lote pasa a zona de protección: por eso el efecto es −95 % de exposición. Lo que la app aporta es **transparencia**: dice cuántas familias serían, en qué barrios y con qué presupuesto, para que la decisión se tome con información y no después de la emergencia. Ningún algoritmo sustituye el consentimiento, la reparación ni el acompañamiento social.»

**Respaldo técnico y normativo:**
- `REDUCCION_REUBICAR = 0.95`; solo se reubican inmuebles **críticos** que además sean informales o tengan A ≥ 0,8; el resto de la zona se mitiga.
- Marco: **Ley 1523 de 2012** (Sistema Nacional de Gestión del Riesgo de Desastres) y **Ley 388 de 1997** (ordenamiento territorial y suelo de protección). La competencia es del municipio, no de la app.
- Salvaguardas recomendadas: censo y caracterización, título o posesión, opción de vivienda, compensación, participación comunitaria y veeduría (Personería/Defensoría).

**No decir:** «El modelo decide a quién sacar» ni «reubicar es solo mover gente». Es la medida más costosa y la de mayor impacto social; por eso se reserva a los casos donde una obra no garantiza seguridad.

---

## 7. ¿Cómo validaron el ranking contra la realidad territorial de Barranquilla?

**Se dice:**
«Exportamos el plan completo y lo revisamos zona por zona. Con $20.000 M el plan cubre **30 zonas** y baja de nivel a **32 de 49 críticos**. El Top 3 —**Nueva Colombia, Rebolo y La Chinita**— coincide con los focos documentados: ladera del suroccidente, arroyos del suroriente y la ribera. La validación encontró cosas que **no** cuadraban y las reportamos: cinco barrios del Suroccidente etiquetados como “Metropolitana”; Las Malvinas (#4, con 2 críticos) por encima de focos de ladera más críticos; un bug de “vulnerabilidad social alta” en El Prado y Altos de Riomar; Campo Alegre en reubicar con 0 reubicados; y el saldo que incluye a El Prado y deja fuera a Barlovento. Eso es validación: no solo confirmar lo que uno quiere ver.»

**Respaldo técnico:** CSV `plan-barranquilla-previene.csv` con 30 filas y columnas `orden, barrio, localidad, medida, en_plan, criticos_antes, criticos_despues, costo_millones, reubicados, razon`. Hallazgos reportados a Luis (modelo/adapter) y Ronaldo (datos).

**No decir:** «El ranking ya está validado con datos reales». Está validado **territorialmente** con la semilla; con datos reales el orden cambiará y habrá que repetir el ejercicio.

---

## 8. ¿Qué sigue después de la hackatón para llevar esto a producción?

**Se dice:**
«Tres fases. **Corto (1 mes):** cargar datos oficiales —DANE por manzana, catastro, POT, capas de la OGR— y repetir la validación del ranking. **Medio (3 meses):** calibrar costos y efectos con obras reales y con el histórico de emergencias; polígonos de barrios; exportar PDF y escenarios compartibles por URL. **Largo (6–12 meses):** piloto con la Oficina de Gestión del Riesgo para una temporada de lluvias, con un proceso de actualización de datos y una persona responsable del modelo. La app es estática y se despliega hoy en Vercel; para producción solo hace falta un ETL periódico de datos, no un backend complejo. El indicador de éxito es simple: **críticos reducidos por cada mil millones invertidos** y tiempo de decisión.»

**Respaldo técnico:**
- No hay backend ni base de datos: todo corre en el cliente; el deploy es estático.
- Ya existen exportación CSV, carga de archivos, sliders de presupuesto y pesos, y antes/después.
- Pendientes del roadmap ya escritos en `README.md` (sección 7): datos reales, polígonos, escenarios por temporada, PDF.

**No decir:** «Ya está listo para que el Distrito lo use mañana». Está listo para **piloto y validación**, que es distinto.

---

## Anexo · Constantes del modelo (para responder con precisión)

| Concepto | Valor | Dónde |
|---|---|---|
| Fórmula de riesgo | 100 · A · (w·Vf + (1−w)·Vs) | `src/model/risk.ts` |
| Peso por defecto | w = 0,5 | `PESOS_DEFAULT` |
| Niveles | bajo <25 · medio 25–50 · alto 50–75 · crítico ≥75 | `nivelDe` |
| Vf | 45 % material · 30 % informalidad · 25 % pisos | `vulnerabilidadFisica` |
| Vs | 35 % pobreza · 25 % dependientes · 20 % hacinamiento · 20 % estrato | `vulnerabilidadSocial` |
| Reubicar (deslizamiento) | A ≥ 0,70 y (informal ≥ 35 % o críticos ≥ 30 %) | `decidirMedida` |
| Reubicar (inundación) | A ≥ 0,85 e informal ≥ 50 % | `decidirMedida` |
| Mitigar | A ≥ 0,55 | `decidirMedida` |
| Comunicar | A ≥ 0,30 y Vs ≥ Vf (o Vs ≥ 0,45) | `decidirMedida` |
| Efectos mitigar | amenaza −55 % inundación · −45 % deslizamiento · −60 % incendio; Vf −15 % | `measures.ts` |
| Efecto comunicar | Vs −40 % | `measures.ts` |
| Efecto reubicar | exposición −95 % | `measures.ts` |
| Costos unitarios | reubicar $180 M · mitigar $25 M · comunicar $0,6 M · vigilar $0,1 M | `measures.ts` |
| Prioridad | Σ (riesgo/100 × personas), descendente | `prioritize.ts` |

> **Nota para el equipo:** las cifras externas de este banco y del pitch salen de El Heraldo (jun. 2024; abr. 2017; sep. 2025), SECOP/El Heraldo (9 oct. 2024), El Tiempo (nov. 2025), Noticias Caracol (nov. 2022), Parques Nacionales / Gobernación del Magdalena (may. 2024) y Bomberos de Barranquilla (2025). Antes del pitch hay que adjuntar el enlace estable de cada una; si no se consigue, se cita medio y fecha, sin URL.
