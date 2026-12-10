-- Periodic verdicts: every 3 minutes pg_cron closes a round per war.
create extension if not exists pg_cron;

alter table public.wars
  add column if not exists snap_left bigint not null default 0,
  add column if not exists snap_right bigint not null default 0;

create table if not exists public.verdicts (
  id bigint generated always as identity primary key,
  war_id text not null references public.wars(id),
  winner_side text not null check (winner_side in ('left','right')),
  left_delta bigint not null,
  right_delta bigint not null,
  created_at timestamptz not null default now()
);

alter table public.verdicts enable row level security;
drop policy if exists verdicts_read on public.verdicts;
create policy verdicts_read on public.verdicts for select to anon, authenticated using (true);

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'verdicts'
  ) then
    alter publication supabase_realtime add table public.verdicts;
  end if;
end $$;

create or replace function public.close_verdicts()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  w record;
  dl bigint;
  dr bigint;
begin
  for w in select id, left_total, right_total, snap_left, snap_right from public.wars for update loop
    dl := w.left_total - w.snap_left;
    dr := w.right_total - w.snap_right;
    if dl + dr >= 10 and dl <> dr then
      insert into public.verdicts (war_id, winner_side, left_delta, right_delta)
      values (w.id, case when dl > dr then 'left' else 'right' end, dl, dr);
    end if;
    update public.wars set snap_left = w.left_total, snap_right = w.right_total where id = w.id;
  end loop;
end;
$$;

revoke all on function public.close_verdicts() from public, anon, authenticated;

create or replace function public.verdict_tally()
returns table(war_id text, left_wins bigint, right_wins bigint)
language sql
stable
security definer
set search_path = public
as $$
  select w.id,
         count(v.id) filter (where v.winner_side = 'left'),
         count(v.id) filter (where v.winner_side = 'right')
  from public.wars w
  left join public.verdicts v on v.war_id = w.id
  group by w.id
$$;

revoke all on function public.verdict_tally() from public;
grant execute on function public.verdict_tally() to anon, authenticated;

do $$
begin
  if exists (select 1 from cron.job where jobname = 'holy-wars-verdicts') then
    perform cron.unschedule('holy-wars-verdicts');
  end if;
end $$;
select cron.schedule('holy-wars-verdicts', '*/3 * * * *', 'select public.close_verdicts()');
