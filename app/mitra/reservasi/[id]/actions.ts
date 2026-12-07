"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth/guards";
import { getPartnerReservationsContext, getPartnerReservationDetail } from "@/lib/mitra/reservations-data";
import { makePartnerReservationsDemo } from "@/lib/mitra/reservations-demo";
import { mutateDemoDetail } from "@/lib/mitra/reservation-demo-state";
import { reservationFinance, validateDeposit, type ReservationMutationInput, type ReservationMutationResult } from "@/lib/mitra/reservation-detail";

export async function mutatePartnerReservation(input: ReservationMutationInput): Promise<ReservationMutationResult> {
  await requireRole("mitra", "/mitra/reservasi");
  if (!input || typeof input.reservationId !== "string" || !["deposit", "complete"].includes(input.operation)) return { ok: false, message: "Permintaan tidak valid." };
  if (input.operation === "deposit" && (typeof input.idempotencyKey !== "string" || !/^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(input.idempotencyKey))) return { ok: false, message: "Kunci request tidak valid. Buka ulang dialog." };
  const context = await getPartnerReservationsContext();
  if (context.status !== "ready") return { ok: false, message: "Akun dan kafe belum dapat diverifikasi." };
  const loaded = await getPartnerReservationDetail(context, input.reservationId);
  if (loaded.status !== "ok" || !loaded.reservation) return { ok: false, message: "Reservasi tidak tersedia atau bukan milik kafe Anda." };
  const detail = loaded.reservation;
  const description = typeof input.description === "string" ? input.description.trim() : "";
  const amountText = typeof input.amount === "string" ? input.amount : "";
  const validation = validateDeposit(detail, amountText, description);
  // A retry may arrive after completion; the database verifies identical key/payload before status checks.
  const retry = detail.usages.find((usage) => usage.idempotencyKey === input.idempotencyKey);
  if (input.operation === "deposit" && !retry && !validation.allowed) return { ok: false, message: "Deposit hanya dapat digunakan saat kunjungan berlangsung dan pembayaran lunas. Periksa nominal dan saldo terbaru.", errors: validation.errors };
  if (input.operation === "deposit" && validation.amount === null) return { ok: false, message: "Nominal tidak valid.", errors: validation.errors };
  if (input.operation === "complete" && detail.status !== "completed" && !reservationFinance(detail).canComplete) return { ok: false, message: "Kunjungan belum dapat diselesaikan. Periksa status dan data deposit." };
  try {
    if (context.isDemo) {
      const row = makePartnerReservationsDemo(context.cafe.id).find((row) => row.id === detail.id);
      if (!row) return { ok: false, message: "Reservasi simulasi tidak ditemukan." };
      await mutateDemoDetail(context.userId, row, { ...input, description });
    } else {
      const result = await context.client.rpc("partner_reservation_mutate", { p_reservation_id: detail.id, p_operation: input.operation,
        p_amount: input.operation === "deposit" ? validation.amount : null, p_description: input.operation === "deposit" ? description : null,
        p_idempotency_key: input.operation === "deposit" ? input.idempotencyKey : null });
      if (result.error) return { ok: false, message: result.error.code === "PGRST202" ? "RPC transaksi belum tersedia. Terapkan migration terlebih dahulu." : "Transaksi ditolak atau belum berhasil. Saldo/status mungkin berubah; muat data terbaru lalu ulangi request yang sama." };
      if (!result.data || result.data.ok !== true) return { ok: false, message: "RPC belum mengonfirmasi keberhasilan transaksi. Ulangi request yang sama." };
    }
  } catch (error) {
    return { ok: false, message: context.isDemo && error instanceof Error ? error.message : "Transaksi belum berhasil. Coba lagi dengan request yang sama." };
  }
  revalidatePath("/mitra/reservasi");
  revalidatePath(`/mitra/reservasi/${detail.id}`);
  revalidatePath("/mitra");
  return { ok: true, message: input.operation === "deposit" ? "Penggunaan deposit berhasil dicatat." : "Kunjungan berhasil diselesaikan." };
}
