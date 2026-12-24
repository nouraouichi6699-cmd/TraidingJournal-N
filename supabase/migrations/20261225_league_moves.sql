-- TRAIDERS LEAGUE: weekly moves (needs 20261223_league.sql and 20261224_league_samples.sql first).
--
-- Run once in the Supabase SQL editor. Safe to run again.
--
-- What it does
--  * Every entry now carries prev_rank: the place it had exactly 7 days earlier, recomputed from the trades closed
--    up to that moment (no snapshots to keep, nothing lost if a night is missed). In the first week of a month there
--    is no earlier place, so no arrows yet.
--  * Fixes the ranking once a division opens: from 4 real traders, the samples are hidden by the views, and now they
--    are also left out of the ranking, so the real traders are #1, #2, #3... with no gaps.

alter table public.league_entries add column if not exists prev_rank integer;
alter table public.league_history add column if not exists prev_rank integer;

-- one month's computed rows, counting only the trades closed up to `cut` ('YYYY-MM-DDTHH:MI:SS', Tunis time)
create or replace function public.league_rows(m text, cut text, only_samples boolean default false)
returns setof public.league_entries
language sql security definer set search_path = public stable as $$
  with mem as (
    select lm.account_id::text as k, lm.user_id, lm.account_id, false as sample,
           coalesce(nullif(lm.pseudonym, ''), nullif(s.value->>'name', ''), 'Trader') as name,
           coalesce((select g.character_id from gloria_character_assignments g
                     where g.user_id = lm.user_id and to_char(g.month, 'YYYY-MM') = m and g.is_primary
                     order by g.assigned_at desc limit 1), 'rogue') as hero,
           lower(nullif(s.value->>'country', '')) as country, nullif(s.value->>'city', '') as city,
           case when a.trade_mode = 'demo' then 'demo' when lm.is_prop then 'prop' else 'live' end as kind,
           a.start_balance, (a.platform = 'mt5' and a.trade_mode is not null) as verified,
           substr(md5(lm.account_id::text), 1, 12) as public_id, null::numeric as max_risk
    from league_members lm
    join accounts a on a.id = lm.account_id and a.deleted_at is null
    left join user_settings s on s.user_id = lm.user_id and s.key = 'mizan-profile'
    where not only_samples
    union all
    select id, null, null, true, name, hero, country, city, kind, start_balance, verified, 's-' || id, risk
    from league_samples
  ),
  closed as (
    select t.account_id::text as k, t.symbol, coalesce(t.pnl, 0) as pnl, t.exit_time
    from trades t join league_members lm on lm.account_id = t.account_id
    where not only_samples and t.status = 'closed' and t.deleted_at is null and t.pnl is not null and t.exit_time is not null
      and left(t.exit_time, 7) <= m and left(t.exit_time, 19) <= cut
    union all
    select sample_id, symbol, pnl, exit_time from league_sample_trades where left(exit_time, 7) <= m and exit_time <= cut
  ),
  start as (
    select mem.k, greatest(1, mem.start_balance + coalesce(sum(c.pnl) filter (where left(c.exit_time, 7) < m), 0)) as bal
    from mem left join closed c on c.k = mem.k
    group by mem.k, mem.start_balance
  ),
  run as (
    select c.*, left(c.exit_time, 10) as day, s.bal,
           sum(c.pnl) over w as cum, row_number() over w as n_at, count(*) over (partition by c.k) as n
    from closed c join start s on s.k = c.k
    where left(c.exit_time, 7) = m
    window w as (partition by c.k order by c.exit_time, c.symbol rows between unbounded preceding and current row)
  ),
  peaked as (
    select r.*, greatest(0, max(r.cum) over (partition by r.k order by r.n_at rows between unbounded preceding and current row)) as peak
    from run r
  ),
  agg as (
    select k, count(*) as trades, count(distinct day) as days, coalesce(sum(pnl), 0) as total,
           count(*) filter (where pnl > 0) as wins, coalesce(max(pnl) filter (where pnl > 0), 0) as best,
           max(((peak - cum) / (bal + peak)) * 100) as dd,
           jsonb_agg(round((cum / bal * 100)::numeric, 2) order by n_at) filter (where n <= 40 or n_at = n or (n_at - 1) % ceil(n / 40.0) = 0) as curve
    from peaked group by k
  ),
  syms as (
    select k, jsonb_agg(jsonb_build_object('symbol', symbol, 'trades', c) order by c desc, symbol) as assets
    from (select k, symbol, count(*) as c from run group by k, symbol) x group by k
  )
  select m, mem.account_id, mem.user_id, mem.public_id, mem.name, mem.hero, mem.country, mem.city, mem.kind,
         case when s.bal < 500 then 'micro' when s.bal < 5000 then 'small' when s.bal < 50000 then 'medium' else 'large' end,
         mem.verified,
         round(coalesce(g.total, 0) / s.bal * 100, 2), round(coalesce(g.dd, 0), 2),
         (case when coalesce(g.trades, 0) > 0 then round(g.wins * 100.0 / g.trades) else 0 end)::integer,
         coalesce(g.trades, 0)::integer, coalesce(g.days, 0)::integer,
         case when coalesce(g.total, 0) > 0 then round(g.best / g.total * 100, 2) else 0 end,
         coalesce(y.assets, '[]'::jsonb), coalesce(g.curve, '[]'::jsonb),
         null::integer, now(), mem.sample, mem.max_risk, null::integer
  from mem
  join start s on s.k = mem.k
  left join agg g on g.k = mem.k
  left join syms y on y.k = mem.k;
$$;

-- the ranking of a set of rows, per kind: only entries that keep every rule; a tie goes to the smaller drawdown.
-- In a kind with 4 or more real traders the samples are left out (the views hide them there too).
create or replace function public.league_ranked(rows_in public.league_entries[])
returns table (public_id text, rk integer)
language sql immutable as $$
  with r as (select * from unnest(rows_in)),
  open as (select kind from r where not sample group by kind having count(*) >= 4)
  select public_id, (row_number() over (partition by kind order by return_pct desc, max_dd asc))::integer
  from r
  where verified and trades >= 10 and days >= 5 and max_dd <= 20 and not (return_pct > 0 and best_share > 50)
    and coalesce(max_risk, 0) <= 10
    and not (sample and kind in (select kind from open));
$$;

create or replace function public.league_compute(m text, only_samples boolean default false) returns void
language plpgsql security definer set search_path = public as $$
declare
  now_t   timestamp := timezone('Africa/Tunis', now());
  cut     text := to_char(timezone('Africa/Tunis', now()), 'YYYY-MM-DD"T"HH24:MI:SS');
  cut_wk  text := to_char(timezone('Africa/Tunis', now()) - interval '7 days', 'YYYY-MM-DD"T"HH24:MI:SS');
  cur_rows public.league_entries[];
  wk_rows  public.league_entries[];
begin
  if only_samples then delete from league_entries where month = m and sample;
  else delete from league_entries where month = m; end if;

  select array_agg(r) into cur_rows from league_rows(m, cut, only_samples) r;
  if cur_rows is null then return; end if;
  insert into league_entries select * from unnest(cur_rows);

  update league_entries e set rank = x.rk from league_ranked(cur_rows) x where e.month = m and e.public_id = x.public_id;

  -- a week ago, only when that moment is still inside this month (and the month is the current one)
  if left(cut_wk, 7) = m and to_char(now_t, 'YYYY-MM') = m then
    select array_agg(r) into wk_rows from league_rows(m, cut_wk, only_samples) r;
    if wk_rows is not null then
      update league_entries e set prev_rank = x.rk from league_ranked(wk_rows) x where e.month = m and e.public_id = x.public_id;
    end if;
  end if;
end $$;

-- the views carry prev_rank too
drop view if exists public.league_board;
drop view if exists public.league_past;
create view public.league_board as
  select e.month, e.public_id, e.name, e.hero, e.country, e.city, e.kind, e.size, e.verified, e.return_pct, e.max_dd, e.win_rate,
         e.trades, e.days, e.best_share, e.assets, e.curve, e.rank, e.updated_at, (e.user_id = auth.uid()) as me, e.sample, e.max_risk,
         e.prev_rank
  from public.league_entries e
  where not e.sample
     or (select count(*) from public.league_entries r where r.month = e.month and r.kind = e.kind and not r.sample) < 4;
create view public.league_past as
  select e.month, e.public_id, e.name, e.hero, e.country, e.city, e.kind, e.size, e.verified, e.return_pct, e.max_dd, e.win_rate,
         e.trades, e.days, e.best_share, e.assets, e.curve, e.rank, e.updated_at, (e.user_id = auth.uid()) as me, e.sample, e.max_risk,
         e.prev_rank
  from public.league_history e
  where not e.sample
     or (select count(*) from public.league_entries r
         where r.month = to_char(timezone('Africa/Tunis', now()), 'YYYY-MM') and r.kind = e.kind and not r.sample) < 4;

revoke all on public.league_board, public.league_past from anon;
grant select on public.league_board, public.league_past to authenticated;
revoke execute on function public.league_rows(text, text, boolean), public.league_compute(text, boolean) from public, anon, authenticated;

-- compute now, so the arrows show right away
select public.league_refresh();
