# Previene Quilla · entrega final

Reto «Territorio Previene» y Track QVAC by Tether · Tether Caribe Hack 2026.

Responde **dónde intervenir, con qué medida y en qué orden** para prevenir inundaciones, deslizamientos e incendios, con un modelo explicable, un plan por zona e IA 100 % local (QVAC).

- **Repositorio:** <https://github.com/Enryuuh/tetherhackaton>
- **Prototipo:** corre en local con `npm run dev` (abajo) y está listo para publicarse en Vercel (guía en `1-prototipo/DESPLIEGUE-VERCEL.pdf`).

## Qué hay en esta entrega

| Entregable | Archivos |
|---|---|
| **1. Prototipo funcional** | `proyecto.zip` (código completo, con `GUIA-INSTALACION.md` en la raíz) · `1-prototipo/GUIA-INSTALACION.pdf` (paso a paso de todo lo que se necesita para que funcione) · `1-prototipo/INICIAR-IA.pdf` (cómo correrlo en local con la IA) · `1-prototipo/DESPLIEGUE-VERCEL.pdf` (cómo publicarlo) |
| **2. Modelo de clasificación de riesgo** | `2-modelo/modelo-riesgo.pdf` (variables, pesos, rangos de cada nivel y justificación) · `2-modelo/resultados_riesgo_inmuebles.csv` (`id_inmueble`, `puntaje`, `nivel`, `posicion` y factores) |
| **3. Plan de prevención por zona** | `3-plan/plan-prevencion.pdf` (reglas, orden, justificación y meta de reducción) · `3-plan/plan_prevencion_por_zona.csv` (zona, medida, inmuebles, personas, orden, meta y razón) · `3-plan/resumen.json` |
| **4. Documento de integración** | `4-integracion/integracion.pdf` (3 páginas: catastro, SISBÉN, POT, emergencias, formatos, actualización, notificaciones y datos personales) |
| **5. Pitch** | `5-pitch/Previene-Quilla-evaluacion.pptx` (8 diapositivas con notas para el presentador) · `5-pitch/pitch.mp4` (presentación de 4:28) |
| Extra | `Previene-Quilla-respuestas-evaluacion.pdf` (cómo cumplimos cada requisito y criterio) |

## Cifras principales

- 910 inmuebles evaluados tras limpiar el sample (5 duplicados, 3 coordenadas invertidas, 6 barrios normalizados, 37 vacíos marcados).
- 45 inmuebles críticos hoy. Con el plan completo bajan a 0.
- Las 14 zonas se ordenan por personas en riesgo; la primera es ZI-01 San Isidro (mitigar con canalización).

## Cómo correrlo en local

Requiere Node 22.12 o superior. Paso a paso completo, con la IA, Supabase y la API: `1-prototipo/GUIA-INSTALACION.pdf`.

```
# descomprimir proyecto.zip y entrar a la carpeta
cd proyecto
npm install
npm run dev
```

Abrir <http://localhost:5173> → «Entrar como funcionario de prueba». La consulta ciudadana está en <http://localhost:5173/consulta>. Para la IA local: `npm install -g @qvac/cli` y `npm run ia` en otra terminal (ver `INICIAR-IA.pdf`). Sin la IA y sin Supabase la app funciona igual con los datos del sample.

Pruebas: `npm test` (133 tests). Regenerar los archivos de resultados: `npm run entregables`.

## Datos

`data/privado/hogares.csv` (dentro de `proyecto.zip`) es el archivo de hogares del sample oficial del reto (sintético, teléfonos enmascarados). Lo usan las pruebas y el generador de la semilla de Supabase; la app publicada nunca lo sirve: lo público es `hogares_resumen.csv`, agregado por inmueble.
