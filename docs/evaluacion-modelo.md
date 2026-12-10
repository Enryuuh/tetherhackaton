# Evaluación del modelo de riesgo · Previene Quilla

> Cómo sabemos que el modelo es explicable, coherente y robusto, y qué **no** podemos afirmar con el sample. Cifras del 9 de diciembre de 2026, sample oficial del reto (910 inmuebles, sintético), pesos por defecto (w = 0,5), año normal.
> Código: [`src/model/evaluacion.ts`](../src/model/evaluacion.ts) · tests que fijan cada hallazgo: [`src/model/evaluacion.test.ts`](../src/model/evaluacion.test.ts) (9 tests, corren con `npm test`).

## Resumen para el jurado

| Pregunta | Resultado | ¿Cómo se comprobó? |
|---|---|---|
| ¿Cada puntaje se puede explicar? | **Sí, exacto.** Los 910 puntajes se reconstruyen desde sus variables y los pesos publicados con diferencia 0,000000 | Recalculo independiente de la fórmula |
| ¿El orden de zonas sigue la regla escrita? | **Sí.** Σ(puntaje/100 × personas) da exactamente el orden de la app | Test |
| ¿Es coherente con la Ley 1523 (sin amenaza no hay riesgo)? | **Sí.** Ningún inmueble con amenaza media o baja llega a crítico (máximo 70,9) | Test |
| ¿Aporta algo frente a usar solo el nivel de amenaza? | **Sí.** Con la misma amenaza alta, el puntaje va de 2,8 a 93,8: la vulnerabilidad decide quién es crítico | Test |
| ¿Depende de pesos elegidos «a dedo»? | **No en lo que importa.** En 1.000 simulaciones con cada peso ±30 % (y también ±50 %), las 3 primeras zonas y la #1 no cambian nunca | Monte Carlo reproducible (semilla 2026) |
| ¿Y los datos vacíos? | **Casi no influyen.** Con material/estado vacío = 0,4, 0,6 u 0,8 hay 43, 45 y 44 críticos | Análisis de sensibilidad |
| ¿Está validado contra emergencias reales? | **No se puede con el sample.** Sus emergencias son sintéticas y no dependen de las variables de las viviendas (detalle abajo). Con datos reales, el método de validación ya está listo | AUC y Spearman con y sin historial |

## 1. Consistencia y explicabilidad

- **Reconstrucción exacta.** El módulo de evaluación vuelve a calcular cada puntaje a partir de las 12 variables 0–1 de la vivienda, los pesos internos de `docs/modelo-riesgo.md` y la fórmula `100 × A × (w·Vf + (1−w)·Vs)`. Coincide con la app en los 910 inmuebles (diferencia máxima 0,000000). Lo que se ve en el panel de cada inmueble **es** el modelo; no hay cajas negras.
- **Monotonía.** En 200 viviendas, empeorar el material o el estado nunca baja el puntaje (test). Un modelo explicable no puede premiar una casa más frágil.
- **Distribución de niveles.** Crítico 45 · Alto 162 · Medio 382 · Bajo 321. Por amenaza:

| Amenaza | Bajo | Medio | Alto | Crítico |
|---|---|---|---|---|
| Inundación | 146 | 206 | 97 | 31 |
| Deslizamiento | 121 | 146 | 59 | 14 |
| Incendio vegetal | 54 | 30 | 6 | 0 |

Incendio no tiene críticos: solo 16 de sus 90 inmuebles están en amenaza alta (54 en media y 20 en baja) y ninguno de esos 16 combina esa amenaza con vulnerabilidad alta. El modelo no infla el riesgo por tipo de amenaza.

## 2. Amenaza y vulnerabilidad: cada una cumple su papel

| Nivel de amenaza del sitio | Inmuebles | Críticos | Puntaje mínimo | Puntaje máximo |
|---|---|---|---|---|
| Alta | 362 | 45 | 2,8 | 93,8 |
| Media | 397 | 0 | 0,9 | 70,9 |
| Baja | 151 | 0 | 0,3 | 35,1 |

- **La amenaza pone el techo:** sin amenaza alta no se llega a crítico. Es la multiplicación de la fórmula (riesgo = amenaza × vulnerabilidad).
- **La vulnerabilidad decide dentro del mismo nivel:** de 362 viviendas en amenaza alta, solo 45 son críticas. Usar solo `nivel_amenaza` (lo que trae el sample) marcaría a las 362 por igual.

## 3. Sensibilidad a los pesos

### Peso físico vs. social (w)

| w (peso de Vf) | Spearman vs. base | Kendall orden de zonas | Críticos | Coincidencia de críticos (Jaccard) | Top 3 zonas |
|---|---|---|---|---|---|
| 0 (solo social) | 0,778 | 0,912 | 73 | 0,34 | ZI-04, ZI-01, ZI-05 |
| 0,3 | 0,954 | 0,978 | 50 | 0,64 | ZI-01, ZI-04, ZI-05 |
| 0,4 | 0,988 | 0,978 | 44 | 0,89 | ZI-01, ZI-04, ZI-05 |
| **0,5 (por defecto)** | **1** | **1** | **45** | **1** | **ZI-01, ZI-05, ZI-04** |
| 0,6 | 0,988 | 0,956 | 45 | 0,91 | ZI-01, ZI-05, ZI-04 |
| 0,7 | 0,956 | 0,912 | 49 | 0,74 | ZI-01, ZI-05, ZI-04 |
| 1 (solo física) | 0,801 | 0,868 | 81 | 0,40 | ZI-01, ZI-05, ZD-01 |

- Entre 0,3 y 0,7 las **mismas tres zonas** encabezan el plan; solo cambia el orden entre la #2 y la #3.
- Los extremos (solo física o solo social) cambian mucho la lista de críticos: por eso el modelo combina las dos, como pide el reto. w = 0,5 no favorece a ninguna.

### Monte Carlo: todos los pesos a la vez

Cada uno de los 12 pesos internos varía al azar ±30 % (uniforme), w entre 0,35 y 0,65, y se renormaliza. 1.000 simulaciones reproducibles:

| Métrica | ±30 % | ±50 % |
|---|---|---|
| Spearman mediano de los puntajes vs. base | 0,988 | 0,977 |
| Spearman percentil 5 (peor 5 %) | 0,971 | 0,958 |
| Kendall mediano del orden de las 14 zonas | 0,978 | 0,978 |
| ZI-01 sigue siendo la #1 | **100 %** | **100 %** |
| ZI-01, ZI-05 y ZI-04 siguen en el top 3 | **100 %** | **100 %** |
| Coincidencia media de la lista de críticos (Jaccard) | 0,81 | 0,74 |

**Lectura:** la decisión del plan (qué zonas atender primero) no depende de los pesos exactos. Lo que sí se mueve son los casos límite alrededor de 75 puntos; por eso la app muestra el puntaje y no solo el nivel, y el plan trabaja por zona.

## 4. Datos vacíos

Hay 37 vacíos en material o estado. El modelo les pone 0,6 (conservador) y marca «sin dato» para visita técnica.

| Valor para el dato vacío | Críticos | Críticos con algún vacío |
|---|---|---|
| 0,4 (optimista) | 43 | 2 |
| **0,6 (usado)** | **45** | **4** |
| 0,8 (pesimista) | 44 | 4 |

El supuesto afecta como mucho a 2 inmuebles críticos; la visita de campo (vista de funcionario) reemplaza el valor por el dato real y recalcula.

## 5. Validación contra el historial de emergencias (y por qué no basta)

El sample trae 140 emergencias 2015–2026. Para no hacer trampa, se validó con una variante **sin historial**: amenaza sin el componente de eventos y Vf sin «eventos previos».

| Prueba | Resultado |
|---|---|
| AUC: ¿el puntaje separa viviendas con eventos previos (637) de las que no (273)? | 0,58 (solo el nivel de amenaza: 0,66) |
| Spearman por zona (14): personas en riesgo vs. personas afectadas | 0,15 |
| Spearman por zona: personas en riesgo vs. número de emergencias | 0,41 |
| Spearman por zona: personas en riesgo vs. personas afectadas 2023–2026 (48 eventos) | 0,43 |
| Spearman por zona: vulnerabilidad media vs. daño por emergencia | −0,02 |

**Interpretación honesta:**
- Las emergencias del sample son **sintéticas** y, según estas pruebas, no se generaron a partir de las variables de las viviendas: ni siquiera la vulnerabilidad se relaciona con el daño por evento (−0,02). Con 14 zonas, una correlación necesita ≈ 0,46 para ser significativa al 90 %. **El sample no permite validar ni refutar el modelo.**
- Que el nivel de amenaza solo prediga mejor la *ocurrencia* de eventos (0,66) es lo esperable: la amenaza explica **dónde ocurre**; la vulnerabilidad explica **cuánto daño hace**. El modelo prioriza daño a personas, no frecuencia de eventos.
- El historial pesa poco dentro del modelo (hasta +0,05 en la amenaza y 15 % de Vf), así que esta limitación no cambia el plan.

**Con datos reales** (registros de la UNGRD/Oficina de Gestión del Riesgo del Distrito), el mismo código calcula AUC y Spearman en un corte temporal (modelo con datos hasta un año, emergencias de los años siguientes). Esa es la validación que proponemos para la Alcaldía.

## 6. Qué decir si preguntan

- **«¿Los pesos son arbitrarios?»** Son supuestos explícitos y ajustables; probamos 1.000 combinaciones al azar (±30 % y ±50 %) y las 3 zonas prioritarias no cambian nunca.
- **«¿Por qué confiar en un modelo sin entrenar?»** Porque el reto pide explicabilidad y no hay datos de daño reales para entrenar: un modelo de aprendizaje automático sobre emergencias sintéticas aprendería ruido. Cada puntaje se reconstruye exacto desde variables visibles.
- **«¿Lo validaron?»** Validamos coherencia (monotonía, Ley 1523), estabilidad y efecto de los vacíos. Contra el historial, el sample no tiene señal; lo mostramos y dejamos el método listo para datos reales.
