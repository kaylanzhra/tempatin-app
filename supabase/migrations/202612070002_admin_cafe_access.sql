-- Allow active admin accounts to manage the complete cafe database.
-- Apply this migration in Supabase SQL Editor or with Supabase CLI.
begin;

create or replace function public.is_active_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and role::text = 'admin'
      and is_active is true
  );
$$;

revoke all on function public.is_active_admin() from public, anon;
grant execute on function public.is_active_admin() to authenticated;

drop policy if exists "admins can read all cafes" on public.cafes;
create policy "admins can read all cafes"
  on public.cafes for select to authenticated
  using (public.is_active_admin());

drop policy if exists "admins can update all cafes" on public.cafes;
create policy "admins can update all cafes"
  on public.cafes for update to authenticated
  using (public.is_active_admin())
  with check (public.is_active_admin());

drop policy if exists "admins can read mitra profiles" on public.profiles;
create policy "admins can read mitra profiles"
  on public.profiles for select to authenticated
  using (public.is_active_admin() or id = auth.uid());

drop policy if exists "admins can read cafe capacity" on public.cafe_capacity;
create policy "admins can read cafe capacity"
  on public.cafe_capacity for select to authenticated
  using (public.is_active_admin());

drop policy if exists "admins can update cafe capacity" on public.cafe_capacity;
create policy "admins can update cafe capacity"
  on public.cafe_capacity for update to authenticated
  using (public.is_active_admin())
  with check (public.is_active_admin());

drop policy if exists "admins can read cafe hours" on public.cafe_operating_hours;
create policy "admins can read cafe hours"
  on public.cafe_operating_hours for select to authenticated
  using (public.is_active_admin());

drop policy if exists "admins can update cafe hours" on public.cafe_operating_hours;
create policy "admins can update cafe hours"
  on public.cafe_operating_hours for update to authenticated
  using (public.is_active_admin())
  with check (public.is_active_admin());

drop policy if exists "admins can read cafe facilities" on public.cafe_facilities;
create policy "admins can read cafe facilities"
  on public.cafe_facilities for select to authenticated
  using (public.is_active_admin());

drop policy if exists "admins can manage cafe facilities" on public.cafe_facilities;
create policy "admins can manage cafe facilities"
  on public.cafe_facilities for all to authenticated
  using (public.is_active_admin())
  with check (public.is_active_admin());

drop policy if exists "admins can read facilities" on public.facilities;
create policy "admins can read facilities"
  on public.facilities for select to authenticated
  using (public.is_active_admin());

commit;
