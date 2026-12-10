# Reglas de trabajo para agentes de IA · Previene Quilla

Este archivo es para cualquier agente de IA (Claude Code, Cursor, Copilot, Codex, etc.) que trabaje en este repo. `CLAUDE.md` y `GEMINI.md` lo importan, así que Claude Code y Gemini CLI lo leen solos. **Léelo completo antes de tocar código.** El contexto del proyecto, la metodología y las tareas de cada integrante están en [`README.md`](README.md).

## 0. Lo primero en cada sesión

1. Pregunta (o identifica por la rama actual con `git branch --show-current`) **para qué integrante trabajas**. Cada rama `pulido/<nombre>` corresponde a un rol (sección 2).
2. Si estás en `main`, **no edites nada** (salvo que trabajes para Luis, ver «Git»): cámbiate a la rama del integrante (`git checkout pulido/<nombre>`).
3. Trae lo último: `git pull origin main`.
4. Lee las tareas de ese integrante en [`docs/equipo.md`](docs/equipo.md) («Reparto») y su bitácora en `docs/bitacora/<nombre>.md` para saber qué se hizo ya. Trabaja en esas tareas, no en otras.

## 1. Reglas generales (todos los roles)

### Alcance
- **Solo edita los archivos de tu rol** (tabla de la sección 2). Si la tarea necesita cambiar un archivo de otro rol, **no lo edites**: explícale al integrante qué cambio pedir y a quién.
- No rehagas ni reescribas lo que ya funciona. El trabajo es **pulir** la base existente.
- No agregues dependencias nuevas (`npm install`, `pip install`) sin que el integrante lo apruebe. `package.json` es de Maxy.
- No agregues blockchain ni servidores propios. La única base de datos es el proyecto **Supabase** ya creado (sección 3): no crees otra ni agregues el SDK `@supabase/supabase-js` (el cliente es `fetch` puro en `src/data/supabase.ts`).
- La app debe seguir funcionando **sin Supabase** (sin `.env.local` o sin internet): datos estáticos y rol funcionario en modo demo.

### Contrato de datos (no romper)
- El esquema interno está en `src/data/schema.ts` (`Inmueble`). Todo dataset debe normalizarse a él mediante `src/data/adapter.ts`.
- `public/data/real/inmuebles.geojson` debe tener exactamente las propiedades del esquema. Si alguien necesita cambiar el esquema, **lo decide Luis**.
- La fórmula del riesgo (`100 · A · (w·Vf + (1−w)·Vs)`) y los niveles (bajo <25, medio 25–50, alto 50–75, crítico ≥75) solo los cambia Luis, y si cambian se actualiza el README.

### Documentar cada cambio (obligatorio)
Todo lo que se agregue o cambie **se documenta en el mismo PR**, para que el trabajo quede unificado y rastreable por rol:
1. **Bitácora del rol:** agrega una entrada arriba de todo en `docs/bitacora/<nombre>.md` con fecha, qué, por qué, archivos, cómo probarlo, sección del README actualizada y link del PR. Sigue el formato que está en ese archivo.
2. **README actualizado:** si el cambio afecta algo que el README describe (funcionalidad, fórmula, supuestos, datos, archivos, comandos, arquitectura), actualiza **esa sección** en el mismo PR. El README siempre debe describir la app tal como está en `main`.
3. **Tareas:** marca `[x]` en tus tareas de `docs/equipo.md`. Si aparece una tarea nueva, agrégala en tu lista.
4. **Conflictos en Markdown:** cada uno escribe en su bitácora y en sus casillas. Si dos tocan la misma sección del README, al hacer `git pull origin main` conserva **ambos** cambios.
5. Un PR sin entrada en la bitácora o con el README desactualizado **no se une**. El agente debe recordárselo al integrante antes del commit.

### Calidad antes de commit
- `npm test` debe pasar (tests en `src/model/model.test.ts` y `src/data/reto.test.ts`). Si cambias el modelo o los datos del reto, vuelve a generar los entregables con `npm run entregables`.
- `npm run build` debe compilar sin errores de TypeScript.
- Si cambias algo visible, **ábrelo en el navegador** (`npm run dev`, http://localhost:5173) y verifica que funcione: ranking → zona → clic en inmueble → «Ejecutar plan».
- No dejes `console.log`, código comentado ni archivos temporales.

### Git
- **Nunca hagas commit ni push a `main`.** Solo a la rama del integrante: `git push origin pulido/<nombre>`.
- **Excepción (desde el 9 de diciembre):** cuando trabajas para **Luis**, los commits van directo a `main` y se suben con `git push origin main`, por decisión de Luis para el cierre del hackatón. Los demás integrantes siguen con su rama y PR.
- Commits pequeños, uno por tarea, con mensaje en español en una línea: qué cambió (ej.: `Mapa: tooltip con nivel y puntaje`).
- **No agregues trailers de coautoría** (`Co-Authored-By: ...`) ni pongas al agente como autor del commit.
- No uses `git push --force`, `git reset --hard` ni reescribas historia sin que el integrante lo pida explícitamente.
- Para integrar a `main`: el integrante abre un Pull Request en GitHub. **Luis revisa y une**; el agente no hace merge a `main`.
- Si hay conflictos con `main`, resuélvelos en la rama del integrante y muéstrale el resultado antes de hacer commit.

### Seguridad y datos
- Nunca subas claves, tokens ni credenciales (por ejemplo, una MAP_KEY de NASA FIRMS). Van en variables de entorno o en un `.env` que **no** se sube.
- Supabase: en el navegador solo va la **clave publicable** (`sb_publishable_…`). La clave secreta (`sb_secret_…`, `service_role`) y la contraseña de la base de datos **nunca** van en el código, en el chat, en los docs ni en Vercel con prefijo `VITE_`.
- Los hogares son **datos personales** (Ley 1581 de 2012): las filas por hogar viven solo en Supabase (tabla `hogares`, con RLS) y en `data/privado/hogares.csv` (solo para tests y para generar la semilla). **Nunca** copies `hogares.csv` a `public/`: lo público es `public/data/reto/hogares_resumen.csv` (agregado por inmueble, sin teléfonos).
- No subas `node_modules/`, `dist/`, `scripts/.cache/` ni archivos de más de 15 MB.
- Toda cifra o dato real que se agregue (en la app, el README o el pitch) lleva **fuente y fecha**. Si no se puede verificar, se marca como «por verificar» o no se usa.
- Los datos semilla (`public/data/seed/`) son sintéticos: nunca los presentes como reales.

### Idioma y estilo
- Interfaz, textos, commits y documentación en **español**.
- Código en TypeScript estricto; sigue el estilo existente (nombres en español para el dominio: `amenaza`, `inmueble`, `zona`, `medida`).
- Términos fijos en toda la app: «inmueble», «zona», «crítico/alto/medio/bajo», «reubicar/mitigar/comunicar/vigilar».

## 2. Roles

| Rama | Integrante | Rol | Archivos que puede editar |
|---|---|---|---|
| `pulido/luis` | Luis | Modelo, integración, tests y diseño del mapa; revisa y une los PR | `src/model/*`, `src/data/*`, `src/components/Map.tsx`, los estilos del mapa en `src/styles.css`, `supabase/*`, `data/privado/*`, `scripts/supabase_datos.ts`, `scripts/entregables.ts` |
| `pulido/ronaldo` | Ronaldo | Datos reales | `scripts/*`, `public/data/real/*`, `public/data/seed/*` |
| `pulido/maxy` | Maxy | Funcionalidad del frontend, diseño visual y UX (salvo el mapa), rendimiento y deploy | `src/App.tsx`, `src/components/*` (menos `Map.tsx`), `src/styles.css` (menos los estilos del mapa), `index.html`, `vite.config.ts`, `package.json`, `package-lock.json`, `vercel.json` |
| `pulido/steven` | Steven | Validación, contenido y pitch | `docs/pitch.md`, `docs/jurado.md`, sección 1 de `README.md` |
| `pulido/pimienta` | Pimienta | Investigación de referencias y plan de respaldo | `docs/investigacion/*`, `public/data/referencia/*` |

Además de sus archivos, **todos** pueden editar: su bitácora `docs/bitacora/<nombre>.md`, sus casillas (`[ ]` → `[x]`) en `docs/equipo.md` y la sección del README que describa lo que cambiaron.

### Luis · modelo, tests y diseño del mapa
- Cada cambio en `src/model/` va con su test en `src/model/model.test.ts`.
- Los supuestos (pesos, efectos, costos) deben verse en la UI («Supuestos del modelo») y en el README. Si cambian, se actualizan ambos.
- **El mapa es de Luis:** `src/components/Map.tsx` y sus estilos en `src/styles.css` (bloques «Mapa», «Tooltip del mapa», «Estados del mapa», «Mapa: iconos, leyenda y acabado» y «Controles de vista del mapa»; clases `.map*`, `.tt-popup` y `.maplibregl-*`). El resto del diseño lo decide Maxy.
- Los colores de nivel (`NIVEL_COLOR` en `schema.ts`) los usa el mapa: solo los cambia Luis.

### Ronaldo · datos reales
- El pipeline es `scripts/build_data.py` (Python 3.13, `scripts/requirements.txt`). Debe correr de punta a punta con un solo comando.
- La salida `public/data/real/inmuebles.geojson` debe cumplir el esquema exacto y pesar menos de 15 MB (agregar o muestrear si hace falta).
- Cada fuente va documentada en `public/data/real/FUENTES.md` (URL, licencia, fecha y supuestos).
- Las descargas van en `scripts/.cache/` (ignorado por git). Respeta los límites de las APIs (Overpass, DANE): nada de bucles agresivos.
- No modifiques `src/`: si el adapter necesita un cambio, pídeselo a Luis.

### Maxy · funcionalidad, diseño, rendimiento y deploy
- **Diseño libre salvo el mapa:** Maxy puede cambiar colores, tipografía, layout, tarjetas, paneles, controles e `index.html` como quiera. No toques `src/components/Map.tsx` ni los estilos del mapa (ver la sección de Luis): si un cambio de diseño necesita algo en el mapa, pídeselo a Luis.
- Usa los colores de nivel de `NIVEL_COLOR` (`schema.ts`) para que el resto de la app coincida con el mapa.
- Todo debe verse bien en el proyector (1280×720), en laptop y en celular, y el mapa debe seguir visible y usable.
- El sitio se despliega estático en Vercel desde `main`. No agregues funciones de servidor.
- Optimiza sin cambiar resultados: el plan con los mismos datos y parámetros debe dar los mismos números (los tests lo verifican).
- Cualquier dependencia nueva se justifica en el PR.

### Steven · validación, contenido y pitch
- Cada cifra del pitch con fuente, fecha y link en `docs/pitch.md` o `docs/jurado.md`.
- No edites código. Las correcciones de texto de la interfaz se le pasan a Maxy, y las del mapa o de las razones de cada medida (`src/model/measures.ts`) a Luis (lista de «dice X → debe decir Y»).
- El pitch dura 5 minutos más 5 de preguntas del jurado y se centra en las dos preguntas del reto y la demo.

### Pimienta · investigación y respaldo
- Todo hallazgo con fuente, fecha y link. Separa lo verificado de lo estimado.
- Formato de costos: tabla `medida | unidad | costo (COP) | año | fuente`, para que Luis pueda pasarla directo a `src/model/measures.ts`.
- Las capas GeoJSON de referencia van en `public/data/referencia/` con un `README` que diga de dónde salen.
- No edites código ni los datos de Ronaldo: entrega y avisa.

## 3. Contexto técnico actual (léelo antes de cambiar datos, modelo o base de datos)

### Reto «Territorio Previene» y los dos datasets
- El reto del evento (documento «Hackaton Territorios Inteligentes - Reto Prevención del Riesgo v3») entrega un **sample oficial** que la app **debe** usar. **Requisito 1 del reto:** cargarlo y limpiarlo (duplicados, coordenadas invertidas, vacíos y barrios inconsistentes). Lo hace `limpiarReto()` en `src/data/reto.ts` cada vez que la app abre, y el paso 1 de la app muestra el informe: 5 duplicados quitados, 3 coordenadas invertidas corregidas (INM-00067, INM-00142, INM-00259), 6 barrios en mayúsculas normalizados, 37 vacíos imputados y marcados «sin dato», y 41 construcciones de 2026 detectadas. Los tests de `src/data/reto.test.ts` fijan esas cifras: si cambias la limpieza, deben seguir dando lo mismo o actualizarse con su porqué. Está en `public/data/reto/`: `inmuebles.csv` (915 filas en bruto, 910 tras limpiar), `zonas_amenaza.geojson` (14 zonas), `eventos_historicos.csv`, `estaciones_lluvia.csv`, `lluvia_horaria_sep2026.csv`, `costos_referencia.csv`, `diccionario_de_datos.csv` y `hogares_resumen.csv` (generado).
- La app abre con el sample (selector «Datos» en el encabezado). Barranquilla con datos reales (`public/data/real/`) queda como segunda opción.
- Cómo se cumple cada requisito del reto: tabla en `README.md`, sección «Reto «Territorio Previene»: cómo cumplimos».
- Entregables generados: `docs/entregables/` (`resultados_riesgo_inmuebles.csv`, `plan_prevencion_por_zona.csv`, `resumen.json`), con `npm run entregables`. Documentos: `docs/modelo-riesgo.md`, `docs/plan-prevencion.md`, `docs/integracion.md`.

### Piezas del código del reto
| Archivo | Qué hace |
|---|---|
| `src/data/reto.ts` | Lee y limpia el sample (duplicados, coordenadas invertidas, barrios en mayúsculas, vacíos imputados, construcciones de 2026), resume hogares, arma zonas y geometría, aplica visitas de campo |
| `src/data/schema.ts` | `Inmueble` con `zona?` y `reto?: DatosReto`; `claveZona(i) = i.zona ?? i.barrio` agrupa el plan |
| `src/model/risk.ts` | Modelo con las variables del sample (amenaza por nivel + ajuste de sitio + historial; Vf y Vs con pesos documentados en `docs/modelo-riesgo.md`) |
| `src/model/prioritize.ts`, `measures.ts`, `costeoReto.ts` | Plan por zona, prioridad, presupuesto en orden estricto, costeo con `costos_referencia.csv` |
| `src/model/lluvia.ts` | Alerta temprana: zonas cuya estación supera su umbral horario |
| `src/data/supabase.ts` | Cliente Supabase (Auth + PostgREST con `fetch`) |
| `src/components/Login.tsx`, `AlertaLluvia.tsx`, `ZonePanel.tsx` | Acceso de funcionario, alerta y envío simulado con auditoría, formulario de visita de campo |
| `scripts/supabase_datos.ts` | Genera `hogares_resumen.csv` y `supabase/seed.sql` desde `data/privado/hogares.csv` |
| `src/data/reto.test.ts` | Tests del sample (cifras de limpieza, modelo, plan, costos, alertas, privacidad, visitas) |

### Base de datos: Supabase
- **Proyecto:** `miclpsqgufsnvmuoqtzk` · URL `https://miclpsqgufsnvmuoqtzk.supabase.co`.
- **Variables** (en `.env.local`, que no se sube, y en Vercel): `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY`. Plantilla en `.env.example`. Tras cambiarlas, reinicia `npm run dev`.
- **Esquema:** `supabase/migrations/20261209120000_privacidad_hogares.sql` y `20261209130000_resumen_tabla_esquema_privado.sql` (corrige las alertas del Security Advisor). Ambas se pueden volver a correr. `supabase/seed.sql` carga los 1.220 hogares y recalcula el resumen. `supabase/instalar.sql` = las dos migraciones + la semilla, para pegar en el SQL Editor de un proyecto nuevo.
- **Estado (9 dic.):** instalado en el proyecto, con 1.220 hogares (4.560 personas en 887 inmuebles con hogares). Security Advisor sin errores ni avisos. Verificado con la clave publicable: sin sesión, `hogares`, `visitas`, `envios_alerta` y `funcionarios` responden 401, y `hogares_resumen` es idéntico a `hogares_resumen.csv`.
- **Cómo se cargó:** por el SQL Editor del panel. El conector MCP de Supabase de este equipo está en otra cuenta y no ve este proyecto; no uses la contraseña de la base de datos ni la clave secreta para cargar.

| Objeto | Quién lo ve | Para qué |
|---|---|---|
| `funcionarios` | Cada funcionario ve su propia fila | Lista de cuentas autorizadas (`user_id` → `auth.users`) |
| `privado.es_funcionario()` | No está en la API (esquema `privado`) | `security definer`; la usan las políticas RLS. La app sabe si la cuenta es funcionario leyendo su propia fila de `funcionarios` |
| `hogares` | Solo funcionarios (RLS) | Filas por hogar: teléfono enmascarado, canal, `acepta_notificaciones` |
| `hogares_resumen` (tabla) | Lectura pública (`anon`), nadie escribe por la API | Agregado por inmueble que usa el modelo; igual a `hogares_resumen.csv`. Se recalcula con `privado.refrescar_resumen()` (lo llama `seed.sql`) |
| `visitas` | Leer/insertar solo funcionarios | Visitas de campo; corrigen estado y material en el modelo |
| `citas` | Leer/insertar/actualizar solo funcionarios | Agenda de citas de campo con canal sugerido por el agente, urgencia y estado (`20261209140000_citas_campo.sql`) |
| `envios_alerta` | Leer/insertar solo funcionarios | Auditoría de cada envío de alerta (quién, cuándo, cuántos, canal) |

- **Roles en la app:** «Consulta ciudadana» en `/consulta` (sin cuenta: solo agregados por barrio) y «Funcionario» en `/` (la herramienta interna siempre pide acceso: cuenta de Supabase Auth, que ve inmuebles, hogares, visitas y envío, o «Entrar como funcionario de prueba», sin filas de hogares).
- **Cuentas:** no hay registro abierto. El administrador crea el usuario en Authentication y lo autoriza con `insert into public.funcionarios (user_id) select id from auth.users where email = '<correo>';`.
- **Mensajes:** solo a hogares con `acepta_notificaciones = true`. El envío es **simulado** (los teléfonos del sample son ficticios); queda registrado en `envios_alerta`.
- Para cambiar el esquema: crea una migración nueva en `supabase/migrations/` (no edites una ya aplicada), actualiza esta tabla y `docs/integracion.md`.

## 4. Fechas límite

- **10 de diciembre, 1:00 p. m.:** congelamiento del código. Después solo arreglos críticos aprobados por Luis.
- **10 de diciembre, 3:00 p. m.:** cierre de entregas en DoraHacks.
- **10 de diciembre, 4:00 p. m.:** pitch.

Si una tarea no cabe antes del congelamiento, dilo pronto y propón una versión más pequeña.
