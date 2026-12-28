create extension if not exists pgcrypto;

create type guild_role as enum ('owner', 'admin', 'read_only');
create type war_type as enum ('CW', 'TW');
create type session_status as enum ('scheduled', 'in_progress', 'completed', 'cancelled');
create type attendance_status as enum ('present', 'late', 'absent', 'excused');
create type member_status as enum ('active', 'inactive', 'merged');
create type invitation_status as enum ('pending', 'accepted', 'expired', 'cancelled');

create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  discord_id text unique,
  display_name text,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table guilds (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  timezone text not null default 'Asia/Manila',
  icon_url text,
  created_by uuid not null references profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table guild_members (
  guild_id uuid not null references guilds(id) on delete cascade,
  profile_id uuid not null references profiles(id) on delete cascade,
  role guild_role not null,
  joined_at timestamptz not null default now(),
  primary key (guild_id, profile_id)
);

create table guild_invitations (
  id uuid primary key default gen_random_uuid(),
  guild_id uuid not null references guilds(id) on delete cascade,
  invited_discord_id text,
  role guild_role not null default 'read_only',
  status invitation_status not null default 'pending',
  token text not null unique default encode(gen_random_bytes(24), 'hex'),
  expires_at timestamptz not null default (now() + interval '7 days'),
  created_by uuid not null references profiles(id),
  created_at timestamptz not null default now()
);

create table guild_roles (
  id uuid primary key default gen_random_uuid(),
  guild_id uuid not null references guilds(id) on delete cascade,
  name text not null,
  sort_order integer not null default 0,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  unique (guild_id, name)
);

create table role_salaries (
  id uuid primary key default gen_random_uuid(),
  guild_role_id uuid not null references guild_roles(id) on delete cascade,
  war_type war_type not null,
  win_amount numeric not null default 0 check (win_amount >= 0),
  lose_amount numeric not null default 0 check (lose_amount >= 0),
  effective_from timestamptz not null default now(),
  effective_to timestamptz,
  created_at timestamptz not null default now(),
  unique (guild_role_id, war_type, effective_from)
);

create table members (
  id uuid primary key default gen_random_uuid(),
  guild_id uuid not null references guilds(id) on delete cascade,
  display_name text not null,
  normalized_name text not null,
  guild_role_id uuid references guild_roles(id),
  status member_status not null default 'active',
  discord_id text,
  merged_into_id uuid references members(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index members_unique_name
  on members (guild_id, normalized_name)
  where status <> 'merged';

create table member_name_aliases (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references members(id) on delete cascade,
  original_name text not null,
  normalized_name text not null,
  created_at timestamptz not null default now(),
  unique (member_id, normalized_name)
);

create table war_schedules (
  id uuid primary key default gen_random_uuid(),
  guild_id uuid not null references guilds(id) on delete cascade,
  war_type war_type not null,
  day_of_week smallint not null check (day_of_week between 0 and 6),
  start_time time not null,
  end_time time not null,
  enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table war_sessions (
  id uuid primary key default gen_random_uuid(),
  guild_id uuid not null references guilds(id) on delete cascade,
  war_type war_type not null,
  status session_status not null default 'scheduled',
  war_result text check (war_result is null or war_result in ('win', 'lose')),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  schedule_id uuid references war_schedules(id),
  created_by uuid not null references profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint session_time_order check (ends_at > starts_at)
);

create table attendance_records (
  id uuid primary key default gen_random_uuid(),
  guild_id uuid not null references guilds(id) on delete cascade,
  session_id uuid not null references war_sessions(id) on delete cascade,
  member_id uuid not null references members(id),
  status attendance_status not null default 'present',
  role_id uuid references guild_roles(id),
  role_name_snapshot text,
  salary_snapshot numeric not null default 0,
  original_import_name text,
  created_by uuid not null references profiles(id),
  created_at timestamptz not null default now(),
  unique (session_id, member_id)
);

create table audit_entries (
  id uuid primary key default gen_random_uuid(),
  guild_id uuid not null references guilds(id) on delete cascade,
  actor_id uuid not null references profiles(id),
  action text not null,
  entity_type text not null,
  entity_id uuid,
  before_data jsonb,
  after_data jsonb,
  reason text,
  reversed_at timestamptz,
  reversed_by uuid references profiles(id),
  created_at timestamptz not null default now()
);

create or replace function is_guild_member(target_guild uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from guild_members
    where guild_id = target_guild and profile_id = auth.uid()
  );
$$;

create or replace function guild_role_for(target_guild uuid)
returns guild_role language sql stable security definer set search_path = public as $$
  select role from guild_members
  where guild_id = target_guild and profile_id = auth.uid()
  limit 1;
$$;

create or replace function is_guild_admin(target_guild uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select guild_role_for(target_guild) in ('owner', 'admin');
$$;

alter table profiles enable row level security;
alter table guilds enable row level security;
alter table guild_members enable row level security;
alter table guild_invitations enable row level security;
alter table guild_roles enable row level security;
alter table role_salaries enable row level security;
alter table members enable row level security;
alter table member_name_aliases enable row level security;
alter table war_schedules enable row level security;
alter table war_sessions enable row level security;
alter table attendance_records enable row level security;
alter table audit_entries enable row level security;

create policy profiles_select on profiles for select using (id = auth.uid());
create policy profiles_upsert on profiles for all using (id = auth.uid()) with check (id = auth.uid());

create policy guild_select on guilds for select using (is_guild_member(id));
create policy guild_insert on guilds for insert with check (auth.uid() = created_by);
create policy guild_update on guilds for update using (guild_role_for(id) = 'owner');

create policy guild_members_select on guild_members for select using (is_guild_member(guild_id));
create policy guild_members_manage on guild_members for all using (guild_role_for(guild_id) in ('owner', 'admin')) with check (guild_role_for(guild_id) in ('owner', 'admin'));

create policy guild_invitations_manage on guild_invitations for all using (is_guild_admin(guild_id)) with check (is_guild_admin(guild_id));
create policy guild_roles_read on guild_roles for select using (is_guild_member(guild_id));
create policy guild_roles_manage on guild_roles for all using (is_guild_admin(guild_id)) with check (is_guild_admin(guild_id));
create policy role_salaries_read on role_salaries for select using (exists (select 1 from guild_roles gr where gr.id = guild_role_id and is_guild_member(gr.guild_id)));
create policy role_salaries_manage on role_salaries for all using (exists (select 1 from guild_roles gr where gr.id = guild_role_id and is_guild_admin(gr.guild_id))) with check (exists (select 1 from guild_roles gr where gr.id = guild_role_id and is_guild_admin(gr.guild_id)));

create policy members_read on members for select using (is_guild_member(guild_id));
create policy members_manage on members for all using (is_guild_admin(guild_id)) with check (is_guild_admin(guild_id));
create policy member_aliases_read on member_name_aliases for select using (exists (select 1 from members m where m.id = member_id and is_guild_member(m.guild_id)));
create policy member_aliases_manage on member_name_aliases for all using (exists (select 1 from members m where m.id = member_id and is_guild_admin(m.guild_id))) with check (exists (select 1 from members m where m.id = member_id and is_guild_admin(m.guild_id)));

create policy war_schedules_read on war_schedules for select using (is_guild_member(guild_id));
create policy war_schedules_manage on war_schedules for all using (is_guild_admin(guild_id)) with check (is_guild_admin(guild_id));
create policy war_sessions_read on war_sessions for select using (is_guild_member(guild_id));
create policy war_sessions_manage on war_sessions for all using (is_guild_admin(guild_id)) with check (is_guild_admin(guild_id));
create policy attendance_read on attendance_records for select using (is_guild_member(guild_id));
create policy attendance_manage on attendance_records for all using (is_guild_admin(guild_id)) with check (is_guild_admin(guild_id));
create policy audit_read on audit_entries for select using (is_guild_admin(guild_id));
create policy audit_insert on audit_entries for insert with check (is_guild_admin(guild_id) and actor_id = auth.uid());
