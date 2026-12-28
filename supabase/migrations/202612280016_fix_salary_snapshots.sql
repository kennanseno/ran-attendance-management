update public.attendance_records ar
set salary_snapshot = coalesce(
  (
    select case
      when ws.war_result = 'win' then rs.win_amount
      else rs.lose_amount
    end
    from public.role_salaries rs
    where rs.guild_role_id = ar.role_id
      and rs.war_type = ws.war_type
      and rs.effective_from <= ws.starts_at
      and (rs.effective_to is null or rs.effective_to >= ws.starts_at)
    order by rs.effective_from desc
    limit 1
  ),
  (
    select case
      when ws.war_result = 'win' then rs.win_amount
      else rs.lose_amount
    end
    from public.role_salaries rs
    where rs.guild_role_id = ar.role_id
      and rs.war_type = ws.war_type
      and rs.effective_to is null
    order by rs.effective_from desc
    limit 1
  ),
  0
)
from public.war_sessions ws
where ar.session_id = ws.id
  and ar.status in ('present', 'late');

NOTIFY pgrst, 'reload schema';
