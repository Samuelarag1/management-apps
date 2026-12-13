-- ============================================================
-- 002 — Bitácora diaria + próximo paso + work_items versionado
-- Ejecutar en: Supabase Dashboard > SQL Editor
-- Es idempotente: se puede correr más de una vez sin romper nada.
-- ============================================================

-- Próximo paso de cada proyecto (para retomar sin pensar)
alter table public.projects add column if not exists next_step text;

-- ------------------------------------------------------------
-- Trabajos puntuales (ya existía en la base, faltaba en el repo)
-- ------------------------------------------------------------
create table if not exists public.work_items (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  user_id uuid not null references auth.users(id) on delete cascade,
  project_id uuid references public.projects(id) on delete set null,
  client_id uuid references public.clients(id) on delete set null,
  title text not null,
  description text,
  amount numeric(12, 2) not null default 0,
  hours numeric(6, 2),
  work_date date not null default current_date,
  status text not null default 'completado'
);

alter table public.work_items enable row level security;

drop policy if exists "work_items_select" on public.work_items;
drop policy if exists "work_items_insert" on public.work_items;
drop policy if exists "work_items_update" on public.work_items;
drop policy if exists "work_items_delete" on public.work_items;
create policy "work_items_select" on public.work_items for select using (auth.uid() = user_id);
create policy "work_items_insert" on public.work_items for insert with check (auth.uid() = user_id);
create policy "work_items_update" on public.work_items for update using (auth.uid() = user_id);
create policy "work_items_delete" on public.work_items for delete using (auth.uid() = user_id);

create index if not exists work_items_user_id_idx on public.work_items(user_id);
create index if not exists work_items_project_id_idx on public.work_items(project_id);
create index if not exists work_items_work_date_idx on public.work_items(work_date);

-- ------------------------------------------------------------
-- Bitácora: qué hiciste, en qué proyecto, cuánto tiempo
-- ------------------------------------------------------------
create table if not exists public.log_entries (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  user_id uuid not null references auth.users(id) on delete cascade,
  project_id uuid references public.projects(id) on delete cascade,
  entry_date date not null default current_date,
  content text not null,
  hours numeric(5, 2)
);

alter table public.log_entries enable row level security;

drop policy if exists "log_entries_select" on public.log_entries;
drop policy if exists "log_entries_insert" on public.log_entries;
drop policy if exists "log_entries_update" on public.log_entries;
drop policy if exists "log_entries_delete" on public.log_entries;
create policy "log_entries_select" on public.log_entries for select using (auth.uid() = user_id);
create policy "log_entries_insert" on public.log_entries for insert with check (auth.uid() = user_id);
create policy "log_entries_update" on public.log_entries for update using (auth.uid() = user_id);
create policy "log_entries_delete" on public.log_entries for delete using (auth.uid() = user_id);

create index if not exists log_entries_user_date_idx on public.log_entries(user_id, entry_date desc);
create index if not exists log_entries_project_id_idx on public.log_entries(project_id);
