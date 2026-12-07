-- BapBan Supabase Schema (Public-Repo Safe RLS)
-- Clients can only READ (SELECT) & subscribe to Realtime.
-- All WRITES (INSERT/UPDATE/DELETE) are validated and executed via Next.js Server API Routes using SUPABASE_SERVICE_ROLE_KEY.

create extension if not exists pgcrypto;

-- 1. Office default settings
create table if not exists public.office_settings (
  id text primary key default 'default',
  office_name text not null default '강남역',
  address text not null default '서울 강남구 강남대로 396',
  x double precision not null default 127.027621,
  y double precision not null default 37.497942,
  radius integer not null default 1000,
  updated_at timestamptz not null default now()
);

insert into public.office_settings (id, office_name, address, x, y, radius)
values ('default', '강남역', '서울 강남구 강남대로 396', 127.027621, 37.497942, 1000)
on conflict (id) do nothing;

-- 2. Permanently hidden (blacklisted) restaurants
create table if not exists public.hidden_restaurants (
  kakao_id text primary key,
  name text not null,
  hidden_by text not null default '팀원',
  created_at timestamptz not null default now()
);

-- 3. Lunch history
create table if not exists public.lunch_history (
  id uuid primary key default gen_random_uuid(),
  room_code text not null,
  restaurant_id text not null,
  restaurant_name text not null,
  category text not null default '기타',
  nominated_by jsonb not null default '[]'::jsonb,
  played_at date not null default current_date,
  created_at timestamptz not null default now()
);

-- 4. Daily shared Ban-Pick session
create table if not exists public.rooms (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  host_id text not null default 'system',
  phase text not null default 'DRAFT' check (phase in ('LOBBY', 'DRAFT', 'BAN', 'RESULT')),
  max_picks_per_user integer not null default 3,
  turn_seconds integer not null default 20,
  shield_enabled boolean not null default true,
  office_name text not null default '강남역',
  office_x double precision not null default 127.027621,
  office_y double precision not null default 37.497942,
  office_radius integer not null default 1000,
  participants jsonb not null default '[]'::jsonb,
  nominations jsonb not null default '[]'::jsonb,
  turn_order jsonb not null default '[]'::jsonb,
  current_turn_index integer not null default 0,
  turn_started_at timestamptz,
  ban_logs jsonb not null default '[]'::jsonb,
  winner jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Strict Read-Only RLS for anon clients (Writes go through server API routes with service_role)
alter table public.office_settings enable row level security;
alter table public.hidden_restaurants enable row level security;
alter table public.lunch_history enable row level security;
alter table public.rooms enable row level security;

drop policy if exists "Allow all office_settings" on public.office_settings;
drop policy if exists "Read only office_settings" on public.office_settings;
create policy "Read only office_settings" on public.office_settings for select using (true);

drop policy if exists "Allow all hidden_restaurants" on public.hidden_restaurants;
drop policy if exists "Read only hidden_restaurants" on public.hidden_restaurants;
create policy "Read only hidden_restaurants" on public.hidden_restaurants for select using (true);

drop policy if exists "Allow all lunch_history" on public.lunch_history;
drop policy if exists "Read only lunch_history" on public.lunch_history;
create policy "Read only lunch_history" on public.lunch_history for select using (true);

drop policy if exists "Allow all rooms" on public.rooms;
drop policy if exists "Read only rooms" on public.rooms;
create policy "Read only rooms" on public.rooms for select using (true);

-- Enable Supabase Realtime for rooms table
do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'rooms'
  ) then
    alter publication supabase_realtime add table public.rooms;
  end if;
end $$;
