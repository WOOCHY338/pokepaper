-- 포켓페이퍼: Supabase → SQL Editor → 붙여넣고 Run (한 번만).
-- 계정은 찬찬배틀과 분리됨: 포켓페이퍼 계정 이메일은 '...@pokepaper.app' 으로 끝나고,
-- 닉네임은 pokepaper_profiles 에만 들어감 (찬찬배틀 profiles 에는 안 생김).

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

-- ── 가입 트리거: 포켓페이퍼 계정이면 pokepaper_profiles, 아니면 기존 찬찬배틀 profiles (원래 동작 그대로) ──
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.email like '%@pokepaper.app' then
    insert into public.pokepaper_profiles (id, nickname) values (new.id, new.raw_user_meta_data->>'nickname');
  else
    insert into public.profiles (id, nickname) values (new.id, new.raw_user_meta_data->>'nickname');
  end if;
  return new;
end $$;
