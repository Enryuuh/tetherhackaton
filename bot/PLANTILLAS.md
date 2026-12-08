# Plantillas de los mensajes

> **Estado:** propuesta. Textos para `bot/texto.cjs`.
> **Regla:** ninguna cifra se escribe a mano. Todas vienen de `Alerta`, `Zona` o `ResultadoPlan`. Si un número no está en el modelo, no va en el mensaje.

---

## 0 · Reglas de redacción

| # | Regla | Por qué |
|---|---|---|
| 1 | Máximo **700 caracteres** por mensaje | se lee en la pantalla del teléfono sin desplazar |
| 2 | La primera línea dice **qué pasa y dónde** | es lo único que se ve en la notificación |
| 3 | Las instrucciones van en imperativo y en segunda persona | «no cruce», no «se recomienda no cruzar» |
| 4 | Siempre cierra con **«Prototipo: no reemplaza las alertas oficiales»** | es la verdad y protege al equipo |
| 5 | La línea **123** aparece en toda alerta | es el número de emergencias |
| 6 | Sin emojis decorativos; solo el que marca el nivel (🔴 / 🟠) | en un mensaje de emergencia, el ruido estorba |
| 7 | Todo texto dinámico pasa por `esc()` (MarkdownV2) | un barrio con guion rompe el envío |

---

## 1 · Alerta publicada en el canal

### 1.1 Nivel rojo

```
🔴 ALERTA ROJA · Inundación
Barranquilla Previene · {fecha}

Se esperan {lluvia3} mm en 72 h (percentil {p3}).
{probLluvia} % de probabilidad de lluvia intensa.

{personas} personas en manzanas de riesgo alto o crítico
en {nBarrios} barrios.

Barrios: {barrios6}{yMas}

Qué hacer:
• No cruce arroyos ni calles con corriente.
• Suba enseres y documentos.
• Esté atento a la orden de evacuación. Línea 123.

{bloqueReubicacion}

Plan y zonas: {APP_URL}
Prototipo: no reemplaza las alertas oficiales.
```

### 1.2 Nivel naranja

Idéntico, con `🟠 ALERTA NARANJA` y sin la línea de probabilidad si `probLluvia < 50`.

### 1.3 Bloque de reubicación

Solo aparece si `Alerta.enReubicacion` no está vacío. Es la corrección más importante del bot: un barrio que hay que evacuar **no puede recibir el mismo consejo genérico**.

```
⚠️ REUBICACIÓN PENDIENTE
{barrio}: {criticos} manzanas críticas, {informal} % de viviendas
informales. Siga las instrucciones de la Oficina de Gestión del Riesgo.
```

Si hay más de un barrio en reubicación, se listan los dos primeros y «y N más».

### 1.4 Ejemplo con datos reales

```
🔴 ALERTA ROJA · Inundación
Barranquilla Previene · 9 dic 2026, 6:00 p. m.

Se esperan 118 mm en 72 h (percentil 96).
80 % de probabilidad de lluvia intensa.

212.160 personas en manzanas de riesgo alto o crítico
en 34 barrios.

Barrios: El Bosque, Santo Domingo de Guzmán, La Luz,
La Esmeralda, Villa del Mar, Rebolo y 28 más.

Qué hacer:
• No cruce arroyos ni calles con corriente.
• Suba enseres y documentos.
• Esté atento a la orden de evacuación. Línea 123.

⚠️ REUBICACIÓN PENDIENTE
Villa del Mar (La Cangrejera): 31 manzanas críticas, 57 % de
viviendas informales. Siga las instrucciones de la Oficina.

Plan y zonas: https://barranquilla-previene.vercel.app
Prototipo: no reemplaza las alertas oficiales.
```

**Los números de este ejemplo son ilustrativos del formato.** En el mensaje real salen del modelo.

---

## 2 · `/estado`

Cuando **no** hay alerta vigente, el bot no puede quedarse callado: tiene que decir que está mirando.

```
✅ Sin alerta vigente
Barranquilla Previene · {fecha}

El escenario climático de las próximas 72 h está por debajo
del umbral de alerta (multiplicador {mult}).

Umbrales: naranja desde 1,15 · roja desde 1,30.

Zonas de riesgo permanente: {criticos} manzanas críticas
en {nBarrios} barrios.

Plan completo: {APP_URL}
Prototipo: no reemplaza las alertas oficiales.
```

Con alerta vigente, responde con la plantilla de §1 pero **en mensaje directo**, sin el bloque de enlace duplicado.

---

## 3 · `/zona <nombre>`

```
{barrio} · {localidad}
Riesgo: {nivel} ({amenazaDominante})
{criticos} manzanas críticas · {personas} personas

Medida: {medida} — {accion}
Costo estimado: ${costo} M

{razon}

Ver en el mapa: {APP_URL}/?zona={barrioUrl}
```

### 3.1 Ejemplo con datos reales

```
El Bosque · Suroccidente
Riesgo: alto (inundación)
18 manzanas críticas · 29.240 personas

Medida: mitigar — canalización y limpieza del arroyo,
elevación de viviendas
Costo estimado: $47.214 M

Amenaza alta de inundación sobre viviendas frágiles: hay que
bajar el peligro en la fuente con canalización y limpieza del
arroyo, elevación de viviendas.

Ver en el mapa: https://barranquilla-previene.vercel.app/?zona=El%20Bosque
```

### 3.2 Barrio no encontrado

```
No encontré «{texto}».

¿Quisiste decir?
• {candidato1}
• {candidato2}
• {candidato3}

Escribe /zona seguido del nombre del barrio.
```

Los candidatos se calculan por distancia de edición sobre los 212 barrios del dataset, sin distinguir mayúsculas ni tildes.

---

## 4 · `/plan`

```
Plan de prevención · presupuesto {pct} %

{costoPlan} M COP de {costoTotal} M
{zonasEnPlan} zonas financiadas

Críticas: {criticosAntes} → {criticosDespues}
Personas que salen del riesgo crítico: {personasQueBajan}

Primeras zonas:
1. {zona1} — {medida1} — ${costo1} M
2. {zona2} — {medida2} — ${costo2} M
3. {zona3} — {medida3} — ${costo3} M

Ver el plan completo: {APP_URL}/?pct={pct}
Prototipo: no reemplaza las alertas oficiales.
```

---

## 5 · `/start` y `/ayuda`

```
Barranquilla Previene · alertas de riesgo por barrio

Este bot avisa cuando el clima de las próximas 72 h puede
agravar la amenaza de inundación, deslizamiento o incendio
en Barranquilla.

/estado — alerta vigente
/zona <barrio> — riesgo, medida y costo de un barrio
/plan — resumen del plan de prevención
/ayuda — esta lista

Mapa y plan completo: {APP_URL}

Prototipo del Tether Caribe Hack. No reemplaza las alertas
oficiales del Distrito ni la línea 123.
```

`/ayuda` devuelve el mismo bloque sin la bienvenida.

---

## 6 · Mensajes de error

| Situación | Texto |
|---|---|
| Comando desconocido | `No conozco ese comando. Escribe /ayuda.` |
| `/zona` sin argumento | `Escribe el nombre del barrio: /zona El Bosque` |
| `/publicar` sin permiso | `Ese comando es solo para el administrador del canal.` |
| Sin alerta que publicar | `No hay alerta vigente. El escenario actual está por debajo del umbral.` |
| Telegram caído | `No pude consultar el estado ahora. Intenta en unos minutos.` |
| Datos sin cargar | `Los datos no están disponibles. Avisa al equipo.` |

**Nunca** se responde con un error técnico crudo (`TypeError: ...`). El log lo guarda; el usuario ve una frase.

---

## 7 · Cómo se implementa

```js
// bot/texto.cjs
const { esc } = require('./telegram.cjs')

const alerta = (a, fecha, url) => {
  const cabecera = a.nivel === 'roja' ? '🔴 ALERTA ROJA' : '🟠 ALERTA NARANJA'
  return [
    `${cabecera} · ${esc(a.amenaza)}`,
    `Barranquilla Previene · ${esc(fecha)}`,
    '',
    `${a.personas} personas en manzanas de riesgo alto o crítico`,
    `en ${a.barrios.length} barrios.`,
    // …
  ].join('\n')
}

module.exports = { alerta, estado, zona, plan, ayuda, error }
```

**Cada plantilla recibe el objeto del modelo y devuelve un string.** No lee archivos, no calcula, no hace red: así se puede probar con un objeto fijo.

---

## 8 · Lo que falta aprobar

- [ ] Los textos (§1–§6) los revisa quien tenga el contenido del pitch.
- [ ] El bloque de reubicación (§1.3) depende de la extensión de `Alerta` con `enReubicacion` (ver `CONTRATO.md` §4).
- [ ] El deep link (`?zona=`, `?pct=`) depende de que la app lea parámetros de la URL.
- [ ] Las cifras del ejemplo (§1.4, §3.1) deben coincidir con la corrida final del plan.
