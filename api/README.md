# FastAPI · Barranquilla Previene

Capa de API REST sobre **Supabase** (Auth + Postgres + RLS) para servir:
- Zonas, plan de prevención e indicadores (`/api/v1/zonas`, `/api/v1/indicadores`)
- Inmuebles, explicabilidad y hogares protegidos (`/api/v1/inmuebles`)
- Cola operativa de **Funcionario de Campo**, **agente de recomendación de canal** y CRUD de **citas** (`/api/v1/campo/*`)
- Alertas tempranas por lluvia y auditoría de envíos (`/api/v1/alertas/*`)

## Cómo correrlo

```bash
pip install -r api/requirements.txt
uvicorn api.main:app --reload --port 8000
```

- Documentación interactiva (Swagger / OpenAPI): `http://localhost:8000/docs`
- Salud del servicio: `http://localhost:8000/health`

## Seguridad (Ley 1581 de 2012)

La API lee `SUPABASE_URL` y `SUPABASE_PUBLISHABLE_KEY` (desde `.env.local` o `api/.env`) y reenvía el `Authorization: Bearer <jwt>` del funcionario hacia Supabase, manteniendo activas las políticas RLS. Si se prueba sin sesión, el CRUD de citas opera en modo demo en memoria.
