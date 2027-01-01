do $$
declare
  function_signature constant text := 'public.get_member_salary_page(uuid,text,uuid,boolean,text,text,integer,integer)';
  function_definition text;
  current_order constant text := E'case when salary_sort = ''descending'' then total_salary_payable end desc,\n      case when salary_sort = ''ascending'' then total_salary_payable end asc,\n      display_name asc,\n      id asc';
  name_sort_order constant text := E'case when salary_sort = ''name_ascending'' then lower(display_name) end asc,\n      case when salary_sort = ''name_descending'' then lower(display_name) end desc,\n      case when salary_sort = ''descending'' then total_salary_payable end desc,\n      case when salary_sort = ''ascending'' then total_salary_payable end asc,\n      display_name asc,\n      id asc';
begin
  function_definition := pg_get_functiondef(function_signature::regprocedure);

  if position('name_ascending' in function_definition) > 0 then
    return;
  end if;

  if position(current_order in function_definition) = 0 then
    raise exception 'Expected member salary ordering not found in %', function_signature;
  end if;

  execute replace(function_definition, current_order, name_sort_order);
end;
$$;

notify pgrst, 'reload schema';
