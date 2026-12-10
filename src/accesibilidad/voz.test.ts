import { describe, expect, it } from 'vitest'
import { elegirVoz, explicacionParaGuia, humanizarParaLocutor, normalizarTextoParaLectura, numeroEnPalabras, ordinalEnPalabras, presentacionLocutor, trocearParaVoz, trocearSegmentos } from './voz'

describe('elegirVoz', () => {
  it('prefiere es-CO sobre es-ES y sobre la voz por defecto', () => {
    const voces = [
      { lang: 'en-US', name: 'English', default: true },
      { lang: 'es-ES', name: 'España' },
      { lang: 'es-CO', name: 'Colombia' },
    ]
    expect(elegirVoz(voces)?.name).toBe('Colombia')
  })

  it('acepta es-419 y cualquier es si no hay es-CO', () => {
    expect(elegirVoz([{ lang: 'es-419', name: 'Latam' }, { lang: 'es-ES', name: 'España' }])?.name).toBe('Latam')
    expect(elegirVoz([{ lang: 'pt-BR', name: 'Br' }, { lang: 'es-MX', name: 'México' }])?.name).toBe('México')
  })

  it('sin voces en español usa la marcada por defecto o la primera', () => {
    expect(elegirVoz([{ lang: 'en-US', name: 'A' }, { lang: 'fr-FR', name: 'B', default: true }])?.name).toBe('B')
    expect(elegirVoz([])).toBeUndefined()
  })
})

describe('normalizarTextoParaLectura', () => {
  it('dice los símbolos de la interfaz en palabras', () => {
    expect(normalizarTextoParaLectura('Riesgo 50 % · $60,3 mil M → baja')).toBe('Riesgo 50 por ciento, pesos 60,3 mil M, baja')
  })

  it('colapsa espacios y saltos', () => {
    expect(normalizarTextoParaLectura('  Hola\n\n  mundo  ')).toBe('Hola mundo')
  })
})

describe('trocearParaVoz', () => {
  it('vacío no produce trozos', () => {
    expect(trocearParaVoz('   ')).toEqual([])
  })

  it('ningún trozo supera el máximo y no se pierde texto', () => {
    const texto = Array.from({ length: 40 }, (_, i) => `Frase número ${i} con contenido de prueba.`).join(' ')
    const trozos = trocearParaVoz(texto, 120)
    expect(trozos.length).toBeGreaterThan(1)
    expect(trozos.every((t) => t.length <= 120)).toBe(true)
    expect(trozos.join(' ')).toBe(humanizarParaLocutor(texto))
  })

  it('parte una frase más larga que el máximo', () => {
    const trozos = trocearParaVoz('a'.repeat(500) + '.', 100)
    expect(trozos.every((t) => t.length <= 100)).toBe(true)
    expect(trozos.join('').replace(/\s/g, '')).toBe('a'.repeat(500) + '.')
  })
})

describe('numeroEnPalabras', () => {
  it('dice los números como una persona', () => {
    expect(numeroEnPalabras(0)).toBe('cero')
    expect(numeroEnPalabras(15)).toBe('quince')
    expect(numeroEnPalabras(123)).toBe('ciento veintitrés')
    expect(numeroEnPalabras(1000)).toBe('mil')
    expect(numeroEnPalabras(4254)).toBe('cuatro mil doscientos cincuenta y cuatro')
    expect(numeroEnPalabras(1000000)).toBe('un millón')
    expect(numeroEnPalabras(1206000)).toBe('un millón doscientos seis mil')
  })
})

describe('humanizarParaLocutor', () => {
  it('quita barras, rutas y símbolos de pantalla y dice los números en palabras', () => {
    const t = humanizarParaLocutor('Estás en /consulta · Calle 60 / Carrera 28 · 50% · $60,3 mil M · Emergencias: 123')
    expect(t).not.toContain('/')
    expect(t).not.toMatch(/\d/)
    expect(t).toContain('sesenta')
    expect(t).toContain('cincuenta por ciento')
    expect(t).toContain('ciento veintitrés')
  })

  it('explica abreviaturas y quita direcciones web y emojis', () => {
    const t = humanizarParaLocutor('🔊 Ej. mira https://ejemplo.co/ruta a 3 km')
    expect(t).not.toContain('http')
    expect(t).not.toContain('🔊')
    expect(t).toContain('Por ejemplo')
    expect(t).toContain('tres kilómetros')
  })
})

describe('explicacionParaGuia', () => {
  it('explica un botón con su acción en lenguaje humano', () => {
    const f = explicacionParaGuia({ rol: 'boton', texto: '▶ Ejecutar plan' })
    expect(f).toContain('Botón')
    expect(f).toContain('Ejecutar plan')
    expect(f).toContain('aplica el plan')
    expect(f).not.toContain('▶')
  })

  it('explica cajas y listas según su rol', () => {
    expect(explicacionParaGuia({ rol: 'caja', texto: 'Buscar barrio' })).toContain('Caja de texto')
    expect(explicacionParaGuia({ rol: 'lista', texto: 'Localidad' })).toContain('Lista desplegable')
  })

  it('usa la explicación curada (data-guia) tal cual, humanizada', () => {
    const f = explicacionParaGuia({ rol: 'tarjeta', texto: 'Las Garzas', ayuda: 'Las Garzas, en riesgo alto / 80% crítico. Pulsa para ver qué hacer.' })
    expect(f).toContain('Las Garzas, en riesgo alto')
    expect(f).not.toContain('/')
    expect(f).toContain('ochenta por ciento')
  })

  it('sin texto no inventa frase', () => {
    expect(explicacionParaGuia({ rol: 'boton', texto: '  ' })).toBe('')
  })
})

describe('presentacionLocutor', () => {
  it('se presenta como guía según la pantalla', () => {
    expect(presentacionLocutor('/consulta')).toContain('consulta ciudadana')
    expect(presentacionLocutor('/?vista=campo')).toContain('funcionario de campo')
    expect(presentacionLocutor('/')).toContain('planeación del riesgo')
  })
})

describe('acentuación y mayúsculas (como en el Markdown)', () => {
  it('los titulares en MAYÚSCULAS se leen en caso normal, conservando las tildes', () => {
    const t = humanizarParaLocutor('¿TU BARRIO ESTÁ EN RIESGO? ¡CUIDADO CON EL ARROYO!')
    expect(t).not.toMatch(/\b[A-ZÁÉÍÓÚ]{3,}\b/)
    expect(t).toContain('está en riesgo')
    expect(t).toContain('¿tu barrio está en riesgo?')
    expect(t).toContain('¡cuidado con el arroyo!')
  })

  it('las siglas del proyecto se mantienen tal cual', () => {
    expect(humanizarParaLocutor('Datos del DANE y del POT, con NASA POWER')).toContain('DANE')
    expect(humanizarParaLocutor('Datos del DANE y del POT, con NASA POWER')).toContain('POT')
  })

  it('los signos de interrogación y exclamación se conservan para la entonación', () => {
    const t = humanizarParaLocutor('¿Qué hacer? ¡Llama al 123!')
    expect(t).toContain('¿Qué hacer?')
    expect(t).toContain('¡Llama al ciento veintitrés!')
  })
})

describe('segmentos con prosodia (Markdown hablado)', () => {
  it('los ordinales se dicen en palabras', () => {
    expect(ordinalEnPalabras(1)).toBe('primero')
    expect(ordinalEnPalabras(3)).toBe('tercero')
    expect(ordinalEnPalabras(15)).toBe('quince')
  })

  it('conserva el tipo de cada segmento y numera los ítems de lista', () => {
    const out = trocearSegmentos([
      { tipo: 'titulo', texto: 'Las Garzas. Riesgo alto' },
      { tipo: 'subtitulo', texto: 'Inundación, qué hacer' },
      { tipo: 'item', texto: 'Corta la luz y el gas', orden: 1 },
      { tipo: 'item', texto: 'Sube a un lugar alto', orden: 2 },
      { tipo: 'nota', texto: 'Son 42 viviendas en riesgo' },
    ])
    expect(out[0].tipo).toBe('titulo')
    expect(out[1].tipo).toBe('subtitulo')
    expect(out[2]).toMatchObject({ tipo: 'item' })
    expect(out[2].texto).toContain('Primero')
    expect(out[3].texto).toContain('Segundo')
    expect(out[4].tipo).toBe('nota')
    expect(out[4].texto).toContain('cuarenta y dos')
    expect(out.every((s) => /[.!?]$/.test(s.texto))).toBe(true)
  })
})
