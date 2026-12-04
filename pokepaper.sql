-- 포켓페이퍼 (찬찬배틀 Supabase 프로젝트 mqdzetyhwltrjvwhkpty에 같이 둠): SQL Editor → New query → 전체 붙여넣고 Run (여러 번 실행해도 안전).

-- ── 닉네임 (중복 금지) ──
create table if not exists public.pokepaper_profiles (
  id uuid primary key references auth.users on delete cascade,
  nickname text unique not null check (char_length(nickname) between 1 and 12),
  created_at timestamptz not null default now()
);
alter table public.pokepaper_profiles enable row level security;
drop policy if exists "pp profiles readable" on public.pokepaper_profiles;
create policy "pp profiles readable" on public.pokepaper_profiles for select using (true);

-- ── 저장 데이터 (본인만 읽기/쓰기) ──
create table if not exists public.pokepaper_saves (
  user_id uuid primary key references auth.users on delete cascade,
  data jsonb not null default '{}'::jsonb check (pg_column_size(data) < 1000000),
  updated_at timestamptz not null default now()
);
alter table public.pokepaper_saves enable row level security;
drop policy if exists "pp own select" on public.pokepaper_saves;
create policy "pp own select" on public.pokepaper_saves for select to authenticated using (user_id = auth.uid());
drop policy if exists "pp own insert" on public.pokepaper_saves;
create policy "pp own insert" on public.pokepaper_saves for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "pp own update" on public.pokepaper_saves;
create policy "pp own update" on public.pokepaper_saves for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ── 가입하면 닉네임 자동 등록 (닉네임이 겹치면 가입 실패 → 게임에서 '이미 있는 닉네임이에요') ──
create or replace function public.pp_handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  -- 같은 프로젝트를 찬찬배틀과 같이 쓰므로 포켓페이퍼 가입(@pokepaper.app)만 처리
  if new.email like '%@pokepaper.app' then
    insert into public.pokepaper_profiles (id, nickname) values (new.id, new.raw_user_meta_data->>'nickname');
  end if;
  return new;
end $$;
drop trigger if exists pp_on_auth_user_created on auth.users;
create trigger pp_on_auth_user_created after insert on auth.users
  for each row execute function public.pp_handle_new_user();

-- ── 운영자(관리자) 판정: 닉네임 목록 (ui.html의 ADMIN_NICKS와 같게 유지) ──
create or replace function public.pp_is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.pokepaper_profiles where id = auth.uid() and lower(nickname) in ('김네모', 'ssibsong'));
$$;
grant execute on function public.pp_is_admin() to authenticated;

-- ── 선물함: 운영자가 넣고, 받는 사람(닉네임)이 읽고 지움 (게임이 받으면서 지움) ──
create table if not exists public.pokepaper_gifts (
  id bigserial primary key,
  to_nick text not null,
  kind text not null check (kind in ('mon', 'coins', 'item')),
  payload jsonb not null default '{}'::jsonb,
  from_nick text,
  created_at timestamptz not null default now()
);
alter table public.pokepaper_gifts enable row level security;
drop policy if exists "pp gifts mine" on public.pokepaper_gifts;
create policy "pp gifts mine" on public.pokepaper_gifts for select to authenticated
  using (to_nick = (select nickname from public.pokepaper_profiles where id = auth.uid()) or public.pp_is_admin());
drop policy if exists "pp gifts take" on public.pokepaper_gifts;
create policy "pp gifts take" on public.pokepaper_gifts for delete to authenticated
  using (to_nick = (select nickname from public.pokepaper_profiles where id = auth.uid()));
drop policy if exists "pp gifts admin insert" on public.pokepaper_gifts;
create policy "pp gifts admin insert" on public.pokepaper_gifts for insert to authenticated with check (public.pp_is_admin());

-- ============ 포켓리그 (팀 3개, 매일 19~21시 한국 시간, 주간 1등 팀 보상) ============
create table if not exists public.pokepaper_league_members (
  user_id uuid primary key references auth.users(id) on delete cascade,
  team text not null check (team in ('crayon', 'pencil', 'origami')),
  joined_at timestamptz not null default now()
);
alter table public.pokepaper_league_members enable row level security;
drop policy if exists "pp league members read" on public.pokepaper_league_members;
create policy "pp league members read" on public.pokepaper_league_members for select using (true);
drop policy if exists "pp league members join" on public.pokepaper_league_members;
create policy "pp league members join" on public.pokepaper_league_members for insert to authenticated with check (user_id = auth.uid());

create table if not exists public.pokepaper_league_points (
  user_id uuid not null references auth.users(id) on delete cascade,
  week date not null,
  team text not null,
  points int not null default 0,
  games int not null default 0,
  wins int not null default 0,
  primary key (user_id, week)
);
alter table public.pokepaper_league_points enable row level security;
drop policy if exists "pp league points read" on public.pokepaper_league_points;
create policy "pp league points read" on public.pokepaper_league_points for select using (true);

-- 이번 주(한국 시간 월요일 시작)
create or replace function public.pp_league_week(ts timestamptz default now()) returns date
language sql stable as $$ select date_trunc('week', ts at time zone 'Asia/Seoul')::date $$;

-- 리그전 결과 올리기: 19:00~20:59(한국 시간)만, 승 30점 / 패 10점, 한 주 60판까지
create or replace function public.pp_league_report(p_win boolean) returns json
language plpgsql security definer set search_path = public as $$
declare t text; h int; wk date; g int; pts int;
begin
  if auth.uid() is null then return json_build_object('ok', false, 'reason', 'login'); end if;
  select team into t from pokepaper_league_members where user_id = auth.uid();
  if t is null then return json_build_object('ok', false, 'reason', 'team'); end if;
  h := extract(hour from now() at time zone 'Asia/Seoul');
  if h < 19 or h >= 21 then return json_build_object('ok', false, 'reason', 'closed'); end if;
  wk := pp_league_week();
  select games into g from pokepaper_league_points where user_id = auth.uid() and week = wk;
  if coalesce(g, 0) >= 60 then return json_build_object('ok', false, 'reason', 'cap'); end if;
  pts := case when p_win then 30 else 10 end;
  insert into pokepaper_league_points (user_id, week, team, points, games, wins)
  values (auth.uid(), wk, t, pts, 1, case when p_win then 1 else 0 end)
  on conflict (user_id, week) do update set points = pokepaper_league_points.points + excluded.points,
    games = pokepaper_league_points.games + 1, wins = pokepaper_league_points.wins + excluded.wins;
  return json_build_object('ok', true, 'points', pts, 'team', t);
end $$;

-- 팀 순위 (주 생략 = 이번 주)
create or replace function public.pp_league_standings(p_week date default null)
returns table (team text, points bigint, players bigint, members bigint)
language sql stable security definer set search_path = public as $$
  select t.team, coalesce(sum(p.points), 0)::bigint, count(p.user_id)::bigint,
    (select count(*) from pokepaper_league_members m where m.team = t.team)::bigint
  from (values ('crayon'), ('pencil'), ('origami')) as t(team)
  left join pokepaper_league_points p on p.team = t.team and p.week = coalesce(p_week, pp_league_week())
  group by t.team order by 2 desc, 1
$$;

-- 이번 주 개인 TOP 3
create or replace function public.pp_league_top(p_week date default null)
returns table (nickname text, team text, points int, wins int, games int)
language sql stable security definer set search_path = public as $$
  select coalesce(pr.nickname, '???'), p.team, p.points, p.wins, p.games
  from pokepaper_league_points p left join pokepaper_profiles pr on pr.id = p.user_id
  where p.week = coalesce(p_week, pp_league_week())
  order by p.points desc, p.wins desc limit 3
$$;

grant execute on function public.pp_league_week(timestamptz) to anon, authenticated;
grant execute on function public.pp_league_report(boolean) to authenticated;
grant execute on function public.pp_league_standings(date) to anon, authenticated;
grant execute on function public.pp_league_top(date) to anon, authenticated;
select 'league ok' as result;
