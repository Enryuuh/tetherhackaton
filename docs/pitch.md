# Pitch · Previene Quilla

> **Versión del 8 de diciembre con datos de la semilla.** Las cifras vigentes (sample oficial: 910 inmuebles, 45 críticos, 14 zonas) están en el pitch final `docs/Previene-Quilla-evaluacion.pptx`, en el video de la entrega y en [`docs/respuestas-reto.md`](respuestas-reto.md).

**Formato:** 5 minutos de presentación + 2 minutos de preguntas.
**Objetivo:** que el jurado entienda el problema, vea la app resolver las dos preguntas y confíe en el modelo.
**Regla de oro:** cada cifra de este guion tiene fuente y fecha (ver anexo). Si una cifra no está aquí, no se dice.

---

## Antes de empezar (checklist de 2 minutos)

- [ ] App abierta en http://localhost:5173 (o el link de Vercel), en pantalla completa.
- [ ] Presupuesto en **$20.000 M** y peso **w = 0,5** (valores por defecto).
- [ ] Plan **sin ejecutar** (se ve «▶ Ejecutar plan»), para que el clic tenga efecto.
- [ ] Ranking visible y zona seleccionada cerrada.
- [ ] `plan-barranquilla-previene.csv` ya descargado como respaldo, por si falla la descarga en vivo.
- [ ] Video de respaldo de 2 minutos listo (Pimienta) por si falla internet o el proyector.
- [ ] Cronómetro visible para el presentador. Ensayar con cronómetro al menos 3 veces.

**Quién habla:** una sola persona lleva el guion; otra maneja la app (clics) y una tercera controla el tiempo. No se interrumpen.

---

## 0:00–1:00 · Gancho y problema real

> **Guion (≈150 palabras, 60 s):**
>
> «Barranquilla ya sabe dónde va a doler. Lo que no tiene es una forma de decidir por dónde empezar. Tres datos.
>
> Uno: de los **15 arroyos más peligrosos, 9 ya están canalizados** —más de **70 km lineales**—. El de la **calle 85** se adjudicó el **9 de octubre de 2024 por $117 mil millones** y en **noviembre de 2025** pasó a su segundo tramo subterráneo.
>
> Dos: **68 barrios** están sobre la Ladera Occidental, el **30,8 % del área urbana**, y **19 están priorizados** con amenaza alta o muy alta. En **noviembre de 2022 colapsaron cerca de 300 viviendas** en Nueva Colombia.
>
> Tres: el incendio de **Isla de Salamanca de abril y mayo de 2024 quemó 244 hectáreas**; en **10 años** se acumulan **más de 1.130**, y Bomberos atendió **190 incendios estructurales en 2025**.
>
> La pregunta no es si hay que intervenir. Es **dónde, con qué medida y en qué orden**.»

**Qué hace el operador:** nada. Pantalla en el mapa general, sin panel abierto.

**Transición:** «Para responder eso construimos Previene Quilla.»

---

## 1:00–3:15 · Demo en vivo (las dos preguntas del reto)

> **Guion (≈320 palabras, 135 s). Ajustar al ritmo real; si se atrasa, recortar las líneas marcadas ✂.**

**1:00–1:20 · Qué es y con qué datos.**
> «Esta es la aplicación. Arriba dice con qué datos trabaja: hoy, **datos semilla sintéticos de demostración**, ubicados según la geografía real. Lo digo de entrada porque todo lo que van a ver es **reproducible y auditable**; mañana el mismo motor corre con datos oficiales.»

**1:20–2:20 · Pregunta 1: ¿qué zonas atiendo primero, con qué medida y por qué?**
> «El ranking ordena por **personas en riesgo**: el riesgo de cada inmueble multiplicado por la gente que vive en él. El Top 3 es **Nueva Colombia, Rebolo y La Chinita**. Nueva Colombia recibe **reubicar**: [clic en la zona] miren la razón escrita: *amenaza muy alta por deslizamiento con ocupación informal; una obra no garantiza la seguridad, se reubican los críticos y el resto se mitiga*. [clic en un inmueble] Y este inmueble crítico muestra su fórmula completa, con el factor que más pesa. No dice “es crítico y ya”: dice **por qué**.»

**2:20–2:55 · Pregunta 2: ¿cuántos críticos bajan de nivel?**
> «Pregunta dos. Con **$20.000 millones** [señalar el slider] y el peso por defecto: **«Ejecutar plan»** [clic]. **32 de 49 inmuebles críticos bajan de nivel**, **30 zonas** entran al plan, la inversión es de **$20.000 M** y las personas en riesgo bajan **28 %**. El mapa cambia de color: esto no es una tabla, es la ciudad antes y después.»

**2:55–3:15 · Sirve para decidir + entregable.**
> «Si muevo el peso entre lo físico y lo social, el plan se recalcula al instante. ✂ Y este es el entregable: [descargar] **`plan-barranquilla-previene.csv`**, con las 30 zonas, su orden, medida, costo, reubicados y la razón. Eso es lo que un funcionario lleva a una mesa de decisión.»

**Transiciones exactas:**
- Del bloque 1 al 2: «Para responder eso construimos Previene Quilla.»
- Del 2 al 3: «¿Y por qué pueden confiar en esos números?»

---

## 3:15–4:15 · Rigor y transparencia (60 s)

> **Guion (≈145 palabras):**
>
> «El riesgo no es una caja negra: **R = 100 × A × (w·Vf + (1−w)·Vs)**.
>
> **A** es la amenaza. **Vf** es la vulnerabilidad física: material, informalidad y número de pisos. **Vs** es la social: pobreza, niños y adultos mayores, hacinamiento y estrato.
>
> **w** es el peso entre lo físico y lo social, y está en un slider. Si el jurado o la Alcaldía creen que la vulnerabilidad social debe pesar más, lo mueven y el plan se recalcula. No les pedimos que crean en nuestros pesos: les damos el control.
>
> Las medidas siguen **reglas explícitas**: reubicar solo cuando la ladera es muy alta y hay informalidad, o hay viviendas sobre el cauce; mitigar cuando la amenaza es alta —canalización, muros, cortafuego—; comunicar cuando la amenaza es media y la vulnerabilidad social es alta; vigilar cuando es baja. Los efectos y los costos son **supuestos visibles** en “Supuestos del modelo”, no promesas.»

**Qué hace el operador:** abrir «Supuestos del modelo» y dejar el panel visible mientras se habla.

---

## 4:15–5:00 · Impacto institucional y cierre (45 s)

> **Guion (≈105 palabras):**
>
> «¿Para qué sirve? Para que la Oficina de Gestión del Riesgo y Planeación decidan **antes de la temporada de lluvias**, con un criterio explícito y un presupuesto.
>
> No reemplaza el censo social ni la decisión técnica: **la hace auditable**. Con datos oficiales —DANE, catastro, POT, la propia Oficina— el mismo motor produce el plan real; la app ya carga GeoJSON o CSV sin tocar código.
>
> Previene Quilla no predice la próxima emergencia: **dice dónde invertir primero para que no sea emergencia**.
>
> Gracias.»

**Cierre operativo:** dejar la app en el mapa «después del plan», con el Top 3 visible. No cerrar pestañas antes de las preguntas.

---

## Si el tiempo se acorta

| Si vas… | Recorta |
|---|---|
| 15 s tarde | La frase ✂ del CSV (2:55–3:15) y una de las tres amenazas del bloque 1. |
| 30 s tarde | El clic en el inmueble y la explicación de Vf/Vs; deja solo la fórmula. |
| 45 s tarde | Salta al cierre: «32 de 49 críticos bajan con $20.000 M; es auditable y se conecta a datos oficiales». |

**Nunca recortes:** las dos preguntas del reto, el 32 de 49 y la frase de transparencia sobre datos semilla.

---

## Preguntas del jurado

Las respuestas preparadas están en [`docs/jurado.md`](jurado.md). Las tres más probables:

1. *«¿Por qué datos sintéticos?»* → decir que el motor es agnóstico al dataset y que el encabezado declara la fuente.
2. *«¿Por qué La Chinita sale mitigar y no reubicar?»* → la regla exige A ≥ 0,85 **y** ≥ 50 % de informalidad; La Chinita no llega a ese umbral, y canalizar protege a toda la zona.
3. *«¿De dónde salen los $180 M y $25 M?»* → son referenciales y visibles; el ancla verificada es la calle 85 ($117 mil M).

---

## Anexo · Cifras y fuentes (no leer en voz alta)

| Dato | Fuente | Fecha |
|---|---|---|
| 9 de 15 arroyos más peligrosos canalizados (>70 km lineales) | El Heraldo | jun. 2024 |
| Arroyo de la calle 85 adjudicado por $117 mil millones | SECOP / El Heraldo | 9 oct. 2024 |
| Calle 85 avanza a su segundo tramo subterráneo | El Tiempo | nov. 2025 |
| 68 barrios en la ladera (30,8 % del área urbana); 19 priorizados con amenaza alta/muy alta | El Heraldo | abr. 2017 |
| ~300 viviendas colapsadas en Nueva Colombia | Noticias Caracol | nov. 2022 |
| Incendio de Isla de Salamanca: 244 ha | Parques Nacionales / Gobernación del Magdalena | may. 2024 |
| >1.130 ha acumuladas en 10 años | El Heraldo | sep. 2025 |
| 190 incendios estructurales atendidos | Bomberos de Barranquilla | 2025 |
| 32 de 49 críticos bajan; 30 zonas; $20.000 M; −28 % personas en riesgo | Salida de la app con datos semilla y presupuesto por defecto | demo |

> **Pendiente antes del pitch:** adjuntar el enlace estable de cada fuente (no se fijan aquí para no citar URLs sin verificar). Si un enlace no se consigue, se deja la fuente y la fecha, y se dice «según [medio], [fecha]».

## Anexo · Frases que no se dicen

- ❌ «Datos reales del Distrito» → ✅ «Datos semilla sintéticos de demostración, ubicados según la geografía real».
- ❌ «El modelo decide reubicar familias» → ✅ «El modelo prioriza y estima; la reubicación la decide la Oficina de Gestión del Riesgo con censo y debido proceso».
- ❌ «Costos oficiales» → ✅ «Costos referenciales, visibles y editables; el ancla verificada es la calle 85».
- ❌ «480 hectáreas en Salamanca» → ✅ «244 hectáreas en 2024; más de 1.130 en 10 años».
- ❌ «La herramienta salva vidas» → ✅ «La herramienta ayuda a decidir dónde invertir primero».
