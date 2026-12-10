# Plan de respaldo para la demo

> **Responsable:** Pimienta · **Rama:** `pulido/pimienta` · **Actualizado:** 2026-12-08
> **Objetivo:** que la demo funcione **aunque fallen internet, el proyector, Vercel o el bot de Telegram**.
> **Destinatarios:** Maxy (graba y guarda), Steven (guion), Luis (aprueba las cifras).

## 0 · La regla

**El jurado tiene que ver el producto funcionando. Si algo falla, se cambia de canal, no se explica el fallo.**

Cinco piezas de respaldo, en orden de utilidad:

| # | Pieza | Cubre qué falla | Quién la produce |
|---|---|---|---|
| 1 | **Video de 2 minutos** | todo: internet, Vercel, bot, proyector, portátil | Maxy graba, Pimienta guarda |
| 2 | **6 capturas clave** | proyector o navegador que no abre | Pimienta |
| 3 | **App servida en local** (`dist/` + servidor estático) | Vercel caído o internet lento | Maxy |
| 4 | **Mensajes de alerta pre-generados** ya publicados en el canal | bot caído | Maxy |
| 5 | **Plan exportado en CSV** en el escritorio | cualquier cosa con la app | Maxy |

**Nada de esto se improvisa el jueves.** Se produce el miércoles 9 y se verifica el jueves 10 a las 08:00.

---

## 1 · El video de 2 minutos

### 1.1 Para qué sirve

No es el pitch. Es el **seguro**: se reproduce si la demo en vivo no arranca. Debe mostrar lo mismo que el presentador va a decir, en el mismo orden, para que el cambio no se note.

### 1.2 Guion por tomas

| Tiempo | Toma | Acción en pantalla | Qué se debe leer |
|---|---|---|---|
| 0:00–0:15 | El problema | mapa de Barranquilla con los 212 barrios pintados por nivel | «7.812 manzanas, 1,1 millones de personas» |
| 0:15–0:40 | El ranking | lista ordenada, primeras 5 zonas con medida y costo | «el orden es por personas en riesgo» |
| 0:40–1:05 | La fórmula | clic en un inmueble crítico, panel con A, Vf, Vs y factor dominante | «la amenaza fija el techo» |
| 1:05–1:35 | El plan | slider al 25 %, «Ejecutar plan», antes/después | «270 → 56 críticas, 6.339 personas» |
| 1:35–1:50 | La alerta | celular en pantalla recibiendo el mensaje de Telegram | «el aviso llega al teléfono» |
| 1:50–2:00 | El cierre | mapa con el plan aplicado | «no reemplaza las alertas oficiales» |

**Regla de oro:** el video **no lleva voz en off imprescindible**. Se graba con subtítulos quemados o con el texto en pantalla, porque en el evento puede no haber audio. Si lleva narración, que sea un extra, no el contenido.

### 1.3 Especificación técnica

| Parámetro | Valor | Por qué |
|---|---|---|
| Resolución | **1280×720** | es la del proyector; grabar a 1080 y proyectar a 720 se ve peor |
| Fotogramas | 30 fps | suficiente, archivo más liviano |
| Formato | MP4 / H.264 | se reproduce en cualquier portátil |
| Duración | ≤ 2:00 | si pasa de 2 min, no se ve entero |
| Peso | < 100 MB | tiene que viajar en USB y en el celular |
| Audio | opcional, con subtítulos | — |

### 1.4 Antes de grabar

- [ ] Datos reales cargados (no semilla)
- [ ] Presupuesto en 25 %
- [ ] Ninguna notificación del sistema activada (modo «no molestar»)
- [ ] Barra de marcadores y pestañas ocultas
- [ ] Zoom del navegador al 100 %
- [ ] Cursor visible pero sin movimientos bruscos
- [ ] Una sola toma por bloque; si hay que cortar, se corta entre bloques
- [ ] Las cifras del video coinciden con las del pitch (§15.3 de `docs/archivo/arquitectura-demo.md`)

### 1.5 Dónde se guarda

| Copia | Ubicación | Quién la verifica |
|---|---|---|
| 1 | Enlace no listado (YouTube o Drive) — **pegar el link abajo** | Pimienta |
| 2 | Archivo local en el portátil del presentador | Maxy |
| 3 | USB de respaldo | Pimienta |
| 4 | En el celular del presentador | Steven |

**Link del video:** _pendiente de grabar_

```
https://
```

---

## 2 · Las seis capturas clave

Se guardan como PNG en `docs/investigacion/capturas/` (peso total < 5 MB) y en el escritorio del portátil.

| # | Captura | Qué tiene que verse |
|---|---|---|
| 1 | Mapa general | 212 barrios pintados, leyenda de niveles visible |
| 2 | Ranking | top 10 con zona, medida y costo |
| 3 | Panel de inmueble | A, Vf, Vs y desglose con números |
| 4 | Antes/después | 270 críticas → 56, 6.339 personas |
| 5 | Supuestos del modelo | la tabla de pesos y costos visible |
| 6 | Alerta en Telegram | el mensaje completo en el celular |

**Para qué sirven:** si el proyector no da la resolución o el navegador se cierra, se muestran las capturas y se sigue hablando. No reemplazan al video, pero permiten terminar el pitch.

---

## 3 · La app sin internet

**Qué se prepara:** una copia de `dist/` (el build de producción) en el portátil, servida en local.

```bash
npm run build
npx serve dist -l 4173
# abrir http://localhost:4173
```

**Qué funciona sin red:** el modelo, el ranking, el plan, el antes/después, los paneles. **Qué no:** las teselas del mapa base y el bot.

**Qué se ve sin teselas:** el fondo queda plano, pero los puntos y los barrios pintados siguen. Es suficiente para el ranking y para la fórmula; no es suficiente para impresionar con el mapa. **Por eso el video existe.**

---

## 4 · Matriz de fallos

| Qué falla | Cómo se detecta | Qué se hace | Tiempo perdido |
|---|---|---|---|
| **Internet del evento** | la página no carga | abrir la app local (`localhost:4173`) | 5 s |
| **Vercel caído** | 404 o error de despliegue | ídem | 5 s |
| **Teselas del mapa** | mapa en gris | seguir: los puntos y el ranking funcionan | 0 s |
| **El bot no responde** | `/publicar` no contesta | mostrar el mensaje ya publicado en el canal y el video en 1:35 | 10 s |
| **El proyector no refleja** | pantalla negra | cambiar cable / usar el portátil del presentador | 30 s |
| **El portátil del presentador no arranca** | — | portátil de respaldo con el video y las capturas | 60 s |
| **El jurado pregunta algo que no sabemos** | — | «no lo tenemos medido; está en la ruta de validación» | 0 s |

**Frase de transición, ensayada:** *«les muestro la demo grabada para no gastar el tiempo en la conexión»*. Dicha con naturalidad, no se percibe como fallo.

---

## 5 · Verificación del jueves 10, 08:00

En el equipo real del evento, no en la oficina:

- [ ] La URL de Vercel abre desde el celular de alguien que no es del equipo
- [ ] El video se reproduce **sin internet** (modo avión)
- [ ] Las capturas se abren desde el escritorio
- [ ] La app local abre en `localhost:4173`
- [ ] El canal de Telegram muestra el último mensaje
- [ ] El QR del canal escanea desde 2 m
- [ ] El portátil de respaldo tiene video + capturas + app local
- [ ] Todo cabe en un solo USB y ese USB está en el bolsillo de alguien

---

## 6 · Lo que este plan no cubre

- **La caída de Telegram a nivel de servicio.** Si Telegram se cae, no hay alerta en vivo; queda el video y el mensaje ya publicado.
- **Un jurado que pida ver un barrio que no está en los datos.** El dataset real tiene 212 barrios; si pide uno fuera, se dice que el dataset cubre el área urbana censada.
- **Preguntas de ingeniería de detalle** («¿qué periodo de retorno usa la canalización?»). No hay respuesta: el modelo no dimensiona obras, prioriza.
