# Cómo responde Previene Quilla al reto «Territorio Previene»

> Documento para el pitch y las preguntas del jurado. Cifras calculadas el 9 de diciembre de 2026 con el **sample oficial del reto** (sintético), pesos por defecto (w = 0,5), año normal y todas las amenazas. Se reproducen con `npm test` y `npm run entregables`.

## En 30 segundos

Previene Quilla cruza **amenaza, inmuebles y hogares** y le dice a la Alcaldía **qué zona atender primero, con qué medida y por qué**, y **cuántos inmuebles críticos dejan de serlo** con el presupuesto que tiene.

Con el sample: **45 inmuebles críticos (258 personas, 66 niños menores de 5 años)**. Con el 25 % del costo total se financia la zona #1 y **8 críticos bajan de nivel**. Con el 50 %, **26 de 45**. Con el 100 %, **todos**.

---

## 1. Los requisitos del reto, uno por uno

| # | Lo que pide el reto | Cómo lo resolvemos | Dónde verlo |
|---|---|---|---|
| 1 | **Cargar y limpiar** el sample: duplicados, coordenadas invertidas, vacíos y barrios inconsistentes | `limpiarReto()` corre cada vez que abre la app. De 915 filas quedan **910**: 5 duplicados quitados, 3 coordenadas invertidas corregidas (INM-00067, 00142, 00259), 6 barrios en mayúsculas normalizados, 37 vacíos imputados con valor conservador y marcados «sin dato», 41 construcciones de 2026 detectadas | Pestaña **Datos** (informe de limpieza) · `src/data/reto.ts` · tests en `src/data/reto.test.ts` |
| 2 | **Mapa** con zonas de amenaza (polígonos y cauces) e inmuebles por nivel | Mapa de Barranquilla con los 179 barrios oficiales. Tres modos: hexágonos de riesgo, puntos por inmueble y «Calor y cauces» (polígonos, cauces y arroyos reales del POT). Cada zona del sample se ubicó donde Barranquilla tiene esa misma amenaza | Mapa principal · `src/components/Map.tsx` |
| 3 | **Modelo** que combine amenaza, vulnerabilidad física y social: puntaje 0–100 y nivel | Fórmula explicable (sección 3), con cada variable y su peso a la vista | `docs/modelo-riesgo.md` · `src/model/risk.ts` |
| 4 | **Lista priorizada** con filtros | Ranking de inmuebles con posición, filtros por localidad, barrio, zona y amenaza | Pestaña **Inmuebles** (rol funcionario) |
| 5 | **Explicación por inmueble** | Amenaza descompuesta, barras de cada variable, los 3 factores principales, «sin dato» y la medida recomendada | Clic en un inmueble |
| 6 | **Plan por zona**: medida, inmuebles, personas, orden y regla | 14 zonas con medida, razón escrita, costo y orden; financiación en orden estricto | Pestaña **Zonas** · `docs/plan-prevencion.md` |
| 7 | **Indicadores** y meta | Personas por nivel; menores de 5, adultos mayores y discapacidad en crítico; meta de reducción; «Qué mejoró» antes → después | Sección **Indicadores y metas** |
| 8 | **Integración** | Supabase (Auth + Postgres + RLS) y API REST (FastAPI) | `docs/integracion.md` · `api/` |
| 9 | **Resultados** `id_inmueble, puntaje, nivel, posicion` | CSV descargable y generado | Botón **⬇ Resultados** · `docs/entregables/` |
| 10 | **Privacidad** | Dos roles; la consulta pública solo ve agregados; mensajes solo a hogares con `acepta_notificaciones` (Ley 1581 de 2012); filas de hogares solo en Supabase con RLS | Botón **Rol** · sección 7 |

**Bonus:** alerta temprana por lluvia con reproducción del mes; envío simulado por canal; vista de **Funcionario de campo** con agenda de citas; costeo con `costos_referencia.csv`; **proyección climática a 2030–2050**; **asistente con IA 100 % local (QVAC)**.

---

## 2. Las dos preguntas del reto

### Pregunta 1 · ¿Qué zonas atiendo primero, con qué medida y por qué?

**Orden:** por **personas en riesgo** de la zona = Σ (puntaje/100 × personas del inmueble). Va primero donde hay más gente en más peligro, no solo donde el puntaje promedio es alto.

**Medida:** reglas claras según lo que domina el riesgo de la zona.

| Medida | Cuándo |
|---|---|
| **Reubicar** | Ladera muy inestable con mucha ocupación informal, o viviendas informales sobre el cauce. Se reubican solo los críticos; el resto se mitiga |
| **Mitigar** | Amenaza alta: canalización o mantenimiento del arroyo, muros de contención, limpieza de lotes, franjas cortafuego |
| **Comunicar** | Amenaza media con hogares muy vulnerables: alerta temprana, simulacros, plan comunitario |
| **Vigilar** | Amenaza baja: monitoreo comunitario, sin costo para el plan |

**Resultado con el sample (las 3 primeras):**

| # | Zona | Medida | Críticos | Costo | Por qué |
|---|---|---|---|---|---|
| 1 | ZI-01 San Isidro - La Esperanza | Mitigar | 8 | $39,1 mil M | Inundación muy alta por arroyo y hogares muy vulnerables: la obra ataca la causa (canalización y limpieza del arroyo) |
| 2 | ZI-05 Villa Paraíso - El Porvenir | Mitigar | 7 | $39,3 mil M | Mismo patrón: arroyo con amenaza muy alta y niños y adultos mayores |
| 3 | ZI-04 Los Almendros - Brisas del Sur | Mitigar | 5 | $39,1 mil M | Mismo patrón |
| 4 | ZD-01 Alto Bonito | **Reubicar** | 6 | $5,2 mil M | Ladera inestable y 53 % de viviendas informales: una obra no garantiza la seguridad |

El orden **no depende del presupuesto**: el presupuesto solo dice hasta dónde se llega.

### Pregunta 2 · ¿Cuántos inmuebles críticos bajarían de nivel?

1. Se fija el presupuesto (atajos 10/25/50/100 % del costo de atender todo, o un monto exacto).
2. Se financian las zonas **en orden estricto** hasta que la siguiente no alcanza. Así, más presupuesto nunca da un peor resultado.
3. «Ejecutar plan» aplica a cada inmueble el efecto de su medida y **recalcula el puntaje con el mismo modelo**: mitigar baja la amenaza, reubicar saca a los críticos del sitio, comunicar baja la vulnerabilidad social.
4. Se cuentan los críticos antes y después.

| Presupuesto | Zonas financiadas | Críticos que bajan | Personas que salen de crítico | Niños < 5 que salen | Personas-riesgo |
|---|---|---|---|---|---|
| 10 % ($27,9 mil M) | 0 | 0 de 45 | 0 de 258 | 0 | 0 % |
| **25 % ($69,8 mil M)** | **1** | **8 de 45** | **43** | **12** | **−7 %** |
| 50 % ($139,7 mil M) | 4 | 26 de 45 | 163 | 39 | −25 % |
| 100 % ($279,3 mil M) | 14 | 45 de 45 | 258 | 66 | −56 % |

Con 10 % no alcanza ni la primera zona (cuesta $39,1 mil M): la app lo dice y muestra cuánto falta.

---

## 3. El modelo, explicado

Sigue la Ley 1523 de 2012: **riesgo = amenaza × vulnerabilidad**, con la exposición (personas) en la priorización.

```
Puntaje = 100 × A × ( w · Vf + (1 − w) · Vs )        w = 0,5 (ajustable en la app)
```

**¿Por qué multiplicar?** Porque sin amenaza no hay riesgo: una casa frágil donde no pasa nada no es crítica, y una casa sólida en amenaza alta tampoco. El producto exige las dos cosas a la vez.

### Amenaza (A, de 0 a 1)

| Parte | Valor | De dónde sale |
|---|---|---|
| Nivel del sitio | alta 0,85 · media 0,60 · baja 0,35 | `nivel_amenaza` |
| Ajuste del sitio | −0,10 a +0,10 | Inundación: distancia al cauce. Deslizamiento: pendiente. Incendio: distancia a vegetación |
| Historial | hasta +0,05 | Eventos de la zona 2015–2026 |
| Clima (opcional) | × 0,6 a × 1,4 | NASA POWER: lluvia de 3 y 30 días, racha seca, calor; o la proyección a un año futuro |

### Vulnerabilidad física (Vf) y social (Vs)

| Física (suma 100 %) | Peso | Social (suma 100 %) | Peso |
|---|---|---|---|
| Material | 25 % | Menores de 5 y adultos mayores | 25 % |
| Estado estructural | 25 % | SISBÉN (promedio de hogares) | 25 % |
| Ocupación informal | 15 % | Personas con discapacidad | 15 % |
| Eventos previos | 15 % | Hacinamiento | 15 % |
| Protección (alcantarillado / muro) | 10 % | Tenencia insegura | 10 % |
| Número de pisos | 10 % | Estrato | 10 % |

Vf y Vs se expresan como **percentil frente al resto de inmuebles expuestos**: 0,95 quiere decir «más frágil que el 95 %». Así la escala usa todo el rango y es fácil de explicar.

**Datos vacíos:** valen 0,6 (conservador: en prevención es peor subestimar) y el inmueble queda marcado «sin dato» para visita técnica. Cuando el funcionario de campo registra la visita, el puntaje se recalcula con el dato real.

### Ejemplo real: el inmueble #1 del ranking

**INM-00656**, ZD-03 Los Pinos - La Colina (deslizamiento):

```
A = 0,987   Vf = 0,959   Vs = 0,942
Puntaje = 100 × 0,987 × (0,5 × 0,959 + 0,5 × 0,942) = 93,8  → crítico
```

Factores principales: material precario, estado estructural malo, menores de 5 y adultos mayores. Medida: **reubicar**. Si se ejecuta, queda en **4,7 (bajo)**.

---

## 4. La calificación: del puntaje a la decisión

| Paso | Qué es | Regla |
|---|---|---|
| **Puntaje** (0–100) | Calificación de cada inmueble | La fórmula de arriba |
| **Nivel** | Lectura rápida del puntaje | Crítico ≥ 75 · Alto 50–75 · Medio 25–50 · Bajo < 25 |
| **Posición** | Lugar en la lista de inmuebles | Mayor puntaje; empate → más personas; luego más personas vulnerables |
| **Prioridad de la zona** | Orden del plan | Σ (puntaje/100 × personas): personas-equivalentes en riesgo |
| **Financiación** | Hasta dónde llega el plan | Orden estricto de prioridad hasta agotar el presupuesto |
| **Calificación en campo** | Filtro de la vista de funcionario de campo | El mismo puntaje 0–100: se agenda primero lo más alto |

Distribución con el sample:

| Nivel | Inmuebles | Personas |
|---|---|---|
| Crítico | 45 | 258 |
| Alto | 162 | 852 |
| Medio | 382 | 1.962 |
| Bajo | 321 | 1.488 |

En crítico hay **66 menores de 5 años, 39 adultos mayores y 8 personas con discapacidad**.

**Todo se puede auditar:** los pesos están en la app («Supuestos del modelo») y en el código; mover el peso físico/social recalcula el plan al instante; los tests fijan las cifras.

---

## 5. El clima cambia el plan (y el futuro también)

- **Hoy:** con 25 años de NASA POWER, la amenaza se ajusta según la temporada o una fecha real (ej.: el peor aguacero registrado).
- **Futuro:** tendencia de Theil–Sen 2001–2025. El aguacero más fuerte de 3 días sube **+23 mm por década** y la lluvia máxima de 30 días **+78 mm por década** (ambas significativas). En **2050**: inundación ×1,07, deslizamiento ×1,08, y los críticos pasan de **45 a 58**.
- Es una extrapolación estadística de la historia local, no un escenario oficial del IDEAM. La app muestra la banda de confianza.

## 6. IA 100 % local (track QVAC)

Asistente que responde «¿qué zona atiendo primero?», «¿qué pasa con 50 %?», «¿cómo cambia en 2050?» o redacta la alerta por WhatsApp. Corre con **QVAC y Qwen3 4B en el portátil**; la IA **no calcula**: llama al modelo de la app por herramientas y solo explica. Se comparte por P2P con **Holesail**. Detalle: `docs/qvac.md`.

## 7. Privacidad (Ley 1581 de 2012)

- **Consulta pública:** zonas y agregados; sin inmuebles individuales ni hogares.
- **Funcionario:** inicia sesión (Supabase Auth); ve inmuebles, hogares y agenda.
- Las filas de hogares viven solo en Supabase con RLS; lo público es un resumen por inmueble sin teléfonos.
- Solo se escribe a hogares con `acepta_notificaciones = true`; los demás reciben la alerta general de la zona (perifoneo, radio). Cada envío queda auditado.
- El asistente de IA recibe solo agregados por zona y corre en el equipo: ningún dato sale a la nube.

---

## 8. Preguntas probables del jurado

**¿Por qué ZI-01 va antes que ZD-03, si ZD-03 tiene el inmueble más crítico?**
Porque la prioridad de la zona suma riesgo × personas: ZI-01 tiene 95 inmuebles y 497 personas en amenaza muy alta; un inmueble muy crítico no pesa más que cientos de personas en riesgo alto. El inmueble de ZD-03 igual queda #1 en la lista de inmuebles y su zona se reubica en el plan.

**¿Los pesos son arbitrarios?**
Son supuestos explícitos, basados en los factores que usa la gestión del riesgo (material, estado, informalidad, población vulnerable, SISBÉN). Están a la vista, se pueden cambiar en la app y el plan se recalcula al instante. El orden de las primeras zonas es estable al mover el peso físico/social.

**¿Qué pasa con los datos vacíos?**
Se imputan con un valor conservador (0,6), se marcan «sin dato» y el plan programa visita técnica. La visita registrada en campo corrige el puntaje.

**¿Cómo saben que una medida baja el riesgo?**
Cada medida tiene un efecto documentado (ej.: mitigar inundación baja la amenaza 55 %; comunicar baja la vulnerabilidad social 40 %) y el puntaje se recalcula con el mismo modelo. Son supuestos referenciales: con datos reales de obras se calibran.

**¿Sirve con datos reales?**
Sí: el botón **Barranquilla** carga 7.812 manzanas del censo DANE 2018 con las amenazas oficiales del POT (U-10, U-11). El adaptador acepta GeoJSON o CSV con otras columnas.

**¿Las coordenadas del sample son reales?**
El sample es sintético. Para que el mapa tenga sentido, cada zona se trasladó a un lugar de Barranquilla con esa misma amenaza (arroyos reales, laderas del POT); solo cambian las coordenadas, no los datos ni los puntajes (`public/data/reto/ubicacion_barranquilla.json`).

**¿Cuánto cuesta y quién paga?**
El costeo usa `costos_referencia.csv`. La app propone financiamiento mixto (Distrito, Fondo de Gestión del Riesgo, crédito, cooperación) en «¿Quién paga?» (`docs/financiamiento.md`).

## 8b. Evaluación del modelo (lo que más mira el jurado)

Detalle en [`docs/evaluacion-modelo.md`](evaluacion-modelo.md). En una frase: **el plan no depende de los pesos exactos.**

- Los 910 puntajes se reconstruyen exactos desde variables y pesos publicados.
- Sin amenaza alta no hay críticos (máximo 70,9 en amenaza media); con amenaza alta el puntaje va de 2,8 a 93,8: la vulnerabilidad decide.
- 1.000 simulaciones con cada peso ±30 % (y ±50 %): ZI-01 es la #1 y ZI-01, ZI-05, ZI-04 el top 3 en el 100 % de los casos.
- El valor de los datos vacíos (0,4 / 0,6 / 0,8) deja 43 / 45 / 44 críticos.
- Contra el historial: las emergencias del sample son sintéticas y no dependen de las viviendas, así que no validan ni refutan. El método de validación con datos reales queda listo.

## 9. Limitaciones (dichas antes de que pregunten)

- El sample es sintético: las cifras muestran el método, no el estado real de Barranquilla.
- Efectos de las medidas y pesos son supuestos referenciales, visibles y ajustables.
- La proyección climática es una tendencia estadística, no un escenario de emisiones.
- Los envíos de mensajes son simulados (los teléfonos del sample son ficticios).
