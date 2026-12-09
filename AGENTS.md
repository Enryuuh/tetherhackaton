# Reglas de trabajo para agentes de IA · Barranquilla Previene

Este archivo es para cualquier agente de IA (Claude Code, Cursor, Copilot, Codex, etc.) que trabaje en este repo. **Léelo completo antes de tocar código.** El contexto del proyecto, la metodología y las tareas de cada integrante están en [`README.md`](README.md).

## 0. Lo primero en cada sesión

1. Pregunta (o identifica por la rama actual con `git branch --show-current`) **para qué integrante trabajas**. Cada rama `pulido/<nombre>` corresponde a un rol (sección 2).
2. Si estás en `main`, **no edites nada**: cámbiate a la rama del integrante (`git checkout pulido/<nombre>`).
3. Trae lo último: `git pull origin main`.
4. Lee las tareas de ese integrante en `README.md` (sección 5, «Reparto») y su bitácora en `docs/bitacora/<nombre>.md` para saber qué se hizo ya. Trabaja en esas tareas, no en otras.

## 1. Reglas generales (todos los roles)

### Alcance
- **Solo edita los archivos de tu rol** (tabla de la sección 2). Si la tarea necesita cambiar un archivo de otro rol, **no lo edites**: explícale al integrante qué cambio pedir y a quién.
- No rehagas ni reescribas lo que ya funciona. El trabajo es **pulir** la base existente.
- No agregues dependencias nuevas (`npm install`, `pip install`) sin que el integrante lo apruebe. `package.json` es de Maxy.
- No agregues backend, base de datos, autenticación ni blockchain: el reto no lo pide y la app es estática.

### Contrato de datos (no romper)
- El esquema interno está en `src/data/schema.ts` (`Inmueble`). Todo dataset debe normalizarse a él mediante `src/data/adapter.ts`.
- `public/data/real/inmuebles.geojson` debe tener exactamente las propiedades del esquema. Si alguien necesita cambiar el esquema, **lo decide Luis**.
- La fórmula del riesgo (`100 · A · (w·Vf + (1−w)·Vs)`) y los niveles (bajo <25, medio 25–50, alto 50–75, crítico ≥75) solo los cambia Luis, y si cambian se actualiza el README.

### Documentar cada cambio (obligatorio)
Todo lo que se agregue o cambie **se documenta en el mismo PR**, para que el trabajo quede unificado y rastreable por rol:
1. **Bitácora del rol:** agrega una entrada arriba de todo en `docs/bitacora/<nombre>.md` con fecha, qué, por qué, archivos, cómo probarlo, sección del README actualizada y link del PR. Sigue el formato que está en ese archivo.
2. **README actualizado:** si el cambio afecta algo que el README describe (funcionalidad, fórmula, supuestos, datos, archivos, comandos, arquitectura), actualiza **esa sección** en el mismo PR. El README siempre debe describir la app tal como está en `main`.
3. **Tareas:** marca `[x]` en tus tareas de la sección 5 del README. Si aparece una tarea nueva, agrégala en tu lista.
4. **Conflictos en Markdown:** cada uno escribe en su bitácora y en sus casillas. Si dos tocan la misma sección del README, al hacer `git pull origin main` conserva **ambos** cambios.
5. Un PR sin entrada en la bitácora o con el README desactualizado **no se une**. El agente debe recordárselo al integrante antes del commit.

### Calidad antes de commit
- `npm test` debe pasar (tests del modelo en `src/model/model.test.ts`).
- `npm run build` debe compilar sin errores de TypeScript.
- Si cambias algo visible, **ábrelo en el navegador** (`npm run dev`, http://localhost:5173) y verifica que funcione: ranking → zona → clic en inmueble → «Ejecutar plan».
- No dejes `console.log`, código comentado ni archivos temporales.

### Git
- **Nunca hagas commit ni push a `main`.** Solo a la rama del integrante: `git push origin pulido/<nombre>`.
- Commits pequeños, uno por tarea, con mensaje en español en una línea: qué cambió (ej.: `Mapa: tooltip con nivel y puntaje`).
- **No agregues trailers de coautoría** (`Co-Authored-By: ...`) ni pongas al agente como autor del commit.
- No uses `git push --force`, `git reset --hard` ni reescribas historia sin que el integrante lo pida explícitamente.
- Para integrar a `main`: el integrante abre un Pull Request en GitHub. **Luis revisa y une**; el agente no hace merge a `main`.
- Si hay conflictos con `main`, resuélvelos en la rama del integrante y muéstrale el resultado antes de hacer commit.

### Seguridad y datos
- Nunca subas claves, tokens ni credenciales (por ejemplo, una MAP_KEY de NASA FIRMS). Van en variables de entorno o en un `.env` que **no** se sube.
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
| `pulido/luis` | Luis | Modelo, integración, tests y diseño del mapa; revisa y une los PR | `src/model/*`, `src/data/*`, `src/components/Map.tsx`, los estilos del mapa en `src/styles.css` |
| `pulido/ronaldo` | Ronaldo | Datos reales | `scripts/*`, `public/data/real/*`, `public/data/seed/*` |
| `pulido/maxy` | Maxy | Funcionalidad del frontend, diseño visual y UX (salvo el mapa), rendimiento y deploy | `src/App.tsx`, `src/components/*` (menos `Map.tsx`), `src/styles.css` (menos los estilos del mapa), `index.html`, `vite.config.ts`, `package.json`, `package-lock.json`, `vercel.json` |
| `pulido/steven` | Steven | Validación, contenido y pitch | `docs/pitch.md`, `docs/jurado.md`, sección 1 de `README.md` |
| `pulido/pimienta` | Pimienta | Investigación de referencias y plan de respaldo | `docs/investigacion/*`, `public/data/referencia/*` |

Además de sus archivos, **todos** pueden editar: su bitácora `docs/bitacora/<nombre>.md`, sus casillas (`[ ]` → `[x]`) en la sección 5 del `README.md` y la sección del README que describa lo que cambiaron.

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
- El pitch dura 5 minutos más 2 de preguntas y se centra en las dos preguntas del reto y la demo.

### Pimienta · investigación y respaldo
- Todo hallazgo con fuente, fecha y link. Separa lo verificado de lo estimado.
- Formato de costos: tabla `medida | unidad | costo (COP) | año | fuente`, para que Luis pueda pasarla directo a `src/model/measures.ts`.
- Las capas GeoJSON de referencia van en `public/data/referencia/` con un `README` que diga de dónde salen.
- No edites código ni los datos de Ronaldo: entrega y avisa.

## 3. Fechas límite

- **10 de diciembre, 1:00 p. m.:** congelamiento del código. Después solo arreglos críticos aprobados por Luis.
- **10 de diciembre, 3:00 p. m.:** cierre de entregas en DoraHacks.
- **10 de diciembre, 4:00 p. m.:** pitch.

Si una tarea no cabe antes del congelamiento, dilo pronto y propón una versión más pequeña.
