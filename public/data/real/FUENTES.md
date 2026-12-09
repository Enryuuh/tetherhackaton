# Fuentes de datos reales: Barranquilla Previene

`scripts/build_data.py` genera los archivos de esta carpeta (`pip install -r scripts/requirements.txt` y luego `python scripts/build_data.py`). Las descargas crudas quedan en `scripts/.cache/`; con `--refresh` se descargan de nuevo.

## Unidad de análisis

**En `inmuebles.geojson`, cada feature es una manzana censal habitada del DANE** (MGN 2018), representada como un punto en el centroide oficial (`LATITUD`/`LONGITUD` del DANE). El `id` es `MZ-<COD_DANE_A>`, el código DANE de 22 dígitos de la manzana.

El distrito tiene unas 237 000 huellas de edificio en OSM. Como puntos individuales, el archivo superaría los 15 MB, y además el censo solo publica hogares y personas a nivel de manzana. Por eso se agregó por manzana. Así, `hogares` y `personas` son conteos reales del censo y se pueden sumar sin inflar el total. Las huellas de OSM se usan como atributo de la manzana (pisos y tipologías precarias).

## Fuentes

| Variable | Fuente | URL | Licencia |
|---|---|---|---|
| Geometría (centroide de manzana), `hogares`, `personas`, `estrato`, `dependientes`, insumos de `material` e `informal` | DANE: MGN 2018 integrado con el CNPV 2018, manzana censal | https://geoportal.dane.gov.co/mparcgis/rest/services/MGN2018/Serv_CapaManzanaInt_2018/MapServer/0 (diccionario: https://www.dane.gov.co/files/geoportal-provisional/MGN2018_Integrado_CNPV2018_InstructivoUso.pdf) | Datos abiertos DANE, con cita de la fuente |
| `ipm` | DANE: Índice de Pobreza Multidimensional por manzana (CNPV 2018 sobre MGN 2020) | https://geoportal.dane.gov.co/mparcgis/rest/services/POBREZA_MULTIDIMENSIONAL/Serv_MGN2020_Integrado_IPM/FeatureServer/325 | Datos abiertos DANE, con cita de la fuente |
| `barrio` | **Primario:** POT de Barranquilla, capa 91 (U-17, 179 barrios); se asigna el polígono que contiene la manzana y, si no, el más cercano. **Respaldo:** OSM `admin_level=9` (120 polígonos) y nodos `place=neighbourhood/suburb/quarter` (~430) si el POT no responde | https://geopendata.barranquilla.gov.co/arcgis/rest/services/SDP_Plan_Ordenamiento_Territorial/POT_Componente_Urbano/MapServer ; https://overpass-api.de / https://www.openstreetmap.org | Barrios: datos abiertos de la Alcaldía (POT). OSM: ODbL 1.0, © colaboradores de OpenStreetMap |
| `localidad` | DANE: atributo `NMB_LC_CM` de la manzana censal (localidad/comuna DANE). Respaldo: polígonos OSM `admin_level=8` | servicio MGN2018 de arriba | Datos abiertos DANE |
| `pisos`, parte de `material` | OpenStreetMap: `way[building]` (centroide y etiquetas `building`, `building:levels`, `building:material`, `roof:material`) | Overpass API | ODbL 1.0 |
| Amenaza de inundación | Drenajes de OSM (`waterway=river/stream/canal/drain/ditch`, `natural=water`) y Copernicus DEM GLO-30 | https://copernicus-dem-30m.s3.amazonaws.com/ (teselas N10/N11 W075) | Copernicus DEM: licencia libre © DLR e.V. 2010-2014 y © Airbus Defence and Space GmbH 2014-2018, provisto bajo el programa COPERNICUS de la UE y la ESA |
| Amenaza de deslizamiento | Pendiente derivada del Copernicus DEM GLO-30 | ídem | ídem |
| Amenaza de incendio de cobertura vegetal | NASA FIRMS: focos de calor históricos de VIIRS S-NPP (2012+) y MODIS (2001+), archivos anuales de Colombia; ESA WorldCover 10 m 2021 v200 | https://firms.modaps.eosdis.nasa.gov/country/ ; https://esa-worldcover.org (tesela N09W075) | FIRMS: datos abiertos de NASA (citar NASA FIRMS). WorldCover: CC BY 4.0, © ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) |
| **Amenaza oficial** de inundación (U-11) y remoción en masa (U-10) | Alcaldía de Barranquilla: POT, Decreto 0893 de 2024; servicio de amenazas `miciudad` | https://miciudad.barranquilla.gov.co/gis/rest/services/riesgos/amenazas/MapServer (capas 1 inundación, 2 remoción) · https://geopendata.barranquilla.gov.co/arcgis/rest/services/SDP_Plan_Ordenamiento_Territorial/POT_Componente_Urbano/MapServer | Datos abiertos de la Alcaldía de Barranquilla, con cita de la fuente |
| `arroyos_estado.geojson` (capa de contexto del mapa) | Distrito de Barranquilla: «Zonificación por influencia de arroyos», servicio `riesgos/influencia` (capa 1), con las clases canalizado y no canalizado. Se descarta «sin influencia». Simplificado a 3 m | https://miciudad.barranquilla.gov.co/gis/rest/services/riesgos/influencia/MapServer/1 | Datos abiertos de la Alcaldía de Barranquilla, con cita de la fuente. Consultado el 9 dic. 2026 |
| campo opcional `riesgo_pot` de `inmuebles.geojson` | Distrito de Barranquilla: «Áreas en riesgo», servicio `riesgos/riesgos` (capa 1; 1.568 polígonos, de riesgo bajo a muy alto, según el POT vigente). Nivel del polígono donde cae el centroide de la manzana; si caen varios, el más alto. «ninguna» si no cae en ninguno: 663 manzanas caen en un área en riesgo. **No entra en la fórmula**: la app lo muestra junto al nivel del modelo como contraste independiente | https://miciudad.barranquilla.gov.co/gis/rest/services/riesgos/riesgos/MapServer/1 | Datos abiertos de la Alcaldía de Barranquilla, con cita de la fuente. Consultado el 9 dic. 2026 |
| campo opcional `arroyo` de `inmuebles.geojson` | Misma zonificación de influencia de arroyos: la manzana cuyo centroide cae en la zona canalizada lleva `arroyo: "canalizado"`, y en la no canalizada, `"sin canalizar"`. Hay 1.580 y 306 manzanas; las otras 5.926 no llevan el campo. Solo cambia el texto de la razón de la medida: no entra en la fórmula del riesgo | ídem | ídem |
| `inundacion_pot.geojson` (capa de contexto del mapa) | Alcaldía de Barranquilla: POT, mapa U-11 de amenaza por inundación (servicio `miciudad`), simplificado a 2 m con nivel y profundidad | Igual que la fila de amenaza U-11 | Datos abiertos de la Alcaldía de Barranquilla, con cita de la fuente |
| `barrios.geojson` oficial (U-17) | Alcaldía de Barranquilla: POT, capa 91 (179 barrios) | https://geopendata.barranquilla.gov.co/arcgis/rest/services/SDP_Plan_Ordenamiento_Territorial/POT_Componente_Urbano/MapServer | Datos abiertos de la Alcaldía de Barranquilla, con cita de la fuente |
| Riesgo (U-12), edificabilidad/alturas (U-16), tratamientos (U-13) | Alcaldía de Barranquilla: POT (capas 79/81, 89) — descargables, aún **no** expuestas en la app | ídem | Datos abiertos de la Alcaldía de Barranquilla |

## Cómo se calcula cada variable

El **raster de 30 m en UTM 18N (EPSG:32618) es el respaldo** y la base del `incendio`; se promedia dentro de cada polígono de manzana (las que no tocan ningún píxel toman el valor de su punto representativo). `inundacion` y `deslizamiento` **no** usan este raster cuando el servicio oficial responde: se asignan desde los polígonos oficiales del POT (ver abajo).

### Amenaza (`amenaza_tipo`, `amenaza_nivel`)

**Prioridad de fuentes.** `inundacion` y `deslizamiento` se toman de los **mapas oficiales del Distrito** (servicio `miciudad`, Decreto 0893/2024): U-11 inundación (Alto/Medio/Bajo, con profundidad) y U-10 remoción en masa (Baja/Media/Alta/Muy Alta/Licuefacción). Son la autoridad: una manzana que no cae en ninguna zona oficial queda con amenaza **0** para ese tipo, sin rellenar con el proxy raster (que sobre-clasificaba). El raster de abajo solo actúa como **respaldo** si el servicio oficial no responde. `incendio` sigue saliendo del raster FIRMS+WorldCover, **atenuado**: solo cuenta con señal ≥ 0.25.

Mapeo de etiquetas oficiales a 0–1 (`scripts/build_data.py` → `NIVEL_INUNDACION`, `NIVEL_REMOCION`):

| Tipo | Bajo/Baja | Medio/Media | Alto/Alta | Muy Alto/Alta | Licuefacción |
|---|---|---|---|---|---|
| Inundación (U-11) | 0.25 | 0.50 | 0.75 | 0.95 | — |
| Remoción en masa (U-10) | 0.10 | 0.10 (fondo) | 0.60 | 0.85 | 0 (no es deslizamiento) |

- En remoción, **Media/Baja** es el fondo de susceptibilidad de casi toda el área urbana; por eso pesa 0.10 (por debajo del umbral 0.15) y no se considera amenaza accionable. Solo **Alta/Muy Alta** cuentan.
- **Licuefacción no cuenta como deslizamiento.** Es la pérdida de firmeza de un suelo arenoso y saturado durante un sismo: una amenaza sísmica, no de ladera. Hasta el 8 dic. 2026 pesaba 0.60, y por eso unas 300 manzanas planas de la ribera (La Luz, Rebolo, La Chinita, Las Flores, Primero de Mayo, Villanueva) salían como «deslizamiento en ladera». Ahora vale 0, y esas manzanas conservan solo la inundación oficial (U-11) donde la tengan. El reto no incluye la amenaza sísmica, así que no se ingiere.
- **Asignación:** inundación por **intersección de polígonos con la manzana ampliada 10 m** (`FRENTE_CALLE_M`). Los corredores de arroyo del U-11 miden unos 7 m de ancho (mediana) porque el arroyo corre por la calle, y la manzana DANE no incluye la calle. Sin ese margen, las casas con frente al arroyo quedaban fuera (304 manzanas con 0 m, 394 con 10 m antes de filtrar las habitadas). Se usa media calzada para no contar la manzana del otro lado de una avenida ancha; remoción por **centroide** de la manzana (zonas amplias; evita inflar por bordes).

- **Antes de todo, el DEM se suaviza.** Copernicus GLO-30 es un modelo de superficie (DSM), así que incluye edificios y árboles. Para reducir ese ruido se le aplica un filtro gaussiano (σ = 2 px ≈ 60 m) antes de derivar pendiente y cotas.
- **Inundación:** `max( sqrt(f_hand · f_dist), 0.9 · f_baja )`.
  - `f_dist = exp(-d/150 m)`, donde `d` es la distancia al drenaje o cuerpo de agua más cercano según OSM.
  - `f_hand = exp(-h/3 m)`, donde `h` es la altura del terreno sobre ese drenaje (una aproximación a HAND).
  - `f_baja = clip((12 m − cota)/9 m)`, que capta la llanura del Magdalena y la ciénaga de Mallorquín.
  - **Limitación:** los arroyos urbanos que corren por calles no siempre están mapeados como `waterway` en OSM, así que esta amenaza los subestima.
- **Deslizamiento:** `clip((pendiente° − 1.5)/5)`, que llega a 1 con 6.5° o más de pendiente (pendiente del DEM suavizado, que subestima las pendientes reales de la ladera suroccidental). Es un indicador de susceptibilidad por pendiente. No incluye geología, porque no hay un mapa geotécnico abierto en formato vectorial.
- **Incendio de cobertura vegetal:** `[0.6 · clip(veg/0.6) + 0.4 · (1 − exp(-n/3))] · sqrt(clip(veg/0.15))`, y luego **atenuación** `clip((valor − 0.25)/0.75, 0, 1)`: el fuego solo cuenta con señal ≥ 0.25 (si no, se lleva a 0).
  - `veg` es la fracción de árboles, arbustos, pastizal, humedal o manglar (WorldCover) en una ventana de unos 330 m.
  - `n` es la densidad de focos FIRMS en un radio de aproximadamente 1 km. Solo se usan los de `type = 0`, es decir, se excluyen las fuentes industriales estáticas.
- **Tipo dominante:** `amenaza_tipo` es la amenaza con mayor nivel. Si el máximo queda por debajo de 0.15, se asigna `"ninguna"` con `amenaza_nivel = 0`.

### Social (DANE CNPV 2018 por manzana)

| Campo | Cálculo |
|---|---|
| `hogares` | `TP16_HOG` (si es 0 y hay personas: `personas/3.5`, mínimo 1) |
| `personas` | `TP27_PERSO` |
| `estrato` | Promedio ponderado de `TP19_EE_E1..E6` (viviendas por estrato de la factura de energía), redondeado a 1-6. Se ignora `E9` (sin estrato). Si falta, se usa la mediana del barrio. |
| `dependientes` | `(TP34_1 [0-9 años] + 0.5·TP34_2 [10-19, aproximación de 10-14] + TP34_7..9 [60 años o más]) / Σ TP34_*` |
| `ipm` | IPM por manzana / 100, emparejado por código DANE. Si no hay pareja, se usa la mediana del barrio (`fuente_ipm` lo indica). |

### Vulnerabilidad física (proxies documentados)

El CNPV integrado a manzana **no publica el material de paredes**, así que `material` e `informal` son proxies:

- **`material`** (0-1, donde 1 es muy precario) = `0.35·(6−estrato)/5 + 0.25·ipm + 0.15·%sin_alcantarillado + 0.10·%sin_acueducto + 0.15·max(%vivienda tipo cuarto/otro, %edificios OSM precarios)`.
  - Edificios OSM precarios: `building=hut/shed/cabin/ruins/container/...`, o material o techo de madera, lata o plástico.
- **`informal`** = estrato promedio ≤ 2 **y** al menos una de estas condiciones:
  - más del 50 % sin alcantarillado;
  - más del 30 % sin acueducto;
  - más del 25 % de viviendas tipo cuarto u otro (contenedor, carpa, refugio…);
  - más del 30 % de edificios OSM precarios.
- **`pisos`:** mediana de `building:levels` de OSM si la manzana tiene al menos 2 edificios con ese dato. Si no, se estima por tipo de vivienda: más del 60 % apartamentos da 4 pisos, más del 25 % da 2 pisos, y en otro caso 1 piso.

## Campos `fuente_*` (códigos cortos, repetidos en cada feature)

| Código | Significado |
|---|---|
| `DANE-MGN2018-mz` | Centroide oficial de la manzana censal |
| `DANE-CNPV2018-mz` | Valor del censo 2018 para esa manzana |
| `DANE-CNPV2018-mediana-barrio` | La manzana no tenía el dato; se usó la mediana del barrio |
| `DANE-IPM2018-mz` / `DANE-IPM2018-mediana-barrio` | IPM de la manzana / mediana del barrio |
| `OSM-admin9` | Un polígono de barrio OSM contiene la manzana (64 %) |
| `OSM-place-nodo` | La manzana no cae en ningún polígono: se le asigna el nodo `place=neighbourhood` de OSM más cercano, a 700 m o menos (35 %) |
| `OSM-admin9-cercano` | Último recurso: el polígono de barrio más cercano (<1 %) |
| `POT-U17` / `POT-U17-cercano` | Barrio oficial del POT (capa 91) que contiene la manzana / el más cercano (respaldo) |
| `POT-U11-miciudad` | Inundación desde el mapa oficial del Distrito (U-11, Decreto 0893/2024) |
| `POT-U10-miciudad` | Remoción en masa desde el mapa oficial del Distrito (U-10, Decreto 0893/2024) |
| `OSM-waterway+COP-DEM30` | Inundación de respaldo (drenajes OSM + DEM Copernicus) |
| `COP-DEM30-pendiente` | Deslizamiento de respaldo (pendiente del DEM) |
| `FIRMS+ESA-WorldCover` | Incendio (focos históricos + vegetación) |
| `COP-DEM30+OSM+FIRMS(<0.15)` | Ninguna amenaza supera 0.15 |
| `OSM-building:levels` / `proxy-DANE-tipo-vivienda` | Origen de `pisos` |
| `proxy-CNPV+IPM+OSM` | `material` (fórmula de arriba) |
| `proxy-CNPV-servicios` | `informal` (regla de arriba) |

## Supuestos y limitaciones

- **Distribución resultante y control:** en la última corrida, el 83,5 % de las manzanas no queda en ninguna zona oficial (ni inundación ni remoción Alta/Muy Alta, y con incendio atenuado), el 9,8 % tiene incendio como amenaza dominante, el 3,9 % inundación y el 2,8 % deslizamiento. La inundación oficial es localizada (corredores de arroyo y ribera) y no cubre todo el casco urbano. Como control, el deslizamiento cae en la ladera suroccidental (El Bosque, Me Quejo, La Esmeralda, Nueva Colombia, Carlos Meisel) y la inundación en la ribera (La Chinita, La Luz, Rebolo) y en los arroyos del suroccidente (Santo Domingo de Guzmán, Por Fin, Evaristo Sourdis, La Manga, Las Américas).

- **Datos de 2018:** el censo es de 2018 y el IPM por manzana se construyó con el CNPV 2018. Los barrios nuevos posteriores a 2018 no aparecen.
- **Amenazas: oficiales + un proxy.** `inundacion` y `deslizamiento` vienen de los mapas oficiales del POT (`miciudad`, Decreto 0893/2024); `incendio` sigue siendo un indicador de susceptibilidad (FIRMS + WorldCover) y se documenta como tal. Si aparece una capa oficial de incendio, reemplaza al raster sin cambiar el esquema.
- **Límites del incendio (revisado el 9 dic. 2026).** Las 9 manzanas críticas que quedan fuera de las «Áreas en riesgo» oficiales son todas de incendio, porque el mapa oficial no cubre esa amenaza: Villanueva (4), Juan Mina (4) y Barlovento (1).
  - En Villanueva hay 55 focos FIRMS a menos de 1 km de la manzana crítica tomada como muestra (`…21020544`), 15 de ellos a menos de 300 m. Se repiten cada año y van en aumento (15 en 2025), y muchos caen en píxeles con vegetación de WorldCover. La señal es real, no un artefacto.
  - Dos límites que hay que decir al presentarla:
    1. VIIRS ubica cada foco con una precisión de ~375 m (MODIS, ~1 km), así que la posición exacta frente a una manzana es aproximada.
    2. FIRMS clasifica como «incendio presunto de vegetación» (`type = 0`) cualquier foco que no sea industrial estático, de modo que puede incluir quemas de basura o de lotes. Por eso en la app esta amenaza es un indicador de susceptibilidad, no un mapa oficial.
- **Barrios (POT vs OSM):** `barrio` y `barrios.geojson` usan los **179 barrios oficiales del POT** (capa 91). Si el servicio del POT no responde, se cae a OSM (`admin_level=9` + nodos `place=neighbourhood`), que es una aproximación de los límites.
- **Barrios repartidos entre dos localidades:** la `localidad` de la manzana viene del DANE (`NMB_LC_CM`); la del polígono de barrio, de la moda de sus manzanas. Por eso un mismo barrio puede quedar repartido entre dos localidades (por ejemplo, Las Terrazas).
- **Población total:** la suma de `personas` es de unas 1,11 M, menos que la población censada del distrito. La diferencia se debe a que se excluyen las manzanas sin hogares ni personas y a que el censo tiene personas que no quedaron asignadas a ninguna manzana (población en LEA o con omisión imputada solo a nivel municipal).
- **Atribución obligatoria** al publicar: «© colaboradores de OpenStreetMap (ODbL)», «Fuente: DANE, CNPV 2018 y MGN», «Copernicus DEM © DLR/Airbus, programa Copernicus», «ESA WorldCover 2021 (CC BY 4.0)», «NASA FIRMS», «Alcaldía de Barranquilla – POT, Decreto 0893 de 2024 y servicio de amenazas».

## Datos que NO están como conjunto abierto (y cómo se manejan)

- **Microzonificación sísmica de Barranquilla.** El SGC publica el mapa nacional de amenaza sísmica y la microzonificación de Bogotá, Cali y Popayán, pero **no una capa abierta de microzonificación para Barranquilla**; el POT no expone una capa pública dedicada en los servicios ArcGIS consultados. No se ingiere; si se consigue el estudio (PDF/shapefile de la Oficina de Gestión del Riesgo), se reemplaza la capa sin cambiar el esquema.
- **Estudio geotécnico por lote.** Es un requisito por proyecto que se radica en las **Curadurías Urbanas**; no existe como dataset abierto agregado. No se ingiere. Queda como integración futura (consulta por predio) y como variable de decisión para obras nuevas.
- **Riesgo y edificabilidad (U-12/U-16).** Ya están descargables (capas 79/81 y 89 del POT), pero **mostrarlas** en la app requiere cambios en `src/data/schema.ts`, `adapter.ts` y la interfaz (parte de Luis). Por eso hoy solo se documentan y se usan los campos ya soportados por el esquema (`amenaza_tipo/nivel`, `barrio`, `localidad`).
