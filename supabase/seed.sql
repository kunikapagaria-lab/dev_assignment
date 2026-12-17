insert into public.reviews (employee_id, manager_id, month, output_quality, attendance, teamwork, comment) values
('priya','manager','2026-08-01',3,5,4,'Solid start. Deliverables were on time but needed a couple of review rounds. Great reliability.'),
('priya','manager','2026-09-01',3,5,4,'Consistent month. Quality is still the area to push on - try self-reviewing before handoff.'),
('priya','manager','2026-10-01',4,5,4,'Noticeable improvement in quality; fewer review rounds. Keep it up.'),
('priya','manager','2026-11-01',4,4,5,'Led the onboarding doc effort and helped two teammates unblock. Two late arrivals this month.'),
('arjun','manager','2026-10-01',5,4,3,'Excellent technical output. Needs to share context more proactively with the team.'),
('arjun','manager','2026-11-01',5,4,2,'Output remains excellent, but missed two stand-ups and a handoff caused friction with QA.')
on conflict (employee_id, month) do nothing;

-- sample notes (current month) and goals
insert into public.notes (employee_id, manager_id, note, noted_on) values
('priya','manager','Shipped the reporting dashboard two days early; clean PR, no review rounds.', '2026-12-03'),
('priya','manager','Arrived late on 3 mornings this week.', '2026-12-09'),
('priya','manager','Paired with Karan to unblock his migration - he said it saved him a day.', '2026-12-11');

insert into public.goals (employee_id, title, measure, dimension, set_in_month, due_month, status, evidence) values
('priya','Be on time consistently','Zero late arrivals in the month (tracked by manager)','attendance','2026-11-01','2026-12-01','open',''),
('arjun','Share context proactively','Post a 2-line handoff note on every ticket passed to QA; at least 90% of tickets','teamwork','2026-11-01','2026-12-01','open','');
