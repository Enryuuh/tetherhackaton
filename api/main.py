from __future__ import annotations

from datetime import date
from typing import Any
from fastapi import FastAPI, Header, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware

from api.config import CORS_ORIGINS
from api.schemas import (
    CitaCreate,
    CitaUpdate,
    CompletarCitaRequest,
    CriterioOrdenCampo,
    EnvioAlertaRequest,
    LecturaLluviaRequest,
    LoginRequest,
    RecomendarRequest,
    RecomendacionAgente,
    SimularEnvioRequest,
)
from api.services.agendamiento import ordenar_cola_campo, recomendar_agendamiento, simular_comunicacion
from api.services.datos import cargar_datos_reto
from api.services.supabase import (
    actualizar_cita,
    crear_cita,
    leer_hogares_inmueble,
    listar_citas,
    login_supabase,
    registrar_envio_alerta,
    registrar_visita_supabase,
    supabase_configurado,
    verificar_funcionario,
)

app = FastAPI(
    title="Barranquilla Previene · API",
    version="1.0.0",
    description=(
        "API REST sobre Supabase para servir zonas, plan de prevención, inmuebles priorizados, "
        "alertas tempranas, agenda de funcionario de campo y agente de recomendación de canal (Ley 1581 de 2012)."
    ),
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS or ["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _extraer_token(authorization: str | None) -> str | None:
    if not authorization:
        return None
    partes = authorization.split(" ", 1)
    if len(partes) == 2 and partes[0].lower() == "bearer":
        return partes[1].strip()
    return None


@app.get("/health", tags=["Salud"])
def health() -> dict[str, Any]:
    datos = cargar_datos_reto()
    return {
        "ok": True,
        "supabase_configurado": supabase_configurado,
        "zonas": len(datos["zonas"]),
        "inmuebles": len(datos["inmuebles"]),
    }


# ——— Auth (Supabase) ———


@app.post("/api/v1/auth/login", tags=["Auth"])
async def auth_login(body: LoginRequest) -> dict[str, Any]:
    try:
        return await login_supabase(body.email, body.password)
    except ValueError as e:
        raise HTTPException(status_code=401, detail=str(e))
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except RuntimeError as e:
        raise HTTPException(status_code=503, detail=str(e))


@app.get("/api/v1/auth/me", tags=["Auth"])
async def auth_me(authorization: str | None = Header(default=None)) -> dict[str, Any]:
    token = _extraer_token(authorization)
    if not token:
        return {"rol": "publico", "autenticado": False}
    perfil = await verificar_funcionario(token)
    if not perfil:
        raise HTTPException(status_code=401, detail="Token inválido o cuenta no autorizada como funcionario.")
    return {"rol": "funcionario", "autenticado": True, **perfil}


# ——— Zonas, Plan e Indicadores (Público) ———


@app.get("/api/v1/zonas", tags=["Zonas y Plan"])
def get_zonas(
    amenaza: str | None = Query(default=None, description="Filtrar por inundacion, deslizamiento o incendio"),
    localidad: str | None = Query(default=None),
    formato: str = Query(default="json", description="json o geojson"),
) -> dict[str, Any]:
    datos = cargar_datos_reto()
    if formato.lower() == "geojson":
        return datos["zonas_geojson"]
    zonas = datos["zonas"]
    if amenaza:
        zonas = [z for z in zonas if z["amenaza"] == amenaza]
    if localidad:
        zonas = [z for z in zonas if z["localidad"].lower() == localidad.lower()]
    return {"total": len(zonas), "zonas": zonas}


@app.get("/api/v1/zonas/{id_zona}/plan", tags=["Zonas y Plan"])
def get_plan_zona(id_zona: str) -> dict[str, Any]:
    zonas = cargar_datos_reto()["zonas"]
    zona = next(
        (z for z in zonas if z["id_zona"].lower() == id_zona.lower() or z["zona"].lower() == id_zona.lower()),
        None,
    )
    if not zona:
        raise HTTPException(status_code=404, detail=f"Zona {id_zona} no encontrada")
    return zona


@app.get("/api/v1/indicadores", tags=["Zonas y Plan"])
def get_indicadores() -> dict[str, Any]:
    res = cargar_datos_reto()["resumen"]
    return {
        "niveles": res.get("niveles", {}),
        "personas_por_nivel": res.get("personasPorNivel", {}),
        "vulnerables_criticos": res.get("vulnerablesCriticos", {}),
        "meta": res.get("meta", {}),
        "costo_plan_millones": res.get("costoPlanMillones", 0),
    }


@app.get("/api/v1/datos/limpieza", tags=["Datos"])
def get_limpieza() -> dict[str, Any]:
    return cargar_datos_reto()["resumen"].get("limpieza", {})


@app.get("/api/v1/datos/diccionario", tags=["Datos"])
def get_diccionario() -> dict[str, Any]:
    dic = cargar_datos_reto()["diccionario"]
    return {"total": len(dic), "campos": dic}


@app.get("/api/v1/eventos", tags=["Datos"])
def get_eventos_historicos(
    id_zona: str | None = Query(default=None),
    tipo_evento: str | None = Query(default=None),
) -> dict[str, Any]:
    ev = cargar_datos_reto()["eventos_historicos"]
    if id_zona:
        ev = [x for x in ev if x.get("id_zona", "").lower() == id_zona.lower()]
    if tipo_evento:
        ev = [x for x in ev if tipo_evento.lower() in x.get("tipo_evento", "").lower()]
    return {"total": len(ev), "eventos": ev}


@app.get("/api/v1/costos", tags=["Datos"])
def get_costos_referencia() -> dict[str, Any]:
    costos = cargar_datos_reto()["costos_referencia"]
    return {"total": len(costos), "costos": costos}


# ——— Inmuebles (Funcionario) ———


@app.get("/api/v1/inmuebles", tags=["Inmuebles"])
def get_inmuebles(
    zona: str | None = Query(default=None),
    barrio: str | None = Query(default=None),
    localidad: str | None = Query(default=None),
    amenaza: str | None = Query(default=None),
    nivel: str | None = Query(default=None),
    limit: int = Query(default=50, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
) -> dict[str, Any]:
    items = cargar_datos_reto()["inmuebles"]
    if zona:
        items = [i for i in items if i["id_zona"].lower() == zona.lower() or zona.lower() in i["zona"].lower()]
    if barrio:
        items = [i for i in items if i["barrio"].lower() == barrio.lower()]
    if localidad:
        items = [i for i in items if i["localidad"].lower() == localidad.lower()]
    if amenaza:
        items = [i for i in items if i["tipo_amenaza"] == amenaza]
    if nivel:
        items = [i for i in items if i["nivel"] == nivel]
    return {"total": len(items), "limit": limit, "offset": offset, "items": items[offset : offset + limit]}


@app.get("/api/v1/inmuebles/{id_inmueble}", tags=["Inmuebles"])
def get_inmueble(id_inmueble: str) -> dict[str, Any]:
    item = cargar_datos_reto()["por_id"].get(id_inmueble)
    if not item:
        raise HTTPException(status_code=404, detail=f"Inmueble {id_inmueble} no encontrado")
    return {**item, "recomendacion_agente": recomendar_agendamiento(item).model_dump()}


@app.get("/api/v1/inmuebles/{id_inmueble}/explicacion", tags=["Inmuebles"])
def get_explicacion_inmueble(id_inmueble: str) -> dict[str, Any]:
    item = cargar_datos_reto()["por_id"].get(id_inmueble)
    if not item:
        raise HTTPException(status_code=404, detail=f"Inmueble {id_inmueble} no encontrado")
    return {
        "id_inmueble": item["id_inmueble"],
        "puntaje": item["puntaje"],
        "nivel": item["nivel"],
        "posicion": item["posicion"],
        "formula": "100 * A * (0.5 * Vf + 0.5 * Vs)",
        "amenaza": item["amenaza"],
        "vuln_fisica": item["vuln_fisica"],
        "vuln_social": item["vuln_social"],
        "factores_principales": item["factores_principales"],
        "imputado": item["imputado"],
        "medida": item["medida"],
        "puntaje_si_se_ejecuta": item["puntaje_si_se_ejecuta"],
        "nivel_si_se_ejecuta": item["nivel_si_se_ejecuta"],
    }


@app.get("/api/v1/inmuebles/{id_inmueble}/hogares", tags=["Inmuebles"])
async def get_hogares_inmueble(
    id_inmueble: str,
    authorization: str | None = Header(default=None),
) -> dict[str, Any]:
    token = _extraer_token(authorization)
    if not token:
        raise HTTPException(status_code=401, detail="Requiere Bearer JWT de funcionario (Ley 1581 de 2012).")
    try:
        hogares = await leer_hogares_inmueble(id_inmueble, token)
    except Exception as e:
        raise HTTPException(status_code=403, detail=f"No autorizado para leer hogares: {e}")
    return {"id_inmueble": id_inmueble, "total": len(hogares), "hogares": hogares}


# ——— Funcionario de Campo y Agente de Agendamiento ———


@app.get("/api/v1/campo/cola", tags=["Funcionario de Campo"])
async def get_cola_campo(
    criterio: CriterioOrdenCampo = Query(default="riesgo"),
    zona: str | None = Query(default=None),
    nivel: str | None = Query(default=None),
    solo_sin_cita: bool = Query(default=False),
    limit: int = Query(default=40, ge=1, le=300),
    authorization: str | None = Header(default=None),
) -> dict[str, Any]:
    items = cargar_datos_reto()["inmuebles"]
    if zona:
        items = [i for i in items if i["id_zona"].lower() == zona.lower() or zona.lower() in i["zona"].lower()]
    if nivel:
        items = [i for i in items if i["nivel"] == nivel]

    token = _extraer_token(authorization)
    citas = await listar_citas(token)
    citas_activas = {
        c["id_inmueble"]: c
        for c in citas
        if c.get("estado") in ("agendada", "confirmada", "reprogramada")
    }

    ordenados = ordenar_cola_campo(items, criterio)
    if solo_sin_cita:
        ordenados = [i for i in ordenados if i["id_inmueble"] not in citas_activas]

    salida = [
        {
            **inm,
            "cita_activa": citas_activas.get(inm["id_inmueble"]),
            "recomendacion": recomendar_agendamiento(inm).model_dump(),
        }
        for inm in ordenados[:limit]
    ]
    return {"criterio": criterio, "total_filtrados": len(ordenados), "items": salida}


@app.post("/api/v1/campo/recomendar", response_model=RecomendacionAgente, tags=["Funcionario de Campo"])
def post_recomendar_canal(body: RecomendarRequest) -> RecomendacionAgente:
    base: dict[str, Any] = {}
    if body.id_inmueble:
        encontrado = cargar_datos_reto()["por_id"].get(body.id_inmueble)
        if not encontrado:
            raise HTTPException(status_code=404, detail=f"Inmueble {body.id_inmueble} no encontrado")
        base = dict(encontrado)
    overrides = body.model_dump(exclude_none=True)
    if "amenaza_tipo" in overrides:
        overrides["tipo_amenaza"] = overrides.pop("amenaza_tipo")
    base.update(overrides)
    return recomendar_agendamiento(base)


@app.get("/api/v1/campo/citas", tags=["Funcionario de Campo"])
async def get_citas(
    estado: str | None = Query(default=None),
    id_inmueble: str | None = Query(default=None),
    authorization: str | None = Header(default=None),
) -> dict[str, Any]:
    token = _extraer_token(authorization)
    citas = await listar_citas(token, estado=estado, id_inmueble=id_inmueble)
    return {"total": len(citas), "citas": citas}


@app.post("/api/v1/campo/citas", tags=["Funcionario de Campo"], status_code=201)
async def post_cita(
    body: CitaCreate,
    authorization: str | None = Header(default=None),
) -> dict[str, Any]:
    token = _extraer_token(authorization)
    payload = body.model_dump(exclude_none=True)
    cita = await crear_cita(payload, token)
    inm = cargar_datos_reto()["por_id"].get(body.id_inmueble, {})
    sim = simular_comunicacion(
        id_inmueble=body.id_inmueble,
        barrio=inm.get("barrio", "Zona priorizada"),
        canal=body.canal,
        evento="agendada",
        fecha=body.fecha,
        franja=body.franja,
        direccion=inm.get("direccion_aprox"),
        nota_personalizada=body.notas or None,
    )
    return {"cita": cita, "simulacion_envio": sim}


@app.post("/api/v1/campo/simular-envio", tags=["Funcionario de Campo"])
def post_simular_envio(body: SimularEnvioRequest) -> dict[str, Any]:
    inm = cargar_datos_reto()["por_id"].get(body.id_inmueble, {})
    rec = recomendar_agendamiento(inm) if inm else None
    return simular_comunicacion(
        id_inmueble=body.id_inmueble,
        barrio=inm.get("barrio", "Zona priorizada"),
        canal=body.canal,
        evento=body.evento,
        fecha=body.fecha,
        franja=body.franja,
        telefono=body.telefono,
        direccion=inm.get("direccion_aprox"),
        nota_personalizada=body.nota_personalizada,
        canal_respaldo=rec.canal_respaldo if rec else None,
    )


@app.patch("/api/v1/campo/citas/{cita_id}", tags=["Funcionario de Campo"])
async def patch_cita(
    cita_id: int,
    body: CitaUpdate,
    authorization: str | None = Header(default=None),
) -> dict[str, Any]:
    token = _extraer_token(authorization)
    actualizada = await actualizar_cita(cita_id, body.model_dump(), token)
    if not actualizada:
        raise HTTPException(status_code=404, detail=f"Cita {cita_id} no encontrada")
    inm = cargar_datos_reto()["por_id"].get(actualizada["id_inmueble"], {})
    rec = recomendar_agendamiento(inm) if inm else None
    evento = "cambio_canal" if body.canal else (body.estado or "reprogramada")
    sim = simular_comunicacion(
        id_inmueble=actualizada["id_inmueble"],
        barrio=inm.get("barrio", "Zona priorizada"),
        canal=actualizada["canal"],
        evento=evento,
        fecha=actualizada["fecha"],
        franja=actualizada.get("franja", "manana"),
        canal_respaldo=rec.canal_respaldo if rec else None,
    )
    return {"cita": actualizada, "simulacion_envio": sim}


@app.post("/api/v1/campo/citas/{cita_id}/completar", tags=["Funcionario de Campo"])
async def post_completar_cita(
    cita_id: int,
    body: CompletarCitaRequest,
    authorization: str | None = Header(default=None),
) -> dict[str, Any]:
    token = _extraer_token(authorization)
    actualizada = await actualizar_cita(
        cita_id,
        {"estado": "realizada", "notas": body.notas or None},
        token,
    )
    if not actualizada:
        raise HTTPException(status_code=404, detail=f"Cita {cita_id} no encontrada")
    visita = await registrar_visita_supabase(
        {
            "id_inmueble": actualizada["id_inmueble"],
            "fecha": date.today().isoformat(),
            "estado_estructural": body.estado_estructural,
            "material_predominante": body.material_predominante,
            "notas": body.notas,
        },
        token,
    )
    return {"cita": actualizada, "visita": visita}


# ——— Alertas tempranas ———


@app.get("/api/v1/alertas/activas", tags=["Alertas"])
def get_alertas_activas(
    hora: str | None = Query(default=None, description="Ej: 2026-09-14 17:00; si se omite usa la primera hora con alerta"),
) -> dict[str, Any]:
    datos = cargar_datos_reto()
    est_map = {e["id_estacion"]: e for e in datos["estaciones"]}
    umbrales = datos["umbrales_zona"]
    por_hora: dict[str, list[dict[str, Any]]] = {}
    for row in datos["lluvia_horaria"]:
        fh = row.get("fecha_hora", "").strip()
        eid = row.get("id_estacion", "").strip()
        mm = float(row.get("lluvia_mm") or 0)
        est = est_map.get(eid)
        if not est:
            continue
        for zid in est["zonas_cubiertas"]:
            zinfo = umbrales.get(zid)
            umbral = zinfo["umbral_lluvia_mm_h"] if zinfo else None
            if umbral is not None and mm >= umbral:
                por_hora.setdefault(fh, []).append(
                    {
                        "id_zona": zid,
                        "nombre_zona": zinfo["nombre_zona"],
                        "id_estacion": eid,
                        "lluvia_mm": mm,
                        "umbral_mm_h": umbral,
                        "nivel": "roja" if mm >= umbral * 1.3 else "naranja",
                    }
                )
    horas = sorted(por_hora.keys())
    elegida = hora if hora in por_hora else (horas[0] if horas else None)
    return {
        "hora": elegida,
        "horas_con_alerta": len(horas),
        "zonas_en_alerta": por_hora.get(elegida, []) if elegida else [],
    }


@app.post("/api/v1/alertas/lluvia", tags=["Alertas"])
def post_lectura_lluvia(body: LecturaLluviaRequest) -> dict[str, Any]:
    datos = cargar_datos_reto()
    est = next((e for e in datos["estaciones"] if e["id_estacion"] == body.id_estacion), None)
    if not est:
        raise HTTPException(status_code=404, detail=f"Estación {body.id_estacion} no encontrada")
    umbrales = datos["umbrales_zona"]
    zonas_afectadas: list[dict[str, Any]] = []
    for zid in est["zonas_cubiertas"]:
        zinfo = umbrales.get(zid)
        umbral = zinfo["umbral_lluvia_mm_h"] if zinfo else None
        if umbral is not None and body.lluvia_mm >= umbral:
            zonas_afectadas.append(
                {
                    "id_zona": zid,
                    "nombre_zona": zinfo["nombre_zona"],
                    "umbral_mm_h": umbral,
                    "nivel": "roja" if body.lluvia_mm >= umbral * 1.3 else "naranja",
                }
            )
    return {
        "id_estacion": body.id_estacion,
        "nombre_estacion": est["nombre"],
        "fecha_hora": body.fecha_hora,
        "lluvia_mm": body.lluvia_mm,
        "alerta": len(zonas_afectadas) > 0,
        "zonas_en_alerta": zonas_afectadas,
    }


@app.post("/api/v1/alertas/enviar", tags=["Alertas"])
async def post_enviar_alerta(
    body: EnvioAlertaRequest,
    authorization: str | None = Header(default=None),
) -> dict[str, Any]:
    token = _extraer_token(authorization)
    registro = await registrar_envio_alerta(body.model_dump(), token)
    return {"simulado": True, "auditoria": registro}
