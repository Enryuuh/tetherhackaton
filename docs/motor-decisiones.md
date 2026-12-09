# El motor de decisiones · Barranquilla Previene

> **Versión:** 1.0 · **Fecha:** 8 de diciembre de 2026
> **Documenta:** `src/data/schema.ts`, `src/data/adapter.ts`, `src/model/risk.ts`, `src/model/measures.ts`, `src/model/prioritize.ts`, `src/model/clima.ts`, `src/model/alertas.ts`, `src/model/financiamiento.ts`
> **Cubre:** la versión de `pulido/luis` (38 tests), con las diferencias de `main` anotadas cuando importan.

---

## Índice

1. [Qué es el motor](#1--qué-es-el-motor)
2. [Contrato: entradas y salidas](#2--contrato-entradas-y-salidas)
3. [Pipeline completo](#3--pipeline-completo)
4. [Etapa 1 · Ingesta y normalización](#4--etapa-1--ingesta-y-normalización)
5. [Etapa 2 · El esquema `Inmueble`](#5--etapa-2--el-esquema-inmueble)
6. [Etapa 3 · Amenaza efectiva (A)](#6--etapa-3--amenaza-efectiva-a)
7. [Etapa 4 · Vulnerabilidad física (Vf)](#7--etapa-4--vulnerabilidad-física-vf)
8. [Etapa 5 · Vulnerabilidad social (Vs)](#8--etapa-5--vulnerabilidad-social-vs)
9. [Etapa 6 · Score y nivel](#9--etapa-6--score-y-nivel)
10. [Etapa 7 · Normalización relativa](#10--etapa-7--normalización-relativa)
11. [Etapa 8 · Agregación por zona](#11--etapa-8--agregación-por-zona)
12. [Etapa 9 · Decisión de medida](#12--etapa-9--decisión-de-medida)
13. [Etapa 10 · Medida por inmueble](#13--etapa-10--medida-por-inmueble)
14. [Etapa 11 · Costo](#14--etapa-11--costo)
15. [Etapa 12 · Presupuesto](#15--etapa-12--presupuesto)
16. [Etapa 13 · Antes / después](#16--etapa-13--antes--después)
17. [Etapa 14 · Métricas de resultado](#17--etapa-14--métricas-de-resultado)
18. [Etapa 15 · Financiamiento mixto](#18--etapa-15--financiamiento-mixto)
19. [Etapa 16 · Alertas tempranas](#19--etapa-16--alertas-tempranas)
20. [Ajuste climático (transversal)](#20--ajuste-climático-transversal)
21. [Tabla maestra de constantes](#21--tabla-maestra-de-constantes)
22. [Ejemplo numérico completo](#22--ejemplo-numérico-completo)
23. [Casos reales verificados](#23--casos-reales-verificados)
24. [Propiedades estructurales y límites](#24--propiedades-estructurales-y-límites)
25. [Cobertura de pruebas](#25--cobertura-de-pruebas)
26. [Diferencias `main` vs `pulido/luis`](#26--diferencias-main-vs-pulidoluis)
27. [Cómo extenderlo sin romperlo](#27--cómo-extenderlo-sin-romperlo)

---

## 1 · Qué es el motor

**No es un modelo estadístico. Es un motor de reglas determinista que convierte datos abiertos en una decisión de inversión.**

Tres propiedades lo definen:

| Propiedad | Significado | Cómo se garantiza |
|---|---|---|
| **Determinista** | mismo dato + mismos parámetros → mismos números, siempre | sin aleatoriedad, sin red, sin estado global |
| **Explicable** | cada número se puede descomponer hasta el dato de origen | `Riesgo.detalle` guarda cada subcomponente |
| **Componible** | cada etapa recibe datos y devuelve datos | `src/model/` no importa React ni hace `fetch` |

**Qué decide, en una frase:** para cada uno de los N inmuebles, un nivel de riesgo; para cada zona, una medida, un orden y un costo; para el conjunto, un antes/después medible con un presupuesto dado.

**Lo que el motor no hace:** no predice eventos, no aprende de datos, no consulta la red, no depende de la hora. Todo lo que sale de él se puede recalcular en otro equipo y dará el mismo número.

---

## 2 · Contrato: entradas y salidas

```ts
evaluar(data: Inmueble[], opts: OpcionesPlan): ResultadoPlan

interface OpcionesPlan {
  pesos: { fisica: number }          // 0-1, peso de Vf (Vs = 1 - fisica)
  presupuesto: number                // millones de COP; Infinity = plan completo
  amenazas?: Set<Amenaza>            // filtro; 'ninguna' siempre pasa
  clima?: AjusteClima                // multiplicadores 0,6-1,4 por amenaza
  vulnerabilidad?: 'absoluta' | 'relativa'   // normalización de Vf/Vs
}

interface ResultadoPlan {
  inmuebles: InmuebleEvaluado[]      // uno por inmueble, con antes y después
  zonas: Zona[]                      // una por barrio, ordenadas por prioridad
  totales: Totales                   // las métricas que se muestran al jurado
}
```

**Invariantes que el motor debe respetar siempre:**

1. `aplicarMedida` **nunca sube** ningún factor (hay test).
2. Más presupuesto **nunca da menos** críticos resueltos (hay test de monotonía).
3. Una zona entra al plan **solo si entraron todas las anteriores** en prioridad (hay test de orden).
4. Score siempre en `[0, 100]`.
5. `inmuebles` y `zonas` cubren exactamente el mismo conjunto de datos.
6. La suma de personas de las zonas es igual a la suma de personas de los inmuebles (no se pierden ni se duplican registros).

---

## 3 · Pipeline completo

```
[1] Ingesta             GeoJSON / CSV / archivo del usuario
        ↓ adapter: alias, defaults, coerciones
[2] Esquema             Inmueble (13 campos, todos 0-1 o conteos)
        ↓
[3] Amenaza efectiva    A = amenaza_nivel × mult_clima
[4] Vulnerabilidad Vf   0,45·material + 0,30·informal + 0,25·factorPisos
[5] Vulnerabilidad Vs   0,35·ipm + 0,25·dependientes + 0,20·hacinamiento + 0,20·estrato
        ↓
[6] Score               100 · A · (w·Vf + (1−w)·Vs)  → nivel (25/50/75)
[7] Normalización       (opcional) Vf, Vs → percentil de la ciudad
        ↓
[8] Agregación          por barrio: A, Vf, Vs, informal, niveles, personasRiesgo
        ↓
[9] Decisión de medida  árbol de reglas → reubicar / mitigar / comunicar / vigilar
        ↓
[10] Medida por inmueble  excepción reubicar + mitigación puntual de críticos
        ↓
[11] Costo              Σ COSTO_UNITARIO[medida] × hogares
        ↓
[12] Presupuesto        orden estricto hasta que la siguiente no quepa
        ↓
[13] Después            aplicarMedida → score' → nivel'
        ↓
[14] Métricas           críticos, personas, personasRiesgo, eficiencia
        ↓
[15] Financiamiento     reparto del costo en 4 tipos de fuente
[16] Alertas            multiplicador climático → naranja/roja → mensaje
```

**Las etapas 1-2 son de datos, 3-7 son de inmueble, 8-9 son de zona, 10-14 son de plan, 15-16 son de comunicación.** El ajuste climático (§20) atraviesa la etapa 3 las veces que haga falta.

---

## 4 · Etapa 1 · Ingesta y normalización

**Archivo:** `src/data/adapter.ts`
**Función:** llevar cualquier GeoJSON/CSV al esquema interno. Es el único punto donde vive el conocimiento sobre formatos externos.

### 4.1 Resolución de columnas

Tres niveles, en orden de prioridad:

1. **Mapeo explícito** que pasa el usuario (`mapeo[campo]`).
2. **Alias** declarados en `ALIAS`.
3. **Default** por campo.

### 4.2 Alias declarados

| Campo | Alias |
|---|---|
| `id` | id, ID, cod_predio, codigo, objectid, OBJECTID, fid |
| `lon` | lon, lng, longitud, x, LONGITUD |
| `lat` | lat, latitud, y, LATITUD |
| `barrio` | barrio, BARRIO, nom_barrio, NOMBRE_BARRIO, nombre_barrio |
| `localidad` | localidad, LOCALIDAD, nom_localidad |
| `amenaza_tipo` | amenaza_tipo, tipo_amenaza, amenaza, AMENAZA |
| `amenaza_nivel` | amenaza_nivel, nivel_amenaza, NIVEL_AMENAZA, amenaza_valor |
| `material` | material, vuln_material, material_paredes |
| `pisos` | pisos, num_pisos, NUMERO_PISOS, n_pisos |
| `informal` | informal, ocupacion_informal, asentamiento_informal |
| `estrato` | estrato, ESTRATO |
| `hogares` | hogares, num_hogares, HOGARES |
| `personas` | personas, num_personas, PERSONAS, poblacion |
| `ipm` | ipm, IPM, nbi, NBI, pobreza |
| `dependientes` | dependientes, frac_dependientes, dependencia |

Agregar un alias es la forma barata de aceptar una fuente nueva sin tocar el modelo.

### 4.3 Normalizadores

| Función | Regla | Ejemplo |
|---|---|---|
| `normalizarNivel` | etiqueta → tabla; número > 1 → se divide por 100; resto tal cual | `"Alta"` → 0,8 · `80` → 0,8 · `0.8` → 0,8 |
| `normalizarAmenaza` | coincidencia por subcadena | `"Avenida torrencial"` → inundación · `"Remoción en masa"` → deslizamiento |
| `num` | acepta `"1,5"` → 1,5 | coma decimal |
| `bool` | `1`, `"si"`, `"sí"`, `"s"`, `"true"` | — |

Tabla de `normalizarNivel` para etiquetas: `muy alta` 0,95 · `alta` 0,8 · `media` 0,55 · `moderada` 0,55 · `baja` 0,25 · `muy baja` 0,1.

> ⚠️ **Defecto conocido y grave.** La tabla solo tiene formas **femeninas**. `"Alto"`, `"Medio"`, `"Bajo"`, `"Crítico"` y `"critico"` **no coinciden** y caen al `num()` → devuelven **0**. Un archivo oficial con niveles en masculino se carga como **sin amenaza**. Corregir antes del pitch: aceptar ambas formas y agregar test.

### 4.4 Defaults por campo

| Campo | Default | Consecuencia |
|---|---|---|
| `material` | 0,5 | vulnerabilidad media si falta |
| `ipm` | 0,3 | — |
| `dependientes` | 0,35 | — |
| `estrato` | 2 (clampeado 1-6) | — |
| `pisos` | 1 (mínimo 1) | **sesga a "un piso"**, que es el peor caso en inundación |
| `hogares` | 1 (mínimo 1) | afecta el costo |
| `personas` | `hogares × 3,3` | — |
| `barrio` | `"Sin barrio"` | **todas las filas sin barrio colapsan en una sola zona** |
| `localidad` | `"Sin localidad"` | — |

### 4.5 Geometría

`centroide()` acepta `Point`, `Polygon` y `MultiPolygon`. Para polígonos usa el **promedio de vértices** (no el centroide de área): en polígonos cóncavos o con muchos vértices concentrados en una zona del anillo, el punto puede salirse del polígono. Aceptable para pintar; no usar para cálculos de área.

### 4.6 Carga con respaldo

```
intenta /data/real/inmuebles.geojson   → si falla o vacío
intenta /data/seed/inmuebles.geojson   → si falla
devuelve []  (la app debería mostrar un error, hoy no lo hace)
```

También descarta la respuesta si empieza con `<` (fallback de SPA que devuelve `index.html`). **Ese detalle evita un bug clásico de despliegue:** sin él, la app intenta parsear HTML como JSON y falla con un error incomprensible.

---

## 5 · Etapa 2 · El esquema `Inmueble`

13 campos. Todos los `0-1` están clampeados en algún punto del cálculo.

| Campo | Tipo | Rango | Origen | Uso |
|---|---|---|---|---|
| `id` | string | — | `id` o `i{idx}` | clave de selección |
| `lon`, `lat` | number | WGS84 | geometría | mapa |
| `barrio` | string | — | alias | **unidad de zona** |
| `localidad` | string | — | alias | agrupación |
| `amenaza_tipo` | `Amenaza` | 4 valores | `normalizarAmenaza` | selecciona reglas |
| `amenaza_nivel` | number | 0-1 | `normalizarNivel` | factor A |
| `material` | number | 0-1 | proxy DANE o `material_paredes` | 45 % de Vf |
| `pisos` | number | ≥1 | OSM o proxy | 25 % de Vf |
| `informal` | boolean | — | estrato + servicios | 30 % de Vf y regla de reubicación |
| `estrato` | number | 1-6 | DANE | 20 % de Vs |
| `hogares` | number | ≥1 | DANE | **multiplica el costo** |
| `personas` | number | ≥1 | DANE | **multiplica la prioridad** |
| `ipm` | number | 0-1 | DANE | 35 % de Vs |
| `dependientes` | number | 0-1 | DANE | 25 % de Vs |

`Amenaza` incluye `'ninguna'`. **`'ninguna'` no es un dato faltante: es una clasificación.** El pipeline real la asigna cuando el máximo de las tres amenazas es < 0,15. Las manzanas `'ninguna'` tienen score 0 (A=0).

**Por qué importa:** `'ninguna'` participa en los denominadores de `scoreMedio` y `niveles`, pero no en `A`, `Vf`, `Vs` ni `informal`, que se calculan solo sobre expuestos. Ese doble criterio se explica en §11.

---

## 6 · Etapa 3 · Amenaza efectiva (A)

```ts
amenazaEfectiva(i, clima):
  si tipo === 'ninguna'  → A = 0, Abase = 0, mult = 1
  si no:
    Abase = clamp01(amenaza_nivel)        // amenaza estructural del terreno
    mult  = clima?.[tipo] ?? 1            // detonante climático, 0,6-1,4
    A     = clamp01(Abase × mult)
```

**Dos capas, y hay que entenderlas separadas:**

| Capa | Pregunta | Fuente | Cuándo cambia |
|---|---|---|---|
| **Estructural** (`Abase`) | ¿dónde está el inmueble? | DEM, OSM, WorldCover, FIRMS | cuando se regenera el dataset |
| **Detonante** (`mult`) | ¿cuándo se activa? | NASA POWER / Open-Meteo | con la fecha elegida |

**El `clamp01` final es importante:** una manzana con `Abase = 0,95` en un evento extremo (`mult = 1,4`) quedaría en 1,33 sin el clamp. Se satura en 1,0. La saturación es intencional, pero significa que **el clima pierde capacidad de discriminación** justo en las manzanas más peligrosas: todas las que están por encima de 0,71 de amenaza base terminan empatadas en 1,0 cuando el multiplicador es 1,4.

---

## 7 · Etapa 4 · Vulnerabilidad física (Vf)

```ts
Vf = clamp01( 0,45·clamp01(material)
            + 0,30·(informal ? 1 : 0)
            + 0,25·factorPisos(pisos, amenaza_tipo) )
```

### 7.1 Pesos y justificación

| Componente | Peso | Por qué |
|---|---|---|
| `material` | **0,45** | es lo que determina si la pared resiste el agua y el empuje |
| `informal` | **0,30** | sin permisos ni supervisión técnica: no cumple norma sísmica ni de drenaje |
| `pisos` | **0,25** | interacción con la amenaza (ver tabla) |

### 7.2 `factorPisos` — la tabla completa

La misma altura vale distinto según la amenaza. Es el detalle más fino del modelo:

| Pisos | Inundación | Deslizamiento | Incendio |
|---|---|---|---|
| 1 | **1,00** | 0,60 | 0,70 |
| 2 | 0,50 | 0,80 | 0,50 |
| ≥3 | 0,20 | **1,00** | 0,50 |

**La lógica, en palabras:**

- **Inundación:** una casa de un piso no tiene dónde refugiarse → 1,00. Un tercer piso ya está por encima del nivel del agua → 0,20. **La altura protege.**
- **Deslizamiento:** más pisos = más peso sobre la ladera → 1,00. Una casa de un piso carga menos → 0,60. **La altura agrava.**
- **Incendio:** no depende de la altura; un piso es más vulnerable (sin vía de escape vertical) → 0,70; dos o más, 0,50.

Este es el mejor ejemplo de que el motor **no aplica una fórmula única**: la misma variable cambia de signo según la amenaza.

> ⚠️ **Trampa de implementación.** El `return` final de `factorPisos` es el de incendio. Si se agrega una amenaza nueva y se olvida su rama, **heredará los valores de incendio en silencio**. Ver §27.1.

### 7.3 Nota sobre los datos de entrada

En los datos reales, `material` **no existe en el censo**. El pipeline lo deriva así:

```
material = 0,35·((6 − estrato)/5) + 0,25·ipm + 0,15·(sin alcantarillado)
         + 0,10·(sin acueducto) + 0,15·max(vivienda precaria DANE, precaria OSM)
```

Es decir: **`material` es una función de la pobreza.** Consecuencia directa: `Vf` y `Vs` **no son independientes por diseño** (correlación medida: 0,52). Eso explica por qué el slider `fisica` casi no mueve el ranking (§24.2).

Y `pisos`: **98,4 %** de las manzanas (7.688 de 7.812) usan proxy DANE, que solo produce tres valores (1, 2 o 4). Solo 124 manzanas tienen `building:levels` real de OSM.

**Cómo decirlo:** *"nuestra vulnerabilidad física es un proxy construido sobre el censo; el siguiente paso es medirla con imágenes satelitales."*

---

## 8 · Etapa 5 · Vulnerabilidad social (Vs)

```ts
hacinamiento = clamp01(personas / max(1, hogares) / 6)     // 6 personas por hogar = 1,0
Vs = clamp01( 0,35·clamp01(ipm)
            + 0,25·clamp01(dependientes)
            + 0,20·hacinamiento
            + 0,20·clamp01((6 − estrato)/5) )
```

| Componente | Peso | Por qué |
|---|---|---|
| `ipm` | **0,35** | pobreza multidimensional: la mejor proxy disponible de capacidad de recuperación |
| `dependientes` | **0,25** | niños y mayores no se autoevacúan |
| `hacinamiento` | **0,20** | más personas por vivienda = más exposición simultánea |
| `estrato` | **0,20** | `(6 − estrato)/5`: estrato 1 → 1,0; estrato 6 → 0 |

**Por qué el estrato entra aparte del IPM:** el IPM mide carencias del hogar; el estrato mide el entorno construido y la capacidad de pago. Se solapan, pero no son lo mismo. Que se solapen es también la razón de que la correlación Vf-Vs sea alta.

**Detalle:** el divisor 6 del hacinamiento es un umbral, no un dato. 6 personas por hogar se considera hacinamiento crítico en la literatura de vivienda. Si se cambia, cambia Vs en todas las manzanas.

**Orden de los clamps:** cada componente se clampea a `[0,1]` **antes** de multiplicar por su peso, y el resultado se clampea otra vez. Eso evita que un dato fuera de rango (un IPM de 1,8, un estrato de 0) infle varias veces su contribución.

---

## 9 · Etapa 6 · Score y nivel

```ts
score = 100 · clamp01(A) · ( w·clamp01(Vf) + (1−w)·clamp01(Vs) )
w = pesos.fisica   (por defecto 0,50)
```

### 9.1 La fórmula y sus consecuencias algebraicas

**Es un producto, no una suma.** Eso tiene tres consecuencias que hay que conocer:

| # | Consecuencia | Implicación |
|---|---|---|
| 1 | `A = 0 → score = 0` | una manzana sin amenaza **nunca** tiene riesgo, por vulnerable que sea. Es intencional |
| 2 | `score ≤ 100·A` | **solo puede ser crítico (≥75) quien tenga A ≥ 0,75** |
| 3 | `V = 0 → score = 0` | sin vulnerabilidad tampoco hay riesgo: una bodega de concreto sobre un arroyo da 0 |

**La consecuencia 2 es la más importante y la menos evidente:**

> **La vulnerabilidad solo puede degradar el nivel. Nunca puede promoverlo.**

Verificado empíricamente en los datos reales: de 270 manzanas críticas, **la de menor A tiene 0,788**; ninguna con A < 0,75 llega a crítico. Y de las 1.768 manzanas con A ≥ 0,75, solo 270 son críticas (15,3 %): el resto se queda en `alto` porque su vulnerabilidad es baja.

Para decirlo con números: con A = 0,80, se necesita **V ≥ 0,9375** para tocar 75. Es decir, un barrio de estrato 6 con material sólido sobre un arroyo no es crítico, aunque esté sobre el arroyo.

**Cómo decirlo en el pitch:** *"la amenaza fija el techo del riesgo; la vulnerabilidad decide cuánto de ese techo se alcanza."*

### 9.2 Umbrales de nivel

| Nivel | Condición | Color |
|---|---|---|
| `bajo` | score < 25 | `#2dd4a7` verde |
| `medio` | 25 ≤ score < 50 | `#facc15` amarillo |
| `alto` | 50 ≤ score < 75 | `#fb923c` naranja |
| `critico` | score ≥ 75 | `#ef4444` rojo |

Los cortes son **cuartos de 100**: no salen de un análisis de distribución, son una escala de presentación. Eso hay que decirlo: `crítico` significa "en el cuarto superior de la escala", no "probabilidad de colapso".

### 9.3 Factor dominante

```ts
dominante = (w·Vf ≥ (1−w)·Vs) ? 'fisica' : 'social'
```

Se muestra en el panel del inmueble. Es útil pedagógicamente, pero **no cambia ninguna decisión**: no entra en el árbol de reglas. Es información, no lógica. Si un jurado pregunta "¿y esto para qué sirve?", la respuesta es: para que el equipo sepa si la intervención debe ser de obra o de acompañamiento social.

### 9.4 Desglose (`Riesgo.detalle`)

Cada componente guarda su contribución **antes del clamp**, para poder mostrar la fórmula con números reales:

```ts
detalle: {
  fisica: { material: 0.18, informalidad: 0.30, pisos: 0.25 },
  social: { pobreza: 0.105, dependientes: 0.10, hacinamiento: 0.133, estrato: 0.20 }
}
```

Si la suma supera 1, el `detalle` **no cuadra** con el valor mostrado (por el clamp). Es un detalle de presentación a cuidar: si el jurado suma los componentes y le da más que el total, hay que poder explicar el clamp.

---

## 10 · Etapa 7 · Normalización relativa

**Solo en `pulido/luis`.** Se activa con `vulnerabilidad: 'relativa'`.

```ts
normalizadorRelativo(data):
  expuestos = data.filter(i => i.amenaza_tipo !== 'ninguna')
  vf = expuestos.map(vulnerabilidadFisica).sort()
  vs = expuestos.map(vulnerabilidadSocial).sort()
  return {
    Vf: v => rangoMedio(vf, v),   // percentil con empates
    Vs: v => rangoMedio(vs, v),
  }
```

### 10.1 Por qué existe

Con datos agregados por manzana, los promedios **comprimen** los valores absolutos: Vf medio es 0,32 y Vs medio 0,46. Con V ≈ 0,39, el score máximo alcanzable es ≈ 39 → **dos críticos en toda la ciudad** con el modelo absoluto.

Fue la solución al problema real de que el modelo, con datos de manzana, producía un mapa casi sin rojos.

### 10.2 Qué cambia exactamente

| | Absoluto (`main`) | Relativo (`pulido/luis`) |
|---|---|---|
| Vf medio | 0,32 | 0,50 (uniforme por construcción) |
| Vf máximo | 0,94 | 1,00 |
| Varianza de `log V` | 0,059 | **0,658** |
| Aporte de A a la varianza del score | **71 %** | 28 % |
| Aporte de V | 29 % | **72 %** |
| **Críticos (datos reales)** | **2** | **270** |

**Lectura honesta:** el percentil **no calibra** el modelo; cambia su escala para que el reparto de niveles sea utilizable. Es una decisión defendible (dice "qué es peor *dentro de esta ciudad*"), pero tiene dos costos:

1. **El conteo de críticos depende de la normalización**, no de una medición. Con los mismos datos y otro criterio, pasas de 2 a 270.
2. **No es comparable entre ciudades ni entre corridas** con distinto universo de inmuebles: si entra un barrio nuevo, cambian todos los percentiles.

**La normalización se calcula sobre el dataset completo, no sobre el filtrado.** Es deliberado: filtrar por amenaza no debe mover los puntajes.

> ⚠️ **Deuda de documentación.** Este mecanismo no está explicado en el README ni en `FUENTES.md`. Cuando el jurado pregunte "¿de dónde salen 270?", la respuesta tiene que estar escrita, no improvisada.

---

## 11 · Etapa 8 · Agregación por zona

Se agrupa por `barrio`. Cada `Zona` tiene 24 campos:

| Campo | Cómo se calcula | Ojo con |
|---|---|---|
| `barrio`, `localidad` | del primer inmueble | `localidad` toma la del primero, no la moda |
| `n` | total de inmuebles | incluye `'ninguna'` |
| `expuestos` | inmuebles con amenaza ≠ ninguna | — |
| `personas` | Σ personas (todos) | — |
| `personasExpuestas` | Σ personas (expuestos) | — |
| `amenazaDominante` | argmax de **Σ score** por tipo | pondera por gravedad, no por conteo |
| `A`, `Vf`, `Vs` | media **solo de expuestos** | si no hay expuestos → 0 |
| `informal` | fracción de expuestos informales | denominador = expuestos |
| `scoreMedio` | media de **todos**, incluidos los de score 0 | **se diluye con las manzanas sin amenaza** |
| `niveles` | conteo por nivel, **todos** | el `bajo` incluye las `'ninguna'` |
| `personasRiesgo` | Σ (score/100 × personas), **todos** | **método de orden del ranking** |
| `orden` | posición tras ordenar por `personasRiesgo` desc | 1 = primera |
| `costo` | Σ costo por inmueble | en millones de COP |
| `reubicados` | Σ hogares en medida reubicar | hogares, no inmuebles |
| `puntuales` | críticos mitigados dentro de zonas vigilar/comunicar | — |
| `eficiencia` | (reducción de personasRiesgo) / costo × 1.000 | reducción por cada 1.000 M |
| `medida`, `razon` | de `decidirMedida` | — |
| `scoreMedioDespues`, `nivelesDespues` | tras aplicar el plan | solo si `enPlan` |

### 11.1 El criterio de prioridad

```ts
personasRiesgo = Σ (score / 100) × personas
```

**Es un "número de personas-equivalentes en riesgo".** Una manzana con score 100 y 4 personas vale lo mismo que una con score 25 y 16 personas.

**Por qué este criterio y no otro:**

| Alternativa | Problema |
|---|---|
| Σ score | premia número de manzanas, no de personas |
| Conteo de críticos | ignora a las miles de personas en `alto` |
| Σ personas | ignora la gravedad |
| **Σ (score × personas)** | combina volumen y gravedad; es aditivo y explicable |

**Cómo explicarlo:** *"ordenamos por personas en riesgo, no por barrio más visible ni por el caso más dramático."*

### 11.2 Dos efectos de dilución que hay que conocer

1. `scoreMedio` promedia con las manzanas `'ninguna'` (score 0). Una zona con 10 manzanas expuestas muy graves y 90 sin amenaza aparece con score medio bajo.
2. `niveles.bajo` cuenta las `'ninguna'` como bajas. Si se muestra "X manzanas en nivel bajo", incluye las que no tienen amenaza.

Ninguno afecta la decisión (que usa `personasRiesgo` y `niveles.critico`), pero sí la lectura del panel.

---

## 12 · Etapa 9 · Decisión de medida

`decidirMedida(z: ResumenZona): Decision` — árbol de reglas **en orden estricto**. La primera que se cumple, gana.

### 12.1 El árbol completo

| # | Condición | Medida | Razón generada |
|---|---|---|---|
| 1 | `amenazaDominante === 'ninguna'` | **vigilar** | "No tiene amenaza importante registrada: basta con monitoreo periódico." |
| 2 | `A < 0,30` | **vigilar** | "La amenaza de {tipo} es baja: basta con monitoreo periódico y revisarla en la próxima temporada de lluvias." |
| 3 | `deslizamiento` ∧ `A ≥ 0,70` ∧ (`informal ≥ 0,35` ∨ `fraccionCritica ≥ 0,30`) | **reubicar** | "Ladera muy inestable y {X}% de las viviendas son informales: una obra no garantiza la seguridad…" |
| 4 | `inundación` ∧ `A ≥ 0,85` ∧ `informal ≥ 0,50` | **reubicar** | "Viviendas informales ({X}%) en la orilla del arroyo o del río: se reubican los hogares en riesgo crítico…" |
| 5 | `A ≥ 0,55` | **mitigar** | "Amenaza {palabra} de {tipo} sobre {quién}: hay que bajar el peligro en la fuente con {acción}." |
| 6 | `Vs ≥ Vf` ∨ `Vs ≥ 0,45` | **comunicar** | "Amenaza media de {tipo} sobre hogares vulnerables: una obra no se justifica, pero sí alerta temprana, simulacros…" |
| 7 | (resto) | **vigilar** | "Amenaza media y viviendas y hogares poco vulnerables: seguimiento y revisión." |

### 12.2 Observaciones sobre el diseño del árbol

**a) Incendio nunca produce `reubicar`.** No hay regla de reubicación para incendio: solo existe para deslizamiento (3) e inundación (4). Es conceptualmente correcto —no se reubica a nadie por riesgo de incendio de vegetación; se despeja el lote— pero significa que **el 100 % de las zonas con amenaza dominante incendio reciben `mitigar` o menos**.

**b) La regla 5 (`A ≥ 0,55`) es la que decide casi todo.** Es la más laxa y la más usada. Cualquier zona con amenaza alta y sin informalidad extrema va a mitigar.

**c) `fraccionCritica` solo aparece en la regla 3.** Es la fracción de manzanas críticas sobre expuestas. En deslizamiento puede sustituir a la informalidad: *"o hay mucha informalidad, o ya hay muchos críticos"*.

**d) `pesoFisica` entra en la razón, no en la decisión.** La regla 5 usa el peso solo para elegir el texto ("viviendas frágiles" vs "hogares muy vulnerables"). **Mover el slider no cambia la medida de ninguna zona.**

**e) Las reglas son acumulativas hacia abajo.** Un `A = 0,90` con informalidad 0,40 en inundación **no** reubica (exige ≥ 0,50): cae a la regla 5 y mitiga. Ese umbral de 0,50 es la frontera más discutible del motor.

### 12.3 `palabraAmenaza(A)`

| A | Palabra |
|---|---|
| ≥ 0,75 | "muy alta" |
| ≥ 0,55 | "alta" |
| ≥ 0,30 | "media" |
| < 0,30 | "baja" |

Y `ACCION_MITIGAR` — la obra física concreta:

| Amenaza | Acción |
|---|---|
| inundación | canalización y limpieza del arroyo, elevación de viviendas |
| deslizamiento | muros de contención, drenajes y manejo de aguas en la ladera |
| incendio | limpieza de lotes con vegetación y franjas cortafuego |

Estas tres cadenas son **el único lugar del motor donde se nombra una obra real**. Todo lo demás son números. Si se cambian, cambia lo que el jurado lee.

---

## 13 · Etapa 10 · Medida por inmueble

La zona tiene una medida, pero **no todos los inmuebles de la zona reciben lo mismo**:

```ts
medidaInmueble(e, z):
  si e.amenaza_tipo === 'ninguna'                    → 'vigilar'
  si z.medida === 'reubicar':
      reubicable = e.nivel === 'critico' && (e.informal || e.A >= 0,80)
      → reubicable ? 'reubicar' : 'mitigar'
  si (z.medida === 'vigilar' || z.medida === 'comunicar') && e.nivel === 'critico'
      → 'mitigar'                                   // mitigación puntual
  → z.medida
```

### 13.1 Las dos excepciones

**Excepción 1 — reubicación selectiva.** Una zona en `reubicar` no reubica todo: solo los **críticos que además son informales o tienen A ≥ 0,80**. El resto se mitiga. **Es la regla más importante del motor en términos de costo:** reubicar cuesta 180 M por hogar, mitigar 6 M. Sin esta excepción, una zona en reubicación costaría 30 veces más.

**Excepción 2 — mitigación puntual.** Un crítico nunca queda solo vigilado. Si la zona es `vigilar` o `comunicar` pero hay críticos dentro, esos críticos reciben mitigación. Se cuentan en `z.puntuales` y se añaden a la razón:

> "Además, los N casos críticos reciben mitigación puntual: ningún crítico queda solo vigilado."

**Esta excepción es la que impide que el motor produzca el resultado absurdo de "zona en vigilancia con 5 manzanas críticas".**

### 13.2 Caso borde manejado

Si una zona quedó en `reubicar` pero **ningún** inmueble cumple el criterio (p. ej. A subió por clima), se añade a la razón:

> "Hoy ningún caso cumple el criterio de reubicación (crítico e informal o en amenaza muy alta), así que se protege toda la zona con obras."

Sin ese texto, el panel diría "Reubicar" sin reubicar a nadie. **Es un detalle de honestidad que conviene mostrar en el pitch.**

---

## 14 · Etapa 11 · Costo

```ts
z.costo += COSTO_UNITARIO[medida] × max(1, hogares)
```

| Medida | COP por hogar | Justificación declarada |
|---|---|---|
| `reubicar` | **180 M** | vivienda de interés social + traslado (~150 SMMLV) |
| `mitigar` | **6 M** | obra colectiva prorrateada por hogar beneficiado |
| `comunicar` | **0,15 M** | alerta temprana, simulacros, plan comunitario |
| `vigilar` | **0,02 M** | seguimiento |

**Cuatro decisiones de diseño que hay que saber:**

1. **Se cobra por hogar, no por inmueble.** En datos reales, una manzana tiene ~39 hogares de media. En la semilla, cada punto es un inmueble con pocos hogares. Cambiar de dataset cambia el costo del plan por un factor de decenas.
2. **`max(1, hogares)` evita costo cero.** Un inmueble con 0 hogares no es gratis: cuesta como uno.
3. **Los costos son referenciales.** No vienen de un presupuesto oficial ni de una licitación. Pimienta aún no los ha contrastado.
4. **La estructura de costos domina el resultado del presupuesto.** Reubicar cuesta 30× mitigar y 1.200× vigilar. Por eso una sola zona en reubicación puede consumir todo el presupuesto (§23.3, Villa del Mar).

---

## 15 · Etapa 12 · Presupuesto

### 15.1 Cómo se fija

```ts
costoTotal = evaluar(data, { presupuesto: Infinity }).totales.costoPlan   // costo del plan completo
presupuesto = costoTotal × pct / 100                                      // pct = slider, 25 % por defecto
```

Es decir: **el slider no es un monto en pesos, es un porcentaje del plan completo.** El monto se recalcula cada vez que cambian los datos, los pesos o el clima. Es una decisión de diseño importante: el usuario no necesita saber cuánto cuesta la ciudad para decidir qué proporción intervenir.

### 15.2 La regla de asignación (versión correcta, `pulido/luis`)

```ts
let gastado = 0
for (const z of zonas) {                      // zonas ya ordenadas por prioridad
  if (z.medida === 'vigilar' && z.puntuales === 0) continue   // no consume
  if (gastado + z.costo > presupuesto) break                  // ← BREAK, no continue
  z.enPlan = true
  gastado += z.costo
}
```

**Tres propiedades que se derivan de usar `break` en vez de `continue`:**

| Propiedad | Por qué importa |
|---|---|
| **Orden estricto** | si la zona #5 no cabe, no se financia la #6. El orden del ranking se respeta |
| **Monotonía** | más presupuesto nunca da menos críticos resueltos |
| **Reproducibilidad** | el resultado no depende de la "suerte" de tener zonas baratas al final |

### 15.3 El bug de `main`

En `main` la condición es un `if` **sin `break`**:

```ts
if (gastado + z.costo <= presupuesto) { z.enPlan = true; gastado += z.costo }
```

Consecuencia medida: con $20.000 M en la semilla, **se financian las zonas #22, #23, #25 y #30 mientras quedan fuera las #8 a #21**. El motor salta las caras y financia las baratas, contradiciendo el README ("hasta agotarlo") y rompiendo la monotonía.

**Por qué es grave en un pitch:** un jurado que pregunte "¿y si le doy más plata?" puede recibir *menos* críticos resueltos. Está corregido en `pulido/luis`, pero **la corrección tiene que llegar a `main`**.

### 15.4 Zonas que no consumen

`vigilar` con `puntuales === 0` no consume presupuesto y se salta. Pero **tampoco entra en el plan** (`enPlan = false`), lo que no cambia nada porque vigilar no modifica el riesgo. Efecto secundario: no aparecen contadas en `zonasEnPlan`.

---

## 16 · Etapa 13 · Antes / después

```ts
aplicarMedida(f, medida, tipo):
  reubicar  → A' = clamp01(A × 0,05)                       // −95 % de exposición
  mitigar   → A' = clamp01(A × (1 − RED[tipo])); Vf' = Vf × 0,85
  comunicar → Vs' = Vs × 0,60                              // −40 %
  vigilar   → sin cambio
  (si tipo === 'ninguna' → sin cambio, siempre)
```

### 16.1 Tabla de efectos

| Medida | Factor | Reducción | Justificación declarada |
|---|---|---|---|
| **Reubicar** | A | **−95 %** | la familia sale; el lote pasa a zona de protección |
| **Mitigar · inundación** | A | **−55 %** | canalización, limpieza de arroyo, elevación |
| **Mitigar · deslizamiento** | A | **−45 %** | muros de contención, drenajes, revegetalización |
| **Mitigar · incendio** | A | **−60 %** | limpieza de lotes, franjas cortafuego |
| **Mitigar** (todas) | Vf | **−15 %** | refuerzo estructural asociado a la obra |
| **Comunicar** | Vs | **−40 %** | alerta temprana, simulacros, plan comunitario |
| **Vigilar** | — | 0 % | solo seguimiento |

### 16.2 Observaciones

- **Los efectos son sobre el factor, no sobre el score.** Como el score es multiplicativo, una reducción del 55 % en A produce una reducción del 55 % en el score. Es lineal en A, no en el score final.
- **`reubicar` no reduce Vs.** La familia reubicada sigue siendo pobre; deja de estar expuesta. Es conceptualmente correcto y hay que saberlo: **la reubicación no "arregla" la vulnerabilidad, la saca del mapa de riesgo.**
- **`mitigar` reduce Vf además de A** (el −15 %). Es un supuesto optimista: la obra de drenaje no refuerza la casa. Está declarado, pero es discutible.
- **El orden de los factores importa poco** porque el clamp final absorbe. Pero en valores extremos, `clamp01(A×0,05)` sobre 1,0 da 0,05, no 0.
- **No hay efecto de sinergia.** Dos medidas sobre el mismo inmueble no se combinan: cada uno recibe exactamente una.
- **El riesgo residual nunca llega a cero** salvo reubicación. Es lo correcto: un plan completo baja el riesgo a la mitad, no lo elimina.

### 16.3 El score después

```ts
scoreDespues = z.enPlan ? scoreDe(f', pesos) : score
nivelDespues = nivelDe(scoreDespues)
```

**Si la zona no entra en el plan, el inmueble queda idéntico.** No hay efecto parcial.

---

## 17 · Etapa 14 · Métricas de resultado

`ResultadoPlan.totales` tiene 13 campos. Son **las cifras del pitch**:

| Campo | Definición exacta | Cómo usarlo |
|---|---|---|
| `inmuebles` | total | "7.812 manzanas" |
| `expuestos` | con amenaza ≠ ninguna | "5.630 expuestas" |
| `nivelesAntes` | conteo por nivel, todos | — |
| `nivelesDespues` | idem, después | — |
| `criticosAntes` | `nivelesAntes.critico` | "270 críticas" |
| `criticosQueBajan` | críticos antes que **no** son críticos después | "56 salen de crítico" |
| `criticosDespues` | `nivelesDespues.critico` | "quedan 214" |
| `personasCriticasAntes` | Σ personas de los críticos antes | "29.107 personas" |
| `personasQueBajan` | Σ personas de los que bajan | "6.339 personas" |
| `costoPlan` | lo realmente gastado | "$204.701 M" |
| `zonasEnPlan` | zonas financiadas | "8 zonas" |
| `personasRiesgoAntes` | Σ zonas.personasRiesgo | "239.169" |
| `personasRiesgoDespues` | Σ (score'/100 × personas) | "206.415" |

### 17.1 Las tres métricas que hay que saber distinguir

| Métrica | Pregunta que responde | Valor (25 %, datos reales) |
|---|---|---|
| `criticosQueBajan` | ¿cuántas **manzanas** dejan de ser críticas? | 56 de 270 |
| `personasQueBajan` | ¿cuántas **personas** dejan de estar en crítico? | 6.339 |
| `personasRiesgo` | ¿cuánto bajó el **riesgo total ponderado**? | −13,7 % |

**No son intercambiables.** 56 manzanas pueden ser 6.339 personas o 500, según dónde estén. En el pitch conviene usar **personas** (más humano) y **críticos** (más concreto), y reservar `personasRiesgo` para la comparación entre presupuestos.

### 17.2 Eficiencia por zona

```ts
eficiencia = (personasRiesgo − personasRiesgoSiSeEjecuta) / costo × 1.000
```

Reducción de personas-equivalentes por cada 1.000 millones invertidos. Ordena las zonas por "retorno", y es el argumento más fuerte para un economista. **Hoy se calcula pero no se usa para decidir** — el orden es por `personasRiesgo`. Es una decisión defendible (prioriza gente, no eficiencia), pero deja un campo sin usar que un jurado puede señalar.

---

## 18 · Etapa 15 · Financiamiento mixto

`financiar(r)` reparte el costo de **las zonas en el plan** según la mezcla de cada medida.

### 18.1 Mezcla por medida

| Medida | Fuente | Tipo | % |
|---|---|---|---|
| **mitigar** | Contribución de valorización | beneficiarios | 30 % |
| | Crédito de banca de desarrollo (BID, FDN, CAF) | multilateral | 35 % |
| | Fondo Distrital de Gestión del Riesgo | público | 20 % |
| | APP, operador de alcantarillado y gremios | privado | 15 % |
| **reubicar** | Subsidio familiar de vivienda (nación y Distrito) | público | **50 %** |
| | Cajas de compensación | privado | 20 % |
| | Constructoras VIS y ahorro del hogar | privado | 15 % |
| | Fondo Adaptación y cooperación | multilateral | 15 % |
| **comunicar** | Aseguradoras, operadores móviles y RSE | privado | 70 % |
| | Distrito (simulacros, gestores) | público | 30 % |
| **vigilar** | Fondo Distrital de Gestión del Riesgo | público | **100 %** |

### 18.2 Indicador de beneficio

```ts
BENEFICIO_POR_PESO = 4
perdidasEvitadas = total × 4
```

Referencia declarada: NIBS 2019 y Banco Mundial *Lifelines 2019* — cada $1 invertido en mitigación evita ≈ $4 en pérdidas. **Se usa el valor conservador** (hay literatura que dice 6).

### 18.3 Lo que hay que decir

**Los porcentajes son una propuesta del equipo, no compromisos de ninguna entidad.** El propio código lo dice. Y el 4× es un promedio internacional de infraestructura, no de vivienda informal en Barranquilla: aplicarlo al plan completo es un supuesto fuerte.

**Cómo presentarlo:** *"con nuestros supuestos, el 28 % de la inversión saldría del presupuesto público; el resto, de valorización, banca y privados."*

---

## 19 · Etapa 16 · Alertas tempranas

### 19.1 Regla

```ts
nivelAlerta(mult):
  mult ≥ 1,30 → 'roja'
  mult ≥ 1,15 → 'naranja'
  si no       → null
```

### 19.2 Construcción

```
por cada amenaza con mult ≥ 1,15:
  filtrar inmuebles de esa amenaza con nivel 'alto' o 'critico'
  agrupar por barrio → { personas, criticos, altos }
  ordenar por críticos desc, luego personas desc
  personas = Σ personas de esos barrios
  mensaje = plantilla fija
```

Plantilla actual:

```
ALERTA {NIVEL} por {amenaza}. Barrios: {6 primeros} y N más. {RECOMENDACION} Emergencias: línea 123.
```

### 19.3 Los tres textos fijos

| Amenaza | Recomendación |
|---|---|
| inundación | "No cruce arroyos ni calles con corriente, suba enseres y documentos, y esté atento a la orden de evacuación." |
| deslizamiento | "Revise grietas en muros y terreno, evite estar bajo taludes y, si oye crujidos o ve grietas nuevas, salga y avise." |
| incendio | "No queme basura ni maleza, mantenga despejados los lotes y avise de inmediato si ve humo." |

### 19.4 Limitaciones conocidas

1. **El mensaje no incluye el número de personas**, aunque `Alerta.personas` está calculado.
2. **El mensaje no incluye la fecha** salvo que se pase `fechaTexto` (por defecto vacío).
3. **La recomendación no conoce la medida del plan.** El Bosque (`mitigar`, 18 críticas) y Villa del Mar (`reubicar`, 57 % informal, 31 críticas) reciben **exactamente el mismo texto**. La conclusión más importante del motor —hay que sacar gente— **no se emite**.
4. **Es un prototipo explícito:** el código dice "no envía mensajes".
5. **No hay deduplicación ni cooldown.** Si se conecta a un bot sin historial, puede enviar la misma alerta N veces al día.

---

## 20 · Ajuste climático (transversal)

`src/model/clima.ts` no es una etapa del pipeline: es un **modificador de A** que se inyecta en la etapa 3.

### 20.1 De la serie cruda a los índices

```
lluvia1[i]  = max(0, lluvia[i])
lluvia3[i]  = Σ lluvia1[i-2 .. i]          (ventana móvil de 3 días)
lluvia30[i] = Σ lluvia1[i-29 .. i]
diasSecos[i]= racha de días con lluvia1 < 1 mm
tmax, hr    = series con relleno hacia adelante
orden.*     = cada serie ordenada, para percentiles
```

### 20.2 Índices por amenaza

| Amenaza | Índice (0-1) | Lógica |
|---|---|---|
| **Inundación** | `0,75·p3 + 0,25·p30` | arroyos: crecientes súbitas por lluvia intensa de los últimos días |
| **Deslizamiento** | `0,60·p30 + 0,40·p3` | ladera: suelo saturado por lluvia acumulada, detonado por lluvia reciente |
| **Incendio** | `0,45·pSeco + 0,30·pT + 0,25·(1−pH)` | racha seca, calor y aire seco |

donde `pX` es el **percentil de rango medio** de ese día contra los 9.462 días de la serie completa (2001-01-01 → 2026-11-27, NASA POWER).

### 20.3 Multiplicador

```ts
MULT_MIN = 0,6 · MULT_MAX = 1,4
mult = 0,6 + 0,8 × índice
```

| Índice | Multiplicador | Lectura |
|---|---|---|
| 0,0 | 0,60 | clima muy favorable: la amenaza se reduce 40 % |
| 0,5 | **1,00** | año típico: sin ajuste |
| 1,0 | 1,40 | evento extremo: la amenaza sube 40 % |

**El índice 0,5 = ×1 es elegante:** el percentil mediano no altera nada, y la desviación respecto a la mediana es el ajuste. Es la parte más limpia de todo el motor.

### 20.4 Modos de la UI

| Modo | Qué hace | Uso |
|---|---|---|
| `base` | sin clima (mult = 1) | estado del territorio |
| `mes` | climatología mensual | "¿qué esperar en mayo?" |
| `fecha` | escenario de un día | "¿qué pasó el 12 de septiembre?" |
| `peor` | `peorAguacero()` | simulación para el demo |

### 20.5 Limitación fundamental

**La serie es de un solo punto geográfico.** MERRA-2 tiene ~50 × 60 km: una celda cubre toda Barranquilla. Por eso `mult` es **un escalar por amenaza** y las 7.812 manzanas reciben el mismo. **El clima no aporta información espacial:** solo responde *cuándo*, nunca *dónde*.

Y NASA POWER publica con ~10 días de rezago: en su estado actual, el motor alerta sobre lluvia **que ya cayó**. De ahí la necesidad de Open-Meteo (ver `docs/arquitectura-demo.md`, §8).

---

## 21 · Tabla maestra de constantes

Todo lo que se puede ajustar, con su valor y su ubicación:

| Constante | Valor | Archivo | Efecto si cambia |
|---|---|---|---|
| `PESOS_DEFAULT.fisica` | 0,50 | `risk.ts` | reparto Vf/Vs |
| `factorPisos` (3×3) | 1,0/0,5/0,2 … | `risk.ts` | interacción altura-amenaza |
| peso `material` | 0,45 | `risk.ts` | Vf |
| peso `informal` | 0,30 | `risk.ts` | Vf |
| peso `pisos` | 0,25 | `risk.ts` | Vf |
| peso `ipm` | 0,35 | `risk.ts` | Vs |
| peso `dependientes` | 0,25 | `risk.ts` | Vs |
| peso `hacinamiento` | 0,20 | `risk.ts` | Vs |
| peso `estrato` | 0,20 | `risk.ts` | Vs |
| divisor hacinamiento | 6 | `risk.ts` | Vs |
| umbral `bajo` | 25 | `risk.ts` | conteos |
| umbral `alto` | 50 | `risk.ts` | conteos |
| umbral `crítico` | 75 | `risk.ts` | **conteo estrella** |
| umbral `A` vigilar | 0,30 | `measures.ts` | medida |
| umbral `A` mitigar | 0,55 | `measures.ts` | medida |
| umbral `A` reubicar inundación | 0,85 | `measures.ts` | medida |
| umbral informalidad reubicar | 0,50 | `measures.ts` | medida |
| umbral `A` reubicar deslizamiento | 0,70 | `measures.ts` | medida |
| umbral informalidad deslizamiento | 0,35 | `measures.ts` | medida |
| umbral fracción crítica | 0,30 | `measures.ts` | medida |
| criterio reubicar por inmueble | `A ≥ 0,80` | `prioritize.ts` | costo |
| reducción A mitigar | 0,55/0,45/0,60 | `measures.ts` | antes/después |
| reducción Vf mitigar | 0,15 | `measures.ts` | antes/después |
| reducción Vs comunicar | 0,40 | `measures.ts` | antes/después |
| reducción A reubicar | 0,95 | `measures.ts` | antes/después |
| costo reubicar | 180 M/hogar | `measures.ts` | **costo total** |
| costo mitigar | 6 M/hogar | `measures.ts` | **costo total** |
| costo comunicar | 0,15 M/hogar | `measures.ts` | costo total |
| costo vigilar | 0,02 M/hogar | `measures.ts` | costo total |
| `MULT_MIN` / `MULT_MAX` | 0,6 / 1,4 | `clima.ts` | ajuste climático |
| umbral alerta naranja | 1,15 | `alertas.ts` | alertas |
| umbral alerta roja | 1,30 | `alertas.ts` | alertas |
| `BENEFICIO_POR_PESO` | 4 | `financiamiento.ts` | pérdidas evitadas |
| presupuesto por defecto | 25 % | `App.tsx` | plan |

---

## 22 · Ejemplo numérico completo

**Inmueble:** material 0,40 · informal sí · 1 piso · estrato 1 · 35 hogares · 140 personas · IPM 0,30 · dependientes 0,40 · amenaza inundación 0,80 · sin clima.

### Paso 1 · Amenaza

```
Abase = 0,80     mult = 1,00     A = 0,80
```

### Paso 2 · Vulnerabilidad física

```
material     = 0,45 × 0,40 = 0,180
informalidad = 0,30 × 1    = 0,300
pisos        = 0,25 × 1,00 = 0,250   (1 piso en inundación → 1,00)
Vf = 0,730
```

### Paso 3 · Vulnerabilidad social

```
hacinamiento = 140 / 35 / 6 = 0,667
pobreza      = 0,35 × 0,30 = 0,105
dependientes = 0,25 × 0,40 = 0,100
hacinamiento = 0,20 × 0,667 = 0,133
estrato      = 0,20 × ((6−1)/5) = 0,200
Vs = 0,538
```

### Paso 4 · Score

```
score = 100 × 0,80 × (0,5 × 0,730 + 0,5 × 0,538)
      = 100 × 0,80 × 0,634
      = 50,7   →  nivel ALTO
```

### Paso 5 · La comprobación que importa

**A = 0,80 y el resultado es `alto`, no `crítico`.** Para llegar a 75 con A = 0,80 haría falta V ≥ 0,9375. Este inmueble está por debajo por su vulnerabilidad, no por su amenaza.

**Eso es exactamente lo que hay que poder explicar:** *"tiene amenaza muy alta, pero no es crítico porque su vulnerabilidad no es extrema."*

### Paso 6 · Efecto de mitigar

```
A' = 0,80 × (1 − 0,55) = 0,360
Vf' = 0,730 × 0,85     = 0,621
score' = 100 × 0,36 × (0,5×0,621 + 0,5×0,538) = 20,9  →  nivel BAJO
```

**De 50,7 a 20,9: baja dos niveles.** Costo: 6 M × 35 hogares = **210 M COP**.

### Paso 7 · Efecto de reubicar

```
A' = 0,80 × 0,05 = 0,040
score' = 100 × 0,04 × 0,634 = 2,5  →  nivel BAJO
```

Costo: 180 M × 35 hogares = **6.300 M COP**. **30 veces más caro para bajar de 20,9 a 2,5.** Ese es, en una línea, el argumento de por qué el motor solo reubica cuando la obra no sirve.

---

## 23 · Casos reales verificados

Con los 7.812 datos reales y el 25 % del presupuesto ($204.701 M de un total de $1.096.511 M):

### 23.1 Totales

| Métrica | Valor |
|---|---|
| Manzanas / expuestas | 7.812 / 5.630 |
| Críticas antes | **270** (29.107 personas) |
| Críticas después | 214 |
| **Bajan de crítico** | **56** |
| **Personas que bajan** | **6.339** |
| Personas en riesgo | 239.169 → 206.415 (**−13,7 %**) |
| Zonas en el plan | 8 |

### 23.2 Top 5 del ranking

| # | Zona | Localidad | Dominante | Medida | A | Vf | Vs | Pers. | Crít. | Costo |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | El Bosque | Suroccidente | inundación | mitigar | 0,65 | 0,67 | 0,66 | 29.240 | 18 | $47.214 M |
| 2 | Santo Domingo de Guzmán | Metropolitana | inundación | mitigar | 0,67 | 0,55 | 0,68 | 23.836 | 7 | $37.093 M |
| 3 | La Luz | Suroriente | inundación | mitigar | 0,66 | 0,47 | 0,68 | 20.768 | 0 | $30.648 M |
| 4 | Ciudadela 20 de Julio | Metropolitana | inundación | vigilar + puntual | 0,54 | 0,34 | 0,31 | 48.746 | 2 | $377 M |
| 5 | La Esmeralda | Suroccidente | inundación | mitigar | 0,76 | 0,72 | 0,67 | 14.172 | 14 | $22.704 M |

**La #4 es el mejor ejemplo de que el motor piensa:** 48.746 personas (la más poblada) queda en `vigilar` porque A = 0,54 y V baja, pero sus 2 críticos reciben mitigación puntual. Sin la excepción de §13, esa zona aparecería "vigilada" con críticos dentro.

**Y la #3 muestra el valor de `personasRiesgo`:** La Luz no tiene ni una manzana crítica, pero está tercera porque tiene 20.768 personas en riesgo `alto`. Un ranking por críticos la habría escondido.

### 23.3 El caso que hay que tener preparado

| Zona | Medida | A | Informal | Críticas | Costo | ¿En el plan? |
|---|---|---|---|---|---|---|
| **Villa del Mar (La Cangrejera)** | **reubicar** | **0,90** | **57 %** | **31** | **$215.076 M** | **No** |

**Es la zona más grave de la ciudad y no entra con el 25 %.** Sola consume el 78 % del presupuesto disponible. Reubicar 1.163 hogares a 180 M cada uno.

**La respuesta:** *"el criterio del plan es personas en riesgo, no gravedad aislada. Villa del Mar es el caso más grave, cuesta $215 mil M y la herramienta no lo esconde: lo muestra, dice cuánto cuesta y deja la decisión sobre la mesa."*

**Esto no es una debilidad del motor: es su prueba.** Un mapa que solo pinta rojo no dice que ese rojo cuesta $215.000 M.

---

## 24 · Propiedades estructurales y límites

### 24.1 Propiedades (verificadas)

| # | Propiedad | Verificación |
|---|---|---|
| 1 | `A = 0 → score = 0` | test "sin amenaza ⇒ riesgo 0" |
| 2 | `score ∈ [0, 100]` | test "caso extremo es crítico y está en [0,100]" |
| 3 | Las medidas nunca suben factores | test explícito |
| 4 | Más presupuesto no baja críticos resueltos | test de monotonía |
| 5 | Orden estricto respetado | test de orden |
| 6 | Conteos antes/después cuadran | test de conteos |
| 7 | `personasQueBajan ≤ personasCriticasAntes` | test |
| 8 | Mezcla de financiamiento suma 100 % | test |
| 9 | `score ≤ 100·A` → crítico exige A ≥ 0,75 | **verificado empíricamente; no hay test** |

### 24.2 Límites conocidos

| # | Límite | Impacto | Mitigación |
|---|---|---|---|
| 1 | **La vulnerabilidad nunca promueve** (solo degrada) | un barrio pobre con amenaza media no es crítico | documentarlo; es coherente con la fórmula |
| 2 | **El ranking de zonas es invariante a los pesos** (Spearman ≥ 0,998 entre w = 0,3 y 0,7) | el slider `fisica` es casi decorativo | presentarlo como *robustez*, no como control |
| 3 | **El conteo de críticos depende de la normalización** (2 absoluto vs 270 relativo) | el número estrella no es una medición | declarar el percentil en README y FUENTES |
| 4 | `material` y `informal` son proxies derivados de la pobreza | Vf y Vs correlacionan 0,52 | decir "proxy" siempre |
| 5 | `pisos` es proxy en el 98,4 % de las manzanas | el factor de pisos discrimina poco | hoja de ruta: imágenes satelitales |
| 6 | **Sin validación contra eventos reales** | "índice experto", no "modelo predictivo" | cruzar con OGER/UNGRD antes del pitch |
| 7 | Umbral de informalidad 0,50 para reubicar es muy alto | con 4,4 % de informalidad real, casi nunca se activa | revisar con Ronaldo o justificar |
| 8 | `eficiencia` se calcula pero no se usa | campo muerto visible | usarlo o documentarlo |
| 9 | `dominante` no afecta ninguna decisión | podría confundir | es informativo, decirlo |
| 10 | El clima es un escalar por ciudad | no distingue manzanas | es una limitación de la fuente, no del motor |

### 24.3 Las tres frases honestas para el jurado

1. **"El riesgo es un índice experto, no una predicción."**
2. **"La amenaza fija el techo; la vulnerabilidad decide cuánto se alcanza."**
3. **"El orden de las zonas es robusto: mover los pesos entre 0,3 y 0,7 no cambia el top 10."**

---

## 25 · Cobertura de pruebas

**38 tests en `pulido/luis`** (15 en `main`). Agrupados:

| Grupo | Tests | Qué cubre |
|---|---|---|
| `riesgo` | 4 | umbrales de nivel, A=0, extremo en [0,100], monotonicidad con estrato/material |
| `medidas` | 5 | las 4 ramas de `decidirMedida` + "nunca suben factores" |
| `plan` | 6 | conteos, plan completo, presupuesto 0, monotonía, orden estricto, prioridad |
| `calibración` | 5 | percentil en [0,1], orden conservado, rango relativo > absoluto, costo por hogar, mitigación puntual, personas |
| `adapter` | 2 + 3 | etiquetas, CSV con columnas distintas, defaults, descarte sin coordenadas, centroide de polígono |
| `clima` | 6 | percentil con empates, acumulados, racha seca, dirección del efecto, rango de multiplicadores, búsqueda de fecha, clamp, más críticos en ladera con lluvia |
| `alertas` | 3 | umbrales, sin clima, filtro por amenaza y nivel |
| `financiamiento` | 3 | suma 100 %, cuadre con el costo, presupuesto 0 |

### Lo que **no** está cubierto

- `evaluar` con `amenazas` filtradas (que el percentil no cambie al filtrar).
- El texto exacto de `razon` (los casos borde).
- `eficiencia` con costo 0.
- El adapter con niveles en masculino (**el bug**).
- CSV con coma decimal y separador coma.
- Cualquier propiedad de la interfaz.

---

## 26 · Diferencias `main` vs `pulido/luis`

| Aspecto | `main` | `pulido/luis` |
|---|---|---|
| Tests | 15 | **38** |
| Clima (NASA POWER) | ✗ | ✓ |
| Vulnerabilidad relativa | ✗ | ✓ (percentil) |
| Presupuesto | greedy **con salto** (bug) | orden estricto con `break` |
| Costo | por inmueble | **por hogar** |
| Mitigación puntual de críticos | ✗ | ✓ |
| `personasCriticasAntes` / `personasQueBajan` | ✗ | ✓ |
| Alertas | ✗ | ✓ |
| Financiamiento | ✗ | ✓ |
| Reportes ciudadanos | ✗ | ✓ |
| Mapa 3D | ✗ | ✓ |
| Críticos con datos reales | **2** | **270** |

**La divergencia crítica es la del presupuesto.** Sin ella, el motor **no es monótono** y el orden del ranking se rompe.

---

## 27 · Cómo extenderlo sin romperlo

### 27.1 Añadir una amenaza nueva

1. `schema.ts`: agregar al tipo `Amenaza`, a `AMENAZA_LABEL`, a `AMENAZAS`.
2. `clima.ts`: añadir índice y `MULT_MIN/MAX`; añadir `RECOMENDACION` en `alertas.ts`.
3. `measures.ts`: añadir a `REDUCCION_AMENAZA_MITIGAR`, `ACCION_MITIGAR`, `DE_AMENAZA`; decidir si participa en las reglas de reubicación.
4. `risk.ts`: `factorPisos` necesita una rama nueva (hoy el `return` final es incendio).
5. `adapter.ts`: `normalizarAmenaza` necesita la subcadena.
6. Test + README + bitácora.

**Ojo:** `factorPisos` usa el `else` como incendio. Si se añade una amenaza y se olvida, **heredará los valores de incendio en silencio**.

### 27.2 Añadir una medida nueva

1. `Medida` en `schema.ts` + `MEDIDA_LABEL` + `MEDIDA_COLOR`.
2. `COSTO_UNITARIO` (o el cálculo falla con `undefined`).
3. `aplicarMedida`: rama nueva (si se olvida, TypeScript avisa por el `switch` exhaustivo).
4. `decidirMedida`: la regla que la elige, **y en qué posición del árbol**.
5. `medidaInmueble` en `prioritize.ts`.
6. `MEZCLA` en `financiamiento.ts`, o `financiar` la ignora.
7. Test de monotonía y de que no sube factores.

### 27.3 Cambiar de ciudad

1. `build_data.py`: cambiar bbox, fuentes locales y nombre de salida.
2. Regenerar `inmuebles.geojson` y `barrios.geojson`.
3. `clima_nasa_power.mjs`: cambiar `LAT`/`LON`.
4. **Recalibrar los umbrales de `decidirMedida`.** Los de Barranquilla (A ≥ 0,55, informalidad ≥ 0,50) salen de su distribución. En otra ciudad pueden no activar nunca.
5. **El percentil se recalcula solo** (es relativo al dataset), pero los niveles (25/50/75) no: hay que revisar la distribución resultante.

### 27.4 Las tres reglas de oro

1. **Todo cambio en `src/model/` va con su test.** No es negociable (`AGENTS.md`).
2. **Todo supuesto nuevo se muestra en la UI** ("Supuestos del modelo") **y** en el README.
3. **Nunca romper la monotonía del presupuesto ni el "las medidas no suben factores".** Si un cambio rompe un invariante, el motor deja de ser confiable, por bueno que sea el resultado.

---

*Documento técnico del motor. Las constantes de §21 son la fuente de verdad; si el código y este documento difieren, gana el código y hay que corregir el documento. Los pesos, efectos y costos son supuestos declarados del equipo, no valores calibrados ni oficiales.*
