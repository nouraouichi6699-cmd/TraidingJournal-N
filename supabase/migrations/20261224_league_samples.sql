-- TRAIDERS LEAGUE: sample traders (needs 20261223_league.sql first).
--
-- Run once in the Supabase SQL editor, after the league migration. Safe to run again: it rebuilds the samples.
-- Undo: delete from public.league_entries where sample; delete from public.league_history where sample;
--       drop table if exists public.league_sample_trades, public.league_samples;
--
-- What it does
--  * 30 sample traders per kind of account (live / prop / demo), each with a balance, a skill and a risk per trade,
--    a home city, and real generated trades: symbols, times on weekdays, wins and losses. A few are made to break a
--    rule on purpose (too few trades, one lucky trade, too much risk), like real traders do.
--  * Their trades go through the very same nightly calculation as real members, so the example shows exactly what
--    the league computes. The current month's trades are dated over the whole month, and only the ones already past
--    count: the table moves every day.
--  * Six past months are generated too, so the podiums and the hall of legends have a history.
--  * They are marked "sample" and disappear by themselves, from this month and from the history, once a kind has
--    4 real traders. They never count toward the 4.

-- ---------------------------------------------------------------- entries can now be samples
alter table public.league_entries add column if not exists sample boolean not null default false;
alter table public.league_entries add column if not exists max_risk numeric;
alter table public.league_entries drop constraint if exists league_entries_pkey;
alter table public.league_entries alter column account_id drop not null, alter column user_id drop not null;
alter table public.league_entries add primary key (month, public_id);

alter table public.league_history add column if not exists sample boolean not null default false;
alter table public.league_history add column if not exists max_risk numeric;
alter table public.league_history drop constraint if exists league_history_pkey;
alter table public.league_history alter column account_id drop not null, alter column user_id drop not null;
alter table public.league_history add primary key (month, public_id);

-- ---------------------------------------------------------------- the sample traders and their trades
create table if not exists public.league_samples (
  id            text primary key,          -- 'live-07'
  kind          text not null check (kind in ('live', 'prop', 'demo')),
  name          text not null,
  hero          text not null,
  country       text,
  city          text,
  start_balance numeric not null,
  skill         numeric not null,          -- 0..1: wins more often and lets winners run longer
  risk          numeric not null,          -- % of the balance lost on a losing trade
  verified      boolean not null
);
create table if not exists public.league_sample_trades (
  sample_id text not null references public.league_samples(id) on delete cascade,
  symbol    text not null,
  pnl       numeric not null,
  exit_time text not null                  -- 'YYYY-MM-DDTHH:MI:SS', Tunis time, like the journal
);
create index if not exists league_sample_trades_idx on public.league_sample_trades (sample_id, exit_time);
alter table public.league_samples enable row level security;
alter table public.league_sample_trades enable row level security;
revoke all on public.league_samples, public.league_sample_trades from anon, authenticated;

-- one month of trades for every sample trader (once per month; the same every time for the same trader and month)
create or replace function public.league_samples_month(m text) returns void
language plpgsql security definer set search_path = public as $$
declare
  s record; bal numeric; n int; k int; tries int; d date; p numeric; win boolean; style text; r numeric;
  first date := to_date(m || '-01', 'YYYY-MM-DD');
  days int := extract(day from (to_date(m || '-01', 'YYYY-MM-DD') + interval '1 month - 1 day'))::int;
  syms text[] := array['XAUUSD', 'EURUSD', 'NAS100', 'GBPUSD', 'US30', 'USDJPY', 'BTCUSD', 'GBPJPY', 'XAGUSD', 'GER40'];
begin
  if exists (select 1 from league_sample_trades where left(exit_time, 7) = m) then return; end if;
  for s in select * from league_samples order by id loop
    perform setseed((abs(hashtext(s.id || '|' || m)) % 1000000) / 1000000.0);
    bal := greatest(s.start_balance * 0.3,
                    s.start_balance + coalesce((select sum(pnl) from league_sample_trades where sample_id = s.id and left(exit_time, 7) < m), 0));
    r := random();
    style := case when r < 0.07 then 'few' when r < 0.13 then 'lucky' when r < 0.18 then 'wild' else 'normal' end;
    n := case style when 'few' then 3 + floor(random() * 6)::int else 12 + floor(random() * 40)::int end;
    for k in 1..n loop
      tries := 0;
      loop  -- a weekday of the month
        d := first + floor(random() * days)::int;
        tries := tries + 1;
        exit when extract(isodow from d) < 6 or tries > 6;
      end loop;
      win := random() < 0.35 + s.skill * 0.18;
      p := bal * (case style when 'wild' then s.risk * 3.5 else s.risk end) / 100
             * case when win then 0.6 + random() * (0.8 + s.skill * 1.1) else -(0.6 + random() * 0.45) end;
      if style = 'lucky' and k = 1 then p := bal * s.risk / 100 * (9 + random() * 6); end if;
      insert into league_sample_trades values (
        s.id,
        syms[1 + (abs(hashtext(s.id)) + floor(random() * random() * 4)::int) % array_length(syms, 1)],  -- 1 to 4 favourite symbols
        round(p, 2),
        to_char(d, 'YYYY-MM-DD') || 'T' || lpad((7 + floor(random() * 13))::int::text, 2, '0') || ':' || lpad(floor(random() * 60)::int::text, 2, '0') || ':00');
      bal := bal + p;
    end loop;
  end loop;
end $$;

-- (re)build the sample traders: n per kind, six past months and this one
create or replace function public.league_samples_seed(n int default 30) returns void
language plpgsql security definer set search_path = public as $$
declare
  kinds text[] := array['live', 'prop', 'demo'];
  names text[] := array['FalconX', 'NightOwl', 'Zen_Trader', 'GoldRanger', 'PipHunter', 'SilentWolf', 'AtlasFX', 'Nomad', 'LastHope',
    'Kairos', 'BlueLion', 'Sahara', 'Medina', 'Carthage', 'Orion', 'Vega', 'Rook', 'Tide', 'Ember', 'Echo', 'Saber', 'Jasmine', 'Hannibal',
    'Olive', 'Djerba', 'Kelibia', 'Sirocco', 'Phoenix', 'Granite', 'Maple', 'Cobalt', 'Onyx', 'Quartz', 'Raven', 'Summit', 'Delta', 'Monk',
    'Comet', 'Nova', 'Harbor', 'Lynx', 'Pine', 'Storm', 'Ivory', 'Bishop', 'Cedar', 'Dune', 'Flint', 'Gale', 'Haze', 'Iris', 'Jade', 'Karma',
    'Lotus', 'Mirage', 'Nile', 'Opal', 'Prism', 'Quill', 'Atlas'];
  places text[][] := array[['tn','Tunis'],['tn','Sfax'],['tn','Sousse'],['tn','Bizerte'],['fr','Paris'],['fr','Lyon'],['fr','Marseille'],
    ['ma','Casablanca'],['ma','Rabat'],['dz','Algiers'],['dz','Oran'],['eg','Cairo'],['sa','Riyadh'],['ae','Dubai'],['qa','Doha'],
    ['gb','London'],['de','Berlin'],['es','Madrid'],['it','Milan'],['be','Brussels'],['tr','Istanbul'],['us','New York'],['ca','Montreal'],
    ['br','São Paulo'],['ng','Lagos'],['za','Johannesburg'],['in','Mumbai'],['jp','Tokyo'],['sg','Singapore'],['au','Sydney']];
  heroes text[] := array['savage', 'rogue', 'warrior', 'sniper', 'tank', 'healer', 'mage', 'assassin'];
  props numeric[] := array[10000, 25000, 50000, 100000, 200000];
  cur text := to_char(timezone('Africa/Tunis', now()), 'YYYY-MM');
  k int; i int; pl int; m text; id text;
begin
  delete from league_entries where sample;
  delete from league_history where sample;
  delete from league_samples;   -- their trades go with them
  perform setseed(0.4242);
  for k in 1..3 loop
    for i in 1..n loop
      id := kinds[k] || '-' || lpad(i::text, 2, '0');
      pl := 1 + floor(random() * array_length(places, 1))::int;
      insert into league_samples values (
        id, kinds[k],
        names[1 + ((i - 1) * 7 + (k - 1) * 19) % array_length(names, 1)],
        heroes[1 + floor(random() * 8)::int],
        places[pl][1], places[pl][2],
        case kinds[k]
          when 'live' then round(exp(ln(300) + random() * (ln(25000) - ln(300))))
          when 'prop' then props[1 + floor(random() * 5)::int]
          else round(exp(ln(5000) + random() * (ln(100000) - ln(5000)))) end,
        round(power(random(), 0.8)::numeric, 3),
        round((case kinds[k] when 'prop' then 0.35 + random() * 0.9 when 'demo' then 0.5 + random() * 1.5 else 0.4 + random() * 1.2 end)::numeric, 2),
        random() > 0.05);
    end loop;
  end loop;
  -- six past months, oldest first (each month's balance follows from the one before), kept as final tables
  for i in reverse 6..1 loop
    m := to_char(timezone('Africa/Tunis', now()) - make_interval(months => i), 'YYYY-MM');
    perform league_samples_month(m);
    perform league_compute(m, true);
    insert into league_history select * from league_entries where month = m and sample on conflict do nothing;
    delete from league_entries where month = m and sample;
  end loop;
  perform league_samples_month(cur);
  perform league_compute(cur);
end $$;

-- ---------------------------------------------------------------- the calculation, now over members and samples
drop function if exists public.league_compute(text);
create or replace function public.league_compute(m text, only_samples boolean default false) returns void
language plpgsql security definer set search_path = public as $$
declare
  cut text := to_char(timezone('Africa/Tunis', now()), 'YYYY-MM-DD"T"HH24:MI:SS');  -- sample trades dated later do not count yet
begin
  if only_samples then delete from league_entries where month = m and sample;
  else delete from league_entries where month = m; end if;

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
      and left(t.exit_time, 7) <= m
    union all
    select sample_id, symbol, pnl, exit_time from league_sample_trades where left(exit_time, 7) <= m and exit_time <= cut
  ),
  start as (   -- the balance the month started with: the start balance plus every trade before the month
    select mem.k, greatest(1, mem.start_balance + coalesce(sum(c.pnl) filter (where left(c.exit_time, 7) < m), 0)) as bal
    from mem left join closed c on c.k = mem.k
    group by mem.k, mem.start_balance
  ),
  run as (     -- the month's trades in order, with the running profit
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
  insert into league_entries (month, account_id, user_id, public_id, name, hero, country, city, kind, size, verified,
                              return_pct, max_dd, win_rate, trades, days, best_share, assets, curve, sample, max_risk)
  select m, mem.account_id, mem.user_id, mem.public_id, mem.name, mem.hero, mem.country, mem.city, mem.kind,
         case when s.bal < 500 then 'micro' when s.bal < 5000 then 'small' when s.bal < 50000 then 'medium' else 'large' end,
         mem.verified,
         round(coalesce(g.total, 0) / s.bal * 100, 2), round(coalesce(g.dd, 0), 2),
         case when coalesce(g.trades, 0) > 0 then round(g.wins * 100.0 / g.trades) else 0 end,
         coalesce(g.trades, 0), coalesce(g.days, 0),
         case when coalesce(g.total, 0) > 0 then round(g.best / g.total * 100, 2) else 0 end,
         coalesce(y.assets, '[]'::jsonb), coalesce(g.curve, '[]'::jsonb), mem.sample, mem.max_risk
  from mem
  join start s on s.k = mem.k
  left join agg g on g.k = mem.k
  left join syms y on y.k = mem.k;

  -- the ranking, per kind: only entries that keep every rule; a tie goes to the smaller drawdown
  update league_entries e set rank = r.rk
  from (
    select public_id, row_number() over (partition by kind order by return_pct desc, max_dd asc) as rk
    from league_entries
    where month = m and verified and trades >= 10 and days >= 5 and max_dd <= 20 and not (return_pct > 0 and best_share > 50)
      and coalesce(max_risk, 0) <= 10
  ) r
  where e.month = m and e.public_id = r.public_id;
end $$;

-- the nightly job: new month's sample trades, last month's final table, then this month
create or replace function public.league_refresh() returns void
language plpgsql security definer set search_path = public as $$
declare
  cur  text := to_char(timezone('Africa/Tunis', now()), 'YYYY-MM');
  prev text := to_char(timezone('Africa/Tunis', now()) - interval '1 month', 'YYYY-MM');
begin
  perform league_samples_month(cur);
  if not exists (select 1 from league_history where month = prev and not sample) and exists (select 1 from league_members) then
    perform league_compute(prev);
    insert into league_history select * from league_entries where month = prev on conflict do nothing;
  elsif not exists (select 1 from league_history where month = prev) and exists (select 1 from league_samples) then
    perform league_compute(prev, true);
    insert into league_history select * from league_entries where month = prev and sample on conflict do nothing;
  end if;
  delete from league_entries where month <> cur;
  perform league_compute(cur);
end $$;

-- ---------------------------------------------------------------- the views: samples only while a kind has fewer than 4 real traders
drop view if exists public.league_board;
drop view if exists public.league_past;
create view public.league_board as
  select e.month, e.public_id, e.name, e.hero, e.country, e.city, e.kind, e.size, e.verified, e.return_pct, e.max_dd, e.win_rate,
         e.trades, e.days, e.best_share, e.assets, e.curve, e.rank, e.updated_at, (e.user_id = auth.uid()) as me, e.sample, e.max_risk
  from public.league_entries e
  where not e.sample
     or (select count(*) from public.league_entries r where r.month = e.month and r.kind = e.kind and not r.sample) < 4;
create view public.league_past as
  select e.month, e.public_id, e.name, e.hero, e.country, e.city, e.kind, e.size, e.verified, e.return_pct, e.max_dd, e.win_rate,
         e.trades, e.days, e.best_share, e.assets, e.curve, e.rank, e.updated_at, (e.user_id = auth.uid()) as me, e.sample, e.max_risk
  from public.league_history e
  where not e.sample
     or (select count(*) from public.league_entries r
         where r.month = to_char(timezone('Africa/Tunis', now()), 'YYYY-MM') and r.kind = e.kind and not r.sample) < 4;

revoke all on public.league_board, public.league_past from anon;
grant select on public.league_board, public.league_past to authenticated;
revoke execute on function public.league_compute(text, boolean), public.league_samples_month(text), public.league_samples_seed(int)
  from public, anon, authenticated;

-- ---------------------------------------------------------------- build them now
select public.league_samples_seed(30);
