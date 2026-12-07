"use server";

import { revalidatePath } from "next/cache";
import { createServerSupabaseClient } from "@/lib/supabase/server";

type CreateReservationInput = {
  cafeId: string;
  startAt: string;
  endAt: string;
  partySize: number;
  areaPreference: string;
  notes: string;
};

export async function createReservation(input: CreateReservationInput) {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { ok: false, error: "Koneksi database belum tersedia." };

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Sesi pengguna tidak ditemukan. Silakan masuk lagi." };

  const { data: reservationId, error } = await supabase.rpc("create_reservation", {
    p_cafe_id: input.cafeId,
    p_start_at: input.startAt,
    p_end_at: input.endAt,
    p_party_size: input.partySize,
    p_request_key: crypto.randomUUID(),
    p_area_preference: input.areaPreference === "Bebas" ? null : input.areaPreference.toLowerCase(),
    p_notes: input.notes || "",
  });

  if (error) {
    console.error("Gagal menyimpan reservasi pengguna:", error.message);
    return { ok: false, error: readableReservationError(error) };
  }

  const { data: reservation, error: lookupError } = await supabase
    .from("reservations")
    .select("id,booking_code")
    .eq("id", reservationId)
    .eq("user_id", user.id)
    .single();
  if (lookupError || !reservation) {
    console.error("Reservasi berhasil dibuat tetapi kode tidak ditemukan:", lookupError?.message);
    return { ok: false, error: "Reservasi dibuat, tetapi kode reservasi belum dapat dimuat." };
  }

  return { ok: true, bookingCode: reservation.booking_code, reservationId: reservation.id };
}

function readableReservationError(error: { code?: string; message: string }) {
  if (error.code === "PGRST202" || error.code === "42883") return "Fungsi create_reservation belum tersedia di Supabase. Jalankan SQL setup terbaru.";
  if (error.code === "42501") return "Akun ini belum memiliki izin membuat reservasi di Supabase.";
  return `Reservasi belum tersimpan: ${error.message}`;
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

  const { data: paymentStatus, error: paymentError } = await supabase.rpc("simulate_payment", {
    p_reservation_id: reservation.id,
    p_success: true,
  });
  if (paymentError || paymentStatus !== "succeeded") {
    console.error("Gagal menyimpan pembayaran simulasi:", paymentError?.message ?? paymentStatus);
    return { ok: false, error: readablePaymentError(paymentError?.message, paymentStatus) };
  }

  revalidatePath("/pengguna");
  revalidatePath(`/pengguna/${encodeURIComponent(input.bookingCode)}`);
  return { ok: true };
}

function readablePaymentError(message?: string, paymentStatus?: string | null) {
  if (message?.includes("Pembayaran simulasi tidak diaktifkan")) {
    return "Pembayaran simulasi belum diaktifkan untuk kafe ini. Aktifkan demo_payments_enabled di cafe_booking_settings.";
  }
  if (message?.includes("hold") || message?.includes("kedaluwarsa") || paymentStatus === "expired") {
    return "Waktu pembayaran sudah kedaluwarsa. Buat reservasi baru untuk mencoba lagi.";
  }
  if (message?.includes("Status reservasi tidak dapat dibayar")) {
    return "Reservasi ini sudah diproses atau tidak lagi menunggu pembayaran.";
  }
  if (message?.includes("Reservasi tidak ditemukan")) {
    return "Reservasi tidak ditemukan untuk akun ini. Silakan ulangi dari halaman kafe.";
  }
  return message || "Pembayaran simulasi belum dapat disimpan.";
}
