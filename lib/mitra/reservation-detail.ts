import type { PartnerReservation } from "@/lib/mitra/reservation-filters";

export type ReservationPayment = { id: string; status: string; amount: number | null; isSimulation: boolean; createdAt: string };
export type DepositUsage = { id: string; amount: number; description: string; recordedBy: string; idempotencyKey: string; createdAt: string };
export type PartnerReservationDetail = PartnerReservation & {
  areaPreference: string | null; notes: string | null; checkedInAt: string | null; completedAt: string | null;
  depositTotal: number | null; platformFee: number | null; totalAmount: number | null;
  payments: ReservationPayment[]; usages: DepositUsage[];
};
export type ReservationMutationInput = { reservationId: string; operation: "deposit" | "complete"; amount?: string; description?: string; idempotencyKey?: string };
export type ReservationMutationResult = { ok: boolean; message: string; errors?: { amount?: string; description?: string } };

export function rupiah(value: number) {
  return new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(value);
}

export function integerMoney(value: unknown): number | null {
  if (typeof value !== "number" && (typeof value !== "string" || !/^\d+(?:\.0+)?$/.test(value))) return null;
  const number = Number(value);
  return Number.isSafeInteger(number) && number >= 0 ? number : null;
}

export function parseDepositAmount(value: string): number | null {
  if (!/^(?:[1-9]\d*|[1-9]\d{0,2}(?:\.\d{3})+)$/.test(value)) return null;
  const amount = Number(value.replaceAll(".", ""));
  return Number.isSafeInteger(amount) && amount > 0 ? amount : null;
}

export function reservationFinance(detail: PartnerReservationDetail) {
  const errors: string[] = [];
  const deposit = integerMoney(detail.depositTotal), fee = integerMoney(detail.platformFee), total = integerMoney(detail.totalAmount);
  if (deposit === null || fee === null || total === null) errors.push("Snapshot nominal reservasi belum lengkap atau tidak valid.");
  else if (!Number.isSafeInteger(deposit + fee) || deposit + fee !== total) errors.push("Total tagihan tidak sesuai snapshot deposit dan biaya platform.");
  let used = 0;
  let usageValid = true;
  for (const usage of detail.usages) {
    if (integerMoney(usage.amount) === null || usage.amount <= 0) { errors.push("Nominal riwayat penggunaan deposit tidak valid."); usageValid = false; }
    else used += usage.amount;
  }
  if (!Number.isSafeInteger(used)) { errors.push("Total penggunaan deposit tidak valid."); usageValid = false; }
  if (!usageValid) used = Number.NaN;
  const remaining = deposit === null || !usageValid ? null : deposit - used;
  if (remaining !== null && remaining < 0) errors.push("Penggunaan deposit melebihi deposit awal. Saldo negatif perlu diperiksa.");
  const orderedPayments = [...detail.payments].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt) || b.id.localeCompare(a.id));
  const succeeded = orderedPayments.filter((payment) => payment.status === "succeeded");
  const effectivePayment = succeeded[0] ?? orderedPayments[0] ?? null;
  if (succeeded.length > 1) errors.push("Terdapat lebih dari satu pembayaran berhasil. Periksa data pembayaran.");
  if (succeeded[0] && (integerMoney(succeeded[0].amount) === null || succeeded[0].amount !== total)) errors.push("Nominal pembayaran berhasil tidak sesuai total snapshot reservasi.");
  const valid = errors.length === 0;
  return { used, remaining, effectivePayment, errors: [...new Set(errors)],
    canUseDeposit: valid && detail.status === "checked_in" && succeeded.length === 1 && remaining !== null && remaining > 0,
    canComplete: valid && detail.status === "checked_in" };
}

export function validateDeposit(detail: PartnerReservationDetail, amountText: string, description: string) {
  const amount = parseDepositAmount(amountText);
  const finance = reservationFinance(detail);
  const errors: { amount?: string; description?: string } = {};
  if (amount === null) errors.amount = "Masukkan nominal rupiah bulat yang lebih dari nol.";
  else if (finance.remaining === null || amount > finance.remaining) errors.amount = "Nominal melebihi sisa deposit.";
  if (!description.trim()) errors.description = "Keterangan pembelian wajib diisi.";
  else if (description.trim().length > 300) errors.description = "Keterangan maksimal 300 karakter.";
  return { amount, errors, allowed: finance.canUseDeposit && Object.keys(errors).length === 0 };
}
