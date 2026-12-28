create table public.member_salary_payments (
  id uuid primary key default gen_random_uuid(),
  guild_id uuid not null references public.guilds(id) on delete cascade,
  member_id uuid not null references public.members(id) on delete cascade,
  amount numeric not null check (amount > 0),
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);

create index member_salary_payments_guild_member_idx
  on public.member_salary_payments (guild_id, member_id);

alter table public.member_salary_payments enable row level security;

revoke all on public.member_salary_payments from anon, authenticated;
grant select on public.member_salary_payments to authenticated;

create policy member_salary_payments_read
  on public.member_salary_payments
  for select
  using (is_guild_admin(guild_id));

create or replace function public.record_member_salary_payment(
  target_member_id uuid,
  payment_amount numeric
)
returns numeric
language plpgsql
security definer
set search_path = public
as $$
declare
  target_guild_id uuid;
  earned_amount numeric;
  paid_amount numeric;
  remaining_amount numeric;
begin
  if auth.uid() is null then
    raise exception 'You must be signed in to record a payment';
  end if;

  if payment_amount is null or payment_amount <= 0 then
    raise exception 'Payment amount must be greater than zero';
  end if;

  select guild_id into target_guild_id
  from public.members
  where id = target_member_id and status <> 'merged'
  for update;

  if target_guild_id is null then
    raise exception 'Member not found';
  end if;

  if not is_guild_admin(target_guild_id) then
    raise exception 'Only guild admins can record member salary payments';
  end if;

  select coalesce(sum(salary_snapshot), 0)
  into earned_amount
  from public.attendance_records
  where guild_id = target_guild_id
    and member_id = target_member_id
    and status in ('present', 'late');

  select coalesce(sum(amount), 0)
  into paid_amount
  from public.member_salary_payments
  where guild_id = target_guild_id
    and member_id = target_member_id;

  remaining_amount := greatest(earned_amount - paid_amount, 0);

  if payment_amount > remaining_amount then
    raise exception 'Payment exceeds the remaining salary payable';
  end if;

  insert into public.member_salary_payments (guild_id, member_id, amount, created_by)
  values (target_guild_id, target_member_id, payment_amount, auth.uid());

  return remaining_amount - payment_amount;
end;
$$;

revoke all on function public.record_member_salary_payment(uuid, numeric) from public;
grant execute on function public.record_member_salary_payment(uuid, numeric) to authenticated;
