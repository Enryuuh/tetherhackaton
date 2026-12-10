from __future__ import annotations

from typing import Literal
from pydantic import BaseModel, Field

CanalContacto = Literal["Visita presencial", "Llamada", "WhatsApp", "SMS"]
UrgenciaCita = Literal["inmediata", "prioritaria", "programada"]
FranjaCita = Literal["manana", "tarde"]
EstadoCita = Literal[
    "agendada",
    "confirmada",
    "realizada",
    "reprogramada",
    "no_contactado",
    "cancelada",
]
CriterioOrdenCampo = Literal["riesgo", "vuln_social", "vuln_fisica", "sin_visita"]


class LoginRequest(BaseModel):
    email: str
    password: str


class PuntajeCanal(BaseModel):
    canal: CanalContacto
    puntaje: int
    permitido: bool
    motivo: str


class RecomendacionAgente(BaseModel):
    canal_optimo: CanalContacto
    canal_respaldo: CanalContacto | None = None
    urgencia: UrgenciaCita
    plazo_dias: int
    franja_sugerida: FranjaCita
    motivo_visita: str
    razon: str
    guion: str
    autorizado_digital: bool
    puntajes: list[PuntajeCanal]


class RecomendarRequest(BaseModel):
    id_inmueble: str | None = None
    # Campos opcionales si se quiere simular un inmueble personalizado sin buscar por ID
    barrio: str | None = None
    amenaza_tipo: str | None = None
    puntaje: float | None = None
    nivel: Literal["bajo", "medio", "alto", "critico"] | None = None
    estrato: int | None = None
    sisben: float | None = None
    hogares_sisben_a: int | None = None
    adultos_mayores: int | None = None
    discapacidad: int | None = None
    hogares_notificables: int | None = None
    canales: dict[str, int] | None = None
    imputado: list[str] | None = None
    construccion_nueva: bool | None = None
    ultima_visita: str | None = None
    medida: str | None = None


class CitaCreate(BaseModel):
    id_inmueble: str
    id_hogar: str | None = None
    fecha: str = Field(..., description="Fecha YYYY-MM-DD")
    franja: FranjaCita = "manana"
    canal: CanalContacto
    canal_sugerido: CanalContacto | None = None
    urgencia: UrgenciaCita = "programada"
    motivo: str = Field(default="", max_length=300)
    notas: str = Field(default="", max_length=500)


class CitaUpdate(BaseModel):
    fecha: str | None = None
    franja: FranjaCita | None = None
    canal: CanalContacto | None = None
    estado: EstadoCita | None = None
    notas: str | None = Field(default=None, max_length=500)


class CompletarCitaRequest(BaseModel):
    estado_estructural: Literal["Bueno", "Regular", "Malo"] | None = None
    material_predominante: Literal[
        "Bloque/concreto",
        "Mixto",
        "Bahareque",
        "Madera",
        "Materiales recuperados",
    ] | None = None
    notas: str = Field(default="", max_length=500)


class LecturaLluviaRequest(BaseModel):
    id_estacion: str
    fecha_hora: str
    lluvia_mm: float = Field(..., ge=0)


class EnvioAlertaRequest(BaseModel):
    id_zona: str
    hora: str
    mensajes: int = Field(..., ge=0)
    canales: dict[str, int] = Field(default_factory=dict)


EventoComunicacion = Literal[
    "agendada",
    "confirmada",
    "reprogramada",
    "no_contactado",
    "realizada",
    "cambio_canal",
]


class SimularEnvioRequest(BaseModel):
    id_inmueble: str
    canal: CanalContacto
    evento: EventoComunicacion = "agendada"
    fecha: str
    franja: FranjaCita = "manana"
    telefono: str | None = None
    nota_personalizada: str | None = None

