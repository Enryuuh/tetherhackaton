# Modelo de clasificación de riesgo · entregable 2

Modelo explicable que da a cada inmueble del sample del reto un **puntaje de 0 a 100**, un **nivel** y una **posición en la priorización**. El código está en [`src/model/risk.ts`](../src/model/risk.ts); la limpieza, en [`src/data/reto.ts`](../src/data/reto.ts). Los resultados están en [`entregables/resultados_riesgo_inmuebles.csv`](entregables/resultados_riesgo_inmuebles.csv) (`id_inmueble, puntaje, nivel, posicion` y más columnas). Para volver a generarlos: `npm run entregables`.

## Fórmula

Sigue la Ley 1523 de 2012: el riesgo combina amenaza, vulnerabilidad y exposición.

```
Puntaje = 100 × Amenaza × (w · Vf + (1 − w) · Vs)        w = 0,5 por defecto (ajustable en la app)
```

- **Amenaza (A, 0–1):** qué tan probable e intenso es el fenómeno en el sitio.
- **Vulnerabilidad física (Vf):** qué tan frágil es la construcción.
- **Vulnerabilidad social (Vs):** qué tan frágil es el hogar.
- **Exposición:** las personas del inmueble. No entran en el puntaje individual. Entran en la **prioridad de la zona**, que suma riesgo × personas, y en el desempate de la posición. Así una casa vacía no queda como crítica por sus vecinos, y una zona con más gente en peligro va primero.

Vf y Vs se expresan como **percentil frente al resto del territorio**. Así la escala usa todo el rango y el nivel dice «más frágil que el X % de los inmuebles expuestos». La app muestra también el valor absoluto de cada variable.

## Variables y pesos

### Amenaza

| Componente | Valor | Variable del sample |
|---|---|---|
| Nivel del sitio | alta 0,85 · media 0,60 · baja 0,35 | `nivel_amenaza` |
| Ajuste del sitio | −0,10 a +0,10 | Inundación: `distancia_cauce_m` (<30 m +0,10; <80 +0,05; <150 0; <250 −0,05; más lejos −0,10). Deslizamiento: `pendiente_terreno_pct` (≥35 % +0,10; ≥25 +0,05; ≥15 0; menor −0,10). Incendio: `distancia_vegetacion_m` (<20 m +0,10; <60 +0,05; <120 0; más lejos −0,10) |
| Historial | hasta +0,05 | eventos de la zona en `eventos_historicos.csv` (2015–2026) / 15 |

### Vulnerabilidad física (suma de pesos = 1)

| Variable | Peso | Escala |
|---|---|---|
| `material_predominante` | 25 % | Bloque/concreto 0,15 · Mixto 0,5 · Bahareque 0,7 · Madera 0,8 · Materiales recuperados 1 |
| `estado_estructural` | 25 % | Bueno 0,1 · Regular 0,5 · Malo 1 |
| `tipo_ocupacion` | 15 % | Informal 1 · Formal 0 |
| Protección | 10 % | Inundación: sin `tiene_alcantarillado` = 1. Deslizamiento: sin `tiene_muro_contencion` = 1. Incendio: 0,5 |
| `num_pisos` | 10 % | Inundación: 1 piso = 1, 2 = 0,5, 3+ = 0,2 (no hay a dónde subir). Ladera: más pisos, más carga |
| `eventos_previos` | 15 % | min(eventos / 3, 1) |

### Vulnerabilidad social (suma de pesos = 1), con los hogares unidos por `id_inmueble` (en la app, el resumen agregado `hogares_resumen.csv`, que da los mismos puntajes)

| Variable | Peso | Escala |
|---|---|---|
| Menores de 5 y adultos mayores | 25 % | (menores_5 + adultos_mayores) / personas × 2, tope 1 |
| Personas con discapacidad | 15 % | 1 si hay al menos una |
| `grupo_sisben` (promedio de hogares) | 25 % | A 1 · B 0,7 · C 0,4 · D 0,1 · Sin encuesta 0,6 |
| `tenencia` | 10 % | fracción de hogares en posesión sin título o arriendo |
| Hacinamiento | 15 % | personas por hogar / 6 |
| `estrato` | 10 % | 1 = 1 · 2 = 0,5 · 3 = 0 |

**Datos vacíos.** Si falta material o estado, vale 0,6. Es un valor conservador: en prevención es peor subestimar. El inmueble queda marcado «sin dato» y el plan le programa visita técnica.

## Niveles

| Nivel | Puntaje |
|---|---|
| Crítico | ≥ 75 |
| Alto | 50–75 |
| Medio | 25–50 |
| Bajo | < 25 |

Resultado con el sample:

| Nivel | Inmuebles | Personas |
|---|---|---|
| Crítico | 45 | 258 |
| Alto | 162 | 852 |
| Medio | 382 | 1.962 |
| Bajo | 321 | 1.488 |

En riesgo crítico hay **66 menores de 5 años, 39 adultos mayores y 8 personas con discapacidad**.

## Posición en la priorización

El orden va así:
1. Mayor puntaje.
2. A igual puntaje, más personas.
3. Luego, más personas vulnerables.

## Por qué así

- **Multiplicar la amenaza por la vulnerabilidad** hace que, sin amenaza, no haya riesgo. Una casa frágil lejos del cauce no compite con una casa frágil en la orilla.
- **Física y social pesan igual por defecto.** El reto pide combinar las dos, y el control deslizante de la app deja ver cómo cambia la prioridad si la entidad decide otra cosa.
- **Explicable por construcción.** Cada puntaje se descompone en sus variables:
  - la app muestra barras por variable al abrir un inmueble;
  - el CSV trae los tres factores que más lo subieron.

## Cómo se valida

Tests en [`src/data/reto.test.ts`](../src/data/reto.test.ts) (`npm test`):
- la limpieza encuentra los 5 duplicados, las 3 coordenadas invertidas, los 6 barrios en mayúsculas, los 37 vacíos y las 41 construcciones de 2026;
- todo puntaje está entre 0 y 100;
- un inmueble peor en todo tiene más riesgo;
- con todo el presupuesto los críticos bajan de nivel y sin presupuesto nada cambia;
- más presupuesto nunca da peor resultado.

## Evaluación

Consistencia, sensibilidad a los pesos (Monte Carlo), datos vacíos y validación contra el historial: [`docs/evaluacion-modelo.md`](evaluacion-modelo.md).
