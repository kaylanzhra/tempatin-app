"use server";

import { createServerSupabaseClient } from "@/lib/supabase/server";

type CreateReservationInput = {
  cafeId: string;
  bookingCode: string;
  startAt: string;
  endAt: string;
  partySize: number;
  areaPreference: string;
  notes: string;
  depositTotal: number;
  platformFeeTotal: number;
  totalAmount: number;
};

export async function createReservation(input: CreateReservationInput) {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { ok: false, error: "Koneksi database belum tersedia." };

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Sesi pengguna tidak ditemukan. Silakan masuk lagi." };

  const { error } = await supabase.from("reservations").insert({
    user_id: user.id,
    cafe_id: input.cafeId,
    booking_code: input.bookingCode,
    start_at: input.startAt,
    end_at: input.endAt,
    party_size: input.partySize,
    area_preference: input.areaPreference,
    notes: input.notes || null,
    deposit_total: input.depositTotal,
    platform_fee_total: input.platformFeeTotal,
    total_amount: input.totalAmount,
    status: "pending_payment",
  });

  if (error) {
    console.error("Gagal menyimpan reservasi pengguna:", error.message);
    return { ok: false, error: "Reservasi belum tersimpan. Coba lagi." };
  }

  return { ok: true };
}

export async function confirmSimulatedPayment(input: { bookingCode: string; amount: number }) {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { ok: false, error: "Koneksi database belum tersedia." };

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Sesi pengguna tidak ditemukan. Silakan masuk lagi." };

  const { data: reservation, error: reservationError } = await supabase
    .from("reservations")
    .select("id,total_amount,status")
    .eq("booking_code", input.bookingCode)
    .eq("user_id", user.id)
    .maybeSingle();
  if (reservationError || !reservation) {
    console.error("Reservasi pembayaran tidak ditemukan:", reservationError?.message);
    return { ok: false, error: "Reservasi belum ditemukan di database." };
  }

  const expectedAmount = Number(reservation.total_amount);
  if (!Number.isFinite(expectedAmount) || expectedAmount !== input.amount) {
    return { ok: false, error: "Nominal pembayaran tidak sesuai data reservasi." };
  }

  const { data: existingPayment, error: paymentLookupError } = await supabase
    .from("payments")
    .select("id,status,amount")
    .eq("reservation_id", reservation.id)
    .eq("status", "succeeded")
    .maybeSingle();
  if (paymentLookupError) {
    console.error("Gagal memeriksa pembayaran reservasi:", paymentLookupError.message);
    return { ok: false, error: "Status pembayaran belum dapat diperiksa." };
  }

  if (!existingPayment) {
    const { error: paymentError } = await supabase.from("payments").insert({
      reservation_id: reservation.id,
      amount: input.amount,
      status: "succeeded",
      is_simulation: true,
    });
    if (paymentError) {
      console.error("Gagal menyimpan pembayaran reservasi:", paymentError.message);
      return { ok: false, error: "Pembayaran berhasil secara simulasi, tetapi belum tersimpan." };
    }
  }

  if (reservation.status !== "confirmed") {
    const { error: updateError } = await supabase
      .from("reservations")
      .update({ status: "confirmed" })
      .eq("id", reservation.id)
      .eq("user_id", user.id);
    if (updateError) {
      console.error("Gagal mengonfirmasi reservasi:", updateError.message);
      return { ok: false, error: "Pembayaran tersimpan, tetapi status reservasi belum diperbarui." };
    }
  }

  return { ok: true };
}
