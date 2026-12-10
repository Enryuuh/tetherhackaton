-- Barranquilla Previene · corrige las dos alertas del Security Advisor de Supabase
--   1. «Security Definer View» en hogares_resumen → pasa a ser una tabla con RLS de solo lectura,
--      que se recalcula desde hogares con privado.refrescar_resumen() (la llama supabase/seed.sql).
--   2. «Signed-In Users Can Execute SECURITY DEFINER Function» en es_funcionario() → la función pasa al
--      esquema privado, que la API no expone. La app sabe si la cuenta es funcionario leyendo su propia
--      fila de public.funcionarios (la política ya lo permite).
-- Se puede volver a correr sin error.

create schema if not exists privado;
revoke all on schema privado from public, anon;
grant usage on schema privado to authenticated;

create or replace function privado.es_funcionario()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.funcionarios f where f.user_id = (select auth.uid()));
$$;
revoke execute on function privado.es_funcionario() from public, anon;
grant execute on function privado.es_funcionario() to authenticated;

-- Las políticas pasan a usar la función privada
drop policy if exists "solo funcionarios leen hogares" on public.hogares;
create policy "solo funcionarios leen hogares" on public.hogares
  for select to authenticated using ((select privado.es_funcionario()));

drop policy if exists "funcionarios leen visitas" on public.visitas;
create policy "funcionarios leen visitas" on public.visitas
  for select to authenticated using ((select privado.es_funcionario()));
drop policy if exists "funcionarios registran visitas" on public.visitas;
create policy "funcionarios registran visitas" on public.visitas
  for insert to authenticated with check ((select privado.es_funcionario()) and funcionario = (select auth.uid()));

drop policy if exists "funcionarios leen envios" on public.envios_alerta;
create policy "funcionarios leen envios" on public.envios_alerta
  for select to authenticated using ((select privado.es_funcionario()));
drop policy if exists "funcionarios registran envios" on public.envios_alerta;
create policy "funcionarios registran envios" on public.envios_alerta
  for insert to authenticated with check ((select privado.es_funcionario()) and funcionario = (select auth.uid()));

drop function if exists public.es_funcionario();

-- Resumen público por inmueble: tabla (no vista), lectura para todos, escritura solo desde el servidor
drop view if exists public.hogares_resumen;
create table if not exists public.hogares_resumen (
  id_inmueble text primary key,
  hogares integer not null,
  personas integer not null,
  menores_5 integer not null,
  adultos_mayores integer not null,
  personas_discapacidad integer not null,
  sisben_suma numeric not null,
  hogares_sisben_a integer not null,
  tenencia_insegura integer not null,
  notificables integer not null,
  canal_whatsapp integer not null,
  canal_llamada integer not null,
  canal_sms integer not null,
  canal_visita integer not null
);
alter table public.hogares_resumen enable row level security;
drop policy if exists "resumen público" on public.hogares_resumen;
create policy "resumen público" on public.hogares_resumen
  for select to anon, authenticated using (true);
revoke insert, update, delete, truncate on public.hogares_resumen from anon, authenticated;
grant select on public.hogares_resumen to anon, authenticated;

-- Recalcula el resumen desde hogares (lo llama la semilla; no es invocable desde la API)
create or replace function privado.refrescar_resumen()
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.hogares_resumen where true;
  insert into public.hogares_resumen
  select
    id_inmueble,
    count(*)::int,
    sum(num_personas)::int,
    sum(menores_5)::int,
    sum(adultos_mayores)::int,
    sum(personas_discapacidad)::int,
    round(sum(case grupo_sisben when 'A' then 1 when 'B' then 0.7 when 'C' then 0.4 when 'D' then 0.1 else 0.6 end), 3),
    count(*) filter (where grupo_sisben = 'A')::int,
    count(*) filter (where tenencia ~* 'posesi|arriendo')::int,
    count(*) filter (where acepta_notificaciones)::int,
    count(*) filter (where acepta_notificaciones and canal_contacto_preferido = 'WhatsApp')::int,
    count(*) filter (where acepta_notificaciones and canal_contacto_preferido = 'Llamada')::int,
    count(*) filter (where acepta_notificaciones and canal_contacto_preferido = 'SMS')::int,
    count(*) filter (where acepta_notificaciones and canal_contacto_preferido = 'Visita presencial')::int
  from public.hogares
  group by id_inmueble;
$$;
revoke execute on function privado.refrescar_resumen() from public, anon, authenticated;

select privado.refrescar_resumen();
