# Documento de integración · entregable 4

*Máximo 3 páginas. Cómo pasaría el prototipo a operar en una entidad pública de gestión del riesgo.*

## 1. Arquitectura y costos

- **Hoy:** una aplicación web estática (React + MapLibre) que hace todo el cálculo en el navegador, desplegada en Vercel, más un proyecto **Supabase** (Postgres administrado + Auth) que guarda solo lo protegido:
  - `hogares`: filas por hogar, legibles solo por funcionarios (Row Level Security).
  - `hogares_resumen`: tabla agregada por inmueble, de lectura pública y sin escritura por la API; es lo que usa el modelo. Se recalcula desde `hogares` en cada cargue.
  - `visitas`: visitas de campo registradas desde el celular; corrigen estado y material en el modelo.
  - `envios_alerta`: auditoría de cada envío (quién, cuándo, a cuántos, por qué canal).
  - `funcionarios` + `privado.es_funcionario()`: quién tiene acceso. La función vive en un esquema que la API no expone. No hay registro abierto.
  El Security Advisor de Supabase no reporta errores ni avisos.
  El esquema está en [`supabase/migrations/`](../supabase/migrations). El plan gratuito de Supabase alcanza para el piloto. Si no hay conexión, la app sigue funcionando con los datos estáticos.
- **En producción, tres piezas pequeñas** que un equipo de 2 o 3 personas puede operar:
  1. **Repositorio de datos geográficos:** PostgreSQL + PostGIS, el mismo Supabase del prototipo con la extensión PostGIS, o la nube del Distrito (unos USD 25–50 al mes).
  2. **API REST** (FastAPI o Node) que publica las capas y recalcula el plan con el mismo modelo del prototipo, que ya está separado de la interfaz en [`src/model/`](../src/model).
  3. **La misma app web** con dos roles.
- **Todo es software libre.** No hay licencias de SIG propietario.

## 2. Formatos y estándares

| Qué | Formato | Estándar |
|---|---|---|
| Zonas de amenaza, cauces, inmuebles | GeoJSON (EPSG:4326) | RFC 7946; publicable también como OGC API Features o WFS |
| Tablas de inmuebles, hogares, eventos, lluvia | CSV UTF-8 | El mismo diccionario del sample (`diccionario_de_datos.csv`) |
| Resultados del modelo | CSV y JSON | `id_inmueble, puntaje, nivel, posicion` + factores |
| Plan por zona | CSV y JSON | Una fila por zona, con medida, orden, meta y razón |
| Intercambio con sistemas | API REST con OpenAPI 3 | JSON; autenticación OAuth 2.0 / OpenID Connect |

**Endpoints propuestos:**

| Endpoint | Para qué |
|---|---|
| `GET /zonas` | Polígonos de cada zona con su riesgo agregado (público) |
| `GET /zonas/{id}/plan` | Plan de la zona |
| `GET /inmuebles?zona=&nivel=` | Lista de inmuebles (solo funcionario) |
| `GET /inmuebles/{id}/explicacion` | Por qué el inmueble tiene ese puntaje (solo funcionario) |
| `POST /plan/simular` | Recalcula el plan con otro presupuesto o pesos |
| `POST /alertas/lluvia` | Recibe la lectura de una estación |

## 3. Conexión con los sistemas institucionales

| Sistema | Qué aporta | Cómo se conecta |
|---|---|---|
| **Catastro** (IGAC / catastro multipropósito) | Predio, área, avalúo, uso, número de pisos | Cruce por `codigo_predial` (número predial nacional). Los inmuebles informales, sin predio, quedan con la llave del levantamiento de campo |
| **SISBÉN IV** (DNP) | Grupo A–D de cada hogar | Convenio de intercambio con el DNP. Se recibe solo el grupo por hogar, ya unido al predio por la entidad; nunca nombres ni documentos |
| **POT** | Zonas de amenaza (inundación, remoción en masa) y suelo de protección | Las capas del POT reemplazan `zonas_amenaza.geojson` con el mismo esquema. El prototipo ya lo hace con el POT real de Barranquilla (Decreto 0893 de 2024) |
| **Sistemas de emergencias** (línea 123, bomberos, Defensa Civil, SIRE/UNGRD) | Eventos con fecha, lugar y afectación | Exportación periódica a `eventos_historicos` o un webhook por evento. Alimenta el historial de cada zona y los `eventos_previos` del inmueble |
| **Red de estaciones** (IDEAM o propias) | Lluvia por hora | Lectura cada 10–60 min por API. Si se supera el umbral de la zona, se dispara la alerta |

## 4. Actualización de los datos

| Dato | Frecuencia | Cómo |
|---|---|---|
| Lluvia | Continua | Por API |
| Eventos de emergencia | Diaria | Exportación o webhook |
| Visitas de campo | Al momento | Formulario móvil del funcionario, que actualiza estado estructural, material y `fecha_ultima_visita` y borra la marca «sin dato» |
| Catastro y SISBÉN | Trimestral | Cargue por lotes |
| POT | Cuando se revise | Reemplazo de la capa de zonas |

- **Cada cargue pasa por la misma limpieza del prototipo** ([`src/data/reto.ts`](../src/data/reto.ts)):
  - quita duplicados;
  - corrige coordenadas invertidas;
  - normaliza nombres de barrio;
  - marca vacíos;
  - detecta construcciones nuevas.
- **Cada cargue deja un informe** como el que muestra la app en el paso 1.
- **El plan se recalcula en segundos.**

## 5. Canales de notificación

- **Alerta general de zona** (por ejemplo, «lluvia sobre el umbral en ZI-04»):
  - **Canales:** perifoneo, radio comunitaria, redes de la entidad y difusión celular.
  - **Datos personales:** ninguno. Puede ir a todos.
- **Mensajes a un hogar:**
  - **Canales:** WhatsApp Business API, SMS (pasarela de un operador) o llamada automatizada (IVR), según `canal_contacto_preferido`. Si el hogar pidió visita presencial, va a la agenda de campo.
  - **A quién:** **solo** a hogares con `acepta_notificaciones = True`.
  - **En el prototipo:** el envío es simulado, con los teléfonos enmascarados del sample.
- **Ficha para la familia:** se imprime desde la app con el nivel de riesgo, el porqué y qué hacer. No lleva nombres ni teléfonos.

## 6. Protección de datos personales (Ley 1581 de 2012)

- **Minimización.** El mapa público usa solo cifras agregadas por zona. Los hogares viven en una tabla aparte de los inmuebles, unida por `id_inmueble`. No se guardan nombres ni documentos, y el teléfono queda enmascarado para todos los usuarios menos el módulo de envío.
- **Roles.** El prototipo ya tiene dos roles:
  - *Consulta pública:* zonas, medidas y metas. No hay puntos por inmueble, lista de inmuebles ni descargas de resultados por inmueble.
  - *Funcionario:* inmuebles, explicación, ficha y envío.
  En el prototipo el funcionario inicia sesión con Supabase Auth y la base de datos le niega las filas de hogares a cualquier otro (RLS, no solo la interfaz). En producción, el rol sale del login institucional (OpenID Connect, que Supabase Auth acepta como proveedor), y se agregan *administrador de datos* y *equipo de campo*.
- **Finalidad y autorización.** Los datos se usan solo para prevención del riesgo. Los mensajes dirigidos respetan la autorización de cada hogar. Cada envío ya queda registrado en `envios_alerta`; en producción se agrega el registro de quién consultó qué inmueble.
- **Archivos públicos.** El sitio solo publica `hogares_resumen.csv` (agregado por inmueble, sin teléfonos ni canales por hogar). El archivo con filas por hogar no se despliega.
- **Seguridad.** Cifrado en tránsito (HTTPS) y en reposo. En el navegador solo va la clave publicable de Supabase; la clave secreta nunca sale del panel. Las copias de respaldo quedan en la infraestructura de la entidad. Los datos abiertos que se publiquen van anonimizados y agregados por zona.

## 7. Cómo escala

- **Más territorio:** el modelo trabaja por zona e inmueble, así que crecer a toda la ciudad es cargar más filas. El prototipo ya corre con 7.812 manzanas reales de Barranquilla.
- **Más amenazas** (sismo, erosión costera, tecnológicas): cada una entra con su capa de amenaza, su ajuste del sitio y su efecto de medida, sin cambiar la fórmula.
- **Imágenes satelitales o de drones** (fuera de alcance del reto): servirían para detectar construcciones nuevas en zonas de amenaza y actualizar el material de los techos. Llegarían como una capa más a la misma API.
