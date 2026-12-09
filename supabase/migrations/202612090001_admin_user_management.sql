-- Review and apply manually in the intended Supabase environment.
-- This migration adds the persistent audit trail required by Admin > User & Role.
begin;

create table if not exists public.admin_activity_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid not null references public.profiles(id) on delete restrict,
  target_user_id uuid references public.profiles(id) on delete set null,
  action text not null check (length(btrim(action)) between 1 and 120),
  object_label text not null check (length(btrim(object_label)) between 1 and 300),
  result text not null check (length(btrim(result)) between 1 and 500),
  created_at timestamptz not null default now()
);

create index if not exists admin_activity_logs_created_at_idx on public.admin_activity_logs (created_at desc);
create index if not exists admin_activity_logs_target_user_id_idx on public.admin_activity_logs (target_user_id);

alter table public.admin_activity_logs enable row level security;

drop policy if exists "active admins can read admin activity logs" on public.admin_activity_logs;
create policy "active admins can read admin activity logs"
  on public.admin_activity_logs for select to authenticated
  using (public.is_active_admin());

drop policy if exists "active admins can insert admin activity logs" on public.admin_activity_logs;
create policy "active admins can insert admin activity logs"
  on public.admin_activity_logs for insert to authenticated
  with check (public.is_active_admin() and actor_id = auth.uid());

drop policy if exists "active admins can read all profiles" on public.profiles;
create policy "active admins can read all profiles"
  on public.profiles for select to authenticated
  using (public.is_active_admin() or id = auth.uid());

commit;
