alter table public.role_salaries
  add column if not exists win_amount numeric,
  add column if not exists lose_amount numeric;

update public.role_salaries
set win_amount = coalesce(win_amount, amount),
    lose_amount = coalesce(lose_amount, amount)
where win_amount is null or lose_amount is null;

alter table public.role_salaries
  alter column win_amount set default 0,
  alter column lose_amount set default 0,
  alter column win_amount set not null,
  alter column lose_amount set not null,
  add constraint role_salaries_win_amount_nonnegative check (win_amount >= 0),
  add constraint role_salaries_lose_amount_nonnegative check (lose_amount >= 0);

alter table public.war_sessions
  add column if not exists war_result text;

alter table public.war_sessions
  drop constraint if exists war_sessions_war_result_check,
  add constraint war_sessions_war_result_check
    check (war_result is null or war_result in ('win', 'lose'));

NOTIFY pgrst, 'reload schema';
