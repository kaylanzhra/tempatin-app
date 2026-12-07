-- Allow simulation bookings for cafes with demo_payments_enabled=true even
-- when the linked partner account is inactive. Real booking rules remain strict.
begin;

create or replace function public.create_reservation(
  p_cafe_id uuid,
  p_start_at timestamptz,
  p_end_at timestamptz,
  p_party_size integer,
  p_request_key uuid,
  p_area_preference text default null,
  p_notes text default ''
) returns uuid
language plpgsql
security definer
set search_path=''
as $$
declare
  c public.cafes;
  s public.cafe_booking_settings;
  h public.cafe_operating_hours;
  cap public.cafe_capacity;
  r public.reservations;
  v_start timestamp;
  v_end timestamp;
  v_id uuid;
  v_minutes numeric;
begin
  if not exists(select 1 from public.profiles where id=auth.uid() and role='pengguna' and is_active) then
    raise exception 'Akun pengguna aktif diperlukan';
  end if;
  if p_request_key is null or p_start_at is null or p_end_at is null or p_party_size is null then
    raise exception 'Data reservasi belum lengkap';
  end if;

  perform 1 from public.profiles where id=auth.uid() for update;
  select * into r from public.reservations where user_id=auth.uid() and request_key=p_request_key;
  if found then
    if r.cafe_id<>p_cafe_id or r.start_at<>p_start_at or r.end_at<>p_end_at or r.party_size<>p_party_size
      or r.area_preference is distinct from p_area_preference or r.notes<>coalesce(p_notes,'') then
      raise exception 'Request key sudah digunakan untuk isian berbeda';
    end if;
    return r.id;
  end if;

  select * into c from public.cafes where id=p_cafe_id for update;
  if not found or c.listing_status<>'active' then raise exception 'Kafe tidak menerima reservasi'; end if;
  select * into s from public.cafe_booking_settings where cafe_id=p_cafe_id;
  if not found then raise exception 'Pengaturan reservasi belum tersedia'; end if;
  if not exists(select 1 from public.profiles where id=c.partner_id and role='mitra' and is_active)
    and not s.demo_payments_enabled then
    raise exception 'Pengelola kafe tidak aktif';
  end if;
  select * into cap from public.cafe_capacity where cafe_id=p_cafe_id;
  if not found then raise exception 'Kapasitas belum tersedia'; end if;

  v_start:=p_start_at at time zone 'Asia/Jakarta';
  v_end:=p_end_at at time zone 'Asia/Jakarta';
  v_minutes:=extract(epoch from (p_end_at-p_start_at))/60;
  if p_start_at<=now() or p_end_at<=p_start_at or v_start::date<>v_end::date
    or v_minutes<s.min_duration_minutes or v_minutes>s.max_duration_minutes
    or extract(minute from v_start)::integer%30<>0 or extract(second from v_start)<>0
    or v_minutes%30<>0 or p_party_size<1 or p_party_size>s.max_party_size then
    raise exception 'Jadwal, durasi, atau jumlah orang tidak valid';
  end if;
  select * into h from public.cafe_operating_hours where cafe_id=p_cafe_id and day_of_week=extract(dow from v_start)::integer;
  if not found or h.is_closed or v_start::time<h.open_time or v_end::time>h.close_time then
    raise exception 'Jadwal di luar jam operasional';
  end if;
  if exists(select 1 from public.reservations where user_id=auth.uid() and start_at<p_end_at and end_at>p_start_at
    and (status in ('confirmed','checked_in') or (status='pending_payment' and hold_expires_at>now()))) then
    raise exception 'Kamu sudah mempunyai reservasi pada jadwal ini';
  end if;
  if private.peak_reserved(p_cafe_id,p_start_at,p_end_at)+p_party_size>cap.reservation_quota then
    raise exception 'Kapasitas tidak mencukupi';
  end if;

  insert into public.reservations(
    customer_name_snapshot,user_id,cafe_id,request_key,start_at,end_at,party_size,area_preference,notes,
    hold_expires_at,cancellation_cutoff_at,deposit_per_person_snapshot,deposit_total,platform_fee_snapshot,total_amount
  ) values(
    (select full_name from public.profiles where id=auth.uid()),auth.uid(),p_cafe_id,p_request_key,p_start_at,p_end_at,
    p_party_size,p_area_preference,coalesce(p_notes,''),least(now()+make_interval(mins=>s.payment_timeout_minutes),p_start_at),
    p_start_at-make_interval(mins=>s.cancellation_cutoff_minutes),s.deposit_per_person,s.deposit_per_person*p_party_size,
    s.platform_fee_per_booking,s.deposit_per_person*p_party_size+s.platform_fee_per_booking
  ) returning id into v_id;
  return v_id;
end;
$$;

revoke all on function public.create_reservation(uuid,timestamptz,timestamptz,integer,uuid,text,text) from public, anon, authenticated;
grant execute on function public.create_reservation(uuid,timestamptz,timestamptz,integer,uuid,text,text) to authenticated;

commit;
