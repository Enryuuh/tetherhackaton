# Costos de las medidas · investigación

> **Responsable:** Pimienta · **Rama:** `pulido/pimienta` · **Actualizado:** 2026-12-08
> **Destino:** reemplazar los costos referenciales de `src/model/measures.ts` (constante `COSTO_UNITARIO`).
> **Destinatario:** Luis.

## 0 · Estado de este documento

| | |
|---|---|
| **Verificado con fuente** | 0 de 7 costos |
| **Supuestos del equipo** | 4 (los que hoy están en el código) |
| **Pendientes de buscar** | 7 |

**Regla que se aplica aquí** (`AGENTS.md`, «Seguridad y datos»): toda cifra lleva fuente y fecha; si no se puede verificar, se marca **«por verificar»** y no se usa en el pitch. Este documento **no inventa fuentes**. Su valor hoy es dejar el trabajo a medio camino de forma honesta: qué falta, dónde buscarlo, en qué unidad viene y cómo convertirlo a lo que el modelo necesita.

---

## 1 · Lo que el modelo cobra hoy

`COSTO_UNITARIO` en `src/model/measures.ts`:

| medida | unidad | costo (COP) | año | fuente |
|---|---|---|---|---|
| `reubicar` | por **hogar** | 180.000.000 | 2026 | supuesto del equipo — **por verificar** |
| `mitigar` | por **hogar** | 6.000.000 | 2026 | supuesto del equipo — **por verificar** |
| `comunicar` | por **hogar** | 150.000 | 2026 | supuesto del equipo — **por verificar** |
| `vigilar` | por **hogar** | 20.000 | 2026 | supuesto del equipo — **por verificar** |

Justificación que hoy está escrita en el código:

| medida | justificación declarada |
|---|---|
| `reubicar` | vivienda de interés social + traslado (~150 SMMLV) |
| `mitigar` | obra colectiva prorrateada por hogar beneficiado |
| `comunicar` | alerta temprana, simulacros, plan comunitario |
| `vigilar` | seguimiento |

### 1.1 Divergencia detectada entre README y código

`README.md` (§ «Presupuesto») dice:

> «costos referenciales por inmueble: reubicar $180 M, mitigar $25 M, comunicar $0,6 M COP»

Pero `src/model/measures.ts` en `main` tiene `mitigar: 25`, `comunicar: 0.6`, `vigilar: 0.1`, **por inmueble**; y en `pulido/luis` tiene `mitigar: 6`, `comunicar: 0.15`, `vigilar: 0.02`, **por hogar**.

**No es un error de este documento: es una inconsistencia abierta.** Cuando se integre `pulido/luis`, el README tiene que actualizarse o el jurado verá dos cifras distintas para lo mismo. **Aviso para Luis.**

---

## 2 · La trampa central: unidad de medida

El modelo, en `pulido/luis`, multiplica **por hogar**:

```ts
z.costo += COSTO_UNITARIO[medida] × max(1, hogares)
```

Pero las fuentes oficiales casi nunca reportan costo por hogar. Reportan:

| Lo que reporta la fuente | Ejemplo |
|---|---|
| Costo total de la obra | «contrato por $12.400 M» |
| Costo por kilómetro | «canalización a $8.500 M/km» |
| Costo por metro lineal | «muro a $1.900.000/ml» |
| Costo por metro cuadrado | «vivienda VIS a $2.100.000/m²» |
| Costo por familia beneficiada | «subsidio de $X por hogar» |
| Costo por campaña | «campaña de comunicación: $Y» |

**Por eso todo costo nuevo entra en dos pasos:**

```
1. costo de la obra (COP)  ÷  hogares beneficiados  =  costo por hogar (COP)
2. costo por hogar (COP)   ÷  1.000.000            =  COSTO_UNITARIO (millones)
```

El paso 2 es porque `COSTO_UNITARIO` está en **millones de COP**. Un error de escala aquí multiplica el plan por un millón.

### 2.1 Ejemplo del cálculo, con la incógnita marcada

```
Canalización del arroyo El Bosque
  costo de obra            =  X  COP        ← por verificar (SECOP II / DNP)
  hogares en el área de beneficio =  H      ← sale del dataset real
  costo por hogar          =  X / H
  COSTO_UNITARIO.mitigar   =  (X / H) / 1e6  millones
```

**`H` no se inventa: se cuenta.** Con los datos reales, `Zona` ya trae `hogares` por barrio. El área de beneficio de una canalización no es el barrio completo, sino las manzanas dentro de la franja de inundación: hay que declararlo como supuesto y decirlo.

---

## 3 · Los siete costos que faltan

Cada fila es una búsqueda concreta. La columna «unidad esperada» dice en qué suele venir el dato; la conversión a por-hogar es el §2.

| # | Obra | unidad esperada | costo (COP) | año | fuente | estado |
|---|---|---|---|---|---|---|
| 1 | Canalización arroyo **calle 85** | total de obra o por km | — | — | — | **por verificar** |
| 2 | Canalización arroyo **Hospital** | total de obra o por km | — | — | — | **por verificar** |
| 3 | Canalización **calles 75–76** | total de obra | — | — | — | **por verificar** |
| 4 | **Muro de contención** en ladera | por ml o por m² | — | — | — | **por verificar** |
| 5 | **Subsidio de reubicación / VIS** | por hogar | — | — | — | **por verificar** |
| 6 | **Campaña de alerta temprana** | por campaña o por barrio | — | — | — | **por verificar** |
| 7 | **Sistema de alerta temprana** (sensores + difusión) | por barrio o por ciudad | — | — | — | **por verificar** |

Las tres primeras son las obras que el propio README menciona como casos de Barranquilla, y son las que dan credibilidad: un jurado local reconoce el arroyo de la calle 85.

---

## 4 · Dónde buscar, fuente por fuente

Ordenadas por probabilidad de dar un número citable y verificable.

| Fuente | Qué se consigue | Cómo entrar | Ojo con |
|---|---|---|---|
| **SECOP II** (Colombia Compra Eficiente) | Contratos de obra con valor, plazo y entidad | `secop.gov.co` → buscar por entidad «Alcaldía de Barranquilla» / «DAGRD» y por palabra clave «canalización», «arroyo», «muro» | el valor del contrato incluye AIU e interventoría; hay adiciones |
| **DNP · MGA / SUIFP** | Proyectos de inversión con costo total y población beneficiaria | `dnp.gov.co` → proyectos de inversión | la población beneficiaria es la que necesitamos para dividir |
| **Presupuesto distrital** (Acuerdo de presupuesto) | Rubros de obras y de gestión del riesgo | Concejo de Barranquilla / Secretaría de Hacienda | rubro aprobado ≠ ejecutado |
| **UNGRD** | Proyectos de reducción del riesgo, estudios de amenaza | `ungrd.gov.co` | publica más estudios que costos |
| **Fondo Adaptación** | Obras de mitigación y reubicación ejecutadas | `fondoadaptacion.gov.co` | proyectos de escala nacional |
| **Findeter / Banca de desarrollo** | Costos de referencia de infraestructura | informes anuales | son promedios, no Barranquilla |
| **DAGRD** (Oficina de Gestión del Riesgo del Distrito) | Puntos críticos, obras ejecutadas, censo de arroyos | contacto directo / rendición de cuentas | es la fuente con más contexto local |
| **Camacol Atlántico** | Costo de vivienda VIS por m² | informes de costos | el costo de construcción no incluye el traslado |
| **DANE** | IPV, déficit habitacional, tamaño del hogar | `dane.gov.co` | sirve para el denominador, no para el costo |
| **CONPES** (documentos de política) | Cifras de referencia de programas de vivienda y riesgo | `dnp.gov.co/portal/.../Conpes` | son cifras nacionales |

**Regla de oro al citar:** `valor + año + documento + link`. «$8.500 M/km» sin año ni contrato no sirve: los precios de obra se mueven con el IPC y con el tipo de cambio de los materiales.

---

## 5 · Costos que no son obra y suelen olvidarse

El modelo cobra solo la intervención. Una cifra defendible incluiría:

| Costo | Por qué importa | Dónde aparece |
|---|---|---|
| **Mantenimiento** | una canalización sin limpieza se tapa en 2–3 temporadas de lluvia | presupuesto recurrente del Distrito |
| **Predial / uso del suelo** | el lote reubicado pasa a zona de protección: deja de recaudar | Secretaría de Hacienda |
| **Traslado y acompañamiento social** | no es solo la casa: es el colegio, el trabajo, el arraigo | programas de reasentamiento |
| **Interventoría** | 8–15 % del valor de obra, típicamente | SECOP II lo separa |
| **Predios** | comprar el lote para reubicar | — |

**Decisión que hay que tomar con Luis:** si el modelo cobra solo CAPEX, decirlo. Si se quiere incluir mantenimiento, hay que cambiar la fórmula (hoy es un costo único por hogar, no un flujo anual). **Recomendación:** mantener CAPEX y declararlo en «Supuestos del modelo». Agregar OPEX en 24 horas es más riesgo que valor.

---

## 6 · Qué necesita Luis para integrarlo

Un cambio de cuatro números en `COSTO_UNITARIO`, en millones de COP por hogar, y una línea en «Supuestos del modelo» con la fuente de cada uno.

```ts
// src/model/measures.ts
export const COSTO_UNITARIO: Record<Medida, number> = {
  reubicar:  /* por hogar, millones */ 0,
  mitigar:   /* por hogar, millones */ 0,
  comunicar: /* por hogar, millones */ 0,
  vigilar:   /* por hogar, millones */ 0,
}
```

**Condición de entrega:** no se entrega un número sin las tres cosas: valor, año y fuente con link. Si al 9 de diciembre a las 18:00 no hay fuente para `mitigar`, **se queda el 6 M actual** y se dice que es un supuesto. Un supuesto declarado es defendible; una cifra inventada con apariencia de oficial, no.

---

## 7 · Qué cambia en el resultado si los costos cambian

Vale la pena que Luis lo sepa antes de tocar nada: el plan **no** es lineal en los costos.

- El presupuesto es un **porcentaje del plan completo** (§15 del documento del motor). Si `mitigar` sube de 6 a 25 M, el plan completo sube, el 25 % sube, y **puede entrar más o menos zonas** según cómo se reordenen.
- `reubicar` es 30× `mitigar` y 1.200× `vigilar`. Un cambio en `reubicar` mueve el resultado mucho más que uno en `vigilar`.
- Con los datos reales, **Villa del Mar sola cuesta $215.076 M**, el 78 % del presupuesto del 25 %. Si `reubicar` sube, esa zona se vuelve todavía más inalcanzable y el plan del 25 % se llena de zonas baratas de `mitigar`.

**Conclusión:** cambiar costos **no es un ajuste cosmético**; cambia qué barrios entran. Cualquier cambio debe ir con `npm test` y con una corrida comparada antes/después de los totales.

---

## 8 · Lo que este documento no resuelve

- **No hay ningún costo verificado todavía.** Es el trabajo pendiente, y es el que el README pide en la primera casilla de Pimienta.
- **No hay desagregación por localidad.** Los costos de ladera (suroccidente) y de ribera (suroriente) pueden diferir por acceso y suelo.
- **No hay serie histórica.** Con dos o tres contratos por obra se puede estimar una tendencia, pero no hoy.
