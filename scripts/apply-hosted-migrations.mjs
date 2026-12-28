import fs from "node:fs";
import pg from "pg";

const { Client } = pg;

if (!process.env.LOCAL_DATABASE_URL) {
  throw new Error("LOCAL_DATABASE_URL is required");
}

const client = new Client({
  connectionString: process.env.LOCAL_DATABASE_URL,
  ssl: { rejectUnauthorized: false },
});

await client.connect();

const migrations = [
  {
    label: "initial schema",
    file: "supabase/migrations/202612280001_initial_schema.sql",
    check: "select exists (select 1 from pg_tables where schemaname = 'public' and tablename = 'guilds') as exists",
  },
  {
    label: "guild onboarding",
    file: "supabase/migrations/202612280002_guild_onboarding.sql",
    check: "select exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'create_guild') as exists",
  },
  {
    label: "attendance import",
    file: "supabase/migrations/202612280003_attendance_import.sql",
    check: "select exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'import_war_attendance') as exists",
  },
  {
    label: "member salary payments",
    file: "supabase/migrations/202612280018_member_salary_payments.sql",
    check: "select exists (select 1 from pg_tables where schemaname = 'public' and tablename = 'member_salary_payments') and exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'record_member_salary_payment') and exists (select 1 from pg_policy where polname = 'member_salary_payments_read') as exists",
  },
  {
    label: "remove change history",
    file: "supabase/migrations/202612280019_remove_change_history.sql",
    check: "select not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'restore_attendance_import') and not exists (select 1 from pg_policy where polname = 'audit_insert') and not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname in ('create_guild', 'import_war_attendance') and pg_get_functiondef(p.oid) like '%audit_entries%') as exists",
  },
  {
    label: "server-paginated lists",
    file: "supabase/migrations/202612280020_server_paginated_lists.sql",
    check: "select count(*) = 2 as exists from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname in ('get_member_salary_page', 'get_member_salary_payment_history_page')",
  },
  {
    label: "guild access roles",
    file: "supabase/migrations/202612280021_guild_access_roles.sql",
    check: "select count(*) = 3 and bool_and(has_function_privilege('authenticated', p.oid, 'EXECUTE') and not has_function_privilege('anon', p.oid, 'EXECUTE')) and (select count(*) = 2 and bool_and(has_function_privilege('authenticated', rp.oid, 'EXECUTE') and not has_function_privilege('anon', rp.oid, 'EXECUTE')) from pg_proc rp join pg_namespace rn on rn.oid = rp.pronamespace where rn.nspname = 'public' and rp.proname in ('get_member_salary_page', 'get_member_salary_payment_history_page')) and exists (select 1 from pg_policy where polname = 'profiles_guild_members_read') and exists (select 1 from pg_policy where polname = 'member_salary_payments_read' and pg_get_expr(polqual, polrelid) = 'is_guild_member(guild_id)') and not exists (select 1 from pg_policy where polname in ('guild_insert', 'guild_members_manage', 'guild_invitations_manage', 'profiles_upsert')) and exists (select 1 from pg_proc where oid = 'public.create_guild(text,text)'::regprocedure and pg_get_functiondef(oid) like '%You already belong to a guild%') as exists from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname in ('create_guild_invitation', 'cancel_guild_invitation', 'accept_guild_invitation')",
  },
  {
    label: "admin action audit log",
    file: "supabase/migrations/202612280022_admin_action_audit_log.sql",
    check: "select (select count(*) = 10 from pg_trigger t join pg_class c on c.oid = t.tgrelid join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and not t.tgisinternal and t.tgname like 'audit_%_changes') and exists (select 1 from pg_policy where polname = 'audit_entries_guild_read' and pg_get_expr(polqual, polrelid) = 'is_guild_member(guild_id)') and not has_table_privilege('authenticated', 'public.audit_entries', 'INSERT') and not has_table_privilege('authenticated', 'public.audit_entries', 'UPDATE') and not has_table_privilege('authenticated', 'public.audit_entries', 'DELETE') as exists",
  },
];

try {
  for (const migration of migrations) {
    const result = await client.query(migration.check);

    if (result.rows[0].exists) {
      console.log(`${migration.label}: already present`);
      continue;
    }

    console.log(`Applying ${migration.label}...`);
    await client.query("begin");

    try {
      const sql = fs.readFileSync(migration.file, "utf8");
      await client.query(sql);
      await client.query("commit");
      console.log(`${migration.label}: applied`);
    } catch (error) {
      await client.query("rollback");
      throw error;
    }
  }
} finally {
  await client.end();
}
