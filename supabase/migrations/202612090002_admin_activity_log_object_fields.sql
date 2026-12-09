-- Add stable object identity to the existing persistent admin audit trail.
-- Review and apply manually after 202612090001_admin_user_management.sql.
begin;

alter table public.admin_activity_logs
  add column if not exists object_type text,
  add column if not exists object_id uuid;

create index if not exists admin_activity_logs_object_idx
  on public.admin_activity_logs (object_type, object_id);

commit;
