from __future__ import annotations

from typing import Any
from api.schemas import CanalContacto, CriterioOrdenCampo, PuntajeCanal, RecomendacionAgente

CANALES: list[CanalContacto] = ["Visita presencial", "Llamada", "WhatsApp", "SMS"]

AMENAZA_TXT = {
    "inundacion": "inundación",
    "deslizamiento": "deslizamiento",
    "incendio": "incendio vegetal",
    "ninguna": "sin amenaza",
}
MEDIDA_TXT = {
    "reubicar": "reubicar",
    "mitigar": "mitigar",
    "comunicar": "comunicar",
    "vigilar": "vigilar",
}
NIVEL_TXT = {
    "critico": "crítico",
    "alto": "alto",
    "medio": "medio",
    "bajo": "bajo",
}


def _clamp100(n: float) -> int:
    return max(0, min(100, round(n)))


def recomendar_agendamiento(inm: dict[str, Any]) -> RecomendacionAgente:
    """
    Agente determinista de agendamiento de citas de campo.
    Replica exactamente src/model/agendamiento.ts para que frontend y FastAPI devuelvan las mismas recomendaciones.
    """
    iid = inm.get("id_inmueble", "INM")
    barrio = inm.get("barrio", "la zona")
    nivel = inm.get("nivel", "bajo")
    puntaje = float(inm.get("puntaje", 0.0))
    estrato = int(inm.get("estrato", 2))
    sisben = float(inm.get("sisben", 0.6))
    hogares_sisben_a = int(inm.get("hogares_sisben_a", 0))
    adultos_mayores = int(inm.get("adultos_mayores", 0))
    discapacidad = int(inm.get("discapacidad", 0))
    notificables = int(inm.get("hogares_notificables", 0))
    canales_pref: dict[str, int] = inm.get("canales") or {}
    imputado: list[str] = inm.get("imputado") or []
    construccion_nueva = bool(inm.get("construccion_nueva", False))
    ultima_visita = inm.get("ultima_visita")
    amenaza = inm.get("tipo_amenaza", "inundacion")
    medida = inm.get("medida", "vigilar")

    autorizado_digital = notificables > 0
    sin_dato = len(imputado) > 0
    nueva_sin_visita = construccion_nueva and not ultima_visita
    nunca_visitado = ultima_visita is None

    urgencia = "programada"
    plazo_dias = 30
    if nivel == "critico":
        urgencia = "inmediata"
        plazo_dias = 2
    elif nivel == "alto" or nueva_sin_visita or (sin_dato and puntaje >= 35):
        urgencia = "prioritaria"
        plazo_dias = 7

    motivos: list[str] = []
    if nivel == "critico":
        motivos.append(f"riesgo crítico ({puntaje:.1f})")
    elif nivel == "alto":
        motivos.append(f"riesgo alto ({puntaje:.1f})")
    if nueva_sin_visita:
        motivos.append("construcción nueva 2026 sin inspección")
    if sin_dato:
        motivos.append(f"verificar datos faltantes ({', '.join(imputado)})")
    if nunca_visitado and not nueva_sin_visita:
        motivos.append("sin visita técnica registrada")
    if not motivos:
        motivos.append(f"seguimiento preventivo ({MEDIDA_TXT.get(medida, medida)})")
    motivo_visita = motivos[0][0].upper() + motivos[0][1:] + (
        f" · {' · '.join(motivos[1:])}" if len(motivos) > 1 else ""
    )

    sisben_alto = sisben >= 0.75 or hogares_sisben_a > 0
    sisben_medio = (not sisben_alto) and sisben >= 0.45
    perfil_bajo = estrato <= 1 or sisben_alto
    perfil_medio_bajo = (not perfil_bajo) and (estrato == 2 or sisben_medio)
    brecha_digital = adultos_mayores > 0 or discapacidad > 0

    scores: dict[CanalContacto, float] = {
        "Visita presencial": 34 if perfil_bajo else (18 if perfil_medio_bajo else 8),
        "Llamada": 28 if perfil_bajo else (24 if perfil_medio_bajo else 22),
        "WhatsApp": 14 if perfil_bajo else (34 if perfil_medio_bajo else 42),
        "SMS": 18 if perfil_bajo else (16 if perfil_medio_bajo else 20),
    }
    notas: dict[CanalContacto, list[str]] = {c: [] for c in CANALES}

    if perfil_bajo:
        notas["Visita presencial"].append(
            f"estrato {estrato}{' / SISBÉN A' if hogares_sisben_a else ''}"
        )
        notas["Llamada"].append("voz directa sin plan de datos")
    elif perfil_medio_bajo:
        notas["WhatsApp"].append(f"alta adopción en estrato {estrato}")
        notas["Llamada"].append("confirmación directa")
    else:
        notas["WhatsApp"].append(f"coordinación ágil en estrato {estrato}")
        notas["SMS"].append("recordatorio rápido")

    if brecha_digital:
        scores["Visita presencial"] += 18
        scores["Llamada"] += 18
        scores["WhatsApp"] -= 8
        notas["Visita presencial"].append("adultos mayores o discapacidad en el hogar")
        notas["Llamada"].append("trato directo por adultos mayores o discapacidad")

    if nivel == "critico":
        scores["Visita presencial"] += 24
        scores["Llamada"] += 16
        notas["Visita presencial"].append("riesgo crítico requiere contacto efectivo")
        notas["Llamada"].append("urgencia inmediata")
    elif nivel == "alto":
        scores["Visita presencial"] += 10
        scores["Llamada"] += 12
        scores["WhatsApp"] += 10

    if sin_dato or nueva_sin_visita or nunca_visitado:
        scores["Visita presencial"] += 14
        notas["Visita presencial"].append("requiere levantamiento técnico en sitio")

    if notificables > 0:
        for canal in CANALES:
            n = int(canales_pref.get(canal, 0))
            if n > 0:
                scores[canal] += round(35 * (n / notificables))
                suf = "" if notificables == 1 else "es"
                notas[canal].append(f"preferido por {n} de {notificables} hogar{suf}")

    puntajes: list[PuntajeCanal] = []
    for canal in CANALES:
        permitido = canal == "Visita presencial" or autorizado_digital
        pts = _clamp100(scores[canal]) if permitido else 0
        motivo = (
            "Bloqueado: sin autorización de notificaciones (Ley 1581)"
            if not permitido
            else (" · ".join(notas[canal]) if notas[canal] else "Canal disponible")
        )
        puntajes.append(
            PuntajeCanal(canal=canal, puntaje=pts, permitido=permitido, motivo=motivo)
        )
    puntajes.sort(key=lambda x: x.puntaje, reverse=True)

    canal_optimo = puntajes[0].canal
    respaldo = next(
        (p for p in puntajes if p.canal != canal_optimo and p.permitido and p.puntaje > 0),
        None,
    )
    canal_respaldo = respaldo.canal if respaldo else None
    franja = "manana" if (brecha_digital or perfil_bajo) else "tarde"

    if not autorizado_digital:
        razon = "Ningún hogar del inmueble autorizó notificaciones digitales (Ley 1581 de 2012): se programa visita presencial directa."
    else:
        extra = f"; respaldo por {canal_respaldo} si no responde" if canal_respaldo else ""
        razon = f"Se recomienda {canal_optimo} ({puntajes[0].motivo}){extra}."

    am_txt = AMENAZA_TXT.get(amenaza, amenaza)
    nv_txt = NIVEL_TXT.get(nivel, nivel)
    franja_txt = "en la mañana (8:00–12:00)" if franja == "manana" else "en la tarde (14:00–17:30)"

    if canal_optimo == "Visita presencial":
        guion = (
            f"Visita técnica preventiva a {iid} ({barrio}): presentar ficha de riesgo {nv_txt} "
            f"por {am_txt}, verificar estado de la vivienda y acordar medida de {MEDIDA_TXT.get(medida, medida)}."
        )
    elif canal_optimo == "Llamada":
        guion = (
            f"Buenos días, le llamamos del equipo de Gestión del Riesgo de Barranquilla. "
            f"Su vivienda en {barrio} está priorizada por riesgo {nv_txt} de {am_txt}. "
            f"Queremos agendar una visita técnica gratuita {franja_txt} para revisar medidas de protección."
        )
    elif canal_optimo == "WhatsApp":
        guion = (
            f"Hola 👋, somos el equipo de Barranquilla Previene. Priorizamos tu vivienda ({iid}, {barrio}) "
            f"por riesgo {nv_txt} de {am_txt}. ¿Podemos agendar una visita técnica gratuita {franja_txt}? Responde SÍ para confirmar."
        )
    else:
        guion = (
            f"Barranquilla Previene: visita tecnica prioritaria en {barrio} ({iid}) "
            f"por riesgo {nv_txt} de {am_txt}. Sugerimos horario {franja_txt}. Confirme al responder SI."
        )

    return RecomendacionAgente(
        canal_optimo=canal_optimo,
        canal_respaldo=canal_respaldo,
        urgencia=urgencia,  # type: ignore[arg-type]
        plazo_dias=plazo_dias,
        franja_sugerida=franja,  # type: ignore[arg-type]
        motivo_visita=motivo_visita,
        razon=razon,
        guion=guion,
        autorizado_digital=autorizado_digital,
        puntajes=puntajes,
    )


def ordenar_cola_campo(
    inmuebles: list[dict[str, Any]], criterio: CriterioOrdenCampo
) -> list[dict[str, Any]]:
    def prio_visita(item: dict[str, Any]) -> int:
        if item.get("construccion_nueva") and not item.get("ultima_visita"):
            return 3
        if item.get("imputado"):
            return 2
        if item.get("ultima_visita") is None:
            return 1
        return 0

    if criterio == "vuln_social":
        return sorted(inmuebles, key=lambda x: (x["vuln_social"], x["puntaje"]), reverse=True)
    if criterio == "vuln_fisica":
        return sorted(inmuebles, key=lambda x: (x["vuln_fisica"], x["puntaje"]), reverse=True)
    if criterio == "sin_visita":
        return sorted(inmuebles, key=lambda x: (prio_visita(x), x["puntaje"]), reverse=True)
    return sorted(inmuebles, key=lambda x: (x["puntaje"], x["personas"]), reverse=True)


def telefono_simulado(id_inmueble: str) -> str:
    h = 0
    for ch in id_inmueble:
        h = (h * 31 + ord(ch)) % 10000
    prefijos = ["300", "301", "310", "315", "320"]
    pref = prefijos[h % len(prefijos)]
    ult = str(1000 + (h % 9000))[-4:]
    return f"+57 {pref}***{ult}"


def simular_comunicacion(
    *,
    id_inmueble: str,
    barrio: str,
    canal: CanalContacto,
    evento: str,
    fecha: str,
    franja: str,
    telefono: str | None = None,
    direccion: str | None = None,
    nota_personalizada: str | None = None,
    canal_respaldo: CanalContacto | None = None,
) -> dict[str, Any]:
    franja_txt = "mañana (8:00–12:00)" if franja == "manana" else "tarde (14:00–17:30)"
    tel = (telefono or "").strip() or telefono_simulado(id_inmueble)
    es_celular = canal in ("WhatsApp", "SMS", "Llamada")
    dir_txt = f"{direccion}, {barrio}" if direccion else f"Predio {id_inmueble} · {barrio}"
    destino = tel if es_celular else f"{dir_txt} (puerta a puerta)"

    if evento == "agendada":
        if canal == "WhatsApp":
            mensaje = (nota_personalizada or "").strip() or (
                f"Hola 👋, somos Barranquilla Previene. Agendamos tu visita técnica preventiva para el {fecha} "
                f"en la {franja_txt} ({id_inmueble}, {barrio}). Responde SÍ para confirmar o CAMBIAR para otra hora."
            )
        elif canal == "SMS":
            mensaje = f"Barranquilla Previene: cita preventiva {id_inmueble} ({barrio}) el {fecha}, {franja_txt}. Responda SI para confirmar."
        elif canal == "Llamada":
            mensaje = (
                f"Guion de llamada a {tel}: «Buenos días, Gestión del Riesgo de Barranquilla. "
                f"Confirmamos visita técnica gratuita el {fecha} en la {franja_txt} para su vivienda en {barrio}.»"
            )
        else:
            mensaje = f"Orden de visita presencial generada para {id_inmueble} ({barrio}) el {fecha}, {franja_txt}. Entregar volante preventivo y ficha de riesgo."
    elif evento == "confirmada":
        mensaje = (
            f"Confirmación recibida vía {canal} ({tel}): familia confirma disponibilidad para el {fecha} en la {franja_txt}."
            if es_celular
            else f"Visita presencial confirmada en {barrio} para el {fecha} ({franja_txt})."
        )
    elif evento == "reprogramada":
        mensaje = (
            f"Aviso de reprogramación enviado por {canal} a {tel}: nueva fecha {fecha} en la {franja_txt} ({id_inmueble})."
            if es_celular
            else f"Hoja de ruta actualizada: visita presencial reprogramada para {id_inmueble} el {fecha} ({franja_txt})."
        )
    elif evento == "cambio_canal":
        mensaje = (
            f"Reintento de contacto por nuevo canal ({canal} → {tel}): recordamos su visita preventiva el {fecha} en la {franja_txt}."
            if es_celular
            else f"Escalamiento a visita presencial directa en {id_inmueble} ({barrio}) para el {fecha} ({franja_txt})."
        )
    elif evento == "no_contactado":
        mensaje = (
            f"Sin respuesta por {canal} ({tel}) tras intento de agendamiento para {id_inmueble}."
            if es_celular
            else f"Vivienda cerrada en intento presencial ({id_inmueble}, {barrio}). Se dejó aviso impreso bajo puerta."
        )
    else:
        mensaje = (
            f"Resumen post-visita enviado por {canal} a {tel}: gracias por recibir al equipo técnico en {barrio}."
            if es_celular
            else f"Visita técnica completada en sitio ({id_inmueble}, {barrio}) y ficha preventiva entregada."
        )

    if evento == "no_contactado":
        estado_entrega = (
            "No contestó / buzón de voz (simulado)"
            if canal == "Llamada"
            else ("Sin residente · aviso dejado en puerta (simulado)" if canal == "Visita presencial" else "Sin respuesta tras 24 h (simulado)")
        )
    elif canal == "WhatsApp":
        estado_entrega = "✓✓ Entregado y leído en WhatsApp (simulado)"
    elif canal == "SMS":
        estado_entrega = "✓ SMS entregado vía operador móvil (simulado)"
    elif canal == "Llamada":
        estado_entrega = "✓ Llamada conectada · 01:08 (simulado)"
    else:
        estado_entrega = "✓ Orden asignada a ruta de campo (simulado)"

    return {
        "simulado": True,
        "id_inmueble": id_inmueble,
        "barrio": barrio,
        "evento": evento,
        "canal": canal,
        "destino": destino,
        "estado_entrega": estado_entrega,
        "mensaje": mensaje,
        "siguiente_accion": (
            f"Sugerencia del agente: escalar a canal de respaldo ({canal_respaldo})."
            if evento == "no_contactado" and canal_respaldo
            else None
        ),
    }

