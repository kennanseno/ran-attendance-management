alter table public.role_salaries
  alter column amount type numeric
  using amount::numeric;

alter table public.role_salaries
  drop column if exists currency;

alter table public.attendance_records
  alter column salary_snapshot type numeric
  using salary_snapshot::numeric;

alter table public.attendance_records
  drop column if exists currency_snapshot;

NOTIFY pgrst, 'reload schema';
