# Bitácora · Pimienta

**Rol:** Investigación de referencias y plan de respaldo · **Rama:** `pulido/pimienta`

Registro de todo lo que Pimienta agrega o cambia. Cada PR suma **una entrada arriba de todo** (la más reciente primero), con este formato:

```markdown
## AAAA-MM-DD HH:MM · Título corto del cambio
- **Qué:** lo que se agregó o cambió, en 1–3 líneas.
- **Por qué:** qué tarea del README resuelve o qué problema arregla.
- **Archivos:** `ruta/archivo1`, `ruta/archivo2`
- **Cómo probarlo:** pasos o comando para verificarlo.
- **README actualizado:** sección(es) que se modificaron, o «no aplica» y por qué.
- **Pendiente / avisos:** lo que falta o lo que otro rol debe saber (opcional).
- **PR:** link al Pull Request.
```

---

<!-- Nuevas entradas aquí, arriba de las anteriores -->

## 2026-12-08 15:53 · De la charla al plano de la demo y el motor
- **Qué:** la conversación pasó de explicar el reto y el estado de la app a definir una arquitectura de demo verificable. Quedaron documentados el flujo de datos y decisiones, el papel del pronóstico frente a NASA POWER, el servicio de alertas separado de la web y el recorrido de la presentación. También se escribió una explicación completa del motor actual, sus supuestos, fórmulas, casos y límites. Son documentos de diseño y análisis; no constituyen código nuevo ni un bot operativo.
- **Por qué:** el equipo necesita una referencia común para integrar ramas, defender los resultados ante el jurado y distinguir lo que funciona de lo que todavía se propone.
- **Documentos construidos:** `docs/arquitectura-demo.md` (componentes, contratos, flujo, prioridades, riesgos y checklist); `docs/motor-decisiones.md` (modelo de riesgo y plan, constantes, ejemplos, límites y pruebas); `bot/README.md` (plano de implementación), `bot/CONTRATO.md` (datos compartidos y pronóstico), `bot/PLANTILLAS.md` (mensajes), `bot/.env.example` y `bot/.gitignore`. La investigación y el respaldo quedaron en `docs/investigacion/costos.md`, `efectividad.md`, `caso-de-uso.md` y `respaldo.md`, detallados en las entradas siguientes.
- **Cómo probarlo:** seguir `docs/arquitectura-demo.md` §5 y §8, contrastar las etapas de `docs/motor-decisiones.md` con `src/model/` y revisar en `bot/README.md` §1 los requisitos previos. El bot aún no tiene archivos ejecutables.
- **README actualizado:** §4 «Arquitectura» enumera estos documentos como propuestas y §5 registra esta tarea de documentación.
- **Pendiente / avisos:** **el bot es una tarea nueva sin integrante asignado**. Antes de implementarlo hay que asignar `bot/*`, acordar en `AGENTS.md` la excepción para el servicio de alertas y unir los datos reales y el modelo climático. Después faltan el pronóstico, su conversión a escenario con pruebas, el envío por Telegram y la prueba en dos teléfonos. El script y el JSON locales de Open-Meteo se retiraron; la documentación los describe como trabajo pendiente. Luis revisa la integración y el alcance del PR.
- **PR:** pendiente

## 2026-12-08 15:20 · Plano de construcción del servicio de alertas (`bot/`)
- **Qué:** carpeta `bot/` con todo lo necesario para construirlo sin decisiones pendientes: qué hace y qué no, arquitectura, archivos, cómo se conecta con la app web (modelo compartido, mismos JSON, deep link, por qué la app no puede llamar al bot), compilación de `src/model` a CommonJS sin dependencias nuevas, requisitos previos (qué JSON tienen que existir), **llamadas exactas a la API de Telegram con `curl`**, función de escape MarkdownV2, **bucle de polling completo con manejo de `offset`**, carga de `.env` con `node --env-file`, scripts de npm, parámetros del modelo (por qué `presupuesto: Infinity`), credenciales y pasos de BotFather, comandos, límites, errores, seguridad, pruebas, orden de construcción con tiempos y recortes, y definición de terminado. Más `CONTRATO.md` (formas de datos, `escenarioDesdePronostico` con algoritmo, extensión de `Alerta`, historial, compatibilidad), `PLANTILLAS.md` (los textos finales de los seis mensajes), `.env.example` y `.gitignore`.
- **Por qué:** el bot es la pieza del demo que no existe y es la que hace vibrar el teléfono del jurado; sin plano y sin textos, cada quien asume una arquitectura y un mensaje distintos.
- **Archivos:** `bot/README.md`, `bot/CONTRATO.md`, `bot/PLANTILLAS.md`, `bot/.env.example`, `bot/.gitignore`
- **Cómo probarlo:** `git check-ignore -v bot/.env` → `bot/.gitignore:2`; `git check-ignore bot/.env.example` **no** debe ignorarlo. Los comandos de `bot/README.md` §6.3 todavía fallan: no hay código.
- **README actualizado:** §4 «Arquitectura» lista `bot/` como documentación de diseño, sin código ejecutable.
- **Pendiente / avisos:** **`bot/` no está asignado a ningún rol** y `AGENTS.md` §1 prohíbe backend. Antes de escribir código hacen falta las tres ediciones listadas en `bot/README.md` §1 (excepción en `AGENTS.md`, `bot/*` en la tabla de roles, línea en el árbol del README). Queda como tarea abierta del equipo, sin dueño.
- **PR:** pendiente

## 2026-12-08 14:50 · Caso de uso real: qué decide la Oficina de Gestión del Riesgo
- **Qué:** documento con los tres momentos de uso (planeación anual, 72 h antes del evento, después del evento), las decisiones que habilita, lo que la herramienta **no** hace, seis preguntas para hacerle a un funcionario y tres frases listas para el guion.
- **Por qué:** responde la pregunta que el jurado siempre hace («¿quién lo usa el lunes y para decidir qué?») y alimenta `docs/pitch.md` de Steven.
- **Archivos:** `docs/investigacion/caso-de-uso.md`
- **Cómo probarlo:** leer §2 y §6; cada decisión de §3 está mapeada a una pantalla que existe en la app.
- **README actualizado:** §4 «Estructura» (se agregó la línea de `docs/investigacion/`).
- **Pendiente / avisos:** las afirmaciones sobre cómo trabaja hoy el Distrito están marcadas **por verificar** en §7; no deben decirse como hecho en el pitch. Si en el evento hay alguien de la Alcaldía, las seis preguntas de §5 valen más que una diapositiva.
- **PR:** pendiente

## 2026-12-08 14:50 · Plan de respaldo de la demo (video, capturas, app local)
- **Qué:** guion del video de 2 minutos con tomas y tiempos, especificación técnica, seis capturas clave, cómo servir la app sin internet, matriz de fallos y checklist del jueves 10 a las 08:00.
- **Por qué:** el README pide el plan de respaldo para la demo; el demo no puede depender de internet, de Vercel ni del bot.
- **Archivos:** `docs/investigacion/respaldo.md`
- **Cómo probarlo:** el jueves 10 a las 08:00, en el equipo del evento, recorrer el checklist de §5. Antes: reproducir el video en modo avión.
- **README actualizado:** no aplica (no cambia funcionalidad; es un procedimiento de demo).
- **Pendiente / avisos:** **el video no está grabado y el link está vacío** (§1.5). Lo graba Maxy con datos reales y 25 % de presupuesto; las cifras deben coincidir con las del pitch. Las capturas de §2 tampoco existen todavía.
- **PR:** pendiente

## 2026-12-08 14:50 · Efectividad de las medidas: qué se puede defender y qué no
- **Qué:** inventario de los seis porcentajes de reducción de `aplicarMedida`, por qué un porcentaje único sobreestima la protección en eventos extremos, el análisis de sensibilidad que sí es defendible, cinco referencias candidatas marcadas **por confirmar** y las frases que no se deben decir.
- **Por qué:** el README pide evidencia de cuánto reduce el riesgo cada medida; hoy los porcentajes son supuestos del equipo y un jurado técnico lo puede señalar.
- **Archivos:** `docs/investigacion/efectividad.md`
- **Cómo probarlo:** leer §3 y §6. La corrida de sensibilidad (base / pesimista / optimista) todavía no se hizo: la pide a Luis en §3.
- **README actualizado:** no aplica (documento de investigación).
- **Pendiente / avisos:** **ningún porcentaje tiene fuente todavía.** Recomendación: si el 9 de diciembre a las 18:00 no hay fuente para el −15 % de Vf en `mitigar`, ponerlo en 0 (objeción en §5) y correr el plan de nuevo. Toda cifra del pitch debe coincidir con la corrida final.
- **PR:** pendiente

## 2026-12-08 14:49 · Costos de las medidas: estado, unidades y dónde buscar cada fuente
- **Qué:** los cuatro costos de `COSTO_UNITARIO` con su estado real (**supuesto del equipo**), los siete costos que faltan con la unidad en que suele venir cada dato, cómo convertir cualquier cifra oficial a «COP por hogar» (que es lo que el modelo multiplica), tabla de fuentes por institución (SECOP II, DNP/MGA, UNGRD, Fondo Adaptación, DAGRD, Camacol) y los costos que se suelen olvidar (mantenimiento, interventoría, predios).
- **Por qué:** primera tarea del README de Pimienta: reemplazar los costos referenciales por costos con fuente y fecha, en el formato `medida | unidad | costo (COP) | año | fuente`.
- **Archivos:** `docs/investigacion/costos.md`
- **Cómo probarlo:** abrir §3 y verificar que cada fila tiene unidad y estado; §2.1 muestra la conversión con la incógnita marcada.
- **README actualizado:** no aplica (documento de investigación).
- **Pendiente / avisos:** **0 de 7 costos verificados.** Divergencia abierta para Luis: el README (§ «Presupuesto») dice `mitigar $25 M` y `comunicar $0,6 M` por inmueble, pero `measures.ts` en `pulido/luis` tiene `6` y `0,15` **por hogar**. Hay que unificar antes del pitch o el jurado verá dos cifras para lo mismo. Cambiar costos **no** es cosmético: mueve qué zonas entran al plan (§7).
- **PR:** pendiente
