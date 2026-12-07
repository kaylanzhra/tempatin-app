import "server-only";

import { createServerSupabaseClient } from "@/lib/supabase/server";

export type MitraReservation = {
  id: string;
  code: string;
  name: string;
  startAt: string;
  partySize: number;
  status: string;
  checkedInAt: string | null;
};

export type MitraDashboardData = {
  source: "supabase" | "simulation";
  cafe: { id: string; name: string; address: string } | null;
  capacity: { total: number; reservationQuota: number; walkInQuota: number; walkInOccupied: number; updatedBy: string | null; updatedAt: string | null };
  bookingSettings: { depositPerPerson: number; platformFeePerBooking: number } | null;
  reservationsToday: number;
  checkedInSeats: number;
  trend: Array<{ label: string; date: string; count: number }>;
  reservations: MitraReservation[];
  error: string | null;
};

function dateKey(date: Date) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

function startOfTodayWib() {
  const key = dateKey(new Date());
  return new Date(`${key}T00:00:00+07:00`);
}

function accepted(status: string) {
  return ["confirmed", "checked_in", "completed", "dikonfirmasi", "sedang_di_kafe", "selesai"].includes(status.toLowerCase());
}

type ReservationRow = {
  id: string;
  booking_code: string | null;
  start_at: string;
  party_size: number;
  status: string | null;
  checked_in_at: string | null;
  profiles: { full_name: string | null } | { full_name: string | null }[] | null;
};
type WeeklyReservationRow = Pick<ReservationRow, "start_at" | "status">;

function mapReservation(row: ReservationRow): MitraReservation {
  const guest = Array.isArray(row.profiles) ? row.profiles[0] : row.profiles;
  return {
    id: String(row.id),
    code: String(row.booking_code ?? "—"),
    name: guest?.full_name || "Pemesan",
    startAt: String(row.start_at),
    partySize: Number(row.party_size) || 0,
    status: String(row.status ?? "Menunggu konfirmasi"),
    checkedInAt: row.checked_in_at ?? null,
  };
}

function demoDashboard(): MitraDashboardData {
  const today = startOfTodayWib();
  const reservations: MitraReservation[] = [
    { id: "demo-1", code: "TI-261129-001", name: "Kayla Nazhirah", startAt: new Date(today.getTime() + 14 * 3600000).toISOString(), partySize: 2, status: "checked_in", checkedInAt: new Date(today.getTime() + 8 * 3600000).toISOString() },
    { id: "demo-2", code: "TI-261129-002", name: "Dimas Pratama", startAt: new Date(today.getTime() + 15 * 3600000).toISOString(), partySize: 3, status: "confirmed", checkedInAt: null },
    { id: "demo-3", code: "TI-261129-003", name: "Nisa Amalia", startAt: new Date(today.getTime() + 16 * 3600000).toISOString(), partySize: 1, status: "confirmed", checkedInAt: null },
  ];
  return {
    source: "simulation",
    cafe: { id: "demo-kafe-nusa", name: "Kafe Nusa", address: "Jatinangor · Listing aktif" },
    capacity: { total: 30, reservationQuota: 20, walkInQuota: 10, walkInOccupied: 6, updatedBy: null, updatedAt: new Date(today.getTime() - 5 * 60000).toISOString() },
    bookingSettings: { depositPerPerson: 20000, platformFeePerBooking: 1000 },
    reservationsToday: 12,
    checkedInSeats: 8,
    trend: Array.from({ length: 7 }, (_, i) => {
      const day = new Date(today.getTime() - (6 - i) * 86400000);
      const count = [5, 8, 6, 10, 7, 9, 12][i];
      return { date: dateKey(day), label: new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", timeZone: "Asia/Jakarta" }).format(day), count };
    }),
    reservations,
    error: null,
  };
}

function failedDashboard(cafe: MitraDashboardData["cafe"], message: string): MitraDashboardData {
  return {
    source: "supabase",
    cafe,
    capacity: { total: 0, reservationQuota: 0, walkInQuota: 0, walkInOccupied: 0, updatedBy: null, updatedAt: null },
    bookingSettings: null,
    reservationsToday: 0,
    checkedInSeats: 0,
    trend: [],
    reservations: [],
    error: message,
  };
}

export async function getMitraDashboardData(): Promise<MitraDashboardData> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return demoDashboard();

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return failedDashboard(null, "Sesi mitra tidak ditemukan.");

  const { data: cafe, error: cafeError } = await supabase.from("cafes")
    .select("id,name,address,cafe_capacity(total_seats,reservation_quota,walk_in_quota,walk_in_occupied,updated_by,updated_at),cafe_booking_settings(deposit_per_person,platform_fee_per_booking)")
    .eq("partner_id", user.id).maybeSingle();
  if (cafeError) return failedDashboard(null, "Data kafe belum dapat dimuat. Coba muat ulang halaman.");
  if (!cafe) return { ...failedDashboard(null, ""), error: null };

  const today = startOfTodayWib();
  const tomorrow = new Date(today.getTime() + 86400000);
  const weekAgo = new Date(today.getTime() - 6 * 86400000);
  const [todayResult, weekResult] = await Promise.all([
    supabase.from("reservations").select("id,booking_code,start_at,party_size,status,checked_in_at,created_at,profiles(full_name)")
      .eq("cafe_id", cafe.id).gte("start_at", today.toISOString()).lt("start_at", tomorrow.toISOString()).order("created_at", { ascending: false }).returns<ReservationRow[]>(),
    supabase.from("reservations").select("start_at,status")
      .eq("cafe_id", cafe.id).gte("start_at", weekAgo.toISOString()).lt("start_at", tomorrow.toISOString()).returns<WeeklyReservationRow[]>(),
  ]);
  if (todayResult.error || weekResult.error) return failedDashboard({ id: cafe.id, name: cafe.name, address: cafe.address }, "Ringkasan reservasi belum dapat dimuat. Coba muat ulang halaman.");

  const validToday = (todayResult.data ?? []).filter((row) => accepted(String(row.status)));
  const validWeek = (weekResult.data ?? []).filter((row) => accepted(String(row.status)));
  const capacityRelation = Array.isArray(cafe.cafe_capacity) ? cafe.cafe_capacity[0] : cafe.cafe_capacity;
  const settingsRelation = Array.isArray(cafe.cafe_booking_settings) ? cafe.cafe_booking_settings[0] : cafe.cafe_booking_settings;
  const byDay = new Map<string, number>();
  for (const row of validWeek) {
    const key = dateKey(new Date(row.start_at));
    byDay.set(key, (byDay.get(key) ?? 0) + 1);
  }
  const trend = Array.from({ length: 7 }, (_, i) => {
    const day = new Date(weekAgo.getTime() + i * 86400000);
    const key = dateKey(day);
    return { date: key, label: new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", timeZone: "Asia/Jakarta" }).format(day), count: byDay.get(key) ?? 0 };
  });
  return {
    source: "supabase",
    cafe: { id: cafe.id, name: cafe.name, address: cafe.address },
    capacity: {
      total: Number(capacityRelation?.total_seats) || 0,
      reservationQuota: Number(capacityRelation?.reservation_quota) || 0,
      walkInQuota: Number(capacityRelation?.walk_in_quota) || 0,
      walkInOccupied: Number(capacityRelation?.walk_in_occupied) || 0,
      updatedBy: capacityRelation?.updated_by ?? null,
      updatedAt: capacityRelation?.updated_at ?? null,
    },
    bookingSettings: settingsRelation ? { depositPerPerson: Number(settingsRelation.deposit_per_person) || 0, platformFeePerBooking: Number(settingsRelation.platform_fee_per_booking) || 0 } : null,
    reservationsToday: validToday.length,
    checkedInSeats: validToday.filter((row) => row.checked_in_at || ["checked_in", "sedang_di_kafe"].includes(String(row.status).toLowerCase())).reduce((sum, row) => sum + (Number(row.party_size) || 0), 0),
    trend,
    reservations: validToday.slice(0, 8).map(mapReservation),
    error: null,
  };
}
