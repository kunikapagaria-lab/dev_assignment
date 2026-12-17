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

-- ---------------------------------------------------------------
-- v3: save a review atomically (review + goal outcomes + next goals in ONE transaction)
-- ---------------------------------------------------------------
create or replace function public.save_review(
  p_employee text, p_manager text, p_month date,
  p_output smallint, p_attendance smallint, p_teamwork smallint,
  p_comment text, p_goal_updates jsonb, p_new_goals jsonb
) returns public.reviews
language plpgsql
set search_path = public
as $$
declare
  r public.reviews;
  u jsonb;
  g jsonb;
begin
  insert into public.reviews (employee_id, manager_id, month, output_quality, attendance, teamwork, comment)
  values (p_employee, p_manager, p_month, p_output, p_attendance, p_teamwork, p_comment)
  on conflict (employee_id, month) do update set
    manager_id = excluded.manager_id, output_quality = excluded.output_quality,
    attendance = excluded.attendance, teamwork = excluded.teamwork,
    comment = excluded.comment, updated_at = now()
  returning * into r;

  for u in select * from jsonb_array_elements(coalesce(p_goal_updates, '[]'::jsonb)) loop
    update public.goals
       set status = u->>'status', evidence = coalesce(u->>'evidence', ''), updated_at = now()
     where id = (u->>'id')::uuid and employee_id = p_employee;
  end loop;

  delete from public.goals where employee_id = p_employee and set_in_month = p_month and status = 'open';

  for g in select * from jsonb_array_elements(coalesce(p_new_goals, '[]'::jsonb)) loop
    insert into public.goals (employee_id, title, measure, dimension, set_in_month, due_month)
    values (p_employee, g->>'title', g->>'measure', g->>'dimension', p_month, (p_month + interval '1 month')::date);
  end loop;

  return r;
end;
$$;
-- Functions are executable by everyone by default; only the server's service role should call this one.
revoke execute on function public.save_review(text, text, date, smallint, smallint, smallint, text, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.save_review(text, text, date, smallint, smallint, smallint, text, jsonb, jsonb) to service_role;
