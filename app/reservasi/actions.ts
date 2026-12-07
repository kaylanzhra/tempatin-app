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
