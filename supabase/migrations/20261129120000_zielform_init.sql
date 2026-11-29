-- Zielform: Pläne, Einheiten und Strava-Daten pro Nutzer.
-- Jede Tabelle hat Row Level Security: Nutzer sehen und ändern nur ihre eigenen Zeilen.

create table public.plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  goal text not null check (goal in ('marathon', 'half', 'ten', 'hyrox')),
  race_date date not null,
  ref_time text,
  current_km numeric not null default 20,
  run_days int not null default 4 check (run_days between 3 and 6),
  strength_days int not null default 2 check (strength_days between 0 and 3),
  weeks jsonb not null default '[]'::jsonb,
  start_date date,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index plans_one_active_per_user on public.plans (user_id) where active;

create table public.sessions (
  id uuid primary key,
  plan_id uuid not null references public.plans (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  date date not null,
  type text not null check (type in ('easy', 'interval', 'tempo', 'long', 'strength', 'hyrox', 'race')),
  title text not null,
  km numeric,
  min int,
  details text[] not null default '{}',
  week int,
  done boolean not null default false,
  actual jsonb,
  custom boolean not null default false,
  created_at timestamptz not null default now()
);
create index sessions_plan_date on public.sessions (plan_id, date);
create index sessions_user on public.sessions (user_id);

-- Strava-Tokens: kein Zugriff aus der App, nur über die Edge Function (Service Role).
create table public.strava_connections (
  user_id uuid primary key references auth.users (id) on delete cascade,
  athlete_id bigint,
  athlete_name text,
  access_token text not null,
  refresh_token text not null,
  expires_at bigint not null,
  last_sync timestamptz,
  created_at timestamptz not null default now()
);

create table public.strava_activities (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  date date not null,
  name text,
  type text,
  km numeric,
  min numeric,
  matched_session uuid references public.sessions (id) on delete set null,
  imported_at timestamptz not null default now(),
  primary key (user_id, id)
);

alter table public.plans enable row level security;
alter table public.sessions enable row level security;
alter table public.strava_connections enable row level security;
alter table public.strava_activities enable row level security;

create policy "own plans" on public.plans for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own sessions" on public.sessions for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid())
    and exists (select 1 from public.plans p where p.id = plan_id and p.user_id = (select auth.uid())));
create policy "own strava activities" on public.strava_activities for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
-- strava_connections: bewusst keine Policy, damit Tokens nie an den Browser gehen.
