-- Barranquilla Previene · datos protegidos del reto «Territorio Previene» (Ley 1581 de 2012)
-- Proyecto Supabase: miclpsqgufsnvmuoqtzk
--
-- Qué hace:
--   funcionarios   → quién es funcionario (las cuentas se crean en Authentication; el registro abierto queda apagado)
--   hogares        → filas por hogar (teléfono enmascarado, canal, autorización). SOLO funcionarios.
--   hogares_resumen→ vista agregada por inmueble, sin filas por hogar: pública (la usa el modelo)
--   visitas        → registro de visitas de campo desde el celular. SOLO funcionarios.
--   envios_alerta  → auditoría de alertas enviadas (quién, cuándo, a cuántos). SOLO funcionarios.
-- Se puede volver a correr sin error.

-- ——— Funcionarios ———
create table if not exists public.funcionarios (
  user_id uuid primary key references auth.users (id) on delete cascade,
  nombre text,
  creado timestamptz not null default now()
);
alter table public.funcionarios enable row level security;
drop policy if exists "funcionario ve su propio registro" on public.funcionarios;
create policy "funcionario ve su propio registro" on public.funcionarios
  for select to authenticated using (user_id = (select auth.uid()));
revoke all on public.funcionarios from anon;

-- ¿El usuario de la sesión es funcionario? (security definer para no exponer la tabla)
create or replace function public.es_funcionario()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.funcionarios f where f.user_id = (select auth.uid()));
$$;
revoke execute on function public.es_funcionario() from public, anon;
grant execute on function public.es_funcionario() to authenticated;

-- ——— Hogares (datos personales protegidos) ———
create table if not exists public.hogares (
  id_hogar text primary key,
  id_inmueble text not null,
  num_personas integer not null check (num_personas >= 0),
  menores_5 integer not null default 0,
  adultos_mayores integer not null default 0,
  personas_discapacidad integer not null default 0,
  jefe_hogar_sexo text,
  jefe_hogar_rango_edad text,
  grupo_sisben text check (grupo_sisben in ('A', 'B', 'C', 'D', 'Sin encuesta')),
  tenencia text,
  canal_contacto_preferido text,
  telefono_enmascarado text,
  acepta_notificaciones boolean not null default false
);
create index if not exists hogares_id_inmueble_idx on public.hogares (id_inmueble);
alter table public.hogares enable row level security;
drop policy if exists "solo funcionarios leen hogares" on public.hogares;
create policy "solo funcionarios leen hogares" on public.hogares
  for select to authenticated using ((select public.es_funcionario()));
revoke all on public.hogares from anon;

-- Resumen público por inmueble: lo mínimo que necesita el modelo, sin filas por hogar ni contacto.
-- Es la misma información de public/data/reto/hogares_resumen.csv.
create or replace view public.hogares_resumen
with (security_invoker = false) as
select
  id_inmueble,
  count(*)::int as hogares,
  sum(num_personas)::int as personas,
  sum(menores_5)::int as menores_5,
  sum(adultos_mayores)::int as adultos_mayores,
  sum(personas_discapacidad)::int as personas_discapacidad,
  round(sum(case grupo_sisben when 'A' then 1 when 'B' then 0.7 when 'C' then 0.4 when 'D' then 0.1 else 0.6 end), 3) as sisben_suma,
  count(*) filter (where grupo_sisben = 'A')::int as hogares_sisben_a,
  count(*) filter (where tenencia ~* 'posesi|arriendo')::int as tenencia_insegura,
  count(*) filter (where acepta_notificaciones)::int as notificables,
  count(*) filter (where acepta_notificaciones and canal_contacto_preferido = 'WhatsApp')::int as canal_whatsapp,
  count(*) filter (where acepta_notificaciones and canal_contacto_preferido = 'Llamada')::int as canal_llamada,
  count(*) filter (where acepta_notificaciones and canal_contacto_preferido = 'SMS')::int as canal_sms,
  count(*) filter (where acepta_notificaciones and canal_contacto_preferido = 'Visita presencial')::int as canal_visita
from public.hogares
group by id_inmueble;
grant select on public.hogares_resumen to anon, authenticated;

-- ——— Visitas de campo ———
create table if not exists public.visitas (
  id bigint generated always as identity primary key,
  id_inmueble text not null,
  fecha date not null default current_date,
  estado_estructural text check (estado_estructural in ('Bueno', 'Regular', 'Malo')),
  material_predominante text check (material_predominante in ('Bloque/concreto', 'Mixto', 'Bahareque', 'Madera', 'Materiales recuperados')),
  notas text check (char_length(notas) <= 500),
  funcionario uuid not null default auth.uid() references auth.users (id),
  creado timestamptz not null default now()
);
create index if not exists visitas_id_inmueble_idx on public.visitas (id_inmueble);
alter table public.visitas enable row level security;
drop policy if exists "funcionarios leen visitas" on public.visitas;
create policy "funcionarios leen visitas" on public.visitas
  for select to authenticated using ((select public.es_funcionario()));
drop policy if exists "funcionarios registran visitas" on public.visitas;
create policy "funcionarios registran visitas" on public.visitas
  for insert to authenticated with check ((select public.es_funcionario()) and funcionario = (select auth.uid()));
revoke all on public.visitas from anon;

-- ——— Auditoría de alertas enviadas ———
create table if not exists public.envios_alerta (
  id bigint generated always as identity primary key,
  id_zona text not null,
  hora text not null,
  mensajes integer not null check (mensajes >= 0),
  canales jsonb not null default '{}'::jsonb,
  funcionario uuid not null default auth.uid() references auth.users (id),
  creado timestamptz not null default now()
);
alter table public.envios_alerta enable row level security;
drop policy if exists "funcionarios leen envios" on public.envios_alerta;
create policy "funcionarios leen envios" on public.envios_alerta
  for select to authenticated using ((select public.es_funcionario()));
drop policy if exists "funcionarios registran envios" on public.envios_alerta;
create policy "funcionarios registran envios" on public.envios_alerta
  for insert to authenticated with check ((select public.es_funcionario()) and funcionario = (select auth.uid()));
revoke all on public.envios_alerta from anon;
