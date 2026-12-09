# Plan de prevención por zona · entregable 3

El plan sale del modelo de riesgo ([`modelo-riesgo.md`](modelo-riesgo.md)) aplicado al sample del reto. La tabla completa, con la razón de cada zona, está en [`entregables/plan_prevencion_por_zona.csv`](entregables/plan_prevencion_por_zona.csv). En la app, el presupuesto se puede mover y el plan se recalcula.

## Orden de intervención

Primero va la zona con **más personas-equivalentes en riesgo**: la suma de puntaje/100 × personas de sus inmuebles. Así la prioridad junta las tres cosas: amenaza, vulnerabilidad y exposición.

Las zonas se financian en ese orden estricto hasta que se acaba el presupuesto. Nunca se salta a una zona menos prioritaria solo porque es más barata. Así, más presupuesto nunca da peor resultado.

## Reglas que asignan la medida

Código: [`src/model/measures.ts`](../src/model/measures.ts).

| Situación de la zona | Medida | Por qué |
|---|---|---|
| Amenaza baja (A < 0,30) | **Vigilar** | Basta con monitoreo y revisión en la próxima temporada |
| Ladera con A ≥ 0,7 e informalidad ≥ 35 % o críticos ≥ 30 %, o ladera con A ≥ 0,6 y más de la mitad de viviendas informales | **Reubicar** los críticos y obra para el resto | Una obra no garantiza la seguridad en terreno inestable con ocupación informal |
| Orilla de cauce o río con A ≥ 0,85 e informalidad ≥ 50 % | **Reubicar** los críticos y obra para el resto | Vivienda informal en la ronda del cauce |
| A ≥ 0,55 | **Mitigar** | La obra ataca la causa: canalización, muros y drenajes, cortafuegos. Incluye mejoramiento estructural de las viviendas en mal estado |
| Amenaza media y hogares vulnerables | **Comunicar** | Una obra no se justifica; sí alerta temprana, simulacros y plan comunitario |
| Construcciones de 2026 en la zona | **Vigilar y controlar la ocupación** (se suma a la medida de la zona) | Visita técnica y control para que la zona no siga creciendo |

Dentro de una zona, cada grupo de inmuebles recibe su medida:
- **En una zona de reubicar:** solo se reubican los críticos informales o en amenaza muy alta. El resto recibe obra.
- **En una zona de vigilar o comunicar:** un crítico nunca queda solo vigilado. Recibe mitigación puntual.

## Efecto de cada medida (supuestos explícitos)

| Medida | Efecto en el modelo |
|---|---|
| Reubicar | La exposición baja 95 % (la familia sale; el lote pasa a protección) |
| Mitigar | La amenaza baja 55 % (inundación), 45 % (deslizamiento) o 60 % (incendio). La vulnerabilidad física baja 15 % |
| Comunicar | La vulnerabilidad social baja 40 % |
| Vigilar | Sin cambio en el puntaje. Previene que crezca la exposición |

## Plan con el sample (todo el presupuesto)

| # | Zona | Amenaza | Medida | Inmuebles | Personas | Críticos antes → después | Críticos: menores 5 / mayores / discapacidad | Constr. 2026 | Costo (mil M) |
|---|---|---|---|---|---|---|---|---|---|
| 1 | ZI-01 San Isidro - La Esperanza | Inundación | Mitigar | 95 | 497 | 8 → 0 | 12 / 7 / 0 | 3 | 39,1 |
| 2 | ZI-05 Villa Paraíso - El Porvenir | Inundación | Mitigar | 85 | 493 | 7 → 0 | 12 / 5 / 1 | 3 | 39,3 |
| 3 | ZI-04 Los Almendros - Brisas del Sur | Inundación | Mitigar | 90 | 462 | 5 → 0 | 4 / 4 / 1 | 2 | 39,1 |
| 4 | ZD-01 Alto Bonito | Deslizamiento | Reubicar 6 + obra 64 | 70 | 360 | 6 → 0 | 11 / 8 / 3 | 5 | 5,2 |
| 5 | ZI-07 Las Garzas | Inundación | Mitigar | 60 | 284 | 6 → 0 | 7 / 9 / 1 | 3 | 28,8 |
| 6 | ZD-03 Los Pinos - La Colina | Deslizamiento | Reubicar 4 + obra 76 | 80 | 369 | 4 → 0 | 7 / 3 / 1 | 5 | 4,8 |
| 7 | ZD-04 Nueva Vida - El Mirador | Deslizamiento | Reubicar (sin casos hoy) + obra | 70 | 370 | 0 → 0 | 0 / 0 / 0 | 4 | 4,0 |
| 8 | ZD-02 Loma Verde | Deslizamiento | Reubicar 3 + obra 72 | 75 | 342 | 3 → 0 | 1 / 3 / 0 | 5 | 4,6 |
| 9 | ZI-06 Puerto Nuevo | Inundación | Mitigar | 45 | 243 | 1 → 0 | 1 / 0 / 0 | 2 | 37,0 |
| 10 | ZI-03 Santa Inés - San Rafael | Inundación | Mitigar | 50 | 265 | 1 → 0 | 3 / 0 / 0 | 2 | 34,0 |
| 11 | ZI-02 El Carmen - El Centro | Inundación | Mitigar | 55 | 254 | 3 → 0 | 6 / 0 / 1 | 2 | 40,2 |
| 12 | ZD-05 Las Palmas | Deslizamiento | Mitigar | 45 | 191 | 1 → 0 | 2 / 0 / 0 | 3 | 2,6 |
| 13 | ZF-01 Villa Linda | Incendio | Mitigar (cortafuego) | 50 | 231 | 0 → 0 | 0 / 0 / 0 | 1 | 0,4 |
| 14 | ZF-02 Humedal Norte | Incendio | Comunicar | 40 | 199 | 0 → 0 | 0 / 0 / 0 | 1 | 0,006 |

## Meta de reducción

- **Con todo el plan ($279,3 mil M):**
  - los **45 inmuebles críticos bajan de nivel**: 258 personas salen del riesgo crítico;
  - entre ellas, **66 menores de 5 años, 39 adultos mayores y 8 personas con discapacidad**.
- **Con presupuesto parcial:** la app muestra cuántos críticos bajan con cada porcentaje.
  - Con el 25 % ($69,8 mil M), la zona 1 baja 8 de los 45 críticos.
  - Con el 50 %, se atienden las primeras zonas, donde vive la mayoría de niños y adultos mayores en riesgo crítico.

## Costeo (bonus) con `costos_referencia.csv`

Los costos del sample son ficticios. Código: [`src/model/costeoReto.ts`](../src/model/costeoReto.ts).

- **Reubicar:** una vivienda VIP/VIS por hogar ($135 M).
- **Mitigar inundación:** canalizar el cauce en la franja de amenaza alta, a $18 M por metro, con la longitud medida en el GeoJSON.
- **Mitigar ladera:** 12 m de muro ($3,2 M/m) y 12 m de drenaje ($0,65 M/m) por inmueble.
- **Mitigar incendio:** franja cortafuego, $4,5 M por hectárea de amenaza alta.
- **Además, en toda mitigación:** mejoramiento estructural ($28 M) si el estado es malo o sin dato, y una visita técnica ($0,35 M).
- **Comunicar:** $150.000 por hogar. Es un supuesto del equipo: el sample no costea esta medida.
- **Vigilar:** una visita técnica a cada construcción nueva sin visita.

**Mitigar vs. reubicar.** En una ladera, reubicar cuesta $135 M por hogar contra unos $46 M por inmueble en muro y drenaje (más mejoramiento si está en mal estado). Por eso el plan solo reubica los críticos informales o en amenaza muy alta, y protege con obra al resto de la zona.
