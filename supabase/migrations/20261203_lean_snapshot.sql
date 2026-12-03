-- Lean snapshot: the result of replaying years of economic releases (the admin's one-time MT5 export), shared by
-- every user. Only the result is kept (per-event tallies, each signal's record, the last releases per event that the
-- lean needs) -- never the raw export. One row (id = 1); the admin replaces it from the accuracy panel's Import.
--
-- Needs public.app_admins / public.is_app_admin() from 20261202_feedback_wall.sql (already applied).
-- Not applied automatically: run it once in the Supabase SQL editor.
--
-- Rollback: drop table if exists public.lean_snapshot;

create table if not exists public.lean_snapshot (
  id          smallint primary key default 1 check (id = 1),
  data        jsonb not null,
  releases    integer not null check (releases >= 0),
  from_time   timestamptz,
  to_time     timestamptz,
  version     integer not null default 1,
  updated_at  timestamptz not null default now(),
  updated_by  uuid default auth.uid() references auth.users(id) on delete set null,
  -- a guard against a runaway upload (the real one is ~200 KB)
  constraint lean_snapshot_size check (pg_column_size(data) < 5 * 1024 * 1024)
);
alter table public.lean_snapshot enable row level security;

drop policy if exists lean_snapshot_read on public.lean_snapshot;
create policy lean_snapshot_read on public.lean_snapshot for select to authenticated using (true);

drop policy if exists lean_snapshot_insert on public.lean_snapshot;
create policy lean_snapshot_insert on public.lean_snapshot for insert to authenticated
  with check (public.is_app_admin());

drop policy if exists lean_snapshot_update on public.lean_snapshot;
create policy lean_snapshot_update on public.lean_snapshot for update to authenticated
  using (public.is_app_admin()) with check (public.is_app_admin());

revoke all on public.lean_snapshot from anon;
grant select, insert, update on public.lean_snapshot to authenticated;
