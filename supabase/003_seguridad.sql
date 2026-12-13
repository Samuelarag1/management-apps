-- ============================================================
-- 003 — Endurecimiento de seguridad
-- Ejecutar en: Supabase Dashboard > SQL Editor (después de 001 y 002)
-- Es idempotente: se puede correr más de una vez.
-- ============================================================

-- ------------------------------------------------------------
-- 1. El usuario anónimo (sin sesión) no tiene nada que hacer en estas tablas.
--    RLS ya lo bloquea; esto es una segunda barrera.
-- ------------------------------------------------------------
revoke all on table
  public.clients, public.projects, public.tasks, public.invoices,
  public.maintenances, public.work_items, public.log_entries
from anon;

-- ------------------------------------------------------------
-- 2. user_id se completa solo con el usuario de la sesión.
-- ------------------------------------------------------------
alter table public.clients      alter column user_id set default auth.uid();
alter table public.projects     alter column user_id set default auth.uid();
alter table public.tasks        alter column user_id set default auth.uid();
alter table public.invoices     alter column user_id set default auth.uid();
alter table public.maintenances alter column user_id set default auth.uid();
alter table public.work_items   alter column user_id set default auth.uid();
alter table public.log_entries  alter column user_id set default auth.uid();

-- ------------------------------------------------------------
-- 3. Políticas de UPDATE con WITH CHECK explícito: nadie puede
--    "regalar" una fila a otro usuario cambiando su user_id.
-- ------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array['clients','projects','tasks','invoices','maintenances','work_items','log_entries']
  loop
    execute format('drop policy if exists %I on public.%I', t || '_update', t);
    execute format(
      'create policy %I on public.%I for update using (auth.uid() = user_id) with check (auth.uid() = user_id)',
      t || '_update', t
    );
  end loop;
end $$;

-- ------------------------------------------------------------
-- 4. Las referencias (project_id / client_id) tienen que apuntar a filas
--    propias. Sin esto, alguien que conozca un UUID ajeno podría colgar
--    registros de un proyecto que no es suyo.
-- ------------------------------------------------------------
create or replace function public.enforce_owned_references()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
declare
  row_data jsonb := to_jsonb(new);
  ref_project uuid := nullif(row_data ->> 'project_id', '')::uuid;
  ref_client uuid := nullif(row_data ->> 'client_id', '')::uuid;
begin
  -- Las operaciones con service_role (backups, admin) no pasan por acá.
  if auth.uid() is null then
    return new;
  end if;

  if ref_project is not null and not exists (
    select 1 from public.projects p where p.id = ref_project and p.user_id = new.user_id
  ) then
    raise exception 'El proyecto indicado no existe o no te pertenece'
      using errcode = '42501';
  end if;

  if ref_client is not null and not exists (
    select 1 from public.clients c where c.id = ref_client and c.user_id = new.user_id
  ) then
    raise exception 'El cliente indicado no existe o no te pertenece'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

do $$
declare
  t text;
begin
  foreach t in array array['projects','tasks','invoices','maintenances','work_items','log_entries']
  loop
    execute format('drop trigger if exists enforce_owned_references on public.%I', t);
    execute format(
      'create trigger enforce_owned_references before insert or update on public.%I
         for each row execute function public.enforce_owned_references()',
      t
    );
  end loop;
end $$;

-- ------------------------------------------------------------
-- 5. Límites razonables de datos (NOT VALID: no revisa filas viejas,
--    solo aplica a lo nuevo, así no rompe nada existente).
-- ------------------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'log_entries_content_len') then
    alter table public.log_entries add constraint log_entries_content_len
      check (char_length(content) between 1 and 10000) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'log_entries_hours_range') then
    alter table public.log_entries add constraint log_entries_hours_range
      check (hours is null or (hours >= 0 and hours <= 24)) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'projects_next_step_len') then
    alter table public.projects add constraint projects_next_step_len
      check (next_step is null or char_length(next_step) <= 2000) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'work_items_amount_positive') then
    alter table public.work_items add constraint work_items_amount_positive
      check (amount >= 0) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'maintenances_billing_day_range') then
    alter table public.maintenances add constraint maintenances_billing_day_range
      check (billing_day between 1 and 31) not valid;
  end if;
end $$;
