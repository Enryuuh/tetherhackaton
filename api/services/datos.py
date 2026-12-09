from __future__ import annotations

import csv
import json
from functools import lru_cache
from typing import Any

from api.config import ENTREGABLES_DIR, PUBLIC_RETO_DIR


def _to_float(v: Any, default: float = 0.0) -> float:
    try:
        return float(v) if v not in (None, "") else default
    except (ValueError, TypeError):
        return default


def _to_float_opt(v: Any) -> float | None:
    try:
        return float(v) if v not in (None, "") else None
    except (ValueError, TypeError):
        return None


def _to_int(v: Any, default: int = 0) -> int:
    try:
        return int(float(v)) if v not in (None, "") else default
    except (ValueError, TypeError):
        return default


def _to_bool(v: Any) -> bool:
    return str(v).strip().lower() in ("true", "1", "si", "sí")


def _to_bool_opt(v: Any) -> bool | None:
    s = str(v).strip().lower()
    if s in ("true", "1", "si", "sí"):
        return True
    if s in ("false", "0", "no"):
        return False
    return None


def _leer_csv(path) -> list[dict[str, str]]:
    if not path.exists():
        return []
    with path.open("r", encoding="utf-8-sig", newline="") as f:
        return list(csv.DictReader(f))


@lru_cache(maxsize=1)
def cargar_datos_reto() -> dict[str, Any]:
    """
    Carga el 100% de los archivos oficiales del reto (public/data/reto/) y los entregables
    (docs/entregables/) para que FastAPI y el frontend compartan exactamente los mismos datos.
    """
    resumen_path = ENTREGABLES_DIR / "resumen.json"
    resumen = json.loads(resumen_path.read_text(encoding="utf-8")) if resumen_path.exists() else {}

    zonas_plan = _leer_csv(ENTREGABLES_DIR / "plan_prevencion_por_zona.csv")
    resultados = _leer_csv(ENTREGABLES_DIR / "resultados_riesgo_inmuebles.csv")
    inmuebles_raw = _leer_csv(PUBLIC_RETO_DIR / "inmuebles.csv")
    hogares_res = _leer_csv(PUBLIC_RETO_DIR / "hogares_resumen.csv")
    estaciones_raw = _leer_csv(PUBLIC_RETO_DIR / "estaciones_lluvia.csv")
    lluvia_horaria = _leer_csv(PUBLIC_RETO_DIR / "lluvia_horaria_sep2026.csv")
    eventos_historicos = _leer_csv(PUBLIC_RETO_DIR / "eventos_historicos.csv")
    costos_referencia = _leer_csv(PUBLIC_RETO_DIR / "costos_referencia.csv")
    diccionario = _leer_csv(PUBLIC_RETO_DIR / "diccionario_de_datos.csv")

    geo_path = PUBLIC_RETO_DIR / "zonas_amenaza.geojson"
    zonas_geojson = json.loads(geo_path.read_text(encoding="utf-8")) if geo_path.exists() else {"type": "FeatureCollection", "features": []}

    # Umbrales de lluvia reales por zona (desde zonas_amenaza.geojson)
    umbrales_zona: dict[str, dict[str, Any]] = {}
    for feat in zonas_geojson.get("features", []):
        props = feat.get("properties") or {}
        zid = str(props.get("id_zona") or "").strip()
        if not zid or props.get("elemento") == "cauce":
            continue
        umbral = _to_float_opt(props.get("umbral_lluvia_mm_h"))
        if zid not in umbrales_zona or (umbral is not None and umbrales_zona[zid]["umbral_lluvia_mm_h"] is None):
            umbrales_zona[zid] = {
                "id_zona": zid,
                "nombre_zona": props.get("nombre_zona", zid),
                "tipo_amenaza": props.get("tipo_amenaza", ""),
                "fuente": props.get("fuente", ""),
                "localidad": props.get("localidad", ""),
                "barrios": props.get("barrios", ""),
                "umbral_lluvia_mm_h": umbral,
            }

    estaciones = [
        {
            "id_estacion": e.get("id_estacion", "").strip(),
            "nombre": e.get("nombre", "").strip(),
            "latitud": _to_float(e.get("latitud")),
            "longitud": _to_float(e.get("longitud")),
            "zonas_cubiertas": [z.strip() for z in e.get("zonas_cubiertas", "").split(",") if z.strip()],
        }
        for e in estaciones_raw
    ]

    raw_por_id: dict[str, dict[str, str]] = {}
    for row in inmuebles_raw:
        iid = row.get("id_inmueble", "").strip()
        if iid and iid not in raw_por_id:
            raw_por_id[iid] = row

    hog_por_id: dict[str, dict[str, str]] = {
        row["id_inmueble"].strip(): row for row in hogares_res if row.get("id_inmueble")
    }

    inmuebles: list[dict[str, Any]] = []
    por_id: dict[str, dict[str, Any]] = {}
    for res in resultados:
        iid = res["id_inmueble"].strip()
        raw = raw_por_id.get(iid, {})
        hog = hog_por_id.get(iid, {})

        num_hogares = _to_int(hog.get("hogares"), _to_int(raw.get("num_hogares"), 0))
        sisben_suma = _to_float(hog.get("sisben_suma"), 0.0)
        sisben = round(sisben_suma / num_hogares, 3) if num_hogares > 0 else 0.6

        imputado: list[str] = []
        if not raw.get("material_predominante", "").strip():
            imputado.append("material")
        if not raw.get("estado_estructural", "").strip():
            imputado.append("estado")

        anio = _to_int(raw.get("anio_construccion_aprox"), 0)
        ultima_visita = raw.get("fecha_ultima_visita", "").strip() or None

        item = {
            "id_inmueble": iid,
            "codigo_predial": raw.get("codigo_predial", "").strip() or None,
            "direccion_aprox": raw.get("direccion_aprox", "").strip() or None,
            "posicion": _to_int(res.get("posicion"), 0),
            "puntaje": _to_float(res.get("puntaje"), 0.0),
            "nivel": res.get("nivel", "bajo"),
            "zona": res.get("zona", ""),
            "id_zona": raw.get("id_zona", "").strip() or res.get("zona", "").split(" ")[0],
            "barrio": res.get("barrio", ""),
            "localidad": res.get("localidad", ""),
            "tipo_amenaza": res.get("tipo_amenaza", "ninguna"),
            "fuente_amenaza": raw.get("fuente_amenaza", "").strip() or None,
            "nivel_amenaza": raw.get("nivel_amenaza", "").strip() or None,
            "amenaza": _to_float(res.get("amenaza"), 0.0),
            "vuln_fisica": _to_float(res.get("vuln_fisica"), 0.0),
            "vuln_social": _to_float(res.get("vuln_social"), 0.0),
            "factores_principales": [
                x.strip() for x in res.get("factores_principales", "").split(";") if x.strip()
            ],
            "medida": res.get("medida", "vigilar"),
            "puntaje_si_se_ejecuta": _to_float(res.get("puntaje_si_se_ejecuta"), 0.0),
            "nivel_si_se_ejecuta": res.get("nivel_si_se_ejecuta", "bajo"),
            "uso": raw.get("uso", "").strip() or "Residencial",
            "estrato": _to_int(raw.get("estrato"), 2),
            "informal": raw.get("tipo_ocupacion", "").strip().lower() == "informal",
            "material": raw.get("material_predominante", "").strip() or None,
            "estado": raw.get("estado_estructural", "").strip() or None,
            "num_pisos": _to_int(raw.get("num_pisos"), 1),
            "anio_construccion": anio,
            "area_construida_m2": _to_float_opt(raw.get("area_construida_m2")),
            "tiene_alcantarillado": _to_bool(raw.get("tiene_alcantarillado")),
            "tiene_muro_contencion": _to_bool_opt(raw.get("tiene_muro_contencion")),
            "distancia_cauce_m": _to_float_opt(raw.get("distancia_cauce_m")),
            "distancia_vegetacion_m": _to_float_opt(raw.get("distancia_vegetacion_m")),
            "pendiente_terreno_pct": _to_float(raw.get("pendiente_terreno_pct")),
            "eventos_previos": _to_int(raw.get("eventos_previos"), 0),
            "fecha_ultimo_evento": raw.get("fecha_ultimo_evento", "").strip() or None,
            "avaluo_catastral_cop": _to_float_opt(raw.get("avaluo_catastral_cop")),
            "personas": _to_int(hog.get("personas"), _to_int(raw.get("num_personas"), 0)),
            "hogares": num_hogares,
            "menores_5": _to_int(hog.get("menores_5"), _to_int(raw.get("menores_5"), 0)),
            "adultos_mayores": _to_int(hog.get("adultos_mayores"), _to_int(raw.get("adultos_mayores"), 0)),
            "discapacidad": _to_int(hog.get("personas_discapacidad"), _to_int(raw.get("personas_discapacidad"), 0)),
            "sisben": sisben,
            "hogares_sisben_a": _to_int(hog.get("hogares_sisben_a"), 0),
            "tenencia_insegura": _to_int(hog.get("tenencia_insegura"), 0),
            "hogares_notificables": _to_int(hog.get("notificables"), 0),
            "canales": {
                "WhatsApp": _to_int(hog.get("canal_whatsapp"), 0),
                "Llamada": _to_int(hog.get("canal_llamada"), 0),
                "SMS": _to_int(hog.get("canal_sms"), 0),
                "Visita presencial": _to_int(hog.get("canal_visita"), 0),
            },
            "imputado": imputado,
            "construccion_nueva": anio >= 2026,
            "ultima_visita": ultima_visita,
        }
        inmuebles.append(item)
        por_id[iid] = item

    zonas = [
        {
            "orden": _to_int(z.get("orden")),
            "id_zona": z.get("zona", "").split(" ")[0],
            "zona": z.get("zona", ""),
            "localidad": z.get("localidad", ""),
            "medida": z.get("medida", "vigilar"),
            "en_plan": z.get("en_plan", "si") == "si",
            "amenaza": z.get("amenaza", ""),
            "umbral_lluvia_mm_h": umbrales_zona.get(z.get("zona", "").split(" ")[0], {}).get("umbral_lluvia_mm_h"),
            "inmuebles": _to_int(z.get("inmuebles")),
            "personas": _to_int(z.get("personas")),
            "criticos_antes": _to_int(z.get("criticos_antes")),
            "criticos_despues": _to_int(z.get("criticos_despues")),
            "riesgo_medio_antes": _to_float(z.get("riesgo_medio_antes")),
            "riesgo_medio_despues": _to_float(z.get("riesgo_medio_despues")),
            "costo_millones": _to_float(z.get("costo_millones")),
            "razon": z.get("razon", ""),
        }
        for z in zonas_plan
    ]

    return {
        "resumen": resumen,
        "zonas": zonas,
        "zonas_geojson": zonas_geojson,
        "umbrales_zona": umbrales_zona,
        "inmuebles": inmuebles,
        "por_id": por_id,
        "estaciones": estaciones,
        "lluvia_horaria": lluvia_horaria,
        "eventos_historicos": eventos_historicos,
        "costos_referencia": costos_referencia,
        "diccionario": diccionario,
    }
