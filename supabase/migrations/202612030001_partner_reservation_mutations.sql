-- Review against the existing schema before applying. This file is NOT executed by the app.
-- Existing tables only. Snapshot fee keys supported: platform_fee_total/platform_fee_snapshot/platform_fee.
begin;

create unique index if not exists deposit_usages_reservation_idempotency_unique
  on public.deposit_usages (reservation_id, idempotency_key)
  where idempotency_key is not null;

create or replace function public.partner_reservation_mutate(
  p_reservation_id uuid,
  p_operation text,
  p_amount bigint default null,
  p_description text default null,
  p_idempotency_key uuid default null
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_res public.reservations%rowtype;
  v_existing public.deposit_usages%rowtype;
  v_usage public.deposit_usages%rowtype;
  v_payment public.payments%rowtype;
  v_key public.deposit_usages.idempotency_key%type;
  v_deposit numeric;
  v_fee numeric;
  v_total numeric;
  v_used numeric;
  v_succeeded integer := 0;
  v_completed timestamptz;
begin
  if v_actor is null or not exists (
    select 1 from public.profiles pr where pr.id = v_actor and pr.role::text = 'mitra' and pr.is_active is true
  ) then raise exception 'Akun mitra aktif diperlukan.' using errcode = '42501'; end if;
  if p_operation is null or p_operation not in ('deposit', 'complete') then
    raise exception 'Operasi tidak valid.' using errcode = '22023';
  end if;

  -- Both mutations lock exactly the same reservation before any balance or status check.
  select r.* into v_res from public.reservations r
    join public.cafes c on c.id = r.cafe_id
    where r.id = p_reservation_id and c.partner_id = v_actor
    for update of r;
  if not found then raise exception 'Reservasi tidak tersedia.' using errcode = '42501'; end if;

  if p_operation = 'deposit' then
    if p_idempotency_key is null or p_amount is null or p_amount <= 0
      or p_description is null or length(btrim(p_description)) not between 1 and 300 then
      raise exception 'Nominal atau keterangan tidak valid.' using errcode = '22023';
    end if;
    v_key := p_idempotency_key::text;
    select d.* into v_existing from public.deposit_usages d
      where d.reservation_id = v_res.id and d.idempotency_key::text = p_idempotency_key::text;
    if found then
      if v_existing.amount is distinct from p_amount or v_existing.description is distinct from btrim(p_description)
        or v_existing.recorded_by is distinct from v_actor then
        raise exception 'Kunci request digunakan untuk catatan berbeda.' using errcode = '22023';
      end if;
      return jsonb_build_object('ok', true, 'usage_id', v_existing.id, 'replayed', true);
    end if;
  elsif v_res.status::text = 'completed' then
    return jsonb_build_object('ok', true, 'status', 'completed', 'completed_at', v_res.completed_at, 'replayed', true);
  end if;

  if v_res.status::text <> 'checked_in' then
    raise exception 'Kunjungan tidak sedang berlangsung.' using errcode = '22023';
  end if;
  v_deposit := (to_jsonb(v_res)->>'deposit_total')::numeric;
  v_fee := coalesce(to_jsonb(v_res)->>'platform_fee_total', to_jsonb(v_res)->>'platform_fee_snapshot', to_jsonb(v_res)->>'platform_fee')::numeric;
  v_total := coalesce(to_jsonb(v_res)->>'total_amount', to_jsonb(v_res)->>'total_payment')::numeric;
  if v_total is null then v_total := v_deposit + v_fee; end if;
  if v_deposit is null or v_fee is null or v_total is null
    or v_deposit < 0 or v_fee < 0 or v_total <> v_deposit + v_fee
    or v_deposit <> trunc(v_deposit) or v_fee <> trunc(v_fee) or v_total <> trunc(v_total)
    or v_total > 9007199254740991 then
    raise exception 'Snapshot nominal tidak valid.' using errcode = '22023';
  end if;
  if exists (select 1 from public.deposit_usages d where d.reservation_id = v_res.id
    and (d.amount is null or d.amount <= 0 or d.amount <> trunc(d.amount))) then
    raise exception 'Riwayat deposit tidak valid.' using errcode = '22023';
  end if;
  select coalesce(sum(d.amount), 0) into v_used from public.deposit_usages d where d.reservation_id = v_res.id;
  if v_used > v_deposit then raise exception 'Saldo deposit tidak valid.' using errcode = '22023'; end if;

  if p_operation = 'deposit' then
    for v_payment in select p.* from public.payments p
      where p.reservation_id = v_res.id and p.status::text = 'succeeded' order by p.id for share
    loop
      v_succeeded := v_succeeded + 1;
      if v_payment.amount is null or v_payment.amount <> v_total then
        raise exception 'Nominal pembayaran tidak sesuai tagihan.' using errcode = '22023';
      end if;
    end loop;
    if v_succeeded <> 1 then raise exception 'Satu pembayaran berhasil diperlukan.' using errcode = '22023'; end if;
    if p_amount > v_deposit - v_used then raise exception 'Nominal melebihi saldo deposit.' using errcode = '22023'; end if;
    insert into public.deposit_usages (reservation_id, amount, description, recorded_by, idempotency_key)
      values (v_res.id, p_amount, btrim(p_description), v_actor, v_key) returning * into v_usage;
    return jsonb_build_object('ok', true, 'usage_id', v_usage.id, 'remaining', v_deposit - v_used - p_amount, 'replayed', false);
  end if;

  v_completed := clock_timestamp();
  update public.reservations set status = 'completed', completed_at = v_completed where id = v_res.id and status::text = 'checked_in';
  return jsonb_build_object('ok', true, 'status', 'completed', 'completed_at', v_completed, 'remaining', v_deposit - v_used, 'replayed', false);
end;
$$;

revoke all on function public.partner_reservation_mutate(uuid, text, bigint, text, uuid) from public, anon;
grant execute on function public.partner_reservation_mutate(uuid, text, bigint, text, uuid) to authenticated;
-- Prevent bypassing the lock/balance validation with a direct client INSERT or history edit.
-- Existing SELECT policies and RLS remain enabled and unchanged.
revoke insert, update, delete on public.deposit_usages from public, anon, authenticated;
revoke insert (id, reservation_id, amount, description, recorded_by, idempotency_key, created_at),
  update (id, reservation_id, amount, description, recorded_by, idempotency_key, created_at)
  on public.deposit_usages from public, anon, authenticated;

commit;
