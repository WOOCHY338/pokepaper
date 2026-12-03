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
