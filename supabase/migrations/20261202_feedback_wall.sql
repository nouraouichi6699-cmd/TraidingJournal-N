-- Feedback wall: the "Share feedback" button opens a public wall where every signed-in user can post a short note
-- (up to 200 characters) and read everyone's notes. Each author can delete their own; admins (public.app_admins)
-- can delete any note and set its status ("planned" / "fixed") so users see their feedback was heard.
--
-- Not applied automatically: run it once in the Supabase SQL editor (or `npx supabase db push`). Then make yourself an
-- admin (replace the email):
--   insert into public.app_admins (user_id) select id from auth.users where email = 'you@example.com';
--
-- Rollback (loses every note):
--   drop table if exists public.feedback; drop function if exists public.is_app_admin(); drop table if exists public.app_admins;

create table if not exists public.app_admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table public.app_admins enable row level security;
-- nobody reads or writes it through the API; is_app_admin() below reads it with definer rights
revoke all on public.app_admins from anon, authenticated;

create or replace function public.is_app_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.app_admins where user_id = auth.uid());
$$;
grant execute on function public.is_app_admin() to authenticated;

create table if not exists public.feedback (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  author     text not null check (char_length(btrim(author)) between 1 and 40),
  body       text not null check (char_length(btrim(body)) between 1 and 200),
  status     text not null default 'new' check (status in ('new', 'planned', 'fixed')),
  created_at timestamptz not null default now()
);
create index if not exists feedback_created_at_idx on public.feedback (created_at desc);
create index if not exists feedback_user_idx on public.feedback (user_id, created_at desc);
alter table public.feedback enable row level security;

drop policy if exists feedback_read on public.feedback;
create policy feedback_read on public.feedback for select to authenticated using (true);

drop policy if exists feedback_insert on public.feedback;
create policy feedback_insert on public.feedback for insert to authenticated
  with check (user_id = auth.uid() and status = 'new');

drop policy if exists feedback_delete on public.feedback;
create policy feedback_delete on public.feedback for delete to authenticated
  using (user_id = auth.uid() or public.is_app_admin());

drop policy if exists feedback_status on public.feedback;
create policy feedback_status on public.feedback for update to authenticated
  using (public.is_app_admin()) with check (public.is_app_admin());
-- admins only change the status: the text, author and owner stay as written
revoke update on public.feedback from authenticated;
grant update (status) on public.feedback to authenticated;

-- One note a minute per user, so the wall cannot be flooded.
create or replace function public.feedback_rate_limit() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.feedback where user_id = new.user_id and created_at > now() - interval '60 seconds') then
    raise exception 'feedback_rate_limited' using errcode = 'P0001';
  end if;
  new.author := btrim(new.author);
  new.body := btrim(new.body);
  new.created_at := now();
  return new;
end $$;
drop trigger if exists feedback_rate_limit on public.feedback;
create trigger feedback_rate_limit before insert on public.feedback for each row execute function public.feedback_rate_limit();
