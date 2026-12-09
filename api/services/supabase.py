from __future__ import annotations

from datetime import datetime, timezone
from typing import Any
import httpx

from api.config import SUPABASE_KEY, SUPABASE_URL

supabase_configurado = bool(SUPABASE_URL and SUPABASE_KEY)

# Respaldo en memoria para modo demo local (cuando se prueba FastAPI sin sesión de Supabase)
_DEMO_CITAS: list[dict[str, Any]] = []
_DEMO_SEQ = 1


def _headers(token: str | None = None, prefer: str | None = None) -> dict[str, str]:
    h = {"apikey": SUPABASE_KEY, "Content-Type": "application/json"}
    if token:
        h["Authorization"] = f"Bearer {token}"
    if prefer:
        h["Prefer"] = prefer
    return h


async def login_supabase(email: str, password: str) -> dict[str, Any]:
    if not supabase_configurado:
        raise RuntimeError("Supabase no está configurado en el servidor")
    async with httpx.AsyncClient(timeout=15) as client:
        r = await client.post(
            f"{SUPABASE_URL}/auth/v1/token?grant_type=password",
            headers=_headers(),
            json={"email": email, "password": password},
        )
        data = r.json()
        if r.status_code >= 400:
            raise ValueError(data.get("error_description") or data.get("msg") or "Credenciales inválidas")
        token = data["access_token"]
        check = await client.get(
            f"{SUPABASE_URL}/rest/v1/funcionarios?select=user_id,nombre&limit=1",
            headers=_headers(token),
        )
        filas = check.json() if check.status_code == 200 else []
        if not filas:
            raise PermissionError("La cuenta existe pero no está autorizada como funcionario.")
        return {
            "token": token,
            "user_id": data.get("user", {}).get("id"),
            "email": data.get("user", {}).get("email", email),
            "nombre": filas[0].get("nombre"),
            "expires_in": data.get("expires_in", 3600),
        }


async def verificar_funcionario(token: str) -> dict[str, Any] | None:
    if not supabase_configurado:
        return None
    async with httpx.AsyncClient(timeout=10) as client:
        r = await client.get(
            f"{SUPABASE_URL}/rest/v1/funcionarios?select=user_id,nombre&limit=1",
            headers=_headers(token),
        )
        if r.status_code != 200:
            return None
        filas = r.json()
        return filas[0] if filas else None


async def leer_hogares_inmueble(id_inmueble: str, token: str) -> list[dict[str, Any]]:
    async with httpx.AsyncClient(timeout=15) as client:
        r = await client.get(
            f"{SUPABASE_URL}/rest/v1/hogares?id_inmueble=eq.{id_inmueble}&select=*&order=id_hogar",
            headers=_headers(token),
        )
        r.raise_for_status()
        return r.json()


async def listar_citas(token: str | None, estado: str | None = None, id_inmueble: str | None = None) -> list[dict[str, Any]]:
    if supabase_configurado and token:
        params = ["select=*", "order=fecha.asc,id.desc"]
        if estado:
            params.append(f"estado=eq.{estado}")
        if id_inmueble:
            params.append(f"id_inmueble=eq.{id_inmueble}")
        async with httpx.AsyncClient(timeout=15) as client:
            r = await client.get(
                f"{SUPABASE_URL}/rest/v1/citas?{'&'.join(params)}",
                headers=_headers(token),
            )
            if r.status_code == 200:
                return r.json()
    res = list(_DEMO_CITAS)
    if estado:
        res = [c for c in res if c["estado"] == estado]
    if id_inmueble:
        res = [c for c in res if c["id_inmueble"] == id_inmueble]
    return res


async def crear_cita(payload: dict[str, Any], token: str | None) -> dict[str, Any]:
    global _DEMO_SEQ
    if supabase_configurado and token:
        async with httpx.AsyncClient(timeout=15) as client:
            r = await client.post(
                f"{SUPABASE_URL}/rest/v1/citas",
                headers=_headers(token, prefer="return=representation"),
                json=payload,
            )
            if r.status_code in (200, 201):
                return r.json()[0]
    ahora = datetime.now(timezone.utc).isoformat()
    nueva = {
        "id": _DEMO_SEQ,
        **payload,
        "estado": "agendada",
        "creado": ahora,
        "actualizado": ahora,
        "modo": "demo",
    }
    _DEMO_SEQ += 1
    _DEMO_CITAS.insert(0, nueva)
    return nueva


async def actualizar_cita(cita_id: int, cambios: dict[str, Any], token: str | None) -> dict[str, Any] | None:
    cambios_limpios = {k: v for k, v in cambios.items() if v is not None}
    cambios_limpios["actualizado"] = datetime.now(timezone.utc).isoformat()
    if supabase_configurado and token:
        async with httpx.AsyncClient(timeout=15) as client:
            r = await client.patch(
                f"{SUPABASE_URL}/rest/v1/citas?id=eq.{cita_id}",
                headers=_headers(token, prefer="return=representation"),
                json=cambios_limpios,
            )
            if r.status_code == 200 and r.json():
                return r.json()[0]
    for c in _DEMO_CITAS:
        if c["id"] == cita_id:
            c.update(cambios_limpios)
            return c
    return None


async def registrar_visita_supabase(payload: dict[str, Any], token: str | None) -> dict[str, Any]:
    if supabase_configurado and token:
        async with httpx.AsyncClient(timeout=15) as client:
            r = await client.post(
                f"{SUPABASE_URL}/rest/v1/visitas",
                headers=_headers(token, prefer="return=representation"),
                json=payload,
            )
            if r.status_code in (200, 201):
                return r.json()[0]
    return {"id": 0, **payload, "modo": "demo"}


async def registrar_envio_alerta(payload: dict[str, Any], token: str | None) -> dict[str, Any]:
    if supabase_configurado and token:
        async with httpx.AsyncClient(timeout=15) as client:
            r = await client.post(
                f"{SUPABASE_URL}/rest/v1/envios_alerta",
                headers=_headers(token, prefer="return=representation"),
                json=payload,
            )
            if r.status_code in (200, 201):
                return r.json()[0]
    return {"id": 0, **payload, "modo": "demo"}
