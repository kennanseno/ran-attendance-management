update public.attendance_records
set status = case status::text
  when 'late' then 'present'::public.attendance_status
  when 'excused' then 'absent'::public.attendance_status
end
where status in ('late', 'excused');

alter table public.attendance_records
  add constraint attendance_records_status_present_or_absent
  check (status in ('present', 'absent'));

notify pgrst, 'reload schema';
