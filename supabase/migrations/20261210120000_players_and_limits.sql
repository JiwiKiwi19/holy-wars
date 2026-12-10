create table public.players (
  id uuid primary key references auth.users on delete cascade,
  nickname text not null check (char_length(nickname) between 1 and 16),
  flagged boolean not null default false,
  last_tap_at timestamptz,
  created_at timestamptz default now()
);

create table public.player_stats (
  user_id uuid references public.players(id) on delete cascade,
  war_id text references public.wars(id),
  side text check (side in ('left','right')),
  taps bigint not null default 0,
  primary key (user_id, war_id)
);

alter table public.players enable row level security;
alter table public.player_stats enable row level security;

create policy "players readable" on public.players for select to anon, authenticated using (true);
create policy "player_stats readable" on public.player_stats for select to anon, authenticated using (true);

create or replace function public.set_nickname(p_nick text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  nick text;
begin
  if auth.uid() is null then raise exception 'auth required'; end if;
  nick := btrim(regexp_replace(coalesce(p_nick, ''), '[[:cntrl:]]', '', 'g'));
  if char_length(nick) < 1 or char_length(nick) > 16 then
    raise exception 'nickname must be 1-16 characters';
  end if;
  insert into public.players (id, nickname) values (auth.uid(), nick)
  on conflict (id) do update set nickname = excluded.nickname;
end;
$$;

revoke all on function public.set_nickname(text) from public, anon;
grant execute on function public.set_nickname(text) to authenticated;

drop function if exists public.add_taps(text, text, int);

create function public.add_taps(p_war text, p_side text, p_n int)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  last_at timestamptz;
  req int := greatest(0, coalesce(p_n, 0));
  allowed int;
  accepted int;
  was_flagged boolean := false;
begin
  if uid is null then raise exception 'auth required'; end if;
  if p_side is null or p_side not in ('left','right') then
    raise exception 'invalid side: %', p_side;
  end if;
  if not exists (select 1 from public.wars where id = p_war) then
    raise exception 'unknown war: %', p_war;
  end if;

  insert into public.players (id, nickname) values (uid, 'Player') on conflict (id) do nothing;
  -- row lock serializes concurrent calls from the same user
  select last_tap_at into last_at from public.players where id = uid for update;

  allowed := least(
    req,
    floor(15 * greatest(least(extract(epoch from now() - coalesce(last_at, now() - interval '2 seconds')), 10), 0.5))::int,
    150
  );
  accepted := allowed;
  if req > allowed then was_flagged := true; end if;

  update public.players
    set last_tap_at = now(), flagged = flagged or was_flagged
    where id = uid;

  if accepted > 0 then
    if p_side = 'left' then
      update public.wars set left_total = left_total + accepted where id = p_war;
    else
      update public.wars set right_total = right_total + accepted where id = p_war;
    end if;
    insert into public.player_stats (user_id, war_id, side, taps)
      values (uid, p_war, p_side, accepted)
      on conflict (user_id, war_id) do update
        set taps = player_stats.taps + accepted, side = excluded.side;
  end if;

  return jsonb_build_object(
    'accepted', accepted,
    'flagged', (select flagged from public.players where id = uid)
  );
end;
$$;

revoke all on function public.add_taps(text, text, int) from public, anon;
grant execute on function public.add_taps(text, text, int) to authenticated;

create function public.leaderboard(p_war text, p_limit int default 50)
returns table(nickname text, side text, taps bigint, flagged boolean, is_me boolean)
language sql
stable
security definer
set search_path = public
as $$
  select p.nickname, s.side, s.taps, p.flagged, (s.user_id = auth.uid()) as is_me
  from public.player_stats s
  join public.players p on p.id = s.user_id
  where s.war_id = p_war
  order by s.taps desc
  limit least(greatest(coalesce(p_limit, 50), 1), 100)
$$;

grant execute on function public.leaderboard(text, int) to anon, authenticated;
