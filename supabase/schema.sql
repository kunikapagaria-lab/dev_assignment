-- One row per employee per month.
create table if not exists public.reviews (
  id              uuid primary key default gen_random_uuid(),
  employee_id     text        not null,
  manager_id      text        not null,
  month           date        not null check (month = date_trunc('month', month)::date),
  output_quality  smallint    not null check (output_quality between 1 and 5),
  attendance      smallint    not null check (attendance between 1 and 5),
  teamwork        smallint    not null check (teamwork between 1 and 5),
  comment         text        not null default '',
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (employee_id, month)
);
create index if not exists reviews_employee_idx on public.reviews (employee_id, month desc);

-- All access goes through server-side API routes using the service-role key,
-- so lock the table down for the public anon key.
alter table public.reviews enable row level security;

-- Newer Supabase projects don't always auto-grant new tables; the server uses service_role.
grant usage on schema public to service_role;
grant all on table public.reviews to service_role;

-- ---------------------------------------------------------------
-- v2: continuous notes + measurable goals
-- ---------------------------------------------------------------
create table if not exists public.notes (
  id          uuid primary key default gen_random_uuid(),
  employee_id text        not null,
  manager_id  text        not null,
  note        text        not null check (char_length(note) between 1 and 500),
  noted_on    date        not null default current_date,
  created_at  timestamptz not null default now()
);
create index if not exists notes_employee_idx on public.notes (employee_id, noted_on desc);

-- A goal is set during month X's review, and is due/checked in month X+1's review.
create table if not exists public.goals (
  id           uuid primary key default gen_random_uuid(),
  employee_id  text        not null,
  title        text        not null,
  measure      text        not null,          -- how success is measured
  dimension    text        not null check (dimension in ('output_quality','attendance','teamwork')),
  set_in_month date        not null,          -- review month that created it
  due_month    date        not null,          -- month it is evaluated
  status       text        not null default 'open' check (status in ('open','met','partly','missed')),
  evidence     text        not null default '',
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists goals_employee_idx on public.goals (employee_id, due_month desc);

alter table public.notes enable row level security;
alter table public.goals enable row level security;
grant all on table public.notes to service_role;
grant all on table public.goals to service_role;
