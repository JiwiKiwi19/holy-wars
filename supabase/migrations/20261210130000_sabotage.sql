alter table public.players
  add column freezes_used int not null default 0,
  add column last_freeze_at timestamptz;

create table public.events (
  id bigint generated always as identity primary key,
  war_id text not null references public.wars(id),
  kind text not null check (kind in ('freeze')),
  actor_id uuid not null,
  actor_nick text not null,
  actor_side text not null check (actor_side in ('left','right')),
  target_side text not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

alter table public.events enable row level security;
create policy "events readable" on public.events for select to anon, authenticated using (true);

alter publication supabase_realtime add table public.events;

create function public.my_charge()
returns int
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select (floor(coalesce((select sum(taps) from public.player_stats where user_id = auth.uid()), 0) / 100))::int - p.freezes_used
       from public.players p where p.id = auth.uid()),
    0)
$$;

revoke all on function public.my_charge() from public, anon;
grant execute on function public.my_charge() to authenticated;

create function public.use_freeze(p_war text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  pl public.players%rowtype;
  my_side text;
  total bigint;
  exp timestamptz := now() + interval '3 seconds';
begin
  if uid is null then raise exception 'auth required'; end if;
  select * into pl from public.players where id = uid for update;
  if not found then raise exception 'no charge'; end if;
  select coalesce(sum(taps), 0) into total from public.player_stats where user_id = uid;
  if floor(total / 100)::int - pl.freezes_used < 1 then raise exception 'no charge'; end if;
  if pl.last_freeze_at is not null and now() - pl.last_freeze_at < interval '10 seconds' then
    raise exception 'cooldown';
  end if;
  select side into my_side from public.player_stats where user_id = uid and war_id = p_war;
  if my_side is null then raise exception 'join this war first'; end if;

  insert into public.events (war_id, kind, actor_id, actor_nick, actor_side, target_side, expires_at)
  values (p_war, 'freeze', uid, pl.nickname, my_side,
          case my_side when 'left' then 'right' else 'left' end, exp);
  update public.players set freezes_used = freezes_used + 1, last_freeze_at = now() where id = uid;
  return jsonb_build_object('expires_at', exp);
end;
$$;

revoke all on function public.use_freeze(text) from public, anon;
grant execute on function public.use_freeze(text) to authenticated;
