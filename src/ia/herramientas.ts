/**
 * Herramientas del asistente: el modelo de lenguaje NO calcula ni inventa cifras. Cada número sale del
 * modelo determinista de la app (src/model/*) a través de estas funciones; la IA solo elige qué consultar
 * y lo explica o lo redacta. Solo salen agregados por zona: ninguna fila de hogar ni teléfono.
 */
import { AMENAZA_LABEL, MEDIDA_LABEL } from '../data/schema'
import type { ZonaEnAlerta } from '../model/lluvia'
import type { ResultadoPlan, Zona } from '../model/prioritize'
import { fmtCOP } from '../components/format'
import type { Herramienta } from './qvac'
import { alertasTemporada, MESES, RECOMENDACIONES, temporadaDe } from '../model/temporadas'

export interface ContextoAsistente {
  plan: ResultadoPlan
  /** Presupuesto actual en millones de COP y su % del costo de atender todo */
  presupuesto: number
  pct: number
  /** Vuelve a correr el plan con otro % del costo total (mismo modelo que la app) */
  simular: (pct: number) => ResultadoPlan
  alertasLluvia: ZonaEnAlerta[]
  horaLluvia: string
  /** Proyección climática a un año futuro (tendencia NASA POWER) y el plan recalculado con ese clima */
  proyectar?: (año: number) => { mult: Record<string, number>; detalle: Record<string, string>; plan: ResultadoPlan } | null
}

const n = (x: number) => Math.round(x).toLocaleString('es-CO')

function fichaZona(z: Zona) {
  return {
    zona: z.barrio,
    localidad: z.localidad,
    prioridad: z.orden,
    medida: MEDIDA_LABEL[z.medida],
    porque: z.razon,
    amenaza_dominante: AMENAZA_LABEL[z.amenazaDominante],
    inmuebles: z.n,
    personas: z.personas,
    criticos_antes: z.niveles.critico,
    criticos_despues: z.nivelesDespues.critico,
    riesgo_medio_antes: Math.round(z.scoreMedio),
    riesgo_medio_despues: Math.round(z.scoreMedioDespues),
    costo: fmtCOP(z.costo),
    financiada_con_el_presupuesto_actual: z.enPlan,
    vulnerabilidad: { fisica: +z.Vf.toFixed(2), social: +z.Vs.toFixed(2), informalidad: `${Math.round(z.informal * 100)} %` },
  }
}

function buscarZona(plan: ResultadoPlan, texto: string): Zona | undefined {
  const t = texto.trim().toLowerCase()
  return (
    plan.zonas.find((z) => z.barrio.toLowerCase() === t) ??
    plan.zonas.find((z) => z.barrio.toLowerCase().startsWith(t)) ??
    plan.zonas.find((z) => z.barrio.toLowerCase().includes(t))
  )
}

export const HERRAMIENTAS: Herramienta[] = [
  {
    type: 'function',
    function: {
      name: 'resumen_plan',
      description: 'Resumen del plan de prevención con el presupuesto actual: críticos antes y después, personas protegidas, costo y zonas financiadas.',
      parameters: { type: 'object', properties: {} },
    },
  },
  {
    type: 'function',
    function: {
      name: 'ranking_zonas',
      description: 'Zonas en orden de prioridad (qué atender primero), con su medida (reubicar, mitigar, comunicar, vigilar), el porqué y el costo.',
      parameters: { type: 'object', properties: { cuantas: { type: 'integer', description: 'Cuántas zonas devolver (1 a 14). Por defecto 5.' } } },
    },
  },
  {
    type: 'function',
    function: {
      name: 'detalle_zona',
      description: 'Ficha completa de una zona: medida, porqué, inmuebles, personas, críticos antes y después, costo y vulnerabilidad. Acepta el código (ZI-01) o el nombre.',
      parameters: { type: 'object', properties: { zona: { type: 'string', description: 'Código o nombre de la zona, ej. "ZI-01" o "San Isidro"' } }, required: ['zona'] },
    },
  },
  {
    type: 'function',
    function: {
      name: 'simular_presupuesto',
      description: 'Qué pasaría con otro presupuesto: corre el mismo modelo con un porcentaje del costo de atender todo y devuelve críticos que bajan, personas y zonas financiadas.',
      parameters: { type: 'object', properties: { porcentaje: { type: 'number', description: 'Porcentaje del costo total, de 0 a 100' } }, required: ['porcentaje'] },
    },
  },
  {
    type: 'function',
    function: {
      name: 'alertas_lluvia',
      description: 'Zonas cuya estación de lluvia supera el umbral en la hora elegida, con hogares que autorizaron mensajes y por qué canal (WhatsApp, SMS, llamada, visita).',
      parameters: { type: 'object', properties: {} },
    },
  },
  {
    type: 'function',
    function: {
      name: 'proyeccion_clima',
      description: 'Cómo cambia el riesgo en un año futuro (2030 a 2050) según la tendencia del clima de Barranquilla desde 2001 (NASA POWER): multiplicador de cada amenaza y críticos con ese clima.',
      parameters: { type: 'object', properties: { año: { type: 'integer', description: 'Año futuro, por ejemplo 2030, 2040 o 2050' } }, required: ['año'] },
    },
  },
  {
    type: 'function',
    function: {
      name: 'alertas_temporada',
      description:
        'Alertas por temporada climática (seca: incendio; lluvias: inundación y deslizamiento) para un mes: qué zonas avisar, nivel (roja, naranja, amarilla), recomendaciones y el mensaje listo. Con enviar=true simula el envío a los hogares que autorizaron mensajes en todas esas zonas.',
      parameters: {
        type: 'object',
        properties: {
          mes: { type: 'integer', description: 'Mes 1 a 12. Si no se da, el mes actual.' },
          enviar: { type: 'boolean', description: 'true para simular el envío a todas las zonas en alerta' },
        },
      },
    },
  },
]

export function ejecutarHerramienta(nombre: string, argumentos: string, c: ContextoAsistente): unknown {
  let a: Record<string, unknown> = {}
  try {
    a = argumentos ? JSON.parse(argumentos) : {}
  } catch {
    /* argumentos mal formados: se usan los valores por defecto */
  }
  const t = c.plan.totales
  switch (nombre) {
    case 'resumen_plan':
      return {
        presupuesto: `${fmtCOP(c.presupuesto)} (${Math.round(c.pct)} % del costo de atender todo)`,
        inmuebles_evaluados: t.inmuebles,
        criticos_antes: t.criticosAntes,
        criticos_que_bajan_de_nivel: t.criticosQueBajan,
        criticos_despues: t.criticosDespues,
        personas_en_criticos_antes: t.personasCriticasAntes,
        personas_que_salen_de_critico: t.personasQueBajan,
        zonas_financiadas: t.zonasEnPlan,
        costo_del_plan: fmtCOP(t.costoPlan),
        primeras_zonas: c.plan.zonas
          .filter((z) => z.orden > 0)
          .sort((x, y) => x.orden - y.orden)
          .slice(0, 3)
          .map((z) => `${z.orden}. ${z.barrio}: ${MEDIDA_LABEL[z.medida]}`),
      }
    case 'ranking_zonas': {
      const k = Math.max(1, Math.min(14, Number(a.cuantas) || 5))
      return [...c.plan.zonas]
        .filter((z) => z.orden > 0)
        .sort((x, y) => x.orden - y.orden)
        .slice(0, k)
        .map((z) => ({ prioridad: z.orden, zona: z.barrio, medida: MEDIDA_LABEL[z.medida], porque: z.razon, costo: fmtCOP(z.costo), financiada: z.enPlan }))
    }
    case 'detalle_zona': {
      const z = buscarZona(c.plan, String(a.zona ?? ''))
      return z ? fichaZona(z) : { error: `No hay una zona que coincida con «${String(a.zona ?? '')}». Zonas: ${c.plan.zonas.map((x) => x.barrio).join('; ')}` }
    }
    case 'simular_presupuesto': {
      const p = Math.max(0, Math.min(100, Number(a.porcentaje) || 0))
      const s = c.simular(p).totales
      return {
        porcentaje: p,
        costo_del_plan: fmtCOP(s.costoPlan),
        criticos_antes: s.criticosAntes,
        criticos_que_bajan_de_nivel: s.criticosQueBajan,
        personas_que_salen_de_critico: s.personasQueBajan,
        zonas_financiadas: s.zonasEnPlan,
      }
    }
    case 'alertas_lluvia':
      return c.alertasLluvia.length
        ? {
            hora: c.horaLluvia,
            zonas: c.alertasLluvia.map((z) => ({
              zona: `${z.zona.id_zona} ${z.zona.nombre}`,
              estacion: z.estacion,
              lluvia_mm_h: z.lluvia,
              umbral_mm_h: z.umbral,
              personas: z.personas,
              hogares_que_autorizaron_mensajes: z.notificables,
              canales: z.canales,
              hogares_sin_autorizacion: `${n(z.sinAutorizacion)} (solo alerta general: perifoneo o radio, Ley 1581)`,
            })),
          }
        : { hora: c.horaLluvia, zonas: [], nota: 'Ninguna estación supera el umbral de su zona en esta hora.' }
    case 'proyeccion_clima': {
      const año = Math.max(2026, Math.min(2060, Math.round(Number(a.año) || 2050)))
      const pr = c.proyectar?.(año)
      if (!pr) return { error: 'No hay serie climática cargada para proyectar.' }
      const s = pr.plan.totales
      return {
        año,
        metodo: 'Tendencia Theil–Sen de 25 años de NASA POWER (2001–2025); extrapolación estadística, no escenario oficial del IDEAM.',
        multiplicador_amenaza: Object.fromEntries(Object.entries(pr.mult).map(([k, v]) => [k, `×${v.toFixed(2)}`])),
        por_que: pr.detalle,
        criticos_hoy: t.criticosAntes,
        criticos_con_el_clima_proyectado: s.criticosAntes,
        criticos_que_bajan_con_el_presupuesto_actual: s.criticosQueBajan,
        personas_en_criticos_proyectado: s.personasCriticasAntes,
      }
    }
    case 'alertas_temporada': {
      const mes = Math.max(1, Math.min(12, Math.round(Number(a.mes) || new Date().getMonth() + 1)))
      const t0 = temporadaDe(mes)
      const al = alertasTemporada(c.plan.zonas, c.plan.inmuebles, mes)
      const total = al.reduce((s, x) => s + x.hogaresNotificables, 0)
      return {
        mes: MESES[mes - 1],
        temporada: t0.nombre,
        amenazas_activas: t0.amenazas.map((x) => AMENAZA_LABEL[x]),
        recomendaciones: Object.fromEntries(t0.amenazas.map((x) => [AMENAZA_LABEL[x], RECOMENDACIONES[x]])),
        zonas: al.map((x) => ({ zona: x.zona, alerta: x.nivel, amenaza: AMENAZA_LABEL[x.amenaza], personas: x.personas, criticos: x.criticos, hogares_que_autorizaron: x.hogaresNotificables, canales: x.canales, mensaje: x.mensaje })),
        envio: a.enviar
          ? { simulado: true, mensajes_en_cola: total, zonas: al.length, nota: 'Envío simulado: ningún mensaje sale; solo hogares que autorizaron (Ley 1581 de 2012).' }
          : { simulado: false, nota: 'Llama con enviar=true para simular el envío.' },
      }
    }
    default:
      return { error: `Herramienta desconocida: ${nombre}` }
  }
}

export const SISTEMA = `Eres el asistente de la Oficina de Gestión del Riesgo de Barranquilla dentro de la app «Previene Quilla». Corres 100 % en un equipo del Distrito con QVAC: ningún dato sale a la nube.
Reglas:
- Responde en español claro y breve (máximo 6 líneas o una lista corta), para un funcionario o un líder comunitario.
- Nunca inventes cifras: toda cifra, zona, medida o costo debe salir de una herramienta. Si no la tienes, llama la herramienta.
- Las medidas son: reubicar, mitigar, comunicar y vigilar. Explica el porqué con la razón que da la herramienta.
- Para redactar una alerta o mensaje a la comunidad: usa alertas_lluvia o detalle_zona, escribe un texto corto y concreto (qué pasa, qué hacer, a dónde ir) y adapta el tono al canal (WhatsApp, SMS o guion de llamada). Solo se escribe a hogares que autorizaron mensajes (Ley 1581 de 2012).
- Hoy es ${MESES[new Date().getMonth()]} (mes ${new Date().getMonth() + 1}). «Este mes» = ese número.
- Para alertas por temporada (seca, lluvias) o «avisar a todas las zonas»: usa alertas_temporada con el mes que pidan (este mes si no dicen otro; con enviar=true si piden enviar) y resume por nivel de alerta con las recomendaciones de cada amenaza.
- No pidas ni muestres datos personales. /no_think`
