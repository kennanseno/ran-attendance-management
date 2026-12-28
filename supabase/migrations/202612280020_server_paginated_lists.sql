create or replace function public.get_member_salary_page(
  target_guild_id uuid,
  search_name text,
  target_role_id uuid,
  include_unassigned boolean,
  status_filter text,
  salary_sort text,
  page_number integer,
  page_size integer
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  result jsonb;
  safe_page integer := greatest(least(coalesce(page_number, 1), 1000000), 1);
  safe_page_size integer := greatest(least(coalesce(page_size, 10), 100), 1);
begin
  if auth.uid() is null or not public.is_guild_admin(target_guild_id) then
    raise exception 'Only guild admins can view member salary totals';
  end if;

  if status_filter not in ('all', 'active', 'inactive') then
    raise exception 'Invalid member status filter';
  end if;

  with attendance_totals as (
    select ar.member_id, sum(ar.salary_snapshot) as earned
    from public.attendance_records ar
    where ar.guild_id = target_guild_id
      and ar.status in ('present', 'late')
    group by ar.member_id
  ),
  payment_totals as (
    select payment.member_id, sum(payment.amount) as paid
    from public.member_salary_payments payment
    where payment.guild_id = target_guild_id
    group by payment.member_id
  ),
  member_balances as (
    select
      m.id,
      m.display_name,
      m.status::text as status,
      m.guild_role_id,
      greatest(coalesce(attendance.earned, 0) - coalesce(payments.paid, 0), 0) as total_salary_payable
    from public.members m
    left join attendance_totals attendance on attendance.member_id = m.id
    left join payment_totals payments on payments.member_id = m.id
    where m.guild_id = target_guild_id
      and m.status in ('active', 'inactive')
      and (status_filter = 'all' or m.status::text = status_filter)
      and (
        coalesce(search_name, '') = ''
        or strpos(lower(m.display_name), lower(search_name)) > 0
      )
      and (target_role_id is null or m.guild_role_id = target_role_id)
      and (not coalesce(include_unassigned, false) or m.guild_role_id is null)
  ),
  page_rows as (
    select *
    from member_balances
    order by
      case when salary_sort = 'descending' then total_salary_payable end desc,
      case when salary_sort = 'ascending' then total_salary_payable end asc,
      display_name asc,
      id asc
    limit safe_page_size
    offset (safe_page - 1) * safe_page_size
  )
  select jsonb_build_object(
    'totalCount', (select count(*) from member_balances),
    'members', coalesce(
      (select jsonb_agg(to_jsonb(page_rows)) from page_rows),
      '[]'::jsonb
    )
  )
  into result;

  return result;
end;
$$;

revoke all on function public.get_member_salary_page(uuid, text, uuid, boolean, text, text, integer, integer) from public;
grant execute on function public.get_member_salary_page(uuid, text, uuid, boolean, text, text, integer, integer) to authenticated;

create or replace function public.get_member_salary_payment_history_page(
  target_member_id uuid,
  page_number integer,
  page_size integer
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  target_guild_id uuid;
  result jsonb;
  safe_page integer := greatest(least(coalesce(page_number, 1), 1000000), 1);
  safe_page_size integer := greatest(least(coalesce(page_size, 10), 100), 1);
begin
  if auth.uid() is null then
    raise exception 'You must be signed in to view payment history';
  end if;

  select guild_id
  into target_guild_id
  from public.members
  where id = target_member_id
    and status <> 'merged';

  if target_guild_id is null or not public.is_guild_admin(target_guild_id) then
    raise exception 'Only guild admins can view member payment history';
  end if;

  select jsonb_build_object(
    'totalCount', (
      select count(*)
      from public.member_salary_payments
      where guild_id = target_guild_id
        and member_id = target_member_id
    ),
    'totalPaid', coalesce((
      select sum(amount)
      from public.member_salary_payments
      where guild_id = target_guild_id
        and member_id = target_member_id
    ), 0),
    'payments', coalesce((
      select jsonb_agg(to_jsonb(history_page))
      from (
        select id, amount, created_at
        from public.member_salary_payments
        where guild_id = target_guild_id
          and member_id = target_member_id
        order by created_at desc, id desc
        limit safe_page_size
        offset (safe_page - 1) * safe_page_size
      ) history_page
    ), '[]'::jsonb)
  )
  into result;

  return result;
end;
$$;

revoke all on function public.get_member_salary_payment_history_page(uuid, integer, integer) from public;
grant execute on function public.get_member_salary_payment_history_page(uuid, integer, integer) to authenticated;

create index if not exists attendance_records_guild_member_status_idx
  on public.attendance_records (guild_id, member_id, status);

create index if not exists war_sessions_guild_start_id_idx
  on public.war_sessions (guild_id, starts_at desc, id desc);
