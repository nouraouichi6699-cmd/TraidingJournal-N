-- AI reading of each headline (Groq, free tier), kept so a story is read once; and a "method" on news_calls so the
-- word rules and the AI are graded side by side against real prices.
create table if not exists public.news_ai (
  item_id    text        primary key,
  assets     jsonb       not null default '[]'::jsonb,  -- [{ "sym": "XAU", "dir": "up", "k": 2 }]
  model      text,
  created_at timestamptz not null default now()
);
create index if not exists news_ai_created on public.news_ai (created_at desc);
alter table public.news_ai enable row level security;   -- no policy: only the edge function (service role) reads and writes

alter table public.news_calls add column if not exists method text not null default 'rules' check (method in ('rules', 'ai'));
alter table public.news_calls drop constraint if exists news_calls_pkey;
alter table public.news_calls add primary key (item_id, sym, method);
