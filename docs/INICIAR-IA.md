# Arrancar la demo con la IA (QVAC) después de encender el PC

Dos terminales abiertas en la carpeta del proyecto (`tetherhackaton`). Se dejan abiertas mientras dure la demo.

## Terminal 1: la IA local (QVAC)

```powershell
npm run ia
```

- Espera a que diga que el servidor escucha en `127.0.0.1:11435` (el modelo Qwen3 4B ya está descargado; cargarlo tarda menos de 1 minuto).
- Comprobar que responde (en otra terminal):

```powershell
curl.exe http://127.0.0.1:11435/v1/models
```

  Debe listar `asistente`. Si no responde, cierra la terminal 1 y vuelve a ejecutar `npm run ia`.

## Terminal 2: la app

```powershell
npm run dev
```

Abre <http://localhost:5173> → **Entrar como funcionario de prueba**.
La consulta ciudadana está en <http://localhost:5173/consulta>.

## Dónde se ve la IA en la demo

| Dónde | Qué probar |
|---|---|
| Planeación → botón **✦ Asistente IA local** (abajo a la derecha) | «¿Cuáles son las 5 zonas prioritarias?» o «Envía las alertas de temporada de este mes a todas las zonas» |
| Funcionario de campo → elegir un inmueble → **Agendar** | En el chat simulado, pulsar **✕ No puedo** o escribir como la familia: el bot responde con la etiqueta **✦ QVAC** |

- Con el equipo encendido hace poco, la **primera** respuesta del asistente tarda más (calienta el modelo): haz una pregunta de prueba antes de presentar.
- Si QVAC está apagado, la app sigue funcionando: el chat de campo usa respuestas fijas y el asistente muestra cómo encenderla (`npm run ia`).

## Opcional: usar la IA desde otro equipo (Holesail, P2P)

- En el PC con QVAC: `npm run ia:compartir` → imprime una llave.
- En el otro equipo: `npm run ia:conectar -- <llave>` y luego `npm run dev`.

Más detalle técnico: [qvac.md](qvac.md).
