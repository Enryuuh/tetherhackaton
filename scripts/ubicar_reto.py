# Genera public/data/reto/ubicacion_barranquilla.json: dónde cae cada zona del sample en el mapa real.
# Uso: python scripts/ubicar_reto.py .   (sin dependencias; lee public/data/real/ y public/data/reto/)
import json, math, sys, csv
from collections import defaultdict
base = sys.argv[1]
KX, KY = 109300, 110600
def ld(p): return json.load(open(base + p, encoding='utf-8'))
geo = ld('/public/data/reto/zonas_amenaza.geojson')
# destino real de cada zona: (lat, lon, rumbo del arroyo en grados o None, barrio real, localidad real, criterio)
DEST = {
 'ZI-01': (10.9498, -74.7818, 25, 'Las Nieves', 'Suroriente', 'tramo recto de arroyo del Distrito'),
 'ZI-02': (10.9814, -74.7849, 160, 'El Rosario', 'Norte - Centro Histórico', 'tramo recto de arroyo del Distrito'),
 'ZI-03': (11.0012, -74.7965, 10, 'El Prado', 'Norte - Centro Histórico', 'tramo recto de arroyo del Distrito'),
 'ZI-04': (10.9682, -74.8019, 175, 'Pumarejo', 'Suroccidente', 'tramo recto de arroyo del Distrito'),
 'ZI-05': (10.9670, -74.8318, 165, 'La Paz', 'Suroccidente', 'tramo recto de arroyo del Distrito'),
 'ZI-06': (11.0107, -74.8114, 65, 'Riomar', 'Riomar', 'tramo recto de arroyo del Distrito'),
 'ZI-07': (10.9955, -74.8105, 55, 'El Porvenir', 'Norte - Centro Histórico', 'tramo recto de arroyo del Distrito'),
 'ZD-01': (10.9796, -74.8241, None, 'Me Quejo', 'Suroccidente', 'manzanas con remoción en masa Alta/Muy alta (POT U-10)'),
 'ZD-02': (10.9561, -74.8136, None, 'El Bosque', 'Suroccidente', 'manzanas con remoción en masa Alta/Muy alta (POT U-10)'),
 'ZD-03': (10.9688, -74.8177, None, 'La Esmeralda', 'Suroccidente', 'manzanas con remoción en masa Alta/Muy alta (POT U-10)'),
 'ZD-04': (10.9450, -74.8104, None, 'La Sierrita', 'Metropolitana', 'manzanas con remoción en masa Alta/Muy alta (POT U-10)'),
 'ZD-05': (10.9317, -74.8176, None, '7 de Abril', 'Metropolitana', 'manzanas con remoción en masa Alta/Muy alta (POT U-10)'),
 'ZF-01': (10.9615, -74.8315, None, 'Los Rosales', 'Suroccidente', 'manzanas con amenaza de incendio alta (NASA FIRMS + ESA WorldCover)'),
 'ZF-02': (11.0145, -74.8280, None, 'Villa Santos', 'Riomar', 'manzanas con amenaza de incendio alta en borde norte (NASA FIRMS + ESA WorldCover)'),
}
orig = {}; ang = {}
for f in geo['features']:
    p = f['properties']; z = p['id_zona']
    if p.get('elemento') == 'zona' and p.get('nivel_amenaza') == 'media':
        r = f['geometry']['coordinates'][0][:-1]
        orig[z] = (sum(q[0] for q in r)/len(r), sum(q[1] for q in r)/len(r))
    if p.get('elemento') == 'cauce':
        c = f['geometry']['coordinates']
        ang[z] = math.degrees(math.atan2((c[-1][1]-c[0][1])*KY, (c[-1][0]-c[0][0])*KX))
zonas = []
for z, (lat, lon, rumbo, b, l, crit) in DEST.items():
    giro = 0.0
    if rumbo is not None:
        giro = (rumbo - ang[z]) % 180
        if giro > 90: giro -= 180
    zonas.append({'id_zona': z, 'origen': [round(orig[z][0], 6), round(orig[z][1], 6)], 'destino': [lon, lat], 'giro_grados': round(giro, 2),
                  'barrio_real': b, 'localidad_real': l, 'criterio': crit})
out = {
 'descripcion': 'Ubicación de las zonas del sample sobre el mapa real de Barranquilla. El sample es sintético: sus coordenadas no corresponden a lugares reales. Cada zona se traslada (y, si es de inundación, se gira) para que caiga donde Barranquilla tiene esa misma amenaza. Solo cambian las coordenadas: atributos, distancias, puntajes y costos quedan iguales.',
 'transformacion': 'Para cada punto p de la zona: p_nuevo = destino + Rot(giro) · (p − origen), en metros (1° lon = 109.300 m, 1° lat = 110.600 m a 11° N).',
 'fuentes': 'Arroyos: capa de influencia de arroyos del Distrito (public/data/real/arroyos_estado.geojson). Remoción en masa: POT de Barranquilla, mapa U-10 (Decreto 0893 de 2024). Incendio: NASA FIRMS + ESA WorldCover (public/data/real/FUENTES.md). Barrios: POT U-17.',
 'zonas': zonas,
}
json.dump(out, open(base + '/public/data/reto/ubicacion_barranquilla.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
# ---- control: ¿cuántos inmuebles caen dentro de un barrio real? ----
barrios = ld('/public/data/real/barrios.geojson')['features']
def pip(x, y, ring):
    c = False; j = len(ring) - 1
    for i in range(len(ring)):
        xi, yi = ring[i]; xj, yj = ring[j]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi) + xi: c = not c
        j = i
    return c
def barrio_de(x, y):
    for f in barrios:
        g = f['geometry']; ps = g['coordinates'] if g['type'] == 'MultiPolygon' else [g['coordinates']]
        for p in ps:
            if pip(x, y, p[0]): return f['properties']['barrio']
    return None
Z = {z['id_zona']: z for z in zonas}
def mover(z, lon, lat):
    t = Z[z]; a = math.radians(t['giro_grados'])
    dx = (lon - t['origen'][0]) * KX; dy = (lat - t['origen'][1]) * KY
    return t['destino'][0] + (dx*math.cos(a) - dy*math.sin(a)) / KX, t['destino'][1] + (dx*math.sin(a) + dy*math.cos(a)) / KY
inm = list(csv.DictReader(open(base + '/public/data/reto/inmuebles.csv', encoding='utf-8')))
dentro = defaultdict(lambda: [0, 0]); bar = defaultdict(lambda: defaultdict(int))
for r in inm:
    lat, lon = float(r['latitud']), float(r['longitud'])
    if lat < 0: lat, lon = lon, lat
    x, y = mover(r['id_zona'], lon, lat); b = barrio_de(x, y)
    dentro[r['id_zona']][0] += 1; dentro[r['id_zona']][1] += b is not None
    if b: bar[r['id_zona']][b] += 1
for z in sorted(dentro):
    n, d = dentro[z]; top = sorted(bar[z].items(), key=lambda t: -t[1])[:3]
    print('%s  %3d/%3d en barrios reales  %s' % (z, d, n, top))
