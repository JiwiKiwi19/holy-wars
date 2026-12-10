create table public.wars (
  id text primary key,
  title text not null,
  left_label text not null,
  right_label text not null,
  left_total bigint not null default 0,
  right_total bigint not null default 0
);

insert into public.wars (id, title, left_label, right_label) values
  ('tabs-spaces', 'Tabs vs Spaces', 'Tabs', 'Spaces'),
  ('vim-emacs', 'Vim vs Emacs', 'Vim', 'Emacs'),
  ('light-dark', 'Light vs Dark mode', 'Light', 'Dark'),
  ('react-vue', 'React vs Vue', 'React', 'Vue');

alter table public.wars enable row level security;

create policy "wars are readable by everyone"
  on public.wars for select
  to anon, authenticated
  using (true);

create or replace function public.add_taps(p_war text, p_side text, p_n int)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  n int := greatest(0, least(40, coalesce(p_n, 0)));
begin
  if p_side = 'left' then
    update public.wars set left_total = left_total + n where id = p_war;
  elsif p_side = 'right' then
    update public.wars set right_total = right_total + n where id = p_war;
  else
    raise exception 'invalid side: %', p_side;
  end if;
end;
$$;

grant execute on function public.add_taps(text, text, int) to anon, authenticated;
