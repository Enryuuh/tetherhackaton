# Importación de datos nuevos con IA local · Previene Quilla

> Listo para usar, **no conectado todavía a la interfaz**. Pensado para escalar: sumar fichas de visita, datos de catastro u otro municipio sin rehacer la app.

## Qué resuelve

Cada fuente llega con columnas distintas (`Lat`, `latitude`, `y`…), valores distintos (`Alto`, `alta`; `Sí`, `True`) y registros que ya existen. El módulo los convierte al formato del sample y los fusiona **sin conflicto silencioso**.

## Flujo

```
Archivo nuevo (CSV/Excel convertido)
   │
   ├─ 1. perfilar()        → nombre, tipo y 3 ejemplos por columna (nunca la tabla completa)
   ├─ 2. IA local (QVAC)   → PROPONE el mapeo columna → campo   (src/ia/importarIA.ts)
   ├─ 3. validarMapeoIA()  → descarta campos inventados, columnas inexistentes y destinos repetidos;
   │                         lo que falte lo completa el mapeo por sinónimos
   ├─ 4. aplicarMapeo()    → normaliza: coma decimal, sí/no, sinónimos de amenaza y nivel;
   │                         rechaza filas sin id, coordenadas o amenaza (con el motivo)
   ├─ 5. fusionar()        → agrega nuevos, completa vacíos y registra cada diferencia en `conflictos`
   └─ 6. limpiarReto()     → la misma limpieza de siempre (duplicados, coordenadas invertidas, barrios, vacíos)
```

## Reglas de fusión

| Caso | Qué pasa |
|---|---|
| Inmueble nuevo (id y código predial desconocidos) | Se agrega |
| Campo vacío en uno de los dos | Se completa con el que tiene dato |
| Valores distintos | Gana el registro con la **visita técnica más reciente**; si no se puede decidir, se conserva el actual. Cada caso queda en `conflictos` con la regla aplicada, para que el funcionario lo revise |

## Por qué la IA no toca los valores

La IA solo sugiere qué columna es qué. La limpieza y la fusión son reglas fijas, probadas y auditables (`src/data/importar.test.ts`, 5 tests). Si QVAC está apagado, el mapeo por sinónimos funciona igual. A QVAC solo viaja el perfil de columnas, nunca datos de hogares (Ley 1581 de 2012).

## Cómo conectarlo a la app (cuando se necesite)

```ts
import { importarConIA } from './ia/importarIA'
const r = await importarConIA(filasActuales, filasNuevas)
// r.agregados, r.actualizados, r.conflictos, r.rechazadas, r.mapeo, r.origenMapeo
// luego: limpiarReto(r.filas, hogares, zonas, eventos)
```

Un botón «Importar datos» en la vista del funcionario, con una tabla de conflictos para aprobar, es todo lo que falta.
