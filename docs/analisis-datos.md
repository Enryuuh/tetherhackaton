# Análisis de los datos y líneas causales · Previene Quilla

> Sample oficial del reto (910 inmuebles tras quitar 5 duplicados, 140 emergencias 2015–2026, 14 zonas). Datos sintéticos. Cálculos del 9 de diciembre de 2026 con Spearman (ρ); script reproducible en la bitácora de Luis. Clima: NASA POWER 2001–2025.

## 1. Cómo se relacionan las tablas

```
hogares.csv ──id_inmueble──► inmuebles.csv ──id_zona──► zonas_amenaza.geojson (polígonos, cauces, umbral de lluvia)
                                     │                         ▲
                                     └──id_zona──► eventos_historicos.csv
estaciones_lluvia.csv ──estación por zona──► lluvia_horaria_sep2026.csv  (alerta temprana)
```

`nivel_amenaza` describe el **sitio**, no el riesgo. El riesgo lo calcula el modelo combinando amenaza, exposición y vulnerabilidad (Ley 1523 de 2012).

## 2. La cadena causal que usa el modelo

```
Clima (temporada) ─► Amenaza del sitio ─► Evento ─► Daño a personas y viviendas
   lluvia, sequía     nivel, distancia      ▲            ▲
                      al cauce, pendiente,  │            │
                      protección (muro,     │       Vulnerabilidad física (material, estado, informalidad)
                      alcantarillado)       │       Vulnerabilidad social (niños, mayores, discapacidad, SISBÉN)
                                            │       Exposición (personas en el inmueble)
                              Ocupación nueva sin control (construcciones 2026)
```

| Eslabón | Qué muestra el sample | Cómo lo usa el modelo |
|---|---|---|
| Clima → evento | El 79 % de las emergencias ocurre en abril–junio (57) y septiembre–noviembre (53), las dos temporadas de lluvias de la climatología NASA POWER | Alertas por temporada (`src/model/temporadas.ts`) y escenarios de clima que multiplican la amenaza |
| Umbral de lluvia de la zona | El umbral de cada zona sigue a la lluvia típica de sus emergencias (ρ = 0,92) | Alerta temprana: avisa cuando una estación supera el umbral de su zona |
| Nivel de amenaza → eventos previos | ρ = 0,27 | Amenaza base alta 0,85 / media 0,60 / baja 0,35 |
| Cercanía al cauce → eventos (inundación) | ρ = −0,24: más cerca, más eventos | Ajuste de sitio de +0,10 (a menos de 30 m) a −0,10 (a más de 250 m) |
| Pendiente → eventos (deslizamiento) | ρ = 0,15 | Ajuste de sitio de +0,10 (pendiente ≥ 35 %) a −0,10 |
| Protección → eventos | Con muro de contención: 1,16 eventos por vivienda; sin muro: 1,52 (−24 %). Con alcantarillado: 1,81; sin: 1,90 | Falta de protección suma a la vulnerabilidad física; «mitigar» baja la amenaza |
| Vulnerabilidad → daño | No hay daño por vivienda en el sample; por evento, la lluvia no explica el daño (ρ ≈ −0,06) | Se usa por criterio técnico (guías UNGRD), con pesos documentados y probados en la evaluación del modelo |
| Ocupación sin control | Las 41 construcciones de 2026 son informales, 30 sin visita técnica, 21 en amenaza alta | Medida «vigilar y controlar la ocupación» y visitas prioritarias en la agenda de campo |

## 3. Qué significa para el plan

- **La amenaza decide dónde ocurre; la vulnerabilidad decide cuánto daño hace.** Por eso el riesgo es una multiplicación: sin amenaza alta ningún inmueble llega a crítico, y con la misma amenaza el puntaje va de 2,8 a 93,8 según la vulnerabilidad.
- **Las obras funcionan:** el muro de contención se asocia con 24 % menos eventos. Esto respalda «mitigar» como la medida principal en ladera, frente a «reubicar» (que cuesta unas 3 veces más por hogar).
- **El calendario importa:** las alertas y las campañas se programan antes de abril y de septiembre.
- **El crecimiento informal es la causa que viene:** controlar las construcciones nuevas evita que el riesgo crezca.

## 4. Límites honestos

- Los datos son sintéticos. Las relaciones de vulnerabilidad con daño no se pueden validar con el sample; el modelo las toma de la literatura técnica y su robustez se probó en [`evaluacion-modelo.md`](evaluacion-modelo.md).
- Las correlaciones de sitio son moderadas (0,15–0,27) y muestran asociación, no causalidad demostrada.
