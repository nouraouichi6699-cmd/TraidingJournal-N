-- TRAIDERS LEAGUE: the real monthly competition behind the Leaderboard page.
--
-- Run once in the Supabase SQL editor. Safe to run again (every statement is idempotent).
-- Undo: select cron.unschedule('league-daily'); drop view if exists public.league_board, public.league_past;
--       drop function if exists public.league_refresh(), public.league_join(uuid, text, boolean), public.league_leave(),
--       public.league_me(); drop table if exists public.league_entries, public.league_history, public.league_members;
--
-- How it works
--  * A trader joins of his own choice ("Join the league"), with one of his accounts, an optional pseudonym (his profile
--    name otherwise) and whether that account is a prop-firm account.
--  * league_refresh() computes every member's month from the trades in the database (never from figures sent by the
--    browser): return on the balance the month started with, max drawdown, win rate, trades, trading days, the best
--    trade's share of the profit, the symbols and a small curve. Same rules as src/lib/leaderboard.ts.
--  * It runs every night at 00:00 Tunis time (pg_cron), and once right away when someone joins.
--  * When a month is over its final table is kept in league_history (podiums, a trader's past seasons).
--  * Divisions: one per kind of account (live / prop / demo). The size divisions and Ligue 1 / Ligue 2 come later,
--    once there are enough traders; the page shows a clearly marked example until a division has 4 traders.
--  * Privacy: the page reads two views that carry no user id and no money, only percentages; "me" marks your own row.
--    Nobody writes to these tables through the API.

-- ---------------------------------------------------------------- members
create table if not exists public.league_members (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  account_id uuid not null references public.accounts(id) on delete cascade,
  pseudonym  text check (pseudonym is null or char_length(pseudonym) between 2 and 24),
  is_prop    boolean not null default false,
  joined_at  timestamptz not null default now()
);
alter table public.league_members enable row level security;
-- no policy: read and written only through the functions below

-- ---------------------------------------------------------------- this month (recomputed every night)
create table if not exists public.league_entries (
  month       text not null,                 -- 'YYYY-MM'
  account_id  uuid not null references public.accounts(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade,
  public_id   text not null,                 -- what the page sees instead of the account id
  name        text not null,
  hero        text not null,
  country     text,
  city        text,
  kind        text not null check (kind in ('live', 'prop', 'demo')),
  size        text not null,
  verified    boolean not null,
  return_pct  numeric not null,
  max_dd      numeric not null,
  win_rate    integer not null,
  trades      integer not null,
  days        integer not null,
  best_share  numeric not null,
  assets      jsonb not null default '[]'::jsonb,   -- [{symbol, trades}], most traded first
  curve       jsonb not null default '[]'::jsonb,   -- cumulative return % after each trade (at most 40 points)
  rank        integer,                        -- null when a rule is broken (not ranked, not penalised)
  updated_at  timestamptz not null default now(),
  primary key (month, account_id)
);
alter table public.league_entries enable row level security;

create table if not exists public.league_history (like public.league_entries including all);
alter table public.league_history enable row level security;

-- ---------------------------------------------------------------- the computation
create or replace function public.league_refresh() returns void
language plpgsql security definer set search_path = public as $$
declare
  cur  text := to_char(timezone('Africa/Tunis', now()), 'YYYY-MM');
  prev text := to_char(timezone('Africa/Tunis', now()) - interval '1 month', 'YYYY-MM');
begin
  -- a month that has just ended: compute its final table once more and keep it
  if not exists (select 1 from league_history where month = prev) and exists (select 1 from league_members) then
    perform league_compute(prev);
    insert into league_history select * from league_entries where month = prev on conflict do nothing;
    delete from league_entries where month = prev;
  end if;
  perform league_compute(cur);
end $$;

create or replace function public.league_compute(m text) returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from league_entries where month = m;

  with mem as (
    select lm.user_id, lm.account_id, lm.is_prop, lm.pseudonym,
           a.start_balance, a.platform, a.trade_mode,
           coalesce(s.value->>'name', '') as pname, lower(nullif(s.value->>'country', '')) as country, nullif(s.value->>'city', '') as city
    from league_members lm
    join accounts a on a.id = lm.account_id and a.deleted_at is null
    left join user_settings s on s.user_id = lm.user_id and s.key = 'mizan-profile'
  ),
  closed as (
    select t.account_id, t.symbol, coalesce(t.pnl, 0) as pnl, t.exit_time, left(t.exit_time, 7) as mon, left(t.exit_time, 10) as day
    from trades t join mem on mem.account_id = t.account_id
    where t.status = 'closed' and t.deleted_at is null and t.pnl is not null and t.exit_time is not null and left(t.exit_time, 7) <= m
  ),
  start as (   -- the balance the month started with: the account's start balance plus every trade before the month
    select mem.account_id, greatest(1, mem.start_balance + coalesce(sum(c.pnl) filter (where c.mon < m), 0)) as bal
    from mem left join closed c on c.account_id = mem.account_id
    group by mem.account_id, mem.start_balance
  ),
  run as (     -- the month's trades in order, with the running profit and its peak so far
    select c.*, s.bal,
           sum(c.pnl) over w as cum,
           row_number() over w as k,
           count(*) over (partition by c.account_id) as n
    from closed c join start s on s.account_id = c.account_id
    where c.mon = m
    window w as (partition by c.account_id order by c.exit_time, c.symbol rows between unbounded preceding and current row)
  ),
  peaked as (
    select r.*, greatest(0, max(r.cum) over (partition by r.account_id order by r.k rows between unbounded preceding and current row)) as peak
    from run r
  ),
  agg as (
    select account_id, max(bal) as bal, count(*) as trades, count(distinct day) as days,
           coalesce(sum(pnl), 0) as total,
           count(*) filter (where pnl > 0) as wins,
           coalesce(max(pnl) filter (where pnl > 0), 0) as best,
           max(((peak - cum) / (bal + peak)) * 100) as dd,
           -- at most 40 points of the curve: every trade when there are fewer, an even spread otherwise
           jsonb_agg(round((cum / bal * 100)::numeric, 2) order by k) filter (where n <= 40 or k = n or (k - 1) % ceil(n / 40.0) = 0) as curve
    from peaked group by account_id
  ),
  syms as (
    select account_id, jsonb_agg(jsonb_build_object('symbol', symbol, 'trades', c) order by c desc, symbol) as assets
    from (select account_id, symbol, count(*) as c from run group by account_id, symbol) x
    group by account_id
  ),
  hero as (
    select distinct on (user_id) user_id, character_id
    from gloria_character_assignments
    where to_char(month, 'YYYY-MM') = m and is_primary
    order by user_id, assigned_at desc
  )
  insert into league_entries (month, account_id, user_id, public_id, name, hero, country, city, kind, size, verified,
                              return_pct, max_dd, win_rate, trades, days, best_share, assets, curve)
  select m, mem.account_id, mem.user_id, substr(md5(mem.account_id::text), 1, 12),
         coalesce(nullif(mem.pseudonym, ''), nullif(mem.pname, ''), 'Trader'),
         coalesce(h.character_id, 'rogue'),
         mem.country, mem.city,
         case when mem.trade_mode = 'demo' then 'demo' when mem.is_prop then 'prop' else 'live' end,
         case when s.bal < 500 then 'micro' when s.bal < 5000 then 'small' when s.bal < 50000 then 'medium' else 'large' end,
         mem.platform = 'mt5' and mem.trade_mode is not null,
         round(coalesce(g.total, 0) / s.bal * 100, 2),
         round(coalesce(g.dd, 0), 2),
         case when coalesce(g.trades, 0) > 0 then round(g.wins * 100.0 / g.trades) else 0 end,
         coalesce(g.trades, 0), coalesce(g.days, 0),
         case when coalesce(g.total, 0) > 0 then round(g.best / g.total * 100, 2) else 0 end,
         coalesce(y.assets, '[]'::jsonb), coalesce(g.curve, '[]'::jsonb)
  from mem
  join start s on s.account_id = mem.account_id
  left join agg g on g.account_id = mem.account_id
  left join syms y on y.account_id = mem.account_id
  left join hero h on h.user_id = mem.user_id;

  -- the ranking, per kind: only entries that keep every rule; a tie goes to the smaller drawdown
  update league_entries e set rank = r.rk
  from (
    select account_id, row_number() over (partition by kind order by return_pct desc, max_dd asc) as rk
    from league_entries
    where month = m and verified and trades >= 10 and days >= 5 and max_dd <= 20 and not (return_pct > 0 and best_share > 50)
  ) r
  where e.month = m and e.account_id = r.account_id;
end $$;

-- ---------------------------------------------------------------- what the page calls
create or replace function public.league_join(acc uuid, pseudo text, prop boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if not exists (select 1 from accounts where id = acc and user_id = auth.uid() and deleted_at is null) then
    raise exception 'not your account';
  end if;
  insert into league_members (user_id, account_id, pseudonym, is_prop)
  values (auth.uid(), acc, nullif(btrim(pseudo), ''), coalesce(prop, false))
  on conflict (user_id) do update set account_id = excluded.account_id, pseudonym = excluded.pseudonym, is_prop = excluded.is_prop;
  perform league_compute(to_char(timezone('Africa/Tunis', now()), 'YYYY-MM'));
end $$;

create or replace function public.league_leave() returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from league_members where user_id = auth.uid();
  delete from league_entries where user_id = auth.uid();
end $$;

create or replace function public.league_me() returns table (account_id uuid, pseudonym text, is_prop boolean, joined_at timestamptz)
language sql security definer set search_path = public stable as $$
  select account_id, pseudonym, is_prop, joined_at from league_members where user_id = auth.uid();
$$;

-- the two views the page reads: no user id, no money; "me" marks your own row
create or replace view public.league_board as
  select month, public_id, name, hero, country, city, kind, size, verified, return_pct, max_dd, win_rate, trades, days,
         best_share, assets, curve, rank, updated_at, (user_id = auth.uid()) as me
  from public.league_entries;
create or replace view public.league_past as
  select month, public_id, name, hero, country, city, kind, size, verified, return_pct, max_dd, win_rate, trades, days,
         best_share, assets, curve, rank, updated_at, (user_id = auth.uid()) as me
  from public.league_history;

revoke all on public.league_members, public.league_entries, public.league_history from anon, authenticated;
revoke all on public.league_board, public.league_past from anon;
grant select on public.league_board, public.league_past to authenticated;
revoke execute on function public.league_refresh(), public.league_compute(text) from public, anon, authenticated;
grant execute on function public.league_join(uuid, text, boolean), public.league_leave(), public.league_me() to authenticated;

-- ---------------------------------------------------------------- every night at 00:00 Tunis time (23:00 UTC)
create extension if not exists pg_cron;
select cron.unschedule('league-daily') where exists (select 1 from cron.job where jobname = 'league-daily');
select cron.schedule('league-daily', '0 23 * * *', $$ select public.league_refresh(); $$);
