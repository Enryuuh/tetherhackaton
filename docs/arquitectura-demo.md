# Arquitectura del demo · Barranquilla Previene

> **Versión:** 1.0 · **Fecha:** 8 de diciembre de 2026 · **Estado:** propuesta para revisión de Luis
> **Alcance:** lo que se construye y se demuestra hasta el **10 de diciembre, 1:00 p. m.** (congelamiento).
> **Entregas:** DoraHacks 3:00 p. m. · Pitch 4:00 p. m. (5 min + 2 min).

---

## 0. Resumen ejecutivo

El demo es **una app estática que decide** y **un servicio mínimo que avisa**. Nada más.

```
   Fuentes abiertas                pipeline offline                 artefactos estáticos
   DANE · OSM · DEM ·        →     scripts/ (Python + Node)   →     public/data/*.json
   WorldCover · FIRMS ·                                                (versionados en git)
   NASA POWER · Open-Meteo                                                  │
                                                                             │
                          ┌──────────────────────────────────────────────────┴─────────┐
                          ▼                                                            ▼
              ┌───────────────────────────┐                          ┌──────────────────────────────┐
              │  APP ESTÁTICA (Vercel)    │                          │  SERVICIO DE ALERTAS (Node)  │
              │  React + MapLibre         │                          │  cron + bot de Telegram      │
              │  src/model/* (mismo código)│                          │  src/model/* (mismo código)  │
              └───────────────────────────┘                          └──────────────────────────────┘
                          │                                                            │
                          ▼                                                            ▼
                 navegador del jurado                                        canal / DM de Telegram
```

**Tres decisiones que definen la arquitectura:**

1. **Un solo modelo, dos ejecutores.** `src/model/` es puro (sin red, sin estado, sin React). La app y el servicio lo comparten. Si divergen, divergen las cifras del pitch.
2. **Estático donde se pueda, servicio solo donde es obligatorio.** El servicio existe por dos razones y ninguna más: el token de Telegram no puede vivir en un navegador, y alguien tiene que mirar el clima a las 6 a. m. sin que nadie abra la página.
3. **Sin base de datos y sin IA en la ruta crítica.** El estado es un JSON de pocos KB. La IA no se usa para decidir ni para redactar alertas (ver §9 y §10).

> ⚠️ **Excepción consciente a `AGENTS.md`.** El documento dice "sin backend". Este servicio **es** un backend. Debe declararse explícitamente en `README.md`, en `docs/bitacora/maxy.md` y en `AGENTS.md` como la única excepción aprobada, con su justificación. Sin ese registro, la regla queda rota en silencio.

---

## 1. Criterios de éxito del demo

El demo se considera exitoso si ocurren **estas cinco cosas en 5 minutos**:

| # | Momento | Componente | Criterio |
|---|---|---|---|
| 1 | Se ve el plan con datos reales | app + `public/data/real` | 7.812 manzanas, 212 barrios, ranking con orden, medida y costo |
| 2 | Se abre un inmueble y se ve la fórmula | `src/model/risk.ts` | A, Vf, Vs y factor dominante visibles con números |
| 3 | Se pulsa «Ejecutar plan» | `src/model/prioritize.ts` | antes/después: 270 → 56 críticos con el 25 % |
| 4 | **El teléfono del jurado vibra** | servicio de alertas | el mensaje llega al canal en < 5 s desde `/publicar` |
| 5 | Un jurado escribe `/zona Villa del Mar` | servicio de alertas | responde con la medida, el costo y por qué |

**Criterios técnicos no negociables:**

- `npm test` en verde y `npm run build` sin errores de TypeScript.
- El demo corre **sin la API de Open-Meteo** (snapshot en disco) y **sin el bot** (mensajes pre-generados) como respaldo.
- Ninguna cifra del pitch contradice lo que se ve en pantalla.
- Todo funciona en 1280×720 (proyector) y en celular.

---

## 2. Principios de diseño

| # | Principio | Consecuencia práctica |
|---|---|---|
| 1 | **El modelo es el activo; la interfaz es la demostración** | `src/model/` va con tests. La UI se puede simplificar, el modelo no |
| 2 | **Determinismo antes que elegancia** | mismo dato + mismos parámetros = mismos números, siempre |
| 3 | **Ningún secreto en el navegador** | el token va en `.env` del servicio, nunca en `VITE_*` |
| 4 | **Sin IA en la ruta crítica de la alerta** | las plantillas son texto revisado, no generado |
| 5 | **Un JSON versionado vale más que una BD** | git da historial, diff y procedencia gratis |
| 6 | **Todo dato con fuente y fecha** | campo `fuente` y `descargado` en cada artefacto |
| 7 | **El demo aguanta la caída de la red** | todo local salvo las teselas del mapa base |

---

## 3. Vista de componentes

### 3.1 Componentes

| ID | Componente | Dónde corre | Dueño (rol) | Responsabilidad |
|---|---|---|---|---|
| **A** | App estática | Vercel / navegador | Luis (visual) + Maxy (lógica) | Mapa, ranking, panel, antes/después |
| **B** | Pipeline de datos | Offline (Python/Node) | Ronaldo | Descargar, calcular, escribir `public/data/` |
| **C** | Servicio de alertas | Portátil (demo) / Railway (opcional) | Maxy | Cron, bot, historial, envío |
| **D** | Artefactos de datos | `public/data/` en git | Ronaldo (+ Luis clima) | Entrada inmutable y reproducible |

### 3.2 Lo que **no** es un componente

- **No hay base de datos.** (Ver §9, ADR-3.)
- **No hay API propia:** la app lee JSON estático.
- **No hay servidor de modelo.** El modelo es una librería, no un servicio.
- **No hay LLM.** (Ver §9, ADR-4.)

---

## 4. Componentes en detalle

### A · App estática

```
src/
├── data/schema.ts        contrato único (Inmueble, Zona, Alerta, …)
├── data/adapter.ts       normaliza cualquier fuente al esquema
├── model/
│   ├── risk.ts           A, Vf, Vs → score 0–100 → nivel
│   ├── measures.ts       regla decidirMedida() + costos + efectos
│   ├── prioritize.ts     agregación por zona, ranking, presupuesto
│   ├── clima.ts          NASA POWER → multiplicadores
│   ├── alertas.ts        multiplicadores → Alerta + mensaje
│   └── financiamiento.ts mezcla público-privada (propuesta)
├── components/           Map, Ranking, ZonePanel, KeyAnswers, AlertasPanel
└── App.tsx               estado y orquestación
```

**Regla de oro:** `src/model/` **no** importa React, **no** hace `fetch` y **no** lee `localStorage`. Recibe datos por parámetro y devuelve datos. Por eso el servicio puede reutilizarlo sin arrastrar el navegador.

**Estado verificado:**

| | `main` | `pulido/luis` |
|---|---|---|
| Tests | 15 ✅ | **38 ✅** |
| Build | ✅ 1.324 kB / 374 kB gzip | ✅ 1.387 kB / 393 kB gzip |
| Clima | — | NASA POWER integrado |
| Presupuesto | greedy con salto (bug) | orden estricto (corregido) |

**Pendiente bloqueante:** integrar `pulido/luis` + `pulido/ronaldo` a `main`. Sin esto, el demo presenta una versión inferior a la existente.

### B · Pipeline de datos

```
scripts/
├── build_data.py             DANE + OSM + DEM + WorldCover + FIRMS → inmuebles.geojson
├── seed.mjs                  semilla sintética determinista (LCG)
├── clima_nasa_power.mjs      NASA POWER → barranquilla.json
└── pronostico_openmeteo.mjs  ← NUEVO: Open-Meteo → pronostico.json
```

**Cada script cumple tres condiciones:** se ejecuta con un comando, es idempotente, y escribe `fuente` + `descargado` dentro del JSON.

### C · Servicio de alertas

```
bot/
├── index.mjs           arranque, polling de Telegram
├── comandos.mjs        /estado /zona /plan /publicar /suscribir /salir
├── motor.mjs           carga datos + ejecuta src/model (compilado)
├── texto.mjs           plantillas de mensaje (autor: Steven)
├── telegram.mjs        sendMessage, escape MarkdownV2, reintentos
├── historial.mjs       lectura/escritura del JSON + cooldown
├── .env.example        TELEGRAM_BOT_TOKEN=, TELEGRAM_CANAL_ID=, TELEGRAM_ADMIN_ID=
├── tsconfig.bot.json   compila src/model → bot/dist (sin dependencias nuevas)
└── README.md           cómo arrancarlo en 3 comandos
```

**Cómo reutiliza el modelo sin dependencias nuevas:** `tsc` ya está en `devDependencies`. Un `tsconfig.bot.json` que compile `src/model/**` y `src/data/schema.ts` a `bot/dist/` en JS plano. El servicio hace `import { calcularRiesgo } from './dist/model/risk.js'`. **Cero paquetes nuevos.**

**Definición de terminado:**

- [ ] `/estado` responde en < 2 s
- [ ] `/publicar` llega al canal en < 5 s
- [ ] el token no aparece en ningún archivo versionado (`git grep TELEGRAM_` → solo `.env.example`)
- [ ] si Telegram falla, el proceso **loguea y sigue vivo** (no `process.exit`)
- [ ] corre con `node bot/index.mjs` y no requiere compilar la app

### D · Artefactos de datos

| Archivo | Contenido | Tamaño | Fuente |
|---|---|---|---|
| `public/data/real/inmuebles.geojson` | 7.812 manzanas | 5,5 MB | DANE CNPV 2018 + OSM + DEM + WorldCover + FIRMS |
| `public/data/real/barrios.geojson` | 212 barrios | ~1 MB | OSM admin9 |
| `public/data/clima/barranquilla.json` | 9.462 días × 4 variables | 297 KB | NASA POWER |
| `public/data/pronostico/barranquilla.json` | 7 días de pronóstico | ~2 KB | Open-Meteo (nuevo) |
| `public/data/seed/inmuebles.geojson` | 2.780 inmuebles sintéticos | 884 KB | `scripts/seed.mjs` |

**Regla:** los artefactos se generan, no se editan a mano. Si alguien edita un GeoJSON, se pierde la reproducibilidad y el `FUENTES.md` deja de ser cierto.

---

## 5. Flujo de datos de punta a punta

### 5.1 Cálculo (offline, una vez)

```
DANE CNPV 2018 ─┐
OSM (Overpass) ─┤
Copernicus DEM ─┼→ build_data.py → grilla 30 m → media zonal → inmuebles.geojson
ESA WorldCover ─┤                  (HAND, pendiente, vegetación, FIRMS)
NASA FIRMS ─────┘

NASA POWER ──────→ clima_nasa_power.mjs ─────→ barranquilla.json (percentiles históricos)
Open-Meteo ──────→ pronostico_openmeteo.mjs ─→ pronostico.json (72 h hacia adelante)
```

### 5.2 Decisión (navegador y servicio, mismo código)

```
inmuebles.geojson
      ↓ adapter.normalizar()
Inmueble[]  (esquema estricto)
      ↓ calcularRiesgo()           A · Vf · Vs → score → nivel
      ↓ priorizar()                zona · medida · costo · orden · antes/después
ResultadoPlan
      ↓ calcularAlertas()          multiplicadores climáticos + nivel de riesgo
Alerta { amenaza, nivel, barrios, personas, mensaje }
      ├→ App: mapa, panel, antes/después
      └→ Servicio: Telegram
```

### 5.3 Emisión de la alerta (el punto que hoy no existe)

```
1. cron/servicio arranca (o el presentador manda /publicar)
2. lee pronostico.json  → lluvia 72 h prevista
3. convierte a percentil contra los 9.462 días de POWER → multiplicador (0,6–1,4)
4. calcularAlertas()    → nivel naranja (≥1,15) / roja (≥1,30)
5. cruza con el plan    → qué barrios, qué medida, cuántos críticos
6. cooldown             → ¿ya se envió hoy esta amenaza? (historial.json)
7. sendMessage(canal)   → texto fijo, revisado, con disclaimer
8. append historial     → { fecha, amenaza, nivel, barrios, personas, chat_id }
```

**El paso 5 es la corrección clave:** el mensaje debe heredar la medida del plan. Hoy `alertas.ts` solo usa el diccionario `RECOMENDACION` y **no sabe** que Villa del Mar está en `reubicar`.

---

## 6. Contratos de datos

### 6.1 Pronóstico (nuevo artefacto)

```ts
export interface Pronostico {
  fuente: string        // "Open-Meteo"
  modelo: string        // "best_match"
  descargado: string    // ISO 8601
  lat: number
  lon: number
  dias: {
    fecha: string           // YYYY-MM-DD
    lluvia: number          // mm
    tmax: number            // °C
    hrMax: number           // %
    probLluvia: number      // %
  }[]
}
```

### 6.2 Alerta (extensión de la existente)

```ts
export interface Alerta {
  amenaza: 'inundacion' | 'deslizamiento' | 'incendio'
  nivel: 'naranja' | 'roja'
  mult: number
  barrios: BarrioAlerta[]
  personas: number
  /** NUEVO: medida que el plan ya decidió para esta amenaza */
  medidaDominante: Medida
  /** NUEVO: barrios en reubicación, que no pueden recibir consejo genérico */
  enReubicacion: string[]
  /** Texto final, con plantilla fija */
  mensaje: string
}
```

### 6.3 Historial de envíos (persistencia)

```ts
export interface Envio {
  fecha: string              // ISO 8601
  amenaza: string
  nivel: 'naranja' | 'roja'
  barrios: number
  personas: number
  canal: 'publico' | 'dm'
  chatId?: number            // solo si es DM; no se publica
  huella: string             // hash(nivel+amenaza+día) para el cooldown
}
```

**Ubicación:** `bot/historial.json`, en `.gitignore`. Sin nombres, sin teléfonos, sin direcciones. Solo `chat_id` numérico.

### 6.4 Suscripción (opcional, P1)

```ts
export interface Suscripcion {
  chatId: number
  barrio: string
  desde: string      // ISO 8601
}
```

---

## 7. Servicio de alertas en detalle

### 7.1 Comandos

| Comando | Quién | Qué hace |
|---|---|---|
| `/start` | cualquiera | Bienvenida, cómo funciona, link a la app |
| `/estado` | cualquiera | Alerta vigente: nivel, amenaza, barrios, personas, qué hacer |
| `/zona <nombre>` | cualquiera | Riesgo, medida, costo y críticos de un barrio |
| `/plan` | cualquiera | Link a la app + resumen del plan |
| `/publicar` | **solo admin** | Publica la alerta vigente en el canal (para el demo) |
| `/suscribir <barrio>` | cualquiera | Recibe avisos de ese barrio (P1) |
| `/salir` | cualquiera | Borra la suscripción (P1) |

**Seguridad mínima obligatoria:**

- `/publicar` y cualquier comando destructivo verifican `chat.lang === TELEGRAM_ADMIN_ID`.
- Si `TELEGRAM_BOT_TOKEN` no está definido, el proceso **no arranca** y lo dice.
- Todos los mensajes escapan MarkdownV2: los caracteres `_ * [ ] ( ) ~ > # + - = | { } . !` y el acento grave. Un barrio con guion rompe el envío si no se escapa.
- Nunca se registra el token en logs.

### 7.2 Cooldown

Regla: **no enviar dos veces el mismo nivel para la misma amenaza en el mismo día.**

```
if historial tiene (amenaza, nivel, hoy) → no enviar
if nivel sube (naranja → roja)           → enviar siempre
if admin manda /publicar                 → enviar siempre (ignora cooldown)
```

### 7.3 Manejo de errores

| Falla | Comportamiento |
|---|---|
| Telegram 429 (rate limit) | esperar `retry_after` y reintentar una vez |
| Telegram 400 (Markdown) | reintentar en texto plano |
| Sin internet | log, reintento en el siguiente ciclo, no muere |
| JSON de datos ausente | log claro y salida distinta de 0 (para que el cron avise) |
| Open-Meteo caído | usar el último `pronostico.json` y marcar «pronóstico de hace N h» |

### 7.4 Dónde corre en el demo

**Portátil del presentador**, con el cron desactivado y `/publicar` manual. Razón: es la pieza con menos superficie de falla y el video de respaldo ya está grabado. Railway/Render es opcional y se decide el miércoles a las 18:00, no antes.

---

## 8. Open-Meteo: la pieza que hoy falta

**Problema que resuelve:** NASA POWER publica con **~10 días de rezago**. Hoy la alerta se calcula sobre lluvia **que ya cayó**. Eso no previene: documenta.

**Solución:** pronóstico de 72 h, sin clave, sin registro.

```
GET https://api.open-meteo.com/v1/forecast
    ?latitude=10.96&longitude=-74.80
    &daily=precipitation_sum,temperature_2m_max,relative_humidity_2m_max,precipitation_probability_max
    &timezone=America%2FBogota
    &forecast_days=7
```

Variables diarias (verificadas en la documentación oficial de Open-Meteo):

| Variable | Unidad | Uso en el modelo |
|---|---|---|
| `precipitation_sum` | mm | `lluvia3` / `lluvia30` proyectadas |
| `temperature_2m_max` | °C | índice de incendio |
| `relative_humidity_2m_max` | % | índice de incendio |
| `precipitation_probability_max` | % | texto de la alerta («80 % de probabilidad») |

**Cómo se encaja sin tocar el modelo:** el pronóstico **no** reemplaza a POWER. Los 9.462 días siguen siendo la referencia para calcular el **percentil**. El pronóstico solo aporta el valor futuro que se compara contra esa referencia:

```
valor_previsto_72h  →  percentil(histórico_25_años, valor)  →  multiplicador 0,6–1,4
```

Cero cambios en `clima.ts`. Solo se añade `escenarioDesdePronostico(derivados, pronostico)`.

**Advertencia de licencia:** la API gratuita de Open-Meteo es **para uso no comercial**. Si el proyecto se vende a una alcaldía o a un banco, hace falta plan comercial o instancia autoalojada (es open source). **Decirlo en el pitch** cuando hablen de modelo de negocio.

---

## 9. Decisiones de arquitectura (ADR)

| # | Decisión | Alternativa descartada | Por qué | Costo de revertir |
|---|---|---|---|---|
| **ADR-1** | Servicio de alertas separado de la app | Backend monolítico | El token no puede ir al navegador; la app estática es más robusta en la demo | Bajo |
| **ADR-2** | Modelo como librería pura compartida | Endpoint `/api/riesgo` | Si el servidor cae, la demo entera cae. La librería corre en los dos sitios | Bajo |
| **ADR-3** | **Sin base de datos**; JSON versionado | PostgreSQL / Supabase | 297 KB de clima y 5,5 MB de manzanas no lo justifican. Git da historial y procedencia gratis | Nulo |
| **ADR-4** | **Sin LLM** en la ruta de la alerta | GPT/Claude redactando | No se puede testear, no se puede auditar, puede alucinar en una evacuación | Nulo |
| **ADR-5** | Open-Meteo **además** de POWER | Sustituir POWER | POWER aporta 25 años de referencia; Open-Meteo aporta el futuro | Bajo |
| **ADR-6** | Historial en JSON local | Redis / SQLite | Un proceso, un admin, decenas de registros | Nulo |
| **ADR-7** | Reutilizar `src/model` con `tsc` | `tsx` / `esbuild` | `tsc` ya es dependencia; no se agrega nada a `package.json` | Bajo |
| **ADR-8** | Bot por **polling** | Webhook público | El portátil del demo no tiene IP pública ni HTTPS | Bajo |

---

## 10. Lo que **no** se construye (y por qué)

| Idea | Por qué no | Qué decir si preguntan |
|---|---|---|
| Base de datos para el clima | 297 KB; git ya versiona; cero capacidad nueva | «Los datos están versionados con su fuente y fecha, y se regeneran con un comando» |
| ML con NASA POWER | **1 punto geográfico**: 0 variación espacial. Solo puede decir *cuándo*, no *dónde* | «Nuestro dato climático es una celda de ~50 km: ahí un ML no puede distinguir manzanas» |
| ML para pronosticar lluvia | Open-Meteo ya lo hace con modelos físicos mejores | «Para pronóstico usamos modelos numéricos; entrenar uno propio sería peor y más caro» |
| LLM redactando alertas | No testeable, no auditable, riesgo de alucinación | «La alerta es texto revisado; la IA no decide en una evacuación» |
| WhatsApp Cloud API | Requiere verificación de Meta, número y plantillas aprobadas | «Telegram es el prototipo; la arquitectura sirve igual para WhatsApp» |
| Suscripciones por barrio (P1) | Solo si sobra tiempo el miércoles | «Está diseñado y es una tarde de trabajo» |
| ML de imágenes para `material`/`informal` | **No cabe en 24 h**, pero es la hoja de ruta real | «El 98 % de nuestros pisos son proxy; el siguiente paso es medirlos con imágenes» |

### Deuda del demo que sí hay que pagar

| # | Deuda | Impacto si no se corrige |
|---|---|---|
| 1 | **Unir `RECOMENDACION` con `decidirMedida()`** | Villa del Mar (reubicar) recibe «suba enseres» |
| 2 | **`normalizarNivel` no acepta «Alto/Medio/Bajo/Crítico»** | Un CSV oficial se carga como sin amenaza |
| 3 | **`fmtCOP` muestra «$0 M»** para costos < 1 M | El panel de supuestos parece roto |
| 4 | **Sin estados de carga/error** | Si fallan los dos `fetch`, la app queda en 0 sin explicar |
| 5 | **Documentar los percentiles relativos** | «¿De dónde sale 270?» no tiene respuesta escrita |

---

## 11. Reparto por rol (`AGENTS.md`)

| Rama | Integrante | Qué construye en este plan |
|---|---|---|
| `pulido/luis` | Luis | Modelo completo, unión alerta↔medida, adapter, `fmtCOP`, estados vacíos. **Revisa y une los PR** |
| `pulido/ronaldo` | Ronaldo | Datos reales + `pronostico_openmeteo.mjs` + `FUENTES.md` actualizado |
| `pulido/maxy` | Maxy | `bot/` completo, `tsconfig.bot.json`, deploy en Vercel, `vercel.json`, `.env.example`, `.gitignore` |
| `pulido/steven` | Steven | `bot/texto.mjs` (plantillas), `docs/pitch.md`, `docs/jurado.md`, verificación de cifras |
| `pulido/pimienta` | Pimienta | Costos con fuente, validación de eventos (si alcanza) |

**Nadie toca archivos de otro rol.** Y en cada PR: entrada en `docs/bitacora/<nombre>.md` + sección del `README.md` + casillas de la sección 5. **Un PR sin esto no se une.**

---

## 12. Cronograma (hoy es 8 de diciembre)

### Martes 8 · tarde/noche

| Hora | Qué | Quién | Puerta de salida |
|---|---|---|---|
| 16:00 | Abrir PR de `pulido/luis` → `main` | Luis | — |
| 16:00 | Abrir PR de `pulido/ronaldo` → `main` | Ronaldo | — |
| 17:00 | Merge de ambos; `npm test` + `npm run build` en `main` | Luis | **38 tests verdes** |
| 18:00 | `clima_nasa_power` + `pronostico_openmeteo` integrados | Ronaldo | `pronostico.json` generado |
| 19:00 | Deploy en Vercel conectado a `main` | Maxy | **URL pública que abre desde el celular** |
| 20:00 | Esqueleto del bot: `/start`, `/estado` | Maxy | responde en el portátil |
| 21:00 | Plantillas de mensaje | Steven | texto aprobado por Luis |
| 22:00 | Cortar | — | — |

### Miércoles 9

| Hora | Qué | Quién | Puerta de salida |
|---|---|---|---|
| 08:00 | `/zona`, `/plan`, `/publicar` | Maxy | comandos funcionando |
| 09:00 | Canal + QR + canal público | Maxy | QR impreso en pantalla |
| 10:00 | Unir alerta ↔ medida | Luis | Villa del Mar dice «reubicación pendiente» |
| 11:00 | Adapter + `fmtCOP` + estados vacíos | Luis | tests nuevos |
| 12:00 | `/suscribir` + cooldown (P1, opcional) | Maxy | — |
| 14:00 | Prueba con dos teléfonos reales | Maxy + Steven | la alerta llega a ambos |
| 15:00 | Verificación de cifras del pitch | Steven | cero cifras sin fuente |
| 16:00 | Ensayo completo cronometrado | todos | 5 min cronometrados |
| 18:00 | **Decisión: ¿Railway o portátil?** | Maxy | decidido por escrito |
| 19:00 | Grabar video de respaldo (2 min) | Pimienta/Maxy | archivo listo |
| 21:00 | `README`, bitácoras y `AGENTS.md` | todos | sin pendientes |
| 22:00 | Cortar | — | — |

### Jueves 10

| Hora | Qué | Puerta de salida |
|---|---|---|
| 08:00 | Ensayo en el equipo real del evento | sin sorpresas de resolución |
| 10:00 | Solo arreglos críticos aprobados por Luis | — |
| **13:00** | **CONGELAMIENTO** | rama `main` intacta |
| 14:00 | Subir a DoraHacks (README, video, link, repo) | **entregado** |
| **15:00** | **Cierre de entregas** | — |
| **16:00** | **PITCH** | 5 min + 2 min |

---

## 13. Riesgos y plan B

| Riesgo | Prob. | Impacto | Mitigación | Plan B |
|---|---|---|---|---|
| Ramas no integradas a tiempo | **Alta** | **Crítico** | PRs hoy 16:00, merge 17:00 | Congelar `main` con la semilla y presentar cifras de la semilla, nunca mezcladas |
| Teselas del mapa no cargan | Media | Alto | Probar en la red del evento el jueves 08:00 | Fondo plano + puntos: el modelo y el ranking siguen |
| Bot no responde en vivo | Media | Alto | Probar con 2 teléfonos el miércoles | **Video de respaldo + mensajes pre-generados en el canal** |
| Token de Telegram filtrado | Baja | **Crítico** | `.env` en `.gitignore`; `git grep TELEGRAM_` antes de push | Revocar token en BotFather y regenerar |
| Internet caído | Media | Medio | Todo local salvo teselas | Demo 100 % offline con fondo plano |
| Números del pitch ≠ pantalla | Media | **Crítico** | Un solo dataset congelado el miércoles 21:00 | Usar exclusivamente lo que muestra la app |
| Jurado pregunta por validación | **Alta** | Medio | Respuesta en `docs/jurado.md` | «Es un índice experto, no una predicción. Aquí está la ruta de validación» |
| Se rompe algo el jueves a las 12:00 | Baja | Crítico | Congelamiento a la 13:00 | `git revert` al último commit verde, nunca `reset --hard` |

---

## 14. Checklist de ensayo (T−2 h)

- [ ] `npm test` en verde en el commit que se presenta
- [ ] `npm run build` sin errores
- [ ] La URL de Vercel abre desde otro dispositivo
- [ ] El ranking carga sin pantalla en blanco
- [ ] Clic en zona → clic en inmueble → «Ejecutar plan» → antes/después
- [ ] El 25 % da **8 zonas, 56 de 270 críticos, 6.339 personas** (datos reales)
- [ ] `/publicar` llega al canal en < 5 s
- [ ] `/zona Villa del Mar` responde con «reubicar» y «$215.076 M»
- [ ] El QR del canal escanea desde 2 m
- [ ] El video de respaldo se reproduce sin internet
- [ ] Ningún `console.log` en el código
- [ ] `git status` limpio; nada de `node_modules` ni `.env`
- [ ] `git grep -r "TELEGRAM_BOT_TOKEN="` solo devuelve `.env.example`

---

## 15. Anexos

### 15.1 Mensaje de alerta (plantilla objetivo)

```
🔴 ALERTA ROJA · Inundación
Barranquilla Previene · 9 dic 2026, 6:00 p. m.

Se esperan 118 mm en 72 h (percentil 96).
80 % de probabilidad de lluvia intensa.

212.160 personas en manzanas de riesgo alto o crítico.

⚠️ REUBICACIÓN PENDIENTE
Villa del Mar (La Cangrejera): 31 manzanas críticas,
57 % de viviendas informales.

Qué hacer:
• No cruce arroyos ni calles con corriente.
• Suba enseres y documentos.
• Esté atento a la orden de evacuación. Línea 123.

Plan y zonas: <URL>
Prototipo: no reemplaza las alertas oficiales.
```

### 15.2 Respuesta de `/zona`

```
El Bosque · Suroccidente
Riesgo: alto (inundación)
18 manzanas críticas · 29.240 personas
Medida: mitigar — canalización y limpieza del arroyo,
elevación de viviendas
Costo estimado: $47.214 M
```

### 15.3 Cifras de referencia (datos reales, para no improvisar)

| Dato | Valor |
|---|---|
| Manzanas | 7.812 |
| Barrios | 212 |
| Personas | 1.114.754 |
| Manzanas críticas | 270 (29.107 personas) |
| Plan completo | ≈ $1,096 billones COP |
| 25 % del presupuesto | $204.701 M → 8 zonas → 56 de 270 → 6.339 personas |
| Reducción de personas en riesgo | −13,7 % |
| Costos por hogar | reubicar $180 M · mitigar $6 M · comunicar $0,15 M · vigilar $0,02 M |
| Umbrales de alerta | naranja ≥ 1,15 · roja ≥ 1,30 |

### 15.4 Fuentes de datos

| Fuente | Qué aporta | Licencia |
|---|---|---|
| DANE CNPV 2018 + MGN | Personas, hogares, estrato, IPM, geometría | Abierta |
| OpenStreetMap (Overpass) | Barrios, vías, drenajes, edificaciones | ODbL |
| Copernicus DEM GLO-30 | Elevación 30 m | Abierta |
| ESA WorldCover 2021 | Cobertura vegetal | CC BY 4.0 |
| NASA FIRMS | Focos de calor históricos | Abierta |
| NASA POWER | Clima diario 2001–2026 | Abierta |
| Open-Meteo | Pronóstico 72 h | **No comercial** en el plan gratuito |

---

## 16. Definición de terminado del demo

El demo está listo cuando, en un equipo que no es el de desarrollo y con la red del evento:

1. Abre la URL y ve el mapa con los 212 barrios pintados.
2. Recorre ranking → zona → inmueble → «Ejecutar plan» sin un solo error en consola.
3. Escanea el QR y recibe una alerta real en su teléfono.
4. Escribe `/zona El Bosque` y recibe una respuesta correcta.
5. Las cifras que diga el presentador coinciden con lo que muestra la pantalla.

Si algo de esto falla y no hay tiempo, **se recorta funcionalidad, no se recorta la verdad.**

---

*Documento de trabajo del equipo. Cualquier cambio de arquitectura se discute con Luis antes de escribirse aquí. Las cifras de §15.3 salen de la app con datos reales (DANE CNPV 2018) y costos referenciales; los pesos y efectos del modelo son supuestos declarados y visibles en «Supuestos del modelo».*
