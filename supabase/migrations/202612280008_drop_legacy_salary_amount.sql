alter table public.role_salaries
  drop column if exists amount;

NOTIFY pgrst, 'reload schema';
