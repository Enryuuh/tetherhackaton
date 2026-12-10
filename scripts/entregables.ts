// Genera los entregables 2 y 3 del reto con el mismo modelo que usa la app (presupuesto: todo el plan).
// Uso: npm run entregables → docs/entregables/resultados_riesgo_inmuebles.csv, plan_prevencion_por_zona.csv y limpieza.json
import { writeFileSync } from 'node:fs'
import { it } from 'vitest'
import inmTxt from '../public/data/reto/inmuebles.csv?raw'
import resTxt from '../public/data/reto/hogares_resumen.csv?raw'
import geoTxt from '../public/data/reto/zonas_amenaza.geojson?raw'
import evTxt from '../public/data/reto/eventos_historicos.csv?raw'
import cosTxt from '../public/data/reto/costos_referencia.csv?raw'
import { geometriaZonas, limpiarReto, parseCSV, resumenDesdeFilas, zonasDeGeoJSON } from '../src/data/reto'
import { claveZona } from '../src/data/schema'
import { evaluar, posiciones, principalesFactores } from '../src/model/prioritize'
import { costeoReto, leerCostos } from '../src/model/costeoReto'
import { PESOS_DEFAULT } from '../src/model/risk'
import { ETIQUETA_VARIABLE } from '../src/components/etiquetas'

const celda = (v: unknown) => `"${String(v).replace(/"/g, "'")}"`
const csv = (cab: string[], filas: unknown[][]) => '﻿' + [cab.join(','), ...filas.map((f) => f.map(celda).join(','))].join('\n') + '\n'

it('genera los entregables', () => {
  const geo = JSON.parse(geoTxt)
  const zonas = zonasDeGeoJSON(geo)
  const { data, informe } = limpiarReto(parseCSV(inmTxt), resumenDesdeFilas(parseCSV(resTxt)), zonas, parseCSV(evTxt))
  const costeo = costeoReto(leerCostos(parseCSV(cosTxt)), geometriaZonas(geo), (k) => k.split(' ')[0])
  const pesos = PESOS_DEFAULT
  const r = evaluar(data, { pesos, presupuesto: Infinity, vulnerabilidad: 'relativa', costeo })
  const pos = posiciones(r.inmuebles)
  const orden = [...r.inmuebles].sort((a, b) => pos.get(a.inmueble.id)! - pos.get(b.inmueble.id)!)
  writeFileSync(
    'docs/entregables/resultados_riesgo_inmuebles.csv',
    csv(
      ['id_inmueble', 'puntaje', 'nivel', 'posicion', 'zona', 'barrio', 'localidad', 'tipo_amenaza', 'amenaza', 'vuln_fisica', 'vuln_social', 'factores_principales', 'medida', 'puntaje_si_se_ejecuta', 'nivel_si_se_ejecuta'],
      orden.map((e) => [e.inmueble.id, e.riesgo.score.toFixed(1), e.riesgo.nivel, pos.get(e.inmueble.id), claveZona(e.inmueble), e.inmueble.barrio, e.inmueble.localidad, e.inmueble.amenaza_tipo, e.riesgo.A.toFixed(3), e.riesgo.Vf.toFixed(3), e.riesgo.Vs.toFixed(3), principalesFactores(e, pesos.fisica).map((k) => ETIQUETA_VARIABLE[k] ?? k).join('; '), e.medida, e.scoreDespues.toFixed(1), e.nivelDespues]),
    ),
  )
  writeFileSync(
    'docs/entregables/plan_prevencion_por_zona.csv',
    csv(
      ['orden', 'zona', 'localidad', 'medida', 'amenaza', 'inmuebles', 'personas', 'criticos_antes', 'criticos_despues', 'menores5_criticos', 'adultos_mayores_criticos', 'discapacidad_criticos', 'reubicar', 'mitigar', 'comunicar', 'vigilar', 'construcciones_2026', 'riesgo_medio_antes', 'riesgo_medio_despues', 'costo_millones', 'razon'],
      r.zonas.map((z) => [z.orden, z.barrio, z.localidad, z.medida, z.amenazaDominante, z.n, z.personas, z.niveles.critico, z.nivelesDespues.critico, z.vulnerablesCriticos.menores_5, z.vulnerablesCriticos.adultos_mayores, z.vulnerablesCriticos.discapacidad, z.grupos.reubicar, z.grupos.mitigar, z.grupos.comunicar, z.grupos.vigilar, z.nuevas, z.scoreMedio.toFixed(1), z.scoreMedioDespues.toFixed(1), z.costo.toFixed(0), z.razon]),
    ),
  )
  const t = r.totales
  writeFileSync(
    'docs/entregables/resumen.json',
    JSON.stringify(
      {
        limpieza: { ...informe, duplicados: informe.duplicados, coordenadasInvertidas: informe.coordenadasInvertidas },
        niveles: t.nivelesAntes,
        personasPorNivel: t.personasNivelAntes,
        vulnerablesCriticos: t.vulnerablesCriticos,
        meta: { criticosAntes: t.criticosAntes, criticosQueBajan: t.criticosQueBajan, personasCriticas: t.personasCriticasAntes, personasQueBajan: t.personasQueBajan, vulnerablesQueBajan: t.vulnerablesQueBajan },
        costoPlanMillones: Math.round(t.costoPlan),
        zonas: r.zonas.map((z) => ({ orden: z.orden, zona: z.barrio, medida: z.medida, criticos: z.niveles.critico, costo: Math.round(z.costo) })),
      },
      null,
      2,
    ) + '\n',
  )
})
