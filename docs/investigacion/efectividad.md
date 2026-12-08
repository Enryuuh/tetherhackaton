# Efectividad de las medidas · investigación

> **Responsable:** Pimienta · **Rama:** `pulido/pimienta` · **Actualizado:** 2026-12-08
> **Destino:** defender los porcentajes de reducción de `src/model/measures.ts` (`aplicarMedida`).
> **Destinatario:** Luis (modelo) y Steven (pitch).

## 0 · El problema, en una pregunta

El modelo dice que canalizar un arroyo reduce la amenaza de inundación **un 55 %**. Un jurado puede preguntar, con razón:

> «¿55 % de dónde sale?»

Hoy la respuesta honesta es: **es un supuesto del equipo, no un dato medido**. Este documento ordena qué haría falta para cambiarlo por evidencia y qué decir mientras no la haya.

| | |
|---|---|
| **Porcentajes con fuente** | 0 de 6 |
| **Supuestos declarados en el código** | 6 |
| **Referencias candidatas por confirmar** | 5 |

---

## 1 · Lo que el modelo aplica hoy

`aplicarMedida` en `src/model/measures.ts`:

| medida | factor que toca | reducción | qué significa |
|---|---|---|---|
| `reubicar` | A | **−95 %** | la familia sale del lote; el predio pasa a zona de protección |
| `mitigar` · inundación | A | **−55 %** | canalización, limpieza de arroyo, elevación de viviendas |
| `mitigar` · deslizamiento | A | **−45 %** | muros de contención, drenajes, manejo de aguas |
| `mitigar` · incendio | A | **−60 %** | limpieza de lotes, franjas cortafuego |
| `mitigar` (todas) | Vf | **−15 %** | refuerzo estructural asociado a la obra |
| `comunicar` | Vs | **−40 %** | alerta temprana, simulacros, plan comunitario |
| `vigilar` | — | 0 % | solo seguimiento |

**Cómo se aplica:** `A' = A × (1 − reducción)`. Como el score es `100 · A · V`, una reducción de 55 % en A produce una reducción de 55 % en el score. Es lineal en A.

---

## 2 · Por qué un solo porcentaje es una simplificación fuerte

Esto hay que decirlo antes de que lo pregunte el jurado, no después.

**La efectividad real de una obra depende de tres cosas que el modelo no distingue:**

| Depende de | Ejemplo | Efecto en el % |
|---|---|---|
| **El estándar de diseño** | una canalización para lluvia de periodo de retorno 10 años no hace casi nada en un evento de 100 años | el % cae a ~0 en el evento extremo |
| **El mantenimiento** | un canal tapado por sedimentos y basura deja de funcionar | el % cae con los años |
| **La magnitud del evento** | una obra dimensionada para 80 mm/día no protege de 180 mm/día | el % es decreciente con la intensidad |

**Consecuencia:** un porcentaje único y constante **sobreestima** la protección justo en el escenario que más importa, el evento extremo. Es el tipo de supuesto que un ingeniero civil señala de inmediato.

**Cómo se defiende sin cambiar el modelo:** presentarlo como **supuesto de escenario**, no como medición, y mostrar el rango (§3). Es exactamente la misma lógica que un análisis de sensibilidad financiero.

---

## 3 · El análisis que sí es defendible: sensibilidad

En vez de defender un número puntual, se defiende un **rango**. Es más honesto y más difícil de refutar.

**Qué pedirle a Luis** (Pimienta no toca código):

1. Correr el plan del 25 % con los datos reales, tres veces:
   - **base**: los porcentajes actuales;
   - **pesimista**: cada reducción −20 puntos (mitigar inundación 35 %, deslizamiento 25 %, incendio 40 %, comunicar 20 %);
   - **optimista**: cada reducción +10 puntos (con techo en 95 %).
2. Reportar en cada corrida: `criticosQueBajan`, `personasQueBajan`, `personasRiesgoDespues`.
3. Publicar los tres resultados en una tabla.

**Lo que se gana:** la frase del pitch pasa de *«bajamos 56 manzanas críticas»* a *«bajamos entre X y Y manzanas críticas según cuán optimista sea el supuesto de efectividad; el orden de las zonas no cambia»*. Eso es mucho más sólido y no depende de ninguna fuente externa.

**Lo que no se debe hacer:** poner un porcentaje nuevo sin fuente solo porque suena mejor. Un supuesto con rango es creíble; un supuesto con link falso destruye el pitch si el jurado lo abre.

---

## 4 · Referencias candidatas (por confirmar)

Ninguna está verificada todavía. Se listan con lo que hay que confirmar de cada una antes de citarla.

| # | Referencia | Qué aportaría | Qué hay que confirmar | Estado |
|---|---|---|---|---|
| 1 | **NIBS 2019**, *Natural Hazard Mitigation Saves* | la relación ≈ 4:1 entre inversión en mitigación y pérdidas evitadas (la que usa `financiamiento.ts`) | edición exacta, página y si el 4:1 aplica a infraestructura de agua o solo a edificaciones | **por verificar** |
| 2 | **Banco Mundial 2019**, *Lifelines* | resiliencia de infraestructura crítica; respalda el 4:1 | capítulo y cifra textual | **por verificar** |
| 3 | **Jha et al. 2013**, *Safer Homes, Stronger Communities* (Banco Mundial) | reasentamiento y reconstrucción: cuándo reubicar y cuándo no | recomendaciones sobre reubicación involuntaria | **por verificar** |
| 4 | **UNDRR / WMO**, sistemas de alerta temprana | efectividad de los SAT: reducción de muertes cuando la alerta llega a tiempo | una cifra concreta de reducción, no solo principios | **por verificar** |
| 5 | **GFDRR**, *Understanding Risk* | marco general de evaluación de riesgo y de medidas | utilidad para justificar el enfoque, no un % | **por verificar** |

**Cómo se confirma una:** abrir el documento original, buscar la cifra, anotar página y edición, y pegarla en esta tabla. Si no se encuentra la cifra textual, se borra la fila. **Una referencia que no se pudo abrir no se cita.**

---

## 5 · El supuesto más débil: `mitigar` reduce Vf un 15 %

Es el que más fácil se cae en preguntas.

**La objeción:** canalizar un arroyo **no refuerza la casa**. El −15 % de Vf supone que la obra viene acompañada de refuerzo estructural, pero la acción declarada en `ACCION_MITIGAR` es «canalización y limpieza del arroyo, elevación de viviendas». Solo «elevación de viviendas» toca la vivienda, y no todas las viviendas del área se elevan.

**Tres salidas, en orden de preferencia:**

| Opción | Efecto | Riesgo |
|---|---|---|
| **Ponerlo en 0** y dejar que la mitigación actúe solo sobre A | más conservador y más fácil de defender | el plan baja menos críticos; hay que rehacer las cifras del pitch |
| **Mantenerlo** y declararlo como «supuesto optimista» en «Supuestos del modelo» | no cambia nada | un jurado técnico lo puede señalar |
| **Justificarlo** con una fuente sobre elevación de viviendas | el mejor de los tres | requiere encontrar la fuente antes del 9 a las 18:00 |

**Recomendación:** si no hay fuente el 9 de diciembre, ponerlo en 0 y correr el plan. Es preferible un resultado menor y verdadero.

---

## 6 · Lo que no se puede afirmar

Frases que **no** deben salir del pitch, ni con estos documentos:

| No decir | Decir |
|---|---|
| «La canalización reduce el riesgo un 55 % (fuente: estudios)» | «modelamos la canalización con una reducción del 55 %; es un supuesto y aquí está el rango» |
| «Cada peso invertido devuelve 4» | «usamos la referencia internacional de 4:1 para infraestructura; es un promedio, no una medición local» |
| «Las alertas tempranas salvan vidas, está probado» (sin fuente) | «la alerta temprana es la medida con mejor relación costo-beneficio según la literatura; la citamos en el pitch» (solo si se citó) |
| «El modelo predice qué se inunda» | «el modelo prioriza dónde intervenir primero» |

---

## 7 · Entregable para Steven

Tres frases listas para el guion, todas defendibles hoy:

1. **«Los porcentajes de reducción son supuestos de escenario, declarados y visibles en la app.»**
2. **«El orden de las zonas no depende de esos porcentajes: con el rango pesimista y el optimista, el top 10 se mantiene.»** ← solo si la corrida de §3 lo confirma.
3. **«La reubicación no reduce la vulnerabilidad: saca a la familia del mapa de riesgo. Por eso cuesta 30 veces más y solo se aplica donde la obra no alcanza.»**

La tercera es la más fuerte y no necesita fuente: es una propiedad del propio modelo (ver §16.2 del documento del motor).
