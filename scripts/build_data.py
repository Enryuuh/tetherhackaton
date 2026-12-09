"""
Barranquilla Previene - pipeline de datos REALES.

Genera en public/data/real/:
  - barrios.geojson   : poligonos de barrios (OSM admin_level=9) con barrio, localidad
  - inmuebles.geojson : 1 feature (Point) por MANZANA CENSAL DANE (MGN2018 + CNPV 2018)
                        con el esquema que consume el frontend + campos fuente_*
  - FUENTES.md lo mantiene el equipo (ver ese archivo para supuestos)

Unidad de analisis: la manzana censal. Hay ~237k huellas de edificio OSM en el
distrito; como puntos individuales superarian 15 MB, asi que se agregan por
manzana (los conteos de hogares/personas son los reales del censo y las huellas
OSM se usan como atributo: numero de pisos y tipologias precarias).

Uso:
    python scripts/build_data.py            # usa cache en scripts/.cache
    python scripts/build_data.py --refresh  # vuelve a descargar todo

Requiere: pip install -r scripts/requirements.txt
"""
from __future__ import annotations

import argparse
import io
import json
import math
import os
import sys
import time
from pathlib import Path

import numpy as np
import pandas as pd
import geopandas as gpd
import requests
import rasterio
from rasterio.enums import Resampling
from rasterio.features import rasterize
from rasterio.transform import from_origin
from rasterio.warp import reproject, transform_bounds
from rasterio.windows import from_bounds
from scipy import ndimage
from shapely.geometry import LineString, Point, shape
from shapely.ops import polygonize, unary_union
from shapely.validation import make_valid

try:
    sys.stdout.reconfigure(encoding="utf-8")
except Exception:
    pass

ROOT = Path(__file__).resolve().parent.parent
CACHE = ROOT / "scripts" / ".cache"
OUT = ROOT / "public" / "data" / "real"
UTM = "EPSG:32618"  # UTM 18N
RES = 30.0  # metros, resolucion de la grilla de amenaza
FRENTE_CALLE_M = 10.0  # margen de la manzana hacia la calle para cruzar corredores de arroyo (U-11)
MAX_MB = 15.0
UA = {"User-Agent": "barranquilla-previene-hackathon/0.1 (datos abiertos)"}

os.environ.setdefault("GDAL_DISABLE_READDIR_ON_OPEN", "EMPTY_DIR")
os.environ.setdefault("CPL_VSIL_CURL_ALLOWED_EXTENSIONS", ".tif")
os.environ.setdefault("GDAL_HTTP_MAX_RETRY", "5")
os.environ.setdefault("GDAL_HTTP_RETRY_DELAY", "2")

DANE_MZ = "https://geoportal.dane.gov.co/mparcgis/rest/services/MGN2018/Serv_CapaManzanaInt_2018/MapServer/0/query"
DANE_IPM = "https://geoportal.dane.gov.co/mparcgis/rest/services/POBREZA_MULTIDIMENSIONAL/Serv_MGN2020_Integrado_IPM/FeatureServer/325/query"
OVERPASS = [
    "https://overpass.kumi.systems/api/interpreter",
    "https://lz4.overpass-api.de/api/interpreter",
    "https://overpass-api.de/api/interpreter",
    "https://z.overpass-api.de/api/interpreter",
]
DEM_TILES = [
    "https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_N10_00_W075_00_DEM/Copernicus_DSM_COG_10_N10_00_W075_00_DEM.tif",
    "https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_N11_00_W075_00_DEM/Copernicus_DSM_COG_10_N11_00_W075_00_DEM.tif",
]
WORLDCOVER = "https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_N09W075_Map.tif"
FIRMS_URL = "https://firms.modaps.eosdis.nasa.gov/data/country/{sensor}/{year}/{sensor}_{year}_Colombia.csv"
FIRMS_SENSORS = {"viirs-snpp": range(2012, 2026), "modis": range(2001, 2026)}

MZ_FIELDS = [
    "COD_DANE_A", "LATITUD", "LONGITUD", "NMB_LC_CM", "TVIVIENDA", "TP16_HOG", "TP27_PERSO",
    "TP14_1_TIP", "TP14_2_TIP", "TP14_3_TIP", "TP14_4_TIP", "TP14_5_TIP", "TP14_6_TIP",
    "TP19_EE_E1", "TP19_EE_E2", "TP19_EE_E3", "TP19_EE_E4", "TP19_EE_E5", "TP19_EE_E6", "TP19_EE_E9",
    "TP19_ACU_1", "TP19_ACU_2", "TP19_ALC_1", "TP19_ALC_2",
] + [f"TP34_{i}_EDA" for i in range(1, 10)]

REFRESH = False


def log(*a):
    print(time.strftime("[%H:%M:%S]"), *a, flush=True)


# --------------------------------------------------------------------------- #
# Descargas con cache
# --------------------------------------------------------------------------- #
def http_get(url, params=None, timeout=300, tries=6):
    last = None
    for k in range(tries):
        try:
            r = requests.get(url, params=params, headers=UA, timeout=timeout)
            if r.status_code == 200:
                return r
            if r.status_code == 404:
                return r
            last = f"HTTP {r.status_code}"
        except requests.RequestException as e:
            last = str(e)
        time.sleep(3 * (k + 1))
    raise RuntimeError(f"GET fallo {url}: {last}")


def cached_json(name, fn):
    p = CACHE / name
    if p.exists() and not REFRESH:
        return json.loads(p.read_text(encoding="utf-8"))
    data = fn()
    p.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
    return data


def overpass(query, name):
    def run():
        last = None
        for attempt in range(8):
            for ep in OVERPASS:
                try:
                    r = requests.post(ep, data={"data": query}, headers=UA, timeout=400)
                    txt = r.text.lstrip()
                    if r.status_code == 200 and txt.startswith("{"):
                        d = r.json()
                        if "remark" in d and "error" in d.get("remark", "").lower():
                            last = d["remark"]
                            continue
                        return d
                    last = f"{ep} {r.status_code} {txt[:80]!r}"
                except requests.RequestException as e:
                    last = f"{ep} {e}"
            wait = min(10 * 2 ** attempt, 120)
            log(f"  overpass ocupado ({last}); reintento en {wait}s")
            time.sleep(wait)
        raise RuntimeError(f"Overpass fallo: {last}")

    return cached_json(name, run)


def arcgis_paged(url, where, fields, geometry, name):
    def run():
        feats, offset = [], 0
        while True:
            params = {
                "where": where, "outFields": ",".join(fields), "returnGeometry": str(geometry).lower(),
                "orderByFields": "OBJECTID", "resultOffset": offset, "resultRecordCount": 2000,
                "outSR": 4326, "f": "geojson" if geometry else "json",
            }
            d = None
            for k in range(6):
                r = http_get(url, params)
                try:
                    d = r.json()
                    break
                except ValueError:
                    log(f"  ArcGIS respondio HTML (offset {offset}); reintento")
                    time.sleep(5 * (k + 1))
            if d is None:
                raise RuntimeError(f"ArcGIS sin JSON: {url}")
            page = d.get("features", [])
            if geometry:
                feats += page
            else:
                feats += [{"properties": f["attributes"]} for f in page]
            log(f"  {name}: {len(feats)} registros")
            more = d.get("exceededTransferLimit") or d.get("properties", {}).get("exceededTransferLimit")
            if not page or (not more and len(page) < 2000):
                break
            offset += len(page)
        return {"type": "FeatureCollection", "features": feats}

    return cached_json(name, run)


# --------------------------------------------------------------------------- #
# 1. DANE: manzanas CNPV 2018 + IPM
# --------------------------------------------------------------------------- #
def load_dane():
    log("DANE MGN2018 manzanas integradas CNPV 2018 (Barranquilla 08001)")
    fc = arcgis_paged(DANE_MZ, "MPIO_CDPMP='08001'", MZ_FIELDS, True, "dane_manzanas_08001.geojson")
    mz = gpd.GeoDataFrame.from_features(fc["features"], crs="EPSG:4326")
    mz["geometry"] = mz.geometry.apply(lambda g: make_valid(g) if g is not None else g)
    mz = mz[mz.geometry.notna() & ~mz.geometry.is_empty].copy()
    if "NMB_LC_CM" not in mz.columns:
        raise RuntimeError("cache DANE sin NMB_LC_CM: borre scripts/.cache/dane_manzanas_08001.geojson o use --refresh")
    for c in MZ_FIELDS[1:]:
        if c == "NMB_LC_CM":
            continue
        mz[c] = pd.to_numeric(mz[c], errors="coerce").fillna(0)
    log(f"  {len(mz)} manzanas")

    log("DANE IPM por manzana (MGN2020 integrado IPM)")
    fi = arcgis_paged(DANE_IPM, "COD_DANE LIKE '08001%'", ["OBJECTID", "COD_DANE", "ipm"], False, "dane_ipm_08001.json")
    ipm = pd.DataFrame([f["properties"] for f in fi["features"]])
    ipm["ipm"] = pd.to_numeric(ipm["ipm"], errors="coerce")
    ipm = ipm.dropna(subset=["ipm"]).drop_duplicates("COD_DANE").set_index("COD_DANE")["ipm"]
    mz["ipm_raw"] = mz["COD_DANE_A"].map(ipm) / 100.0
    log(f"  IPM emparejado por codigo: {mz['ipm_raw'].notna().mean():.1%}")
    return mz


# --------------------------------------------------------------------------- #
# 2. OSM: limites, edificios, agua
# --------------------------------------------------------------------------- #
def rel_to_geom(el):
    outer, inner = [], []
    for m in el.get("members", []):
        if m.get("type") != "way" or "geometry" not in m:
            continue
        ls = LineString([(p["lon"], p["lat"]) for p in m["geometry"]])
        if m.get("role") == "inner":
            inner.append(ls)
        elif m.get("role") in ("outer", ""):
            outer.append(ls)
    if not outer:
        return None
    g = unary_union(list(polygonize(unary_union(outer))))
    if inner:
        holes = unary_union(list(polygonize(unary_union(inner))))
        g = g.difference(holes)
    g = make_valid(g)
    return None if g.is_empty else g


def load_osm_admin():
    log("OSM limites administrativos (distrito, localidades, barrios)")
    q = """[out:json][timeout:300];
rel["boundary"="administrative"]["admin_level"="6"]["name"="Barranquilla"]->.d;
.d map_to_area->.a;
(.d; rel(area.a)["boundary"="administrative"]["admin_level"~"^(8|9)$"];);
out geom;"""
    d = overpass(q, "osm_admin.json")
    rows = []
    for el in d["elements"]:
        if el["type"] != "relation":
            continue
        g = rel_to_geom(el)
        if g is None:
            continue
        t = el.get("tags", {})
        rows.append({"osm_id": el["id"], "admin_level": t.get("admin_level"), "name": t.get("name", ""), "geometry": g})
    gdf = gpd.GeoDataFrame(rows, crs="EPSG:4326")
    distrito = gdf[gdf.admin_level == "6"].geometry.union_all()
    inside = gdf.geometry.representative_point().within(distrito.buffer(0.002))
    loc = gdf[(gdf.admin_level == "8") & inside & gdf.name.str.startswith("Localidad")].copy()
    loc["localidad"] = loc.name.str.replace(r"^Localidad\s+", "", regex=True).str.strip()
    bar = gdf[(gdf.admin_level == "9") & inside].copy()
    bar["barrio"] = bar.name.str.strip()
    # localidad de cada barrio: la que contiene su punto representativo (o la mas cercana)
    rp = gpd.GeoDataFrame(bar[["osm_id"]], geometry=bar.geometry.representative_point(), crs="EPSG:4326")
    j = gpd.sjoin_nearest(rp.to_crs(UTM), loc[["localidad", "geometry"]].to_crs(UTM), how="left")
    j = j[~j.index.duplicated()]
    bar["localidad"] = j["localidad"].values
    log(f"  {len(loc)} localidades, {len(bar)} barrios")
    return distrito, loc[["localidad", "osm_id", "geometry"]], bar[["barrio", "localidad", "osm_id", "geometry"]]


def load_osm_buildings(bbox):
    log("OSM edificios (centroides + etiquetas), por teselas")
    s, w, n, e = bbox
    nt = 4
    rows = []
    for i in range(nt):
        for k in range(nt):
            ts = s + (n - s) * i / nt
            tn = s + (n - s) * (i + 1) / nt
            tw = w + (e - w) * k / nt
            te = w + (e - w) * (k + 1) / nt
            q = f"""[out:json][timeout:300][bbox:{ts:.5f},{tw:.5f},{tn:.5f},{te:.5f}];
way["building"];out tags center;"""
            d = overpass(q, f"osm_buildings_{i}_{k}.json")
            for el in d["elements"]:
                c = el.get("center")
                if not c:
                    continue
                t = el.get("tags", {})
                rows.append((el["id"], c["lon"], c["lat"], t.get("building", "yes"),
                             t.get("building:levels"), t.get("building:material", ""),
                             t.get("roof:material", "")))
    df = pd.DataFrame(rows, columns=["id", "lon", "lat", "building", "levels", "material", "roof"]).drop_duplicates("id")
    df["levels"] = pd.to_numeric(df["levels"].astype(str).str.extract(r"(\d+(?:\.\d+)?)")[0], errors="coerce")
    df.loc[(df.levels < 1) | (df.levels > 60), "levels"] = np.nan
    precario_tipo = df.building.isin(["hut", "shed", "cabin", "ruins", "container", "static_caravan", "shack", "construction"])
    precario_mat = df.material.isin(["wood", "tin", "metal", "plastic", "cardboard", "bamboo", "mud", "adobe"]) | \
        df.roof.isin(["tin", "plastic", "thatch", "metal_sheet", "palm_leaves"])
    df["precario"] = (precario_tipo | precario_mat).astype(float)
    log(f"  {len(df)} edificios, {df.levels.notna().sum()} con building:levels")
    return gpd.GeoDataFrame(df, geometry=gpd.points_from_xy(df.lon, df.lat), crs="EPSG:4326")


def load_osm_places(bbox):
    log("OSM nodos place=neighbourhood/suburb/quarter (nombres de barrio sin poligono)")
    s, w, n, e = bbox
    q = f"""[out:json][timeout:200][bbox:{s:.5f},{w:.5f},{n:.5f},{e:.5f}];
node["place"~"^(neighbourhood|suburb|quarter)$"]["name"];out;"""
    d = overpass(q, "osm_places.json")
    rows = [{"barrio": el["tags"]["name"].strip(), "place": el["tags"]["place"],
             "geometry": Point(el["lon"], el["lat"])} for el in d["elements"] if el.get("tags", {}).get("name")]
    g = gpd.GeoDataFrame(rows, crs="EPSG:4326")
    log(f"  {len(g)} nodos con nombre")
    return g


def load_osm_water(bbox):
    log("OSM cuerpos de agua (waterway + natural=water)")
    s, w, n, e = bbox
    q = f"""[out:json][timeout:300][bbox:{s:.5f},{w:.5f},{n:.5f},{e:.5f}];
(way["waterway"~"^(river|stream|canal|drain|ditch|riverbank)$"];
 way["natural"="water"];rel["natural"="water"];way["water"];);
out geom;"""
    d = overpass(q, "osm_water.json")
    lines, polys = [], []
    for el in d["elements"]:
        t = el.get("tags", {})
        if el["type"] == "way" and "geometry" in el:
            coords = [(p["lon"], p["lat"]) for p in el["geometry"]]
            if len(coords) < 2:
                continue
            if t.get("waterway") in ("river", "stream", "canal", "drain", "ditch"):
                lines.append({"kind": t["waterway"], "geometry": LineString(coords)})
            elif len(coords) >= 4 and coords[0] == coords[-1]:
                polys.append({"kind": "water", "geometry": make_valid(shape({"type": "Polygon", "coordinates": [coords]}))})
            else:
                lines.append({"kind": "water_edge", "geometry": LineString(coords)})
        elif el["type"] == "relation":
            g = rel_to_geom(el)
            if g is not None:
                polys.append({"kind": "water", "geometry": g})
    gl = gpd.GeoDataFrame(lines + polys, crs="EPSG:4326")
    log(f"  {len(lines)} lineas de drenaje, {len(polys)} poligonos de agua")
    return gl


# --------------------------------------------------------------------------- #
# 2b. POT / miciudad: capas oficiales del Distrito (ArcGIS REST, via Cloudflare)
# --------------------------------------------------------------------------- #
# El geoportal de la Alcaldia esta detras de Cloudflare y bloquea User-Agents que
# no parecen un navegador. Con UA de navegador responde 200.
POT_UA = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
                  "(KHTML, like Gecko) Chrome/124.0 Safari/537.36",
    "Accept": "application/json, text/plain, */*",
}
POT_URBANO = ("https://geopendata.barranquilla.gov.co/arcgis/rest/services/"
              "SDP_Plan_Ordenamiento_Territorial/POT_Componente_Urbano/MapServer")
POT_AMENAZAS = "https://miciudad.barranquilla.gov.co/gis/rest/services/riesgos/amenazas/MapServer"
# Zonificacion por influencia de arroyos (Distrito): canalizado / no canalizado / sin influencia
POT_INFLUENCIA = "https://miciudad.barranquilla.gov.co/gis/rest/services/riesgos/influencia/MapServer/1"
# Areas en riesgo del Distrito (bajo a muy alto): contraste independiente del nivel del modelo
POT_RIESGO = "https://miciudad.barranquilla.gov.co/gis/rest/services/riesgos/riesgos/MapServer/1"

# Etiquetas oficiales de amenaza -> valor 0-1 (compatible con el modelo de riesgo).
# La capa de remocion usa "Media/Baja" como fondo de susceptibilidad (no amenaza
# accionable), asi que alli solo Alta/Muy Alta/Licuefaccion pesan.
NIVEL_INUNDACION = {
    "muy baja": 0.15, "bajo": 0.25, "baja": 0.25,
    "media": 0.50, "medio": 0.50, "moderada": 0.50,
    "alta": 0.75, "alto": 0.75, "muy alta": 0.95, "muy alto": 0.95,
}
NIVEL_REMOCION = {
    "bajo": 0.10, "baja": 0.10, "media": 0.10, "medio": 0.10, "moderada": 0.10,
    "alta": 0.60, "alto": 0.60, "muy alta": 0.85, "muy alto": 0.85,
    # Licuefaccion: suelo arenoso de ribera que pierde firmeza con un sismo. Es amenaza
    # sismica, no deslizamiento de ladera: no entra como deslizamiento (antes marcaba
    # ~300 manzanas planas de La Luz, Rebolo, La Chinita, Las Flores... como ladera).
    "licuefaccion": 0.0, "licuacion": 0.0,
}


def nivel_a_valor(v, tabla):
    return tabla.get(str(v or "").strip().lower(), 0.0)


def http_get_ua(url, params=None, timeout=120, tries=5):
    last = None
    for k in range(tries):
        try:
            r = requests.get(url, params=params, headers=POT_UA, timeout=timeout)
            if r.status_code == 200:
                return r
            last = f"HTTP {r.status_code}"
        except requests.RequestException as e:
            last = str(e)
        time.sleep(3 * (k + 1))
    raise RuntimeError(f"GET UA fallo {url}: {last}")


def arcgis_fetch(layer_url, fields, name):
    """Descarga (paginado) una capa ArcGIS oficial y la cachea como GeoJSON."""
    p = CACHE / f"{name}.geojson"
    if p.exists() and not REFRESH:
        return json.loads(p.read_text(encoding="utf-8"))
    meta = http_get_ua(layer_url, {"f": "json"}).json()
    order = meta.get("objectIdField") or meta.get("objectIdFieldName") or "OBJECTID"
    feats, offset = [], 0
    while True:
        params = {
            "where": "1=1",
            "outFields": ",".join(fields),
            "returnGeometry": "true",
            "orderByFields": order,
            "resultOffset": offset,
            "resultRecordCount": 2000,
            "outSR": 4326,
            "f": "geojson",
        }
        d = http_get_ua(layer_url + "/query", params).json()
        page = d.get("features", [])
        feats += page
        log(f"  {name}: {len(feats)} registros")
        if len(page) < 2000:
            break
        offset += len(page)
    fc = {"type": "FeatureCollection", "features": feats}
    p.write_text(json.dumps(fc, ensure_ascii=False), encoding="utf-8")
    return fc


def load_pot_hazards():
    """Amenazas oficiales del Distrito (miciudad): inundacion y remocion en masa.

    Devuelve GeoDataFrames con columna `nivel` (0-1) y geometria, o None si falla.
    """
    out = {}
    specs = {
        "inundacion": (1, ["niveldeamenaza", "profundidad", "clase_suelo"], NIVEL_INUNDACION),
        "deslizamiento": (2, ["niveldeamenaza", "clase_suelo"], NIVEL_REMOCION),
    }
    for tipo, (lid, fields, tabla) in specs.items():
        try:
            fc = arcgis_fetch(f"{POT_AMENAZAS}/{lid}", fields, f"pot_{tipo}")
            g = gpd.GeoDataFrame.from_features(fc["features"], crs="EPSG:4326")
            if g.empty:
                out[tipo] = None
                continue
            g["geometry"] = g.geometry.apply(lambda x: make_valid(x) if x is not None else x)
            g = g[g.geometry.notna() & ~g.geometry.is_empty].copy()
            g["nivel"] = g["niveldeamenaza"].apply(lambda v: nivel_a_valor(v, tabla))
            out[tipo] = g[["nivel", "geometry"]]
            log(f"  amenaza oficial {tipo}: {len(g)} poligonos")
        except Exception as ex:  # noqa: BLE001
            log(f"  amenaza oficial {tipo}: NO disponible ({ex}); se usa proxy raster")
            out[tipo] = None
    return out


# Nombres del POT vienen en MAYUSCULAS y sin tildes ("SIMON BOLIVAR"). Para mostrarlos
# se pasan a mayuscula inicial, conectores en minuscula, numerales romanos intactos y
# tildes restituidas con un diccionario de palabras (verificado contra los nombres OSM).
TILDES = {
    "LOPEZ": "López", "SIMON": "Simón", "BOLIVAR": "Bolívar", "ANDALUCIA": "Andalucía", "ATLANTICO": "Atlántico",
    "BOYACA": "Boyacá", "CHIQUINQUIRA": "Chiquinquirá", "JARDIN": "Jardín", "CONCEPCION": "Concepción",
    "UNION": "Unión", "JOSE": "José", "GALAN": "Galán", "EDEN": "Edén", "RUBI": "Rubí", "RIO": "Río",
    "LIMON": "Limón", "AMERICA": "América", "AMERICAS": "Américas", "MARIAS": "Marías", "MARIA": "María",
    "MONICA": "Mónica", "GUZMAN": "Guzmán", "PARAISO": "Paraíso", "ANGELES": "Ángeles", "CAMPIÑA": "Campiña",
    "SANTODOMINGO": "Santodomingo", "TAYRONA": "Tayrona", "ALBORAYA": "Alboraya",
}
CONECTORES = {"DE", "DEL", "Y", "E"}
ROMANOS = {"I", "II", "III", "IV", "V"}
ARTICULOS = {"LA", "LAS", "LOS", "EL"}


def nombre_legible(nombre: str) -> str:
    palabras = str(nombre).strip().split()
    if not palabras or any(c.islower() for c in str(nombre)):
        return str(nombre).strip()  # ya viene con mayusculas y minusculas
    out = []
    for k, w in enumerate(palabras):
        W = w.upper()
        if W in ROMANOS or W.isdigit():
            out.append(W)
        elif k > 0 and W in CONECTORES:
            out.append(W.lower())
        elif k > 0 and W in ARTICULOS and palabras[k - 1].upper() in CONECTORES:
            out.append(W.lower())  # "Paseo de la Castellana", "Ciudadela de la Salud"
        else:
            out.append(TILDES.get(W, W.capitalize()))
    return " ".join(out)


def load_pot_barrios():
    """Barrios oficiales del POT (U-17, capa 91)."""
    try:
        fc = arcgis_fetch(f"{POT_URBANO}/91", ["nombre", "localidad"], "pot_barrios")
        g = gpd.GeoDataFrame.from_features(fc["features"], crs="EPSG:4326")
        g["geometry"] = g.geometry.apply(lambda x: make_valid(x) if x is not None else x)
        g = g[g.geometry.notna() & ~g.geometry.is_empty].copy()
        g = g.rename(columns={"nombre": "barrio"})
        g["barrio"] = g["barrio"].astype(str).str.strip().map(nombre_legible)
        g["localidad"] = g["localidad"].astype(str).str.strip()
        g = g[~g.barrio.str.lower().isin(["", "nan", "none"])].copy()
        log(f"  POT barrios oficiales: {len(g)}")
        return g[["barrio", "localidad", "geometry"]]
    except Exception as ex:  # noqa: BLE001
        log(f"  POT barrios NO disponible ({ex}); se usa OSM admin_level=9")
        return None


# --------------------------------------------------------------------------- #
# 3. Rasters: DEM Copernicus GLO-30, ESA WorldCover, NASA FIRMS
# --------------------------------------------------------------------------- #
class Grid:
    def __init__(self, bounds_utm):
        x0, y0, x1, y1 = bounds_utm
        self.w = int(math.ceil((x1 - x0) / RES))
        self.h = int(math.ceil((y1 - y0) / RES))
        self.transform = from_origin(x0, y1, RES, RES)
        self.shape = (self.h, self.w)
        self.bounds = (x0, y1 - self.h * RES, x0 + self.w * RES, y1)


def save_tif(path, arr, grid):
    with rasterio.open(path, "w", driver="GTiff", height=grid.h, width=grid.w, count=1, dtype="float32",
                       crs=UTM, transform=grid.transform, compress="deflate", nodata=np.nan) as dst:
        dst.write(arr.astype("float32"), 1)


def load_tif(path):
    with rasterio.open(path) as src:
        return src.read(1)


def load_dem(grid):
    p = CACHE / "dem_cop30_utm.tif"
    if p.exists() and not REFRESH:
        return load_tif(p)
    log("DEM Copernicus GLO-30 (lectura remota COG, reproyectado a UTM 30 m)")
    out = np.full(grid.shape, np.nan, dtype="float32")
    for url in DEM_TILES:
        tmp = np.full(grid.shape, np.nan, dtype="float32")
        with rasterio.open("/vsicurl/" + url) as src:
            reproject(rasterio.band(src, 1), tmp, src_nodata=src.nodata, dst_transform=grid.transform,
                      dst_crs=UTM, dst_nodata=np.nan, resampling=Resampling.bilinear)
        out = np.where(np.isnan(out), tmp, out)
    save_tif(p, out, grid)
    return out


def load_vegetation(grid):
    p = CACHE / "worldcover_veg_frac_utm.tif"
    if p.exists() and not REFRESH:
        return load_tif(p)
    log("ESA WorldCover 2021 v200 (lectura remota COG) -> fraccion de vegetacion")
    wgs = transform_bounds(UTM, "EPSG:4326", *grid.bounds, densify_pts=21)
    with rasterio.open("/vsicurl/" + WORLDCOVER) as src:
        win = from_bounds(*wgs, transform=src.transform).round_offsets().round_lengths()
        lc = src.read(1, window=win)
        tr = src.window_transform(win)
        crs = src.crs
    # 10 arboles, 20 arbustos, 30 pastizal, 90 humedal herbaceo, 95 manglar
    veg = np.isin(lc, [10, 20, 30, 90, 95]).astype("float32")
    out = np.zeros(grid.shape, dtype="float32")
    reproject(veg, out, src_transform=tr, src_crs=crs, dst_transform=grid.transform, dst_crs=UTM,
              resampling=Resampling.average)
    save_tif(p, out, grid)
    return out


def load_firms(bbox):
    p = CACHE / "firms_barranquilla.csv"
    if p.exists() and not REFRESH:
        return pd.read_csv(p)
    log("NASA FIRMS focos de calor historicos (archivos anuales por pais)")
    s, w, n, e = bbox
    parts = []
    for sensor, years in FIRMS_SENSORS.items():
        for y in years:
            url = FIRMS_URL.format(sensor=sensor, year=y)
            try:
                r = http_get(url, timeout=300, tries=3)
            except RuntimeError as ex:
                log(f"  {sensor} {y}: {ex}")
                continue
            if r.status_code != 200:
                continue
            df = pd.read_csv(io.BytesIO(r.content), low_memory=False)
            df = df[(df.latitude >= s) & (df.latitude <= n) & (df.longitude >= w) & (df.longitude <= e)]
            if "type" in df.columns:
                df = df[df["type"].isin([0])]  # 0 = incendio presunto de vegetacion; 2 = fuente industrial estatica
            df = df.assign(sensor=sensor)[["latitude", "longitude", "acq_date", "sensor"]]
            parts.append(df)
            log(f"  {sensor} {y}: {len(df)} focos en el area")
    firms = pd.concat(parts, ignore_index=True) if parts else pd.DataFrame(columns=["latitude", "longitude", "acq_date", "sensor"])
    firms.to_csv(p, index=False)
    return firms


# --------------------------------------------------------------------------- #
# 4. Amenazas (0-1) sobre la grilla
# --------------------------------------------------------------------------- #
def hazard_grids(grid, dem, water, veg, firms):
    log("Calculando amenazas")
    valid = ~np.isnan(dem)
    demf = np.where(valid, dem, np.nanmedian(dem))
    # El GLO-30 es un DSM (incluye edificios/arboles): se suaviza antes de derivar
    dem_s = ndimage.gaussian_filter(demf, sigma=2.0)

    # --- Deslizamiento: pendiente del terreno suavizado
    gy, gx = np.gradient(dem_s, RES)
    slope = np.degrees(np.arctan(np.hypot(gx, gy)))
    desl = np.clip((slope - 1.5) / 5.0, 0, 1)

    # --- Inundacion: cercania a drenajes + altura sobre el drenaje mas cercano (tipo HAND) + cota baja
    wu = water.to_crs(UTM)
    shapes = [(g, 1) for g in wu.geometry if g is not None and not g.is_empty]
    wmask = rasterize(shapes, out_shape=grid.shape, transform=grid.transform, all_touched=True, fill=0).astype(bool)
    dist_px, idx = ndimage.distance_transform_edt(~wmask, return_indices=True)
    dist_m = dist_px * RES
    z_water = dem_s[idx[0], idx[1]]
    hand = np.clip(dem_s - z_water, 0, None)
    f_dist = np.exp(-dist_m / 150.0)
    f_hand = np.exp(-hand / 3.0)
    f_low = np.clip((12.0 - dem_s) / 9.0, 0, 1)  # DSM: ~3 m de sesgo por edificaciones
    inund = np.clip(np.maximum(np.sqrt(f_hand * f_dist), 0.9 * f_low), 0, 1)

    # --- Incendio de cobertura vegetal: vegetacion en ~300 m + densidad historica FIRMS
    veg_s = ndimage.uniform_filter(veg, size=11)
    cnt = np.zeros(grid.shape, dtype="float32")
    if len(firms):
        pts = gpd.GeoSeries(gpd.points_from_xy(firms.longitude, firms.latitude), crs="EPSG:4326").to_crs(UTM)
        inv = ~grid.transform
        for x, y in zip(pts.x, pts.y):
            c, r = inv * (x, y)
            r, c = int(r), int(c)
            if 0 <= r < grid.h and 0 <= c < grid.w:
                cnt[r, c] += 1
    sigma = 500.0 / RES
    dens = ndimage.gaussian_filter(cnt, sigma=sigma) * (2 * math.pi * sigma ** 2)  # focos "cercanos" (~1 km)
    f_firms = 1 - np.exp(-dens / 3.0)
    incend = np.clip(0.6 * np.clip(veg_s / 0.6, 0, 1) + 0.4 * f_firms, 0, 1) * np.clip(veg_s / 0.15, 0, 1) ** 0.5
    # La vegetacion urbana hace que el fuego salga "medio" en casi toda la ciudad.
    # Solo se considera amenaza de incendio con senal real (>= 0.25); debajo se atenua a 0.
    incend = np.clip((incend - 0.25) / 0.75, 0, 1)

    return {"inundacion": inund, "deslizamiento": desl, "incendio": incend,
            "_slope": slope, "_dist": dist_m, "_hand": hand, "_dem": dem_s, "_veg": veg_s, "_firms": dens}


def zonal_mean(gdf_utm, arr, grid):
    """Media de arr dentro de cada poligono; si el poligono no toca ningun pixel, valor en su punto."""
    ids = np.arange(1, len(gdf_utm) + 1)
    lab = rasterize(list(zip(gdf_utm.geometry, ids)), out_shape=grid.shape, transform=grid.transform,
                    fill=0, dtype="int32")
    s = np.bincount(lab.ravel(), weights=arr.ravel(), minlength=len(ids) + 1)
    n = np.bincount(lab.ravel(), minlength=len(ids) + 1)
    mean = np.where(n > 0, s / np.maximum(n, 1), np.nan)[1:]
    miss = np.isnan(mean)
    if miss.any():
        rp = gdf_utm.geometry.representative_point()[miss]
        inv = ~grid.transform
        vals = []
        for p in rp:
            c, r = inv * (p.x, p.y)
            r, c = min(max(int(r), 0), grid.h - 1), min(max(int(c), 0), grid.w - 1)
            vals.append(arr[r, c])
        mean[miss] = vals
    return mean


# --------------------------------------------------------------------------- #
# 5. Ensamble
# --------------------------------------------------------------------------- #
def safe_div(a, b):
    a = np.asarray(a, dtype=float)
    b = np.asarray(b, dtype=float)
    return np.where(b > 0, a / np.where(b > 0, b, 1), np.nan)


def build():
    CACHE.mkdir(parents=True, exist_ok=True)
    OUT.mkdir(parents=True, exist_ok=True)

    mz = load_dane()
    distrito, loc, bar = load_osm_admin()
    pot_bar = load_pot_barrios()

    w, s, e, n = mz.total_bounds
    bbox = (s - 0.01, w - 0.01, n + 0.01, e + 0.01)  # (s, w, n, e)

    bld = load_osm_buildings(bbox)
    places = load_osm_places(bbox)
    water = load_osm_water(bbox)

    mz_utm = mz.to_crs(UTM)
    x0, y0, x1, y1 = mz_utm.total_bounds
    grid = Grid((x0 - 3000, y0 - 3000, x1 + 3000, y1 + 3000))
    dem = load_dem(grid)
    veg = load_vegetation(grid)
    firms = load_firms(bbox)
    log(f"  FIRMS: {len(firms)} focos de vegetacion en el area")
    hz = hazard_grids(grid, dem, water, veg, firms)

    # ---------- filtra manzanas habitadas
    mz = mz[(mz.TP27_PERSO > 0) | (mz.TP16_HOG > 0)].copy().reset_index(drop=True)
    mz_utm = mz.to_crs(UTM)
    log(f"Manzanas habitadas: {len(mz)}")

    for k in ["inundacion", "deslizamiento", "incendio", "_slope", "_dem", "_dist"]:
        mz["hz" + k] = zonal_mean(mz_utm, hz[k], grid)

    # ---------- Amenazas oficiales del Distrito (miciudad): autoridad sobre el proxy
    #            raster donde la manzana cae en zona oficial. Se guarda que cubre que
    #            para registrar la fuente (fuente_amenaza).
    pot_hz = load_pot_hazards()
    rp_hz = gpd.GeoDataFrame(mz[["COD_DANE_A"]], geometry=mz_utm.geometry.representative_point(), crs=UTM)
    oficial = {}
    for tipo in ("inundacion", "deslizamiento"):
        g = pot_hz.get(tipo)
        col = "hz" + tipo
        if g is None or g.empty:
            oficial[tipo] = np.zeros(len(mz), dtype=bool)
            continue
        gu = g.to_crs(UTM)
        # Inundacion: corredores de arroyo muy estrechos -> interseccion de poligonos.
        # Deslizamiento: zonas amplias -> centroide (evita inflar por bordes de manzana).
        # Los corredores de arroyo del U-11 miden ~7 m (el arroyo corre por la calle) y la
        # manzana DANE no incluye la calle: se amplia la manzana 10 m (media calzada) para
        # contar las casas con frente al corredor (+~90 manzanas frente a 0 m).
        if tipo == "inundacion":
            left = gpd.GeoDataFrame(geometry=mz_utm.geometry.buffer(FRENTE_CALLE_M), crs=UTM)
        else:
            left = rp_hz
        j = gpd.sjoin(left, gu[["nivel", "geometry"]], how="left", predicate="intersects")
        lvl = j.groupby(j.index)["nivel"].max().reindex(mz.index)
        m = lvl.notna()
        # La capa oficial es la autoridad: lo no cubierto por ella = sin amenaza (0),
        # no se rellena con el proxy raster (que sobre-clasifica).
        mz[col] = 0.0
        mz.loc[m.values, col] = lvl[m].values
        oficial[tipo] = m.values
        log(f"  amenaza oficial {tipo} (autoridad): cubre {m.mean():.1%}; resto 0")

    # ---------- barrio / localidad
    rp = gpd.GeoDataFrame(mz[["COD_DANE_A"]], geometry=mz_utm.geometry.representative_point(), crs=UTM)
    bu = bar.to_crs(UTM)
    j = gpd.sjoin(rp, bu[["barrio", "localidad", "geometry"]], how="left", predicate="within")
    j = j[~j.index.duplicated()]
    mz["barrio"] = j["barrio"].values
    mz["fuente_barrio"] = np.where(mz.barrio.notna(), "OSM-admin9", None)
    # sin poligono: nodo place=neighbourhood mas cercano (<= 700 m); ultimo recurso: poligono mas cercano
    miss = mz.barrio.isna().to_numpy()
    if miss.any() and len(places):
        jp = gpd.sjoin_nearest(rp[miss], places.to_crs(UTM)[["barrio", "geometry"]], how="left",
                               max_distance=700, distance_col="d_place")
        jp = jp[~jp.index.duplicated()]
        ok = jp["barrio"].notna()
        idx = jp.index[ok]
        mz.loc[idx, "barrio"] = jp.loc[ok, "barrio"].values
        mz.loc[idx, "fuente_barrio"] = "OSM-place-nodo"
    miss = mz.barrio.isna().to_numpy()
    if miss.any():
        jn = gpd.sjoin_nearest(rp[miss], bu[["barrio", "geometry"]], how="left", distance_col="d_pol")
        jn = jn[~jn.index.duplicated()]
        mz.loc[jn.index, "barrio"] = jn["barrio"].values
        mz.loc[jn.index, "fuente_barrio"] = "OSM-admin9-cercano"
        log(f"  {miss.sum()} manzanas con poligono mas cercano (mediana {jn.d_pol.median():.0f} m)")
    # localidad: atributo DANE de la manzana (NMB_LC_CM); si falta, localidad OSM mas cercana
    dane_loc = {"NORTE CENTRO HISTORICO": "Norte - Centro Histórico", "RIO MAR": "Riomar", "RIOMAR": "Riomar",
                "SUR OCCIDENTE": "Suroccidente", "SUROCCIDENTE": "Suroccidente", "SUR ORIENTE": "Suroriente",
                "SURORIENTE": "Suroriente", "METROPOLITANA": "Metropolitana"}
    mz["localidad"] = mz["NMB_LC_CM"].fillna("").astype(str).str.strip().str.upper().map(dane_loc)
    lu = loc.to_crs(UTM)
    jl = gpd.sjoin_nearest(rp, lu[["localidad", "geometry"]], how="left")
    jl = jl[~jl.index.duplicated()]
    mz["localidad"] = mz["localidad"].fillna(pd.Series(jl["localidad"].values, index=mz.index))

    # ---------- barrio: POT U-17 oficial (autoridad; OSM ya asignado queda de respaldo)
    if pot_bar is not None and not pot_bar.empty:
        pbu = pot_bar.to_crs(UTM)
        jp = gpd.sjoin(rp, pbu[["barrio", "geometry"]], how="left", predicate="intersects")
        jp = jp[~jp.index.duplicated()]
        mz["barrio"] = jp["barrio"].values
        mz["fuente_barrio"] = np.where(mz.barrio.notna(), "POT-U17", None)
        miss = mz.barrio.isna().to_numpy()
        if miss.any():
            jn = gpd.sjoin_nearest(rp[miss], pbu[["barrio", "geometry"]], how="left")
            jn = jn[~jn.index.duplicated()]
            mz.loc[jn.index, "barrio"] = jn["barrio"].values
            mz.loc[jn.index, "fuente_barrio"] = "POT-U17-cercano"
    mz["barrio"] = mz.barrio.fillna("Sin barrio")
    mz["localidad"] = mz.localidad.fillna("Sin localidad")
    log(f"  barrio POT-U17: {(mz.fuente_barrio == 'POT-U17').mean():.1%}; "
        f"localidad DANE: {mz.NMB_LC_CM.fillna('').astype(str).str.upper().map(dane_loc).notna().mean():.1%}")
    log("  fuente_barrio: " + mz.fuente_barrio.value_counts(normalize=True).round(3).to_dict().__repr__())

    # ---------- edificios OSM por manzana
    jb = gpd.sjoin(bld.to_crs(UTM)[["levels", "precario", "geometry"]], mz_utm[["geometry"]], how="inner", predicate="within")
    g = jb.groupby("index_right")
    mz["n_edif"] = g.size().reindex(mz.index).fillna(0).astype(int)
    mz["lev_med"] = g["levels"].median().reindex(mz.index)
    mz["lev_n"] = g["levels"].count().reindex(mz.index).fillna(0)
    mz["osm_prec"] = g["precario"].mean().reindex(mz.index).fillna(0)
    log(f"  manzanas con edificios OSM: {(mz.n_edif > 0).mean():.1%}")

    # ---------- variables sociales DANE
    tip = mz[[f"TP14_{i}_TIP" for i in range(1, 7)]].sum(axis=1)
    s_apto = safe_div(mz.TP14_2_TIP, tip)
    s_prec = safe_div(mz.TP14_3_TIP + mz.TP14_6_TIP, tip)
    s_sin_acu = safe_div(mz.TP19_ACU_2, mz.TP19_ACU_1 + mz.TP19_ACU_2)
    s_sin_alc = safe_div(mz.TP19_ALC_2, mz.TP19_ALC_1 + mz.TP19_ALC_2)
    ee = mz[[f"TP19_EE_E{i}" for i in range(1, 7)]].to_numpy(float)
    est = safe_div((ee * np.arange(1, 7)).sum(axis=1), ee.sum(axis=1))
    edad = mz[[f"TP34_{i}_EDA" for i in range(1, 10)]].to_numpy(float)
    tot_edad = edad.sum(axis=1)
    dep = safe_div(edad[:, 0] + 0.5 * edad[:, 1] + edad[:, 6:9].sum(axis=1), tot_edad)
    ratio = safe_div(tot_edad, mz.TP27_PERSO)
    log(f"  control edades: mediana sum(TP34)/TP27_PERSO = {np.nanmedian(ratio):.3f}")

    mz["s_apto"], mz["s_prec"], mz["s_sin_acu"], mz["s_sin_alc"] = s_apto, s_prec, s_sin_acu, s_sin_alc
    mz["est_raw"], mz["dep_raw"] = est, dep

    def fill_barrio(col, default):
        med = mz.groupby("barrio")[col].transform("median")
        return mz[col].fillna(med).fillna(mz[col].median()).fillna(default)

    mz["fuente_ipm"] = np.where(mz.ipm_raw.notna(), "DANE-IPM2018-mz", "DANE-IPM2018-mediana-barrio")
    mz["fuente_estrato"] = np.where(mz.est_raw.notna(), "DANE-CNPV2018-mz", "DANE-CNPV2018-mediana-barrio")
    for col, d in [("ipm_raw", 0.3), ("est_raw", 2.0), ("dep_raw", 0.3), ("s_prec", 0.0),
                   ("s_sin_acu", 0.0), ("s_sin_alc", 0.0), ("s_apto", 0.0)]:
        mz[col] = fill_barrio(col, d)

    mz["ipm"] = mz.ipm_raw.clip(0, 1)
    mz["estrato"] = mz.est_raw.round().clip(1, 6).astype(int)
    mz["dependientes"] = mz.dep_raw.clip(0, 1)
    mz["personas"] = mz.TP27_PERSO.round().astype(int)
    mz["hogares"] = np.where(mz.TP16_HOG > 0, mz.TP16_HOG, np.maximum(1, np.round(mz.personas / 3.5))).astype(int)
    mz["personas"] = np.maximum(mz.personas, 1)

    # material (0-1, proxy: el CNPV integrado a manzana no publica material de paredes)
    e_term = (6 - mz.est_raw.clip(1, 6)) / 5
    mz["material"] = (0.35 * e_term + 0.25 * mz.ipm + 0.15 * mz.s_sin_alc + 0.10 * mz.s_sin_acu
                      + 0.15 * np.maximum(mz.s_prec, mz.osm_prec)).clip(0, 1)
    # informal: estrato bajo + carencia de servicios o vivienda precaria
    mz["informal"] = ((mz.est_raw <= 2.0) & ((mz.s_sin_alc > 0.5) | (mz.s_sin_acu > 0.3)
                                            | (mz.s_prec > 0.25) | (mz.osm_prec > 0.3))).astype(bool)
    # pisos: mediana OSM building:levels si hay >=2 edificios con dato; si no, por tipo de vivienda
    proxy_pisos = np.select([mz.s_apto > 0.6, mz.s_apto > 0.25], [4, 2], default=1)
    use_osm = mz.lev_n >= 2
    mz["pisos"] = np.where(use_osm, mz.lev_med.round(), proxy_pisos).clip(1, 40).astype(int)
    mz["fuente_pisos"] = np.where(use_osm, "OSM-building:levels", "proxy-DANE-tipo-vivienda")

    # ---------- amenaza dominante
    H = mz[["hzinundacion", "hzdeslizamiento", "hzincendio"]].to_numpy(float)
    H = np.nan_to_num(H, nan=0.0).clip(0, 1)
    tipos = np.array(["inundacion", "deslizamiento", "incendio"])
    kmax = H.argmax(axis=1)
    vmax = H.max(axis=1)
    PISO = 0.15
    mz["amenaza_tipo"] = np.where(vmax >= PISO, tipos[kmax], "ninguna")
    mz["amenaza_nivel"] = np.where(vmax >= PISO, vmax, 0.0)
    of_in = oficial.get("inundacion", np.zeros(len(mz), dtype=bool))
    of_de = oficial.get("deslizamiento", np.zeros(len(mz), dtype=bool))
    fuente_am = []
    for t, oi, od in zip(mz["amenaza_tipo"], of_in, of_de):
        if t == "inundacion":
            fuente_am.append("POT-U11-miciudad" if oi else "OSM-waterway+COP-DEM30")
        elif t == "deslizamiento":
            fuente_am.append("POT-U10-miciudad" if od else "COP-DEM30-pendiente")
        elif t == "incendio":
            fuente_am.append("FIRMS+ESA-WorldCover")
        else:
            fuente_am.append("COP-DEM30+OSM+FIRMS(<0.15)")
    mz["fuente_amenaza"] = fuente_am

    # ---------- diagnostico / autocontrol
    log("Distribucion de amenaza_tipo:")
    print(mz.amenaza_tipo.value_counts(normalize=True).round(3).to_string())
    log("Barrios con mayor pendiente media (deben ser de Suroccidente):")
    print(mz.groupby(["barrio", "localidad"]).hzdeslizamiento.mean().sort_values(ascending=False).head(8).round(3).to_string())
    log("Barrios con mayor amenaza de inundacion:")
    print(mz.groupby(["barrio", "localidad"]).hzinundacion.mean().sort_values(ascending=False).head(8).round(3).to_string())
    log("Barrios con mayor amenaza de incendio:")
    print(mz.groupby(["barrio", "localidad"]).hzincendio.mean().sort_values(ascending=False).head(8).round(3).to_string())

    mz.drop(columns="geometry").to_csv(CACHE / "debug_manzanas.csv", index=False)
    write_outputs(mz, bar, pot_bar)


def write_outputs(mz, bar, pot_bar=None):
    feats = []
    for r in mz.itertuples(index=False):
        lon, lat = float(r.LONGITUD), float(r.LATITUD)
        if not (-75.2 < lon < -74.5 and 10.7 < lat < 11.3):
            p = r.geometry.representative_point()
            lon, lat = p.x, p.y
        feats.append({
            "type": "Feature",
            "geometry": {"type": "Point", "coordinates": [round(lon, 6), round(lat, 6)]},
            "properties": {
                "id": f"MZ-{r.COD_DANE_A}",
                "barrio": str(r.barrio),
                "localidad": str(r.localidad),
                "amenaza_tipo": str(r.amenaza_tipo),
                "amenaza_nivel": round(float(r.amenaza_nivel), 3),
                "material": round(float(r.material), 3),
                "pisos": int(r.pisos),
                "informal": bool(r.informal),
                "estrato": int(r.estrato),
                "hogares": int(r.hogares),
                "personas": int(r.personas),
                "ipm": round(float(r.ipm), 3),
                "dependientes": round(float(r.dependientes), 3),
                "fuente_geometria": "DANE-MGN2018-mz",
                "fuente_barrio": str(r.fuente_barrio),
                "fuente_amenaza": str(r.fuente_amenaza),
                "fuente_material": "proxy-CNPV+IPM+OSM",
                "fuente_pisos": str(r.fuente_pisos),
                "fuente_informal": "proxy-CNPV-servicios",
                "fuente_estrato": str(r.fuente_estrato),
                "fuente_hogares_personas": "DANE-CNPV2018-mz",
                "fuente_ipm": str(r.fuente_ipm),
                "fuente_dependientes": "DANE-CNPV2018-mz",
            },
        })
    fc = {
        "type": "FeatureCollection",
        "metadata": {
            "descripcion": "Barranquilla Previene - 1 feature = 1 manzana censal DANE habitada (punto = centroide DANE).",
            "generado": time.strftime("%Y-%m-%d %H:%M"),
            "fuentes": "ver public/data/real/FUENTES.md",
        },
        "features": feats,
    }
    marcar_arroyo(feats)
    marcar_riesgo_pot(feats)
    p = OUT / "inmuebles.geojson"
    p.write_text(json.dumps(fc, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

    # barrios: poligonos oficiales (POT U-17) o OSM + agregados utiles para el tablero
    agg = mz.groupby("barrio").agg(manzanas=("COD_DANE_A", "size"), personas=("personas", "sum"),
                                   hogares=("hogares", "sum")).reset_index()
    if pot_bar is not None and not pot_bar.empty:
        base = pot_bar[["barrio", "geometry"]].drop_duplicates("barrio")
        fuente_barrios = "POT-U17 (Decreto 0893/2024) + DANE-CNPV2018"
    else:
        base = bar[["barrio", "localidad", "geometry"]]
        fuente_barrios = "OSM-admin9 (ODbL) + DANE-CNPV2018"
    b = base.merge(agg, on="barrio", how="left").fillna({"manzanas": 0, "personas": 0, "hogares": 0})
    # localidad: la del DANE (moda por barrio), independiente del campo POT (suele venir vacio)
    loc_mode = mz.groupby("barrio")["localidad"].agg(lambda s: s.mode().iat[0] if len(s.mode()) else "Sin localidad")
    b["localidad"] = b["barrio"].map(loc_mode)
    # barrios sin manzanas habitadas: localidad de la manzana mas cercana
    sin_loc = b["localidad"].isna()
    if sin_loc.any():
        bp = gpd.GeoDataFrame(b.loc[sin_loc, ["barrio"]], geometry=gpd.GeoSeries(b.loc[sin_loc, "geometry"],
                              crs="EPSG:4326").representative_point(), crs="EPSG:4326").to_crs(UTM)
        jn = gpd.sjoin_nearest(bp, mz[["localidad", "geometry"]].to_crs(UTM), how="left")
        jn = jn[~jn.index.duplicated()]
        b.loc[jn.index, "localidad"] = jn["localidad"].values
    b["localidad"] = b["localidad"].fillna("Sin localidad")
    b = b.dissolve(by=["barrio", "localidad"], aggfunc={"manzanas": "sum", "personas": "sum", "hogares": "sum"}).reset_index()
    b["fuente"] = fuente_barrios
    # barrios sin poligono OSM: union de sus manzanas DANE (cierre morfologico de 25 m)
    extra = mz[~mz.barrio.isin(b.barrio)]
    if len(extra):
        eu = extra.to_crs(UTM)
        rows = []
        for name, grp in eu.groupby("barrio"):
            geom = grp.geometry.buffer(25).union_all().buffer(-20)
            rows.append({"barrio": name, "localidad": grp.localidad.mode().iat[0], "manzanas": len(grp),
                         "personas": int(grp.personas.sum()), "hogares": int(grp.hogares.sum()), "geometry": geom})
        eb = gpd.GeoDataFrame(rows, crs=UTM).to_crs("EPSG:4326")
        eb["fuente"] = "nombre OSM-place + union manzanas DANE-MGN2018"
        b = pd.concat([b, eb], ignore_index=True)
    b = gpd.GeoDataFrame(b, geometry="geometry", crs="EPSG:4326")
    b["geometry"] = b.geometry.simplify(0.00003, preserve_topology=True)
    b["manzanas"] = b.manzanas.astype(int)
    b["personas"] = b.personas.astype(int)
    b["hogares"] = b.hogares.astype(int)
    b[["barrio", "localidad", "manzanas", "personas", "hogares", "fuente", "geometry"]].to_file(
        OUT / "barrios.geojson", driver="GeoJSON", COORDINATE_PRECISION=6)

    write_inundacion_pot()
    write_arroyos_estado()
    validate()


def marcar_arroyo(feats):
    """Campo opcional `arroyo` ("canalizado" / "sin canalizar") en las manzanas que caen en la
    zonificacion por influencia de arroyos del Distrito. Lo usa la medida: donde el arroyo ya esta
    canalizado, mitigar es mantener el canal, no construirlo."""
    try:
        fc = arcgis_fetch(POT_INFLUENCIA, ["estado"], "pot_influencia_arroyos")
    except Exception as ex:  # noqa: BLE001
        log(f"  arroyo por manzana: servicio no disponible ({ex})")
        return
    g = gpd.GeoDataFrame.from_features(fc["features"], crs="EPSG:4326")
    g["estado"] = g["estado"].astype(str).str.strip().str.lower()
    g = g[g.estado.isin(["canalizado", "no canalizado"])]
    g["geometry"] = g.geometry.apply(make_valid)
    pts = gpd.GeoDataFrame(geometry=gpd.points_from_xy([f["geometry"]["coordinates"][0] for f in feats],
                                                       [f["geometry"]["coordinates"][1] for f in feats]), crs="EPSG:4326")
    j = gpd.sjoin(pts, g[["estado", "geometry"]], how="left", predicate="within")
    j = j[~j.index.duplicated()]
    n = 0
    for k, est in j.estado.items():
        if isinstance(est, str):
            feats[k]["properties"]["arroyo"] = "canalizado" if est == "canalizado" else "sin canalizar"
            n += 1
    log(f"  arroyo por manzana: {n} manzanas en zona de influencia de arroyos")


def marcar_riesgo_pot(feats):
    """Campo opcional `riesgo_pot`: nivel de las "Areas en riesgo" oficiales donde cae el
    centroide de la manzana ("bajo".."muy alto", o "ninguna" si no cae en ninguna). No entra en
    la formula: la app lo muestra junto al nivel del modelo para contrastarlo."""
    try:
        fc = arcgis_fetch(POT_RIESGO, ["nivelderiesgo", "clasesuelo"], "pot_areas_riesgo")
    except Exception as ex:  # noqa: BLE001
        log(f"  riesgo_pot por manzana: servicio no disponible ({ex})")
        return
    orden = {"bajo": 1, "medio": 2, "alto": 3, "muy alto": 4}
    g = gpd.GeoDataFrame.from_features(fc["features"], crs="EPSG:4326")
    g["nivel"] = g["nivelderiesgo"].astype(str).str.strip().str.lower()
    g = g[g.nivel.isin(orden)].copy()
    g["r"] = g.nivel.map(orden)
    g["geometry"] = g.geometry.apply(make_valid)
    pts = gpd.GeoDataFrame(geometry=gpd.points_from_xy([f["geometry"]["coordinates"][0] for f in feats],
                                                       [f["geometry"]["coordinates"][1] for f in feats]), crs="EPSG:4326")
    j = gpd.sjoin(pts, g[["r", "nivel", "geometry"]], how="left", predicate="within").sort_values("r", ascending=False)
    j = j[~j.index.duplicated()]
    for k, niv in j.nivel.items():
        feats[k]["properties"]["riesgo_pot"] = niv if isinstance(niv, str) else "ninguna"
    log(f"  riesgo_pot por manzana: {j.nivel.notna().sum()} manzanas en areas en riesgo oficiales")


def write_arroyos_estado():
    """Capa de contexto: zonas bajo influencia de arroyos canalizados y NO canalizados
    (servicio riesgos/influencia del Distrito). Dice si la canalizacion ya se hizo."""
    try:
        fc = arcgis_fetch(POT_INFLUENCIA, ["estado"], "pot_influencia_arroyos")
    except Exception as ex:  # noqa: BLE001
        log(f"  arroyos_estado.geojson: servicio no disponible ({ex})")
        return
    g = gpd.GeoDataFrame.from_features(fc["features"], crs="EPSG:4326")
    g["estado"] = g["estado"].astype(str).str.strip().str.lower()
    g = g[g.estado.isin(["canalizado", "no canalizado"])].copy()
    u = g.to_crs(UTM)
    u["geometry"] = u.geometry.apply(lambda x: make_valid(x)).simplify(3.0, preserve_topology=True)
    g = u.to_crs("EPSG:4326")
    g["fuente"] = "Distrito-influencia-arroyos"
    g[["estado", "fuente", "geometry"]].to_file(OUT / "arroyos_estado.geojson", driver="GeoJSON", COORDINATE_PRECISION=5)
    log(f"  arroyos_estado.geojson: {len(g)} zonas, {(OUT / 'arroyos_estado.geojson').stat().st_size / 1e6:.2f} MB")


def write_inundacion_pot():
    """Capa de contexto para el mapa: zonas oficiales de inundacion (POT U-11) tal como las
    publica el Distrito, simplificadas a 2 m (~0.8 MB). Muestra por que calles corre el agua."""
    cache = CACHE / "pot_inundacion.geojson"
    if not cache.exists():
        log("  inundacion_pot.geojson: sin cache del U-11, no se escribe")
        return
    g = gpd.read_file(cache)
    g = g[g.geometry.notna() & ~g.geometry.is_empty].copy()
    u = g.to_crs(UTM)
    u["geometry"] = u.geometry.simplify(2.0, preserve_topology=True)
    g = u.to_crs("EPSG:4326")
    g["nivel"] = g["niveldeamenaza"].astype(str).str.strip().str.lower()
    g["profundidad"] = g["profundidad"].astype(str).str.strip()
    g["fuente"] = "POT-U11-miciudad"
    g[["nivel", "profundidad", "fuente", "geometry"]].to_file(
        OUT / "inundacion_pot.geojson", driver="GeoJSON", COORDINATE_PRECISION=5)
    log(f"  inundacion_pot.geojson: {len(g)} poligonos, {(OUT / 'inundacion_pot.geojson').stat().st_size / 1e6:.2f} MB")


# --------------------------------------------------------------------------- #
# 6. Validacion del esquema
# --------------------------------------------------------------------------- #
OPCIONALES = ["arroyo", "riesgo_pot"]  # contexto: estado del arroyo (zonificacion del Distrito)
SCHEMA = ["id", "barrio", "localidad", "amenaza_tipo", "amenaza_nivel", "material", "pisos", "informal",
          "estrato", "hogares", "personas", "ipm", "dependientes"]


def validate():
    p = OUT / "inmuebles.geojson"
    mb = p.stat().st_size / 1e6
    fc = json.loads(p.read_text(encoding="utf-8"))
    assert fc["type"] == "FeatureCollection" and fc["features"], "sin features"
    ids = [f["properties"]["id"] for f in fc["features"]]
    assert len(ids) == len(set(ids)), "ids duplicados"
    for f in fc["features"]:
        pr = f["properties"]
        keys = set(pr)
        assert set(SCHEMA) <= keys, f"faltan claves {set(SCHEMA) - keys}"
        extra = keys - set(SCHEMA) - set(OPCIONALES)
        assert all(k.startswith("fuente_") for k in extra), f"claves extra {extra}"
        assert pr.get("arroyo", "canalizado") in ("canalizado", "sin canalizar")
        assert pr["amenaza_tipo"] in ("inundacion", "deslizamiento", "incendio", "ninguna")
        for k in ("amenaza_nivel", "material", "ipm", "dependientes"):
            assert isinstance(pr[k], (int, float)) and 0 <= pr[k] <= 1, (k, pr[k])
        assert isinstance(pr["informal"], bool)
        for k in ("pisos", "estrato", "hogares", "personas"):
            assert isinstance(pr[k], int) and not isinstance(pr[k], bool), (k, pr[k])
        assert 1 <= pr["estrato"] <= 6 and pr["pisos"] >= 1 and pr["hogares"] >= 1 and pr["personas"] >= 1
        assert f["geometry"]["type"] == "Point"
    assert mb < MAX_MB, f"inmuebles.geojson pesa {mb:.1f} MB"
    b = json.loads((OUT / "barrios.geojson").read_text(encoding="utf-8"))
    assert all({"barrio", "localidad"} <= set(f["properties"]) for f in b["features"])
    tot = sum(f["properties"]["personas"] for f in fc["features"])
    log(f"OK: {len(fc['features'])} inmuebles (manzanas), {tot:,} personas, {mb:.2f} MB; "
        f"{len(b['features'])} barrios ({(OUT / 'barrios.geojson').stat().st_size / 1e6:.2f} MB)")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--refresh", action="store_true", help="ignora la cache y descarga de nuevo")
    ap.add_argument("--validate", action="store_true", help="solo valida los archivos ya generados")
    a = ap.parse_args()
    REFRESH = a.refresh
    if a.validate:
        validate()
    else:
        build()
