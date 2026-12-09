# Caso de uso real · cómo lo usaría la Oficina de Gestión del Riesgo

> **Responsable:** Pimienta · **Rama:** `pulido/pimienta` · **Actualizado:** 2026-12-08
> **Destino:** insumo para el pitch (`docs/pitch.md`, Steven) y para responder «¿cómo lo usaría la Alcaldía?».
> **Advertencia:** las afirmaciones sobre cómo trabaja hoy la Oficina **no están verificadas con fuente** y van marcadas como tal. Lo que sí es verificable es lo que la herramienta hace, porque está en el código.

---

## 0 · La pregunta que hay que responder bien

Un jurado de ciudad inteligente hace siempre la misma pregunta, en alguna forma:

> «Bonito el mapa. ¿Quién lo usa el lunes en la mañana y para decidir qué?»

Si la respuesta es «para visualizar el riesgo», el proyecto se percibe como un tablero. Si la respuesta es **«para decidir en qué se gasta el presupuesto de prevención y a quién se le avisa primero»**, se percibe como una herramienta.

**La tesis de este documento:** la herramienta no reemplaza ninguna decisión de la Oficina; **ordena tres decisiones que hoy se toman con menos información de la que existe.**

---

## 1 · Quién la usaría

| Actor | Rol en la decisión | Qué obtiene |
|---|---|---|
| **Oficina de Gestión del Riesgo del Distrito** (OGER / DAGRD) | prioriza, alerta, coordina | orden de intervención y criterio de alerta |
| **Secretaría de Infraestructura** | ejecuta obras | qué obra, dónde y con qué costo estimado |
| **Secretaría de Planeación** | ordenamiento y reasentamiento | qué zonas no deberían seguir habitadas |
| **Oficina de Comunicaciones** | avisos a la comunidad | a quién avisar y con qué texto |
| **Concejo / Hacienda** | aprueba presupuesto | cuánto cuesta proteger a N personas |

**Nota de honestidad:** los nombres exactos de las dependencias y sus competencias **deben confirmarse** antes del pitch. Si se dice «la OGER decide X» y en Barranquilla esa competencia es de otra oficina, un jurado local lo nota. **Por verificar.**

---

## 2 · Tres momentos de uso

### 2.1 Antes de la temporada de lluvias (planeación anual)

**Decisión:** en qué se gasta el presupuesto de prevención del año.

| Paso | Qué hace el funcionario | Qué pantalla usa | Qué cifra obtiene |
|---|---|---|---|
| 1 | Fija el presupuesto disponible | slider de presupuesto | % del plan completo |
| 2 | Mira el ranking | lista de zonas | las 8 primeras zonas |
| 3 | Revisa el antes/después | «Ejecutar plan» | 56 críticas menos, 6.339 personas |
| 4 | Exporta | botón CSV | plan para llevar a la mesa técnica |
| 5 | Decide qué queda fuera | ranking completo | Villa del Mar: $215.076 M, fuera del 25 % |

**Lo que cambia respecto a hoy:** el debate deja de ser «este barrio es el más crítico» y pasa a ser **«con esta plata alcanza para estas 8 zonas y estas 56 manzanas; Villa del Mar cuesta el 78 % del presupuesto, ¿lo financiamos aparte?»**. Ese es un debate con números, no con impresiones.

**Por qué importa:** la herramienta **no esconde** el caso más grave. Lo muestra con su precio. Una herramienta que solo pinta rojo no permite decidir; esta sí.

### 2.2 Setenta y dos horas antes de un evento

**Decisión:** a quién se le avisa y con qué mensaje.

| Paso | Qué hace | Qué usa | Resultado |
|---|---|---|---|
| 1 | Consulta el pronóstico | Open-Meteo, 72 h | lluvia prevista en mm |
| 2 | Lo compara con 25 años de historia | NASA POWER, percentiles | «percentil 96» |
| 3 | Ve qué zonas se activan | panel de alertas | barrios, personas, críticos |
| 4 | Publica | canal de Telegram | mensaje con qué hacer |
| 5 | Repite en la siguiente actualización | cron | sin duplicados (cooldown) |

**Lo que cambia:** el aviso deja de ser un mensaje general para toda la ciudad y pasa a ser **un mensaje con barrios y una instrucción distinta según la medida que el plan ya decidió**. Villa del Mar no recibe «suba enseres»: recibe «reubicación pendiente».

**Límite honesto:** la alerta sigue siendo de **un solo punto climático** para toda la ciudad. El modelo sabe *dónde* (la manzana), el clima sabe *cuándo* (el día), y **nadie sabe con precisión cuánto va a llover en cada barrio**. Decirlo así es más creíble que prometer precisión que no hay.

### 2.3 Después del evento

**Decisión:** qué se actualiza y qué se aprende.

| Paso | Qué hace | Qué usa |
|---|---|---|
| 1 | Compara lo que pasó con lo que el mapa decía | reportes de campo | validación |
| 2 | Marca los falsos negativos (se inundó y el mapa no lo tenía) | — | corrección de datos |
| 3 | Actualiza amenaza y exposición | nuevo `inmuebles.geojson` | nueva corrida |
| 4 | Recalcula el plan | misma app | nuevo ranking |

**Esto es la ruta de validación.** Es la respuesta a «¿cómo sabemos que el modelo acierta?»: **todavía no lo sabemos; así se sabría.**

---

## 3 · Qué decisiones concretas habilita

| Decisión | Sin la herramienta | Con la herramienta |
|---|---|---|
| ¿Qué zona primero? | criterio de urgencia o visibilidad del caso | orden por personas en riesgo, reproducible |
| ¿Qué medida? | lo que pida la comunidad o lo que haya presupuesto | regla explícita, con razón escrita |
| ¿Reubicar o mitigar? | caso a caso | umbral declarado (A e informalidad) |
| ¿Cuánto cuesta? | estimación gruesa | costo por hogar × hogares del barrio |
| ¿A quién avisar? | toda la ciudad | barrios con críticos, con instrucción propia |
| ¿Cuántas familias salen del riesgo? | no se mide | 56 manzanas / 6.339 personas con el 25 % |
| ¿Quién paga? | presupuesto distrital | mezcla público / valorización / banca / privado |

---

## 4 · Qué **no** hace (y hay que decirlo antes de que lo pregunten)

| No hace | Por qué | Qué se responde |
|---|---|---|
| No predice inundaciones | es un índice de riesgo estructural, no un modelo hidrológico | «prioriza dónde intervenir; no pronostica el evento» |
| No dimensiona obras | no calcula caudal ni periodo de retorno | «dice qué tipo de obra; el dimensionamiento es de Ingeniería» |
| No reemplaza las alertas oficiales | es un prototipo | «el aviso oficial sigue siendo el del Distrito» |
| No tiene datos de daños históricos | no hay fuente abierta de eventos georreferenciados | «es la ruta de validación, y está en el plan» |
| No decide | propone con números | «la decisión sigue siendo del funcionario» |
| No cubre el área rural ni los municipios del área metropolitana | el dataset es urbano | «el esquema es el mismo; se cambia el dataset» |

---

## 5 · Seis preguntas para un funcionario (si hay 10 minutos)

Si en el evento hay alguien de la Alcaldía o de la OGER, estas preguntas valen más que cualquier diapositiva. Se anotan las respuestas tal cual y se citan como «conversación con X, 9 de diciembre de 2026».

1. **¿Con qué criterio deciden hoy en qué barrio intervienen primero?** ¿Existe una lista priorizada?
2. **¿Qué presupuesto anual tienen para prevención** (no para atención de emergencias)?
3. **¿Cuántas obras de canalización o de ladera se ejecutaron en los últimos 3 años** y a qué costo?
4. **¿Cómo avisan hoy a la comunidad** y cuánta gente recibe el aviso?
5. **¿Qué les falta para decidir mejor?** (la respuesta suele ser «datos de daños»)
6. **Si esta herramienta existiera, ¿qué le cambiarían** para que la usaran de verdad?

**Cómo se usa:** las respuestas 1 y 5 alimentan el pitch; la 3 alimenta `docs/investigacion/costos.md`; la 6 alimenta la hoja de ruta.

---

## 6 · Entregable para Steven

**Tres frases para el guion:**

1. **«Hoy la ciudad sabe que tiene arroyos y laderas; lo que no tiene es un orden para gastar el presupuesto de prevención. Eso es lo que entrega esta herramienta.»**
2. **«Con el 25 % del plan, 8 zonas y 6.339 personas salen del riesgo crítico. Y la herramienta dice cuánto cuesta el caso que queda fuera: $215.000 millones.»**
3. **«No decide por la Alcaldía: le pone el número sobre la mesa para que la decisión sea defendible.»**

**Una diapositiva sugerida:** a la izquierda, la lista de las 8 zonas que entran; a la derecha, Villa del Mar sola, con su costo. Sin texto adicional. La imagen hace el argumento.

---

## 7 · Lo que falta verificar

| Afirmación | Estado | Cómo se verifica |
|---|---|---|
| Nombre y competencias de la oficina de riesgo del Distrito | **por verificar** | sitio de la Alcaldía, decreto de estructura |
| Que hoy no exista una lista priorizada pública | **por verificar** | preguntar (§5, pregunta 1) |
| Presupuesto anual de prevención | **por verificar** | presupuesto distrital |
| Que las alertas actuales sean de alcance general | **por verificar** | canales oficiales del Distrito |
| Que existan obras de canalización recientes (calle 85, Hospital, 75–76) | **por verificar** | SECOP II, prensa local |

**Ninguna de estas afirmaciones debe decirse como hecho en el pitch hasta estar verificada.** Se puede decir «según lo que conocemos» o simplemente no decirlo: el argumento funciona igual sin ellas.
