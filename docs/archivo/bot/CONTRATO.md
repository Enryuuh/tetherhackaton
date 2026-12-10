# Contrato de datos entre la app y el bot

> **Responsable:** Pimienta · **Rama:** `pulido/pimienta` · **Actualizado:** 2026-12-08
> **Para:** quien construya el bot y quien mantenga el modelo
> **Regla:** si este documento y el código difieren, **gana el código** y hay que corregir el documento.

---

## 0 · Principio

La app y el bot no se hablan por red. Comparten **el mismo código y los mismos archivos**. Por eso el contrato no es una API: es un conjunto de tipos de TypeScript y de JSON versionados en git.

```
src/data/schema.ts   →  Inmueble, Amenaza, Medida, Nivel
src/model/clima.ts   →  SerieClima, Derivados, Multiplicadores, EscenarioClima
src/model/alertas.ts →  Alerta, BarrioAlerta, NivelAlerta
public/data/*.json   →  los artefactos que ambos leen
```

**Consecuencia:** cualquier cambio en estos tipos rompe a los dos a la vez. Por eso todo cambio va con su test y con su entrada en la bitácora.

---

## 1 · Tipos que ya existen y ambos usan

### 1.1 `SerieClima` — serie histórica (NASA POWER)

```ts
interface SerieClima {
  fuente: string          // "NASA POWER"
  descargado: string      // ISO 8601
  fechas: string[]        // "AAAAMMDD"
  lluvia: (number | null)[]   // mm/día
  tmax: (number | null)[]     // °C
  hr: (number | null)[]       // %
  viento: (number | null)[]   // m/s
}
```

Archivo: `public/data/clima/barranquilla.json` · 9.462 días (2001-01-01 → 2026-11-27).

### 1.2 `Derivados` — la serie ya procesada

```ts
interface Derivados {
  fechas: string[]
  lluvia1: number[]
  lluvia3: number[]
  lluvia30: number[]
  diasSecos: number[]
  tmax: number[]
  hr: number[]
  orden: { lluvia3: number[]; lluvia30: number[]; diasSecos: number[]; tmax: number[]; hr: number[] }
}
```

Se construye con `derivar(serie)`. **Es puro:** no hace red, no toca el DOM. El bot lo usa tal cual.

### 1.3 `Multiplicadores` — el detonante climático

```ts
type AmenazaClima = 'inundacion' | 'deslizamiento' | 'incendio'
type Multiplicadores = Record<AmenazaClima, number>   // 0,6 – 1,4
```

`1,0` = año típico. `1,4` = evento extremo. Es **un escalar por amenaza para toda la ciudad**: el clima no distingue manzanas.

### 1.4 `Alerta` — lo que el bot publica

```ts
interface Alerta {
  amenaza: AmenazaClima
  nivel: 'naranja' | 'roja'
  mult: number
  barrios: { barrio: string; localidad: string; personas: number; criticos: number; altos: number }[]
  personas: number
  mensaje: string
}
```

Se produce con:

```ts
calcularAlertas(r: ResultadoPlan, mult: Multiplicadores | undefined, fechaTexto = '', maxBarriosMensaje = 6): Alerta[]
```

**Umbrales:** `mult ≥ 1,15` → naranja · `mult ≥ 1,30` → roja. Por debajo, no hay alerta.

---

## 2 · Artefacto nuevo: el pronóstico

### 2.1 Archivo

`public/data/pronostico/barranquilla.json` · ~2 KB · lo genera `scripts/pronostico_openmeteo.mjs`.

### 2.2 Forma

```ts
interface Pronostico {
  fuente: 'Open-Meteo'
  modelo: string            // "best_match"
  descargado: string        // ISO 8601
  lat: number               // 10.96
  lon: number               // -74.80
  dias: {
    fecha: string           // "YYYY-MM-DD"
    lluvia: number          // mm
    tmax: number            // °C
    hrMax: number           // %
    probLluvia: number      // %
  }[]
}
```

### 2.3 Ejemplo

```json
{
  "fuente": "Open-Meteo",
  "modelo": "best_match",
  "descargado": "2026-12-08T18:00:00-05:00",
  "lat": 10.96,
  "lon": -74.8,
  "dias": [
    { "fecha": "2026-12-09", "lluvia": 42.1, "tmax": 31.4, "hrMax": 94, "probLluvia": 88 },
    { "fecha": "2026-12-10", "lluvia": 61.7, "tmax": 30.2, "hrMax": 96, "probLluvia": 92 }
  ]
}
```

**Reglas del artefacto:**

- `fuente` y `descargado` son **obligatorios**: sin ellos el dato no es citable.
- `dias` tiene entre 1 y 7 elementos. Si está vacío, el bot no alerta y lo registra.
- Si el archivo tiene más de 24 h, el mensaje dice «pronóstico de hace N h».

---

## 3 · La única función nueva que hace falta

`escenarioEn(d, i)` toma un **día del pasado** de la serie. Para el pronóstico hace falta lo mismo, pero con valores **futuros**. La lógica es idéntica: se calcula el índice y se compara contra la distribución histórica.

```ts
// src/model/clima.ts
export function escenarioDesdePronostico(d: Derivados, p: Pronostico): EscenarioClima
```

### 3.1 Algoritmo exacto

```
// 1. valores previstos
lluvia3  = Σ p.dias[0..2].lluvia
lluvia30 = Σ d.lluvia30[último] − Σ d.lluvia1[últimos 3] + lluvia3
           (ventana de 30 días que termina en el futuro: 27 pasados + 3 previstos)
tmax     = max(p.dias[].tmax)
hr       = media(p.dias[].hrMax)
diasSecos= d.diasSecos[último] + (días previstos sin lluvia ≥ 1 mm)
           (se reinicia a 0 en el primer día con lluvia ≥ 1 mm)

// 2. percentiles contra la historia (misma función que el pasado)
p3    = percentil(d.orden.lluvia3,   lluvia3)
p30   = percentil(d.orden.lluvia30,  lluvia30)
pSeco = percentil(d.orden.diasSecos, diasSecos)
pT    = percentil(d.orden.tmax,      tmax)
pH    = percentil(d.orden.hr,        hr)

// 3. índices (los mismos pesos que escenarioEn)
indice.inundacion    = 0.75·p3   + 0.25·p30
indice.deslizamiento = 0.60·p30  + 0.40·p3
indice.incendio      = 0.45·pSeco + 0.30·pT + 0.25·(1 − pH)

// 4. multiplicadores
mult = multDeIndice(indice)     // 0,6 + 0,8 · índice
```

### 3.2 Qué es una aproximación y hay que decirlo

| Supuesto | Por qué |
|---|---|
| `lluvia30` mezcla 27 días observados con 3 previstos | el pronóstico no llega a 30 días; es la ventana que el modelo necesita |
| `hr` es la media de los máximos diarios, no la humedad horaria | el modelo se calibró con el dato diario de POWER |
| `diasSecos` se reinicia con el primer día de lluvia prevista | es lo que haría la serie real |
| los percentiles son de 25 años de historia, no del año en curso | así se definió el multiplicador |

**Frase honesta para el pitch:** *«el escenario se construye con el pronóstico de 72 horas comparado contra 25 años de historia; es una aproximación, no una predicción hidrológica.»*

### 3.3 Dónde vive

- La función, en `src/model/clima.ts` (con test).
- El script que produce el JSON, en `scripts/pronostico_openmeteo.mjs`.
- El consumo, en `bot/pronostico.cjs`.

Cada cambio se hace en su archivo y se avisa al resto; nadie escribe en el archivo de otro.

---

## 4 · Extensión propuesta de `Alerta`

Hoy el mensaje es genérico: Villa del Mar (reubicar) y El Bosque (mitigar) reciben el mismo consejo. La propuesta:

```ts
interface Alerta {
  // …lo que ya tiene…
  /** Medida que el plan ya decidió para la amenaza dominante */
  medidaDominante: 'reubicar' | 'mitigar' | 'comunicar' | 'vigilar'
  /** Barrios donde hay que sacar gente: no pueden recibir un consejo genérico */
  enReubicacion: string[]
}
```

**Quién lo implementa:** el cambio va en `src/model/alertas.ts`, con test.
**Quién lo usa:** `bot/texto.cjs` (la plantilla decide qué bloque añadir).
**Compatibilidad:** son campos nuevos con valor por defecto; el bot que no los lea sigue funcionando.

---

## 5 · Historial de envíos (persistencia del bot)

`bot/historial.json` · en `.gitignore` · lo escribe solo el bot.

```ts
interface Envio {
  fecha: string              // ISO 8601
  amenaza: string
  nivel: 'naranja' | 'roja'
  barrios: number            // cuántos, no cuáles
  personas: number
  canal: 'publico' | 'dm'
  chatId?: number            // solo si es DM
  huella: string             // hash(nivel + amenaza + día)
}
```

**Qué guarda y qué no:**

| Guarda | No guarda |
|---|---|
| fecha, amenaza, nivel | nombres de personas |
| cuántos barrios y cuántas personas | teléfonos, direcciones |
| `chat_id` numérico si es mensaje directo | contenido de conversaciones |

**Cooldown:**

```
si existe (amenaza, nivel, hoy)  → no enviar
si el nivel sube (naranja→roja)  → enviar siempre
si el admin manda /publicar      → enviar siempre
si MODO_DEMO=1                   → enviar siempre
```

---

## 6 · Suscripción por barrio (opcional, P1)

```ts
interface Suscripcion {
  chatId: number
  barrio: string
  desde: string      // ISO 8601
}
```

Archivo: `bot/suscripciones.json`, también en `.gitignore`. **Solo si sobra tiempo el miércoles.** El demo no lo necesita.

---

## 7 · Reglas de compatibilidad

| Si cambia… | Qué hay que hacer |
|---|---|
| un campo de `Inmueble` | es cambio de esquema: se acuerda en el equipo, se regenera el GeoJSON y se corren los dos builds |
| la forma de `SerieClima` | actualizar `derivar()` y el script de NASA POWER; el bot no cambia |
| `Multiplicadores` (nuevo rango) | actualizar umbrales de alerta **y** el texto del mensaje |
| `Alerta` | actualizar `bot/texto.cjs` y el panel de la app |
| `Pronostico` | actualizar el script de Open-Meteo y `bot/pronostico.cjs` |

**Regla de oro:** un campo nuevo entra **opcional con valor por defecto**. Un campo que cambia de nombre o de unidad es una rotura y necesita PR coordinado.

---

## 8 · Verificación rápida del contrato

Antes de dar por bueno un cambio en los tipos:

```bash
npm test                                   # modelo y tests
npx tsc -p bot/tsconfig.bot.json           # el bot compila con el modelo nuevo
node -e "const {evaluar}=require('./bot/dist/model/prioritize.js'); console.log(typeof evaluar)"
```

Si el segundo comando falla, el bot quedó desincronizado de la app. **Eso es exactamente lo que este contrato existe para evitar.**
