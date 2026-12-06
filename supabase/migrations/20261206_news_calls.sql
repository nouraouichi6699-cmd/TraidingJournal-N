-- News direction calls and how they turned out against real prices (1 h and 4 h after the story).
-- Written only by the news edge function (service role); any signed-in user may read (headlines are public data).
create table if not exists public.news_calls (
  item_id    text        not null,
  sym        text        not null,
  title      text        not null,
  source     text,
  published  timestamptz not null,
  level      text        not null,
  dir        text        not null check (dir in ('up', 'down')),
  move_1h    real,
  move_4h    real,
  res_1h     text check (res_1h in ('hit', 'miss', 'flat', 'nodata')),
  res_4h     text check (res_4h in ('hit', 'miss', 'flat', 'nodata')),
  graded_at  timestamptz,
  created_at timestamptz not null default now(),
  primary key (item_id, sym)
);
create index if not exists news_calls_pending on public.news_calls (published) where graded_at is null;
create index if not exists news_calls_published on public.news_calls (published desc);

alter table public.news_calls enable row level security;
drop policy if exists "news_calls read" on public.news_calls;
create policy "news_calls read" on public.news_calls for select to authenticated using (true);
