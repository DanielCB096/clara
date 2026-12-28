-- ============================================================================
-- Clara — esquema para cuentas y documento compartido en Supabase
-- ============================================================================
-- Ejecuta TODO este archivo una vez en Supabase → SQL Editor → New query → Run.
-- Luego:
--   1. Authentication → Providers → Email: deja activado "Email" y desactiva
--      "Allow new users to sign up" (las cuentas las creas tú a mano).
--   2. Authentication → Users → Add user → Create new user: crea las dos
--      cuentas (correo y contraseña). Marca "Auto Confirm User" para que no
--      pidan confirmar correo.
--   3. Copia los correos en la lista de abajo y ejecuta el INSERT final.
--
-- Solo los correos en clara_miembros pueden leer y escribir el documento.
-- ============================================================================

-- Tabla del documento compartido (una sola fila: id = 'pareja').
-- `version` se incrementa en cada guardado y sirve para el control de
-- concurrencia (escritura condicional por versión).
create table if not exists public.clara_doc (
  id text primary key,
  data jsonb not null default '{}'::jsonb,
  version bigint not null default 1,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);

-- Por si la tabla ya existía de una versión anterior del esquema:
alter table public.clara_doc add column if not exists version bigint not null default 1;

alter table public.clara_doc enable row level security;

-- Lista de miembros autorizados (los dos correos de la pareja).
create table if not exists public.clara_miembros (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  creado_en timestamptz not null default now()
);

alter table public.clara_miembros enable row level security;

-- Función auxiliar: ¿el usuario autenticado está en la lista?
create or replace function public.es_miembro_clara()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.clara_miembros m where m.user_id = auth.uid()
  );
$$;

revoke all on function public.es_miembro_clara() from public;
grant execute on function public.es_miembro_clara() to authenticated;

-- Políticas: solo miembros autenticados.
drop policy if exists "clara_doc_select_miembros" on public.clara_doc;
create policy "clara_doc_select_miembros"
  on public.clara_doc for select
  to authenticated
  using (public.es_miembro_clara());

drop policy if exists "clara_doc_insert_miembros" on public.clara_doc;
create policy "clara_doc_insert_miembros"
  on public.clara_doc for insert
  to authenticated
  with check (public.es_miembro_clara());

drop policy if exists "clara_doc_update_miembros" on public.clara_doc;
create policy "clara_doc_update_miembros"
  on public.clara_doc for update
  to authenticated
  using (public.es_miembro_clara())
  with check (public.es_miembro_clara());

drop policy if exists "clara_miembros_select_propio" on public.clara_miembros;
create policy "clara_miembros_select_propio"
  on public.clara_miembros for select
  to authenticated
  using (user_id = auth.uid());

-- Permisos de tabla (RLS filtra las filas; los roles necesitan el privilegio).
grant select, insert, update on public.clara_doc to authenticated;
grant select on public.clara_miembros to authenticated;

-- Fila inicial del documento compartido (vacía; la app la llena al sincronizar).
insert into public.clara_doc (id, data)
values ('pareja', '{}'::jsonb)
on conflict (id) do nothing;

-- ============================================================================
-- Guardado atómico con versión esperada (RPC que usa la app)
-- ============================================================================
-- La app NUNCA hace un upsert ciego: llama a esta función con la versión que
-- descargó. Si otro teléfono guardó antes, la versión no coincide, no se
-- sobrescribe nada y se devuelve ok=false con el documento actual para que el
-- cliente vuelva a fusionar.
--
-- security invoker: el UPDATE pasa por las políticas RLS de clara_doc.
-- Devuelve un jsonb:
--   { ok, version, data, actualizadoEn, actualizadoPor }
-- ============================================================================
create or replace function public.guardar_clara_doc(
  p_doc_id text,
  p_expected_version bigint,
  p_data jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_fila public.clara_doc%rowtype;
begin
  if not public.es_miembro_clara() then
    raise exception 'No autorizado' using errcode = '42501';
  end if;

  update public.clara_doc
     set data = p_data,
         version = version + 1,
         updated_at = now(),
         updated_by = auth.uid()
   where id = p_doc_id
     and version = p_expected_version
  returning * into v_fila;

  if not found then
    select * into v_fila from public.clara_doc where id = p_doc_id;
    if not found then
      raise exception 'Documento no encontrado' using errcode = 'P0002';
    end if;
    return jsonb_build_object(
      'ok', false,
      'version', v_fila.version,
      'data', v_fila.data,
      'actualizadoEn', v_fila.updated_at,
      'actualizadoPor', v_fila.updated_by
    );
  end if;

  return jsonb_build_object(
    'ok', true,
    'version', v_fila.version,
    'data', v_fila.data,
    'actualizadoEn', v_fila.updated_at,
    'actualizadoPor', v_fila.updated_by
  );
end;
$$;

revoke all on function public.guardar_clara_doc(text, bigint, jsonb) from public;
grant execute on function public.guardar_clara_doc(text, bigint, jsonb) to authenticated;

-- ============================================================================
-- DESPUÉS de crear las dos cuentas en Authentication → Users, ejecuta esto
-- cambiando los correos por los de ustedes (o usa el asistente de abajo):
-- ============================================================================
-- insert into public.clara_miembros (user_id, email)
-- select id, email from auth.users
-- where email in ('persona1@ejemplo.com', 'persona2@ejemplo.com')
-- on conflict (user_id) do nothing;
--
-- Verifica que quedaron los dos:
-- select email, creado_en from public.clara_miembros order by creado_en;
-- ============================================================================
