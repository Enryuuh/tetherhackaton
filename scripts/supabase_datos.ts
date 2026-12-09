// Genera desde el archivo privado de hogares (data/privado/hogares.csv):
// 1. public/data/reto/hogares_resumen.csv → resumen agregado por inmueble que sí se publica (sin filas por hogar).
// 2. supabase/seed.sql → carga de la tabla hogares en Supabase (solo la leen funcionarios, RLS).
// Uso: npm run entregables
import { writeFileSync } from 'node:fs'
import { it } from 'vitest'
import hogTxt from '../data/privado/hogares.csv?raw'
import { COLUMNAS_RESUMEN, parseCSV, resumenAFilas, resumirHogares } from '../src/data/reto'

const sql = (v: string) => (v === '' ? 'null' : `'${v.replace(/'/g, "''")}'`)

it('genera el resumen público y la semilla de Supabase', () => {
  const hogares = parseCSV(hogTxt)
  const resumen = resumenAFilas(resumirHogares(hogares)).sort((a, b) => String(a[0]).localeCompare(String(b[0])))
  writeFileSync('public/data/reto/hogares_resumen.csv', [COLUMNAS_RESUMEN.join(','), ...resumen.map((f) => f.join(','))].join('\n') + '\n')

  const filas = hogares.map(
    (h) =>
      `(${sql(h.id_hogar)}, ${sql(h.id_inmueble)}, ${+h.num_personas}, ${+h.menores_5}, ${+h.adultos_mayores}, ${+h.personas_discapacidad}, ${sql(h.jefe_hogar_sexo)}, ${sql(h.jefe_hogar_rango_edad)}, ${sql(h.grupo_sisben)}, ${sql(h.tenencia)}, ${sql(h.canal_contacto_preferido)}, ${sql(h.telefono_enmascarado)}, ${h.acepta_notificaciones === 'True'})`,
  )
  writeFileSync(
    'supabase/seed.sql',
    `-- Semilla: ${hogares.length} hogares del sample SINTÉTICO del reto (sin nombres ni documentos; teléfonos ficticios y enmascarados).\n` +
      `-- Generado con: npm run entregables. Se puede volver a correr: borra y vuelve a cargar.\n` +
      `delete from public.hogares;\n` +
      `insert into public.hogares (id_hogar, id_inmueble, num_personas, menores_5, adultos_mayores, personas_discapacidad, jefe_hogar_sexo, jefe_hogar_rango_edad, grupo_sisben, tenencia, canal_contacto_preferido, telefono_enmascarado, acepta_notificaciones) values\n` +
      filas.join(',\n') +
      ';\n' +
      `-- Recalcula el resumen público por inmueble (tabla hogares_resumen)\n` +
      `select privado.refrescar_resumen();\n`,
  )
})
