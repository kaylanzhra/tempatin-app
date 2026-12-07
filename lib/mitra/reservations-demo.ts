import "server-only";
import { wibDate, wibDayBounds, type PartnerReservation } from "@/lib/mitra/reservation-filters";
import type { PartnerReservationDetail } from "@/lib/mitra/reservation-detail";

export function partnerReservationsDemoEnabled(env: { PARTNER_RESERVATIONS_DEMO?: string; NODE_ENV?: string; VERCEL_ENV?: string }) {
  return env.PARTNER_RESERVATIONS_DEMO === "true" && env.VERCEL_ENV !== "production" &&
    (env.NODE_ENV === "development" || env.VERCEL_ENV === "preview");
}

export function makeDemoReservationDetail(row: PartnerReservation): PartnerReservationDetail {
  const paid = ["confirmed", "checked_in", "completed"].includes(row.status);
  const firstExample = row.id.endsWith("-1") && row.status === "checked_in";
  const depositTotal = row.partySize * 20_000;
  const at = (minutes: number) => new Date(Date.parse(row.startAt) + minutes * 60_000).toISOString();
  return { ...row, areaPreference: "Indoor", notes: firstExample ? "Dekat colokan" : null,
    checkedInAt: row.status === "checked_in" || row.status === "completed" ? at(2) : null,
    completedAt: row.status === "completed" ? row.endAt : null, depositTotal, platformFee: 1_000, totalAmount: depositTotal + 1_000,
    payments: [{ id: `payment-${row.id}`, status: paid ? "succeeded" : "pending", amount: depositTotal + 1_000, isSimulation: true, createdAt: row.startAt }],
    usages: firstExample ? [
      { id: `usage-a-${row.id}`, amount: 20_000, description: "Pembelian menu pertama", recordedBy: "demo", idempotencyKey: "seed-a", createdAt: at(10) },
      { id: `usage-b-${row.id}`, amount: 10_000, description: "Tambahan menu", recordedBy: "demo", idempotencyKey: "seed-b", createdAt: at(25) },
    ] : [] };
}

/** Pure fixtures, always scoped to the owned cafe; never inserted into Supabase. */
export function makePartnerReservationsDemo(cafeId: string, now = new Date()): PartnerReservation[] {
  const { start } = wibDayBounds(wibDate(now));
  const startMs = Date.parse(start);
  const names = ["Kayla Nazhirah", "Dimas Pratama", "Nisa Amalia", "Raka Putra", "Sari Lestari", "Bima Saputra", "Alya Putri", "Fajar Ramadhan", "Intan Permata", "Rizky Pratama", "Dewi Anggraini", "Arif Hidayat"];
  const statuses = ["checked_in", "confirmed", "confirmed", "pending_payment", "confirmed", "checked_in", "confirmed", "completed", "confirmed", "checked_in", "cancelled", "expired"];
  const hours = [14, 15, 16, 17, 17.5, 18, 18.5, 19, 19.5, 20, 20.5, 21];
  const parties = [2, 3, 1, 2, 4, 3, 2, 5, 1, 3, 2, 1];
  function make(index: number, offset = 0): PartnerReservation {
    const visitMs = startMs + offset * 86_400_000 + hours[index] * 3_600_000;
    const visitDate = wibDate(new Date(visitMs));
    return { id: `demo-${cafeId}-${visitDate}-${index + 1}`, cafeId,
      code: `TI-${visitDate.replaceAll("-", "").slice(2)}-${String(index + 1).padStart(3, "0")}`,
      customerName: names[index], startAt: new Date(visitMs).toISOString(), endAt: new Date(visitMs + 2 * 3_600_000).toISOString(),
      partySize: parties[index], status: offset === -1 && index === 0 ? "no_show" : statuses[index], isDemo: true };
  }
  return [...names.map((_, index) => make(index)), make(0, -1), make(1, -1), make(0, 1), make(1, 1)];
}
