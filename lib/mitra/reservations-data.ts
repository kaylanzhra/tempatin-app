import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { makePartnerReservationsDemo, partnerReservationsDemoEnabled } from "@/lib/mitra/reservations-demo";
import { wibDayBounds, type PartnerReservation, type ReservationFilters } from "@/lib/mitra/reservation-filters";
import { integerMoney, type PartnerReservationDetail } from "@/lib/mitra/reservation-detail";
import { readDemoDetail } from "@/lib/mitra/reservation-demo-state";

type OwnedCafe = { id: string; name: string; address: string };
type Context =
  | { status: "ready"; client: SupabaseClient; cafe: OwnedCafe; userId: string; isDemo: boolean }
  | { status: "no-cafe" | "error"; cafe: null; isDemo: false };
type ReservationRow = {
  id: string; cafe_id: string; booking_code: string; customer_name_snapshot: string | null;
  start_at: string; end_at: string; party_size: number; status: string;
};
const columns = "id,cafe_id,booking_code,customer_name_snapshot,start_at,end_at,party_size,status";

// Routes call requireRole first. Ownership is independently derived from the server session.
export async function getPartnerReservationsContext(): Promise<Context> {
  try {
    const client = await createServerSupabaseClient();
    if (!client) return { status: "error", cafe: null, isDemo: false };
    const { data: { user }, error } = await client.auth.getUser();
    if (error || !user) return { status: "error", cafe: null, isDemo: false };
    const cafeResult = await client.from("cafes").select("id,name,address").eq("partner_id", user.id).maybeSingle<OwnedCafe>();
    if (cafeResult.error) return { status: "error", cafe: null, isDemo: false };
    if (!cafeResult.data) return { status: "no-cafe", cafe: null, isDemo: false };
    return { status: "ready", client, cafe: cafeResult.data, userId: user.id, isDemo: partnerReservationsDemoEnabled(process.env) };
  } catch { return { status: "error", cafe: null, isDemo: false }; }
}

function mapReservation(row: ReservationRow): PartnerReservation {
  return { id: row.id, cafeId: row.cafe_id, code: row.booking_code, customerName: row.customer_name_snapshot?.trim() || "Pemesan",
    startAt: row.start_at, endAt: row.end_at, partySize: row.party_size, status: row.status, isDemo: false };
}

/** Read the entire selected day in batches: totals must not be capped by PostgREST. */
export async function getPartnerReservations(context: Extract<Context, { status: "ready" }>, filters: ReservationFilters): Promise<{ status: "ok"; rows: PartnerReservation[] } | { status: "error" }> {
  try {
    if (context.isDemo) {
      const rows = await Promise.all(makePartnerReservationsDemo(context.cafe.id).map(async (row) => {
        const detail = await readDemoDetail(context.userId, row);
        return { ...row, status: detail.status };
      }));
      return { status: "ok", rows };
    }
    const { start, end } = wibDayBounds(filters.date);
    const rows: PartnerReservation[] = [];
    const batchSize = 500;
    for (let offset = 0; ; offset += batchSize) {
      const result = await context.client.from("reservations").select(columns)
        .eq("cafe_id", context.cafe.id).gte("start_at", start).lt("start_at", end)
        .order("start_at").order("id").range(offset, offset + batchSize - 1).returns<ReservationRow[]>();
      if (result.error) return { status: "error" };
      const batch = result.data ?? [];
      rows.push(...batch.filter((row) => row.cafe_id === context.cafe.id).map(mapReservation));
      if (batch.length < batchSize) break;
    }
    return { status: "ok", rows };
  } catch { return { status: "error" }; }
}

export async function getPartnerReservationDetail(context: Extract<Context, { status: "ready" }>, id: string): Promise<{ status: "ok"; reservation: PartnerReservationDetail | null } | { status: "error" }> {
  try {
    if (context.isDemo) {
      const row = makePartnerReservationsDemo(context.cafe.id).find((row) => row.id === id && row.cafeId === context.cafe.id);
      return { status: "ok", reservation: row ? await readDemoDetail(context.userId, row) : null };
    }
    if (!/^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(id)) return { status: "ok", reservation: null };
    // Read the owned row only: snapshot columns are validated below, never read from booking settings.
    const { data, error } = await context.client.from("reservations").select("*")
      .eq("id", id).eq("cafe_id", context.cafe.id).maybeSingle<ReservationRow & Record<string, unknown>>();
    if (error) return { status: "error" };
    if (!data || data.cafe_id !== context.cafe.id) return { status: "ok", reservation: null };
    const [payments, usages] = await Promise.all([
      readRelated<PaymentRow>(context.client, "payments", id, "id,status,amount,is_simulation,created_at"),
      readRelated<UsageRow>(context.client, "deposit_usages", id, "id,amount,description,recorded_by,idempotency_key,created_at"),
    ]);
    const depositTotal = integerMoney(data.deposit_total);
    const platformFee = integerMoney(data.platform_fee_total ?? data.platform_fee_snapshot ?? data.platform_fee);
    const snapshotTotal = data.total_amount ?? data.total_payment;
    const totalAmount = snapshotTotal === undefined && depositTotal !== null && platformFee !== null ? integerMoney(depositTotal + platformFee) : integerMoney(snapshotTotal);
    const text = (value: unknown) => typeof value === "string" && value.trim() ? value : null;
    return { status: "ok", reservation: { ...mapReservation(data), areaPreference: text(data.area_preference), notes: text(data.notes),
      checkedInAt: text(data.checked_in_at), completedAt: text(data.completed_at), depositTotal, platformFee, totalAmount,
      payments: payments.map((row) => ({ id: row.id, status: row.status, amount: integerMoney(row.amount), isSimulation: row.is_simulation === true, createdAt: row.created_at })),
      usages: usages.map((row) => ({ id: row.id, amount: integerMoney(row.amount) ?? Number.NaN, description: row.description, recordedBy: row.recorded_by, idempotencyKey: row.idempotency_key, createdAt: row.created_at })),
    } };
  } catch { return { status: "error" }; }
}

type PaymentRow = { id: string; status: string; amount: number | string; is_simulation: boolean; created_at: string };
type UsageRow = { id: string; amount: number | string; description: string; recorded_by: string; idempotency_key: string; created_at: string };
async function readRelated<T>(client: SupabaseClient, table: "payments" | "deposit_usages", id: string, select: string): Promise<T[]> {
  const rows: T[] = [];
  for (let offset = 0; ; offset += 500) {
    const result = await client.from(table).select(select).eq("reservation_id", id)
      .order("created_at").order("id").range(offset, offset + 499).returns<T[]>();
    if (result.error) throw new Error("Riwayat reservasi belum dapat dimuat.");
    rows.push(...(result.data ?? []));
    if ((result.data ?? []).length < 500) return rows;
  }
}
