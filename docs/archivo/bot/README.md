# `bot/` · Servicio de alertas por Telegram

> **Estado:** plano de construcción. **No hay código todavía** (2026-12-08 15:20).
> **Dueño:** sin asignar. La carpeta **no pertenece a ningún rol** todavía — ver §1.
> **Plan de producto:** `docs/arquitectura-demo.md` §4-C, §7 y §8.

---

## 0 · Qué es y qué no es

**Es** un proceso de Node que mira el clima, decide si hay alerta con el **mismo código del modelo que usa la app**, y publica un mensaje en un canal de Telegram. Nada más.

**No es** una API, no tiene base de datos, no sirve la app, no calcula riesgo por su cuenta, no usa IA.

| | |
|---|---|
| Lenguaje | Node ≥ 20.6, JavaScript (`.cjs`), **cero dependencias nuevas** |
| Transporte | API HTTP de Telegram (`api.telegram.org`), sin SDK |
| Datos | los mismos JSON del repo, leídos del disco |
| Estado | un archivo `historial.json` local |
| Despliegue | el portátil del presentador; Railway opcional |

---

## 1 · Antes de la primera línea: la regla

`AGENTS.md` dice hoy dos cosas que este directorio contradice:

- §1 Alcance: *«No agregues backend, base de datos, autenticación ni blockchain»*.
- §2 Tabla de roles: `bot/` **no aparece en la fila de nadie**.

Por eso esta carpeta queda **sin dueño** y **sin código**. Para empezar hace falta:

| Archivo | Cambio |
|---|---|
| `AGENTS.md` §1 | declarar el servicio de alertas como **única excepción aprobada** a «sin backend», con la razón: el token de Telegram no puede vivir en un navegador |
| `AGENTS.md` §2 | asignar `bot/*` al rol que lo tome (o dejarlo como tarea abierta del equipo) |
| `README.md` §4 | una línea en el árbol de archivos + mención en la arquitectura |
| `docs/bitacora/<rol>.md` | la entrada del cambio |

**Sin esto, la regla queda escrita y rota al mismo tiempo.**

---

## 2 · Arquitectura en una imagen

```
                    public/data/*.json  (los mismos del repo)
                              │
                    ┌─────────┴─────────┐
                    ▼                   ▼
            ┌───────────────┐   ┌───────────────────┐
            │  APP (React)  │   │  BOT (Node)       │
            │  fetch('/data')│   │  fs.readFile      │
            └───────┬───────┘   └─────────┬─────────┘
                    │                     │
                    └──────────┬──────────┘
                               ▼
                    src/model/*  (una sola copia)
                    riesgo · medidas · prioridad · alertas
                               │
                    ┌──────────┴──────────┐
                    ▼                     ▼
            pantalla del jurado     canal de Telegram
```

**La regla que sostiene todo:** si el modelo cambia, cambian los dos a la vez. Si se duplica el cálculo en el bot, el día que difieran el jurado verá dos cifras distintas.

---

## 3 · Archivos

| Archivo | Contenido |
|---|---|
| `bot/index.cjs` | arranque, polling, bucle de decisión |
| `bot/comandos.cjs` | `/start`, `/estado`, `/zona`, `/plan`, `/publicar`, `/ayuda` |
| `bot/telegram.cjs` | `sendMessage`, escape MarkdownV2, reintentos |
| `bot/motor.cjs` | carga datos del disco y llama a `src/model` |
| `bot/pronostico.cjs` | lee `pronostico.json`, construye los multiplicadores |
| `bot/historial.cjs` | cooldown y registro de envíos |
| `bot/texto.cjs` | plantillas de los mensajes — ver `PLANTILLAS.md` |
| `bot/package.json` | `{"type":"commonjs"}` — ver §6 |
| `bot/tsconfig.bot.json` | compila `src/model` a `bot/dist` — ver §6 |
| `bot/.env.example` | las variables, sin valores |
| `bot/.gitignore` | `.env`, `historial.json`, `dist/` |
| `bot/CONTRATO.md` | formas de datos entre app y bot |
| `bot/PLANTILLAS.md` | los textos finales de cada mensaje |
| `bot/README.md` | este archivo |

---

## 4 · Cómo se conecta con la app web

Esta es la pregunta importante, porque **no hay servidor al que llamar**. La conexión no es por red: es por **código y archivos compartidos**.

### 4.1 El modelo: una sola fuente de verdad

El bot **no reimplementa** el riesgo. Compila `src/model/` y lo importa:

```js
const { evaluar } = require('./dist/model/prioritize.js')
const { PESOS_DEFAULT } = require('./dist/model/risk.js')
const { calcularAlertas } = require('./dist/model/alertas.js')
const { derivar, escenarioDesdePronostico } = require('./dist/model/clima.js')
const { desdeGeoJSON } = require('./dist/data/adapter.js')
```

Funciona porque `src/model/` es puro: **no importa React, no hace `fetch`, no lee `localStorage`**. Recibe datos por parámetro y devuelve datos.

### 4.2 Los datos: el mismo archivo, distinto lector

| | App | Bot |
|---|---|---|
| Inmuebles | `fetch('/data/real/inmuebles.geojson')` | `fs.readFileSync('public/data/real/inmuebles.geojson')` |
| Normalización | `desdeGeoJSON(fc)` | **la misma función**, importada del compilado |
| Clima | `cargarClima()` → `fetch` | `fs.readFileSync` + `derivar(serie)` |
| Pronóstico | `fetch('/data/pronostico/barranquilla.json')` | `fs.readFileSync` del mismo archivo |

**Lo único que cambia es de dónde salen los bytes.**

> ⚠️ `cargarDatos()` y `cargarClima()` **no sirven en Node**: usan `fetch` con rutas relativas (`/data/...`), que en Node no resuelven. El bot lee el archivo y llama a `desdeGeoJSON()` y `derivar()` directamente.

### 4.3 Lo que el bot **no** puede usar

| No usar | Por qué |
|---|---|
| `src/App.tsx`, `src/components/*` | son React; el bot no tiene DOM |
| `cargarDatos()`, `cargarClima()`, `cargarArchivo()` | dependen de `fetch` relativo o de `File` |
| `import.meta.env` | es de Vite; en Node no existe |
| `localStorage`, `window`, `document` | no existen en Node |

### 4.4 Del bot hacia la app: *deep link*

```
https://<app>.vercel.app/?zona=El%20Bosque&pct=25&amenaza=inundacion
```

**Dependencia pendiente:** la app todavía no lee parámetros de la URL (está en el README §5 como tarea abierta). Mientras no exista, el mensaje enlaza a la app sin parámetros y se degrada bien.

| Parámetro | Tipo | Ejemplo | Efecto |
|---|---|---|---|
| `zona` | string, nombre exacto | `El Bosque` | selecciona la zona |
| `pct` | entero 1–100 | `25` | fija el presupuesto |
| `amenaza` | `inundacion` \| `deslizamiento` \| `incendio` \| `todas` | `inundacion` | filtra |

### 4.5 De la app hacia el bot: **nada**, y así debe quedar

Si la app pudiera pedirle al bot que publique, el token tendría que viajar al navegador. La dirección es de una sola vía:

```
bot lee datos  →  bot decide  →  bot publica  →  el humano abre la app
```

### 4.6 Correspondencia pantalla ↔ comando ↔ cifra

| Pantalla de la app | Comando | Cifra que debe coincidir |
|---|---|---|
| Ranking, zona #1 | `/zona El Bosque` | medida, costo, críticos |
| Antes/después | `/plan` | 56 de 270, $204.701 M |
| Panel de alertas | `/estado` | nivel, barrios, personas |
| — | `/publicar` | el mensaje del canal |

---

## 5 · Qué datos usa el bot y con qué parámetros

Decisión que hay que fijar antes de escribir, porque cambia el resultado:

```js
const datos = desdeGeoJSON(fc)                       // 7.812 inmuebles
const plan  = evaluar(datos, {
  pesos: PESOS_DEFAULT,        // { fisica: 0.5 }
  presupuesto: Infinity,       // ← irrelevante para alertar (ver abajo)
})
```

**Por qué `presupuesto: Infinity`:** `calcularAlertas()` usa `e.riesgo.nivel`, que es el nivel **antes** del plan. El presupuesto solo afecta `scoreDespues` y `enPlan`. Usar `Infinity` hace el resultado **independiente del presupuesto** y por tanto reproducible: la alerta no cambia porque el presentador mueva el slider.

**Costo de cálculo:** `evaluar()` sobre 7.812 inmuebles corre en milisegundos. Se calcula **una vez al arrancar** y se reutiliza; solo se recalcula si cambia el archivo de datos.

**Qué NO usa el bot:** el slider de presupuesto, el filtro de amenaza de la UI, el estado de la sesión del navegador. Todo eso es de la app.

---

## 6 · Compilar el modelo sin dependencias nuevas

`tsc` ya está en `devDependencies`. El problema es que **`src/model/*.ts` importa sin extensión** (`from './risk'`), y Node en modo ESM exige `./risk.js`. Por eso el bot compila a **CommonJS**, que sí resuelve sin extensión.

### 6.1 `bot/package.json`

```json
{ "type": "commonjs" }
```

Hace que todo lo que esté bajo `bot/` se trate como CJS, aunque la raíz del repo sea `"type": "module"`.

### 6.2 `bot/tsconfig.bot.json`

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "lib": ["ES2022", "DOM"],
    "module": "CommonJS",
    "moduleResolution": "node",
    "outDir": "dist",
    "rootDir": "../src",
    "strict": true,
    "skipLibCheck": true,
    "esModuleInterop": true,
    "types": []
  },
  "include": ["../src/model/**/*.ts", "../src/data/*.ts"],
  "exclude": ["../src/model/model.test.ts"]
}
```

- `lib: DOM` es necesario porque `clima.ts` tipa `fetch`. En Node 20 `fetch` existe en runtime.
- `exclude` del test: importa `vitest`, que no debe entrar al bundle del bot.
- Salida: `bot/dist/model/*.js` y `bot/dist/data/*.js`.

### 6.3 Comando

```bash
npx tsc -p bot/tsconfig.bot.json
node bot/index.cjs
```

**Alternativas descartadas:**

| Opción | Por qué no |
|---|---|
| `tsx` / `esbuild` / `ts-node` | agregan dependencias (`AGENTS.md`) |
| Agregar `.js` a los imports de `src/model` | toca el modelo y arriesga el build de Vite |
| Copiar el modelo dentro de `bot/` | dos copias que se separan el día que alguien cambie un peso |
| `--experimental-specifier-resolution=node` | eliminado en Node 20+ |

---

## 7 · Requisitos previos: qué archivos tienen que existir

El bot **falla hoy** porque los datos viven en ramas sin integrar. Antes de arrancarlo:

| Archivo | Dónde está hoy | Tamaño |
|---|---|---|
| `public/data/real/inmuebles.geojson` | rama `pulido/ronaldo` | 5,5 MB |
| `public/data/clima/barranquilla.json` | rama `pulido/luis` | 297 KB |
| `public/data/pronostico/barranquilla.json` | **no existe** (lo crea `scripts/pronostico_openmeteo.mjs`) | ~2 KB |

**Comprobación de una línea:**

```bash
for f in real/inmuebles.geojson clima/barranquilla.json pronostico/barranquilla.json; do
  test -f "public/data/$f" && echo "OK  $f" || echo "FALTA  $f"
done
```

Si falta el pronóstico, el bot puede arrancar en **modo simulación** (§11): usa el peor aguacero histórico como escenario y lo dice en el mensaje.

---

## 8 · Las llamadas exactas a Telegram

Sin SDK. Todo es `fetch` a `https://api.telegram.org/bot<TOKEN>/<método>`.

### 8.1 Enviar un mensaje

```bash
curl -s -X POST "https://api.telegram.org/bot$TELEGRAM_BOT_TOKEN/sendMessage" \
  -H "Content-Type: application/json" \
  -d '{
    "chat_id": "-1001234567890",
    "text": "*ALERTA ROJA* por inundación",
    "parse_mode": "MarkdownV2",
    "disable_web_page_preview": true
  }'
```

Respuesta: `{ "ok": true, "result": { "message_id": 42, ... } }`. **Comprobar siempre `ok`**: Telegram devuelve HTTP 200 con `ok: false` en varios errores.

### 8.2 Leer mensajes (polling)

```bash
curl -s "https://api.telegram.org/bot$TELEGRAM_BOT_TOKEN/getUpdates?timeout=30&offset=0"
```

`timeout=30` es *long polling*: el servidor retiene la conexión hasta 30 s si no hay nada. Es lo que evita un bucle de peticiones.

### 8.3 Escapar MarkdownV2

```js
const ESPECIALES = /([_*[\]()~`>#+\-=|{}.!\\])/g
const esc = (s) => String(s).replace(ESPECIALES, '\\$1')
```

**Todos** los textos dinámicos pasan por `esc()`: nombres de barrio, cifras, fechas. Un barrio con guion rompe el envío si no se escapa.

---

## 9 · El bucle de polling

```js
let offset = 0

for (;;) {
  try {
    const r = await fetch(`${API}/getUpdates?timeout=30&offset=${offset}`)
    const { ok, result } = await r.json()
    if (!ok) { log('getUpdates falló'); continue }

    for (const u of result) {
      offset = u.update_id + 1          // avanzar SIEMPRE, incluso si el comando falla
      await manejar(u).catch((e) => log('comando falló', e.message))
    }
  } catch (e) {
    log('sin conexión, reintento en 5 s', e.message)
    await esperar(5000)                 // el proceso NO muere
  }
}
```

**Tres detalles que se olvidan siempre:**

1. `offset` se actualiza **antes** de procesar: si el comando revienta, no se reprocesa en bucle.
2. Un `catch` por comando: un `/zona` con un barrio raro no tumba el bot.
3. `esperar(5000)` tras un fallo de red: sin eso, el bucle golpea la API en vacío.

**Ciclo de decisión climática** (independiente del polling): cada 30 min, o al arrancar, se recalcula la alerta y se publica si cambió (§12, cooldown). Para el demo basta con `/publicar` manual.

---

## 10 · Scripts de npm

En `package.json` (archivo compartido: avisar antes de tocarlo):

```json
"bot:build": "tsc -p bot/tsconfig.bot.json",
"bot": "node --env-file=bot/.env bot/index.cjs"
```

`--env-file` existe desde **Node 20.6** y evita agregar `dotenv`. Si la versión de Node es menor, las variables se exportan a mano:

```bash
set -a; . bot/.env; set +a
node bot/index.cjs
```

---

## 11 · Configuración y credenciales

### 11.1 Variables (`bot/.env`)

| Variable | Obligatoria | Ejemplo | Para qué |
|---|---|---|---|
| `TELEGRAM_BOT_TOKEN` | **sí** | `7123456789:AAH...` | autentica el bot |
| `TELEGRAM_CANAL_ID` | **sí** | `-1001234567890` | dónde se publica |
| `TELEGRAM_ADMIN_ID` | **sí** | `123456789` | quién puede `/publicar` |
| `APP_URL` | sí | `https://barranquilla-previene.vercel.app` | deep links |
| `DATOS_DIR` | no | `./public/data` | ruta de los JSON |
| `TZ` | no | `America/Bogota` | fechas del historial |
| `MODO_DEMO` | no | `1` | ignora el cooldown |
| `MODO_SECO` | no | `1` | calcula y muestra, no envía |

**Si falta una obligatoria, el proceso no arranca y lo dice.**

### 11.2 Cómo se obtiene cada una

| Dato | Pasos |
|---|---|
| **Token** | Telegram → `@BotFather` → `/newbot` → nombre y usuario → copiar el token |
| **Canal** | crear canal → Administradores → agregar el bot → permiso de publicar |
| **`TELEGRAM_CANAL_ID`** | `getChat?chat_id=@micanal` (canal público) o publicar algo y leer `channel_post.chat.id` en `/getUpdates` |
| **`TELEGRAM_ADMIN_ID`** | mandarle `/start` al bot y leer `message.from.id` en `/getUpdates` |

**Los IDs de canal son negativos** (`-100...`). Un ID positivo es un usuario: el error más común.

---

## 12 · Los comandos

| Comando | Quién | Qué devuelve |
|---|---|---|
| `/start` | cualquiera | bienvenida, qué hace el bot, enlace a la app, aviso de prototipo |
| `/estado` | cualquiera | alerta vigente: nivel, amenaza, barrios, personas, qué hacer |
| `/zona <nombre>` | cualquiera | riesgo, medida, costo y críticos de ese barrio |
| `/plan` | cualquiera | enlace + resumen del plan con el presupuesto por defecto |
| `/publicar` | **solo admin** | publica la alerta vigente en el canal |
| `/ayuda` | cualquiera | lista de comandos |

**Reglas:**

- `/publicar` compara `msg.from.id` con `TELEGRAM_ADMIN_ID` en **cada** llamada.
- Un comando desconocido responde con `/ayuda`, no con silencio.
- Los barrios se buscan **sin distinguir mayúsculas ni tildes** (`Villa del Mar` = `villa del mar`).
- Si el barrio no existe, se responden los 3 más parecidos. Nunca «no encontrado» a secas.
- Los textos finales están en `PLANTILLAS.md`.

### 12.1 Cooldown

```
si existe (amenaza, nivel, hoy)  → no enviar
si el nivel sube (naranja→roja)  → enviar siempre
si el admin manda /publicar      → enviar siempre
si MODO_DEMO=1                   → enviar siempre
```

---

## 13 · Límites de Telegram que hay que respetar

| Límite | Valor | Qué implica |
|---|---|---|
| Largo de mensaje | **4.096 caracteres** | si no cabe, se recorta la lista de barrios |
| Ritmo global | ≈30 mensajes/segundo | irrelevante aquí |
| Ritmo por grupo | ≈20 mensajes/minuto | no publicar en bucle |
| MarkdownV2 | escapar `_ * [ ] ( ) ~ \` > # + - = \| { } . !` | un barrio con guion rompe el envío |
| `parse_mode` | `MarkdownV2` o `HTML` | si falla el parseo, reintentar en texto plano |

**Verificar estos valores en la documentación oficial de la Bot API antes de confiar en ellos.**

---

## 14 · Errores y reintentos

| Falla | Comportamiento |
|---|---|
| `429 Too Many Requests` | leer `retry_after`, esperar y reintentar **una** vez |
| `400` por Markdown | reintentar en texto plano |
| `401` | token inválido: log claro y salir con código ≠ 0 |
| `403` | el bot no es admin del canal: log claro y salir |
| Sin internet | log, reintento en el siguiente ciclo, **el proceso no muere** |
| JSON de datos ausente | log con la ruta exacta y salida ≠ 0 |
| Pronóstico viejo (> 24 h) | usar el último y decir «pronóstico de hace N h» |

---

## 15 · Seguridad

- El token **solo** vive en `bot/.env`, que está en `bot/.gitignore`. Nunca en `VITE_*`, nunca en el repo.
- Antes de cada push: `git grep -n "TELEGRAM_BOT_TOKEN="` debe devolver **solo** `.env.example`.
- El historial guarda `chat_id` numérico, nunca nombres, teléfonos ni direcciones.
- Los logs no imprimen el token ni la URL completa con token.

---

## 16 · Cómo probarlo

**Sin token** (no requiere red):

```bash
npx tsc -p bot/tsconfig.bot.json
node -e "const {evaluar}=require('./bot/dist/model/prioritize.js'); console.log(typeof evaluar)"
```

**Con token, en seco** (calcula y muestra, no envía):

```bash
MODO_SECO=1 node --env-file=bot/.env bot/index.cjs
```

**En vivo:**

```bash
node --env-file=bot/.env bot/index.cjs
# en Telegram: /estado  →  /zona El Bosque  →  /publicar
```

**Prueba de dos teléfonos** (miércoles 14:00): el presentador manda `/publicar` y el mensaje llega a ambos.

---

## 17 · Orden de construcción y recortes

| # | Paso | Tiempo | Terminado cuando |
|---|---|---|---|
| 0 | Compilar el modelo y hacer `require` de `evaluar` | 20 min | imprime el score de un inmueble |
| 1 | `motor.cjs`: leer los JSON del disco | 25 min | imprime «7.812 inmuebles, 9.462 días» |
| 2 | `telegram.cjs`: `sendMessage` con escape | 20 min | llega «hola» al canal |
| 3 | `pronostico.cjs` + alerta + `/publicar` | 40 min | llega la alerta completa |
| 4 | `comandos.cjs`: `/estado` y `/zona` | 45 min | responde con la medida y el costo |
| 5 | `historial.cjs`: cooldown | 20 min | no repite la misma alerta el mismo día |

**Total: ~2 h 50 min.**

**Si no hay tiempo, se recorta en este orden:** `/plan` → cooldown → `/zona` → pronóstico (se usa el peor aguacero histórico). **Nunca `/publicar`:** es el momento en que el teléfono del jurado vibra.

---

## 18 · Definición de terminado

- [ ] `/publicar` llega al canal en **< 5 s**
- [ ] `/zona Villa del Mar` responde «reubicar» y «$215.076 M»
- [ ] `/estado` responde en **< 2 s**
- [ ] un barrio con guion en el nombre no rompe el envío
- [ ] con Telegram caído, el proceso sigue vivo
- [ ] `git grep "TELEGRAM_BOT_TOKEN="` solo devuelve `.env.example`
- [ ] corre con `node bot/index.cjs` sin compilar la app
- [ ] el número del teléfono coincide con el de la pantalla
