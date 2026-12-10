-- Barranquilla Previene · agenda de citas de campo (Ley 1581 de 2012)
-- Tabla public.citas con RLS: solo funcionarios autorizados (privado.es_funcionario()).
-- Se puede volver a correr sin error.

create table if not exists public.citas (
  id bigint generated always as identity primary key,
  id_inmueble text not null,
  id_hogar text,
  fecha date not null,
  franja text not null check (franja in ('manana', 'tarde')),
  canal text not null check (canal in ('Visita presencial', 'Llamada', 'WhatsApp', 'SMS')),
  canal_sugerido text check (canal_sugerido in ('Visita presencial', 'Llamada', 'WhatsApp', 'SMS')),
  urgencia text not null default 'programada' check (urgencia in ('inmediata', 'prioritaria', 'programada')),
  estado text not null default 'agendada' check (estado in ('agendada', 'confirmada', 'realizada', 'reprogramada', 'no_contactado', 'cancelada')),
  motivo text not null default '' check (char_length(motivo) <= 300),
  notas text not null default '' check (char_length(notas) <= 500),
  funcionario uuid not null default auth.uid() references auth.users (id),
  creado timestamptz not null default now(),
  actualizado timestamptz not null default now()
);

create index if not exists citas_id_inmueble_idx on public.citas (id_inmueble);
create index if not exists citas_fecha_estado_idx on public.citas (fecha, estado);

alter table public.citas enable row level security;

drop policy if exists "funcionarios leen citas" on public.citas;
create policy "funcionarios leen citas" on public.citas
  for select to authenticated using ((select privado.es_funcionario()));

drop policy if exists "funcionarios agendan citas" on public.citas;
create policy "funcionarios agendan citas" on public.citas
  for insert to authenticated with check ((select privado.es_funcionario()) and funcionario = (select auth.uid()));

drop policy if exists "funcionarios actualizan citas" on public.citas;
create policy "funcionarios actualizan citas" on public.citas
  for update to authenticated
  using ((select privado.es_funcionario()))
  with check ((select privado.es_funcionario()));

revoke all on public.citas from anon;
