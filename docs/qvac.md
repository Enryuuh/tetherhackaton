# IA local con QVAC y P2P con Holesail · Previene Quilla

> Track **QVAC by Tether** del Tether Caribe Hack 2026: «Sé tu propio centro de datos». Toda la inferencia corre en hardware propio, sin APIs de IA en la nube.

## Qué hace la IA (y qué no)

**Asistente del plan** (botón «✦ Asistente IA local», abajo a la derecha del mapa, con el sample). Un funcionario de la Oficina de Gestión del Riesgo pregunta en español:

- «¿Qué zonas atiendo primero y por qué?»
- «¿Qué pasa si el presupuesto sube al 50 %?»
- «Explícame la zona ZI-01»
- «Redacta el WhatsApp de alerta para las zonas que superan el umbral de lluvia»

**La IA no calcula ni decide.** El riesgo, el plan, los costos y las alertas los calcula el modelo determinista de la app (`src/model/*`, con tests). La IA recibe esas cifras **por herramientas (tool calling)** y solo las explica o las redacta. Así no puede inventar una cifra: si la necesita, la pide.

| Herramienta | Qué devuelve | Sale de |
|---|---|---|
| `resumen_plan` | Críticos antes/después, personas, costo y zonas financiadas | `evaluar()` (`src/model/prioritize.ts`) |
| `ranking_zonas` | Zonas por prioridad con medida, porqué y costo | mismo plan |
| `detalle_zona` | Ficha de una zona (medida, porqué, vulnerabilidad, críticos) | mismo plan |
| `simular_presupuesto` | El plan con otro % del costo total | `evaluar()` con otro presupuesto |
| `alertas_lluvia` | Zonas sobre el umbral de lluvia, hogares notificables y canal | `zonasEnAlerta()` (`src/model/lluvia.ts`) |
| `proyeccion_clima` | Multiplicador de amenaza y críticos en un año futuro (2030–2050) | `proyectarAño()` (`src/model/proyeccion.ts`) + `evaluar()` |

**Privacidad (Ley 1581 de 2012):** las herramientas entregan solo agregados por zona: ningún teléfono ni fila de hogar llega al modelo. Y aunque llegara, no saldría del equipo.

### Segundo uso en vivo: bot conversacional de agendamiento en Campo (`VistaCampo.tsx` + `src/model/chatCampo.ts`)

En la vista de **Funcionario de Campo** (`?vista=campo`), la app comprueba en silencio `estadoQvac()` al abrirse:

- **Para qué se usa QVAC:** cuando `npm run ia` está encendido, aparece la insignia **`✦ QVAC`** en el encabezado del chat simulado (WhatsApp/SMS/Llamada/Presencial) y Qwen3 4B **redacta en vivo las respuestas del bot a la familia** (confirmación cálida, propuesta de reagendamiento y cierre con nueva fecha) en tono cotidiano colombiano, sin enviar nada a la nube.
- **Qué sigue siendo 100 % determinista en código:** la selección de canal óptimo, la restricción de Ley 1581 (`acepta_notificaciones`), el cálculo de fechas y la actualización del estado de la cita (`confirmada`, `reprogramada`, `no_contactado`) en Supabase/estado local.
- **Respaldo instantáneo sin QVAC:** si QVAC está apagado o tarda más de 4,5 s, el simulador usa el banco de frases naturales por inmueble de `src/model/chatCampo.ts` con fechas humanas (*«viernes 11 de dic»*) y detección de intención sobre texto libre.

## Arquitectura: ruta de datos e inferencia

```
 Equipo del Distrito (portátil Dell Inspiron 15 3520 · i7-1255U · 24 GB · Intel Iris Xe con Vulkan)
 ┌──────────────────────────────────────────────────────────────────────────────────────┐
 │  Navegador: app Previene Quilla (React)                                               │
 │    pregunta ─► src/components/Asistente.tsx ─► src/ia/qvac.ts ──HTTP──┐               │
 │                    ▲   tool_calls ◄───────────────────────────────────┤               │
 │                    │                                                  ▼               │
 │    src/ia/herramientas.ts ─► src/model/* (riesgo, plan,    QVAC CLI: qvac serve --openai│
 │    (ejecuta la herramienta)   costos, alertas; con tests)   127.0.0.1:11435/v1          │
 │                    │                                         Qwen3 4B Q4_K_M (GGUF)     │
 │                    └── resultado (JSON agregado) ──────────► llama.cpp de QVAC + Vulkan │
 └───────────────────────────────────────────────────────────────────────▲──────────────┘
                                                                         │ Holesail (P2P, cifrado,
                                                                         │ Hyperswarm de Pears)
 Equipo de campo (otro portátil o celular del funcionario)               │
 ┌───────────────────────────────────────────────────────────────────────┴──────────────┐
 │  npm run ia:conectar -- <llave>  →  127.0.0.1:11435 local = el QVAC del Distrito        │
 │  La misma app usa la IA del equipo central sin nube, sin IP pública ni puertos abiertos │
 └──────────────────────────────────────────────────────────────────────────────────────┘
```

1. El funcionario escribe la pregunta. `Asistente.tsx` la manda con el historial y la lista de herramientas a `POST /v1/chat/completions` del servidor QVAC local.
2. Qwen3 4B (corriendo en la GPU integrada con Vulkan) responde con `tool_calls`.
3. La app ejecuta cada herramienta con su propio modelo y devuelve el resultado al modelo (rol `tool`). Hasta 4 vueltas.
4. Qwen3 redacta la respuesta final en español con esas cifras.

Nada de esto sale del equipo. Holesail solo conecta **equipos propios** entre sí, de punta a punta (P2P).

## Por qué Qwen3 4B en este portátil

`qvac fit` en el Dell (Iris Xe con 11 GB de memoria compartida para Vulkan):

| Modelo | Memoria GPU | Uso |
|---|---|---|
| `QWEN3_4B_INST_Q4_K_M` | 2,7 GB | **Principal** (alias `asistente`): buen tool calling y español, responde en segundos |
| `QWEN3_1_7B_INST_Q4` | 1,3 GB | Respaldo ligero (alias `asistente-ligero`) si el equipo va justo |
| `QWEN3_8B_INST_Q4_K_M` | 4,8 GB | Cabe, pero es más lento para una demo en vivo |

El modelo de 27B de la organización **no** corre en el portátil: es su servidor y queda solo como respaldo opcional.

## Instalación y uso

Requisitos: Node ≥ 22.21 (probado con Node 26), Windows 10+ x64 con Vulkan (o macOS/Linux).

```bash
npm install -g @qvac/cli holesail   # una vez
qvac doctor                          # verifica GPU/Vulkan, RAM y disco
npm run ia                           # servidor QVAC en 127.0.0.1:11435 (la primera vez descarga Qwen3 4B, ~2,5 GB, por el registro P2P de QVAC)
npm run dev                          # la app en http://localhost:5173 → botón «✦ Asistente IA local»
```

Configuración de modelos: `qvac/qvac.config.json` (alias `asistente` y `asistente-ligero`, contexto 8.192 tokens, herramientas activadas). La app usa `VITE_QVAC_URL` (en desarrollo `/qvac/v1`, un proxy de Vite hacia `127.0.0.1:11435`; QVAC no manda CORS en las respuestas en streaming y así la respuesta aparece palabra por palabra) y `VITE_QVAC_MODELO` (por defecto `asistente`).

Prueba directa del servidor:

```bash
curl http://127.0.0.1:11435/v1/chat/completions -H "Content-Type: application/json" \
  -d '{"model":"asistente","messages":[{"role":"user","content":"Hola /no_think"}]}'
```

### Compartir la IA por P2P (Holesail, del ecosistema Pears)

En el equipo central (donde corre QVAC):

```bash
npm run ia:compartir      # = holesail --live 11435 → imprime una llave de conexión
```

En el equipo de campo:

```bash
npm run ia:conectar -- <llave>   # = holesail --port 11435 --connect <llave>
npm run dev                      # la app ve la IA en 127.0.0.1:11435, como si fuera local
```

- Sin IP pública, sin abrir puertos del router y sin servidor intermedio: Holesail usa Hyperswarm (Pears) para conectar los dos equipos directamente, cifrado de punta a punta.
- La llave es secreta (como una llave SSH): quien la tiene usa la IA. El servidor QVAC sigue escuchando solo en `127.0.0.1`.

## Verificación de juego limpio

- `src/ia/qvac.ts` es el único cliente de IA y solo habla con `VITE_QVAC_URL` (QVAC local o por Holesail).
- No hay SDKs ni llaves de OpenAI, Anthropic, OpenRouter ni otras nubes de inferencia en el repo.
- En la demo, con el Wi-Fi apagado, el asistente sigue respondiendo (el mapa base sí necesita internet para las teselas).
