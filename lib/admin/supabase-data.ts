import "server-only";

import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createAdminServiceClient, listAuthUsers } from "./user-accounts-data";
import type { AdminPartner } from "./partner-data";
import type { AdminDashboardData } from "./dashboard-data";

type CafeRow = {
  id: string;
  partner_id: string | null;
  name: string;
  address: string;
  description: string | null;
  photo_url: string | null;
  listing_status: string | null;
};

function status(value: string | null): AdminPartner["status"] {
  return value?.toLowerCase() === "active" ? "Aktif" : "Nonaktif";
}

function time(value: string | null | undefined, fallback: string) {
  return value?.slice(0, 5) || fallback;
}

export async function getAdminPartners(): Promise<{ partners: AdminPartner[]; accounts: Array<{ id: string; name: string; email: string }>; error: string | null }> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { partners: [], accounts: [], error: "Koneksi Supabase belum dikonfigurasi." };

  const adminService = createAdminServiceClient();
  if (!adminService) return { partners: [], accounts: [], error: "Konfigurasi admin belum lengkap. Tambahkan SUPABASE_SERVICE_ROLE_KEY hanya di environment server." };
  const [{ users, error: usersError }, cafesResult, profilesResult, capacityResult, hoursResult, facilitiesResult] = await Promise.all([
    listAuthUsers(adminService),
    adminService.from("cafes").select("id,partner_id,name,address,description,photo_url,listing_status").order("name"),
    adminService.from("profiles").select("id,full_name,role").eq("role", "mitra"),
    adminService.from("cafe_capacity").select("cafe_id,total_seats").returns<Array<{ cafe_id: string; total_seats: number | null }>>(),
    adminService.from("cafe_operating_hours").select("cafe_id,open_time,close_time,is_closed").eq("is_closed", false).order("day_of_week"),
    adminService.from("cafe_facilities").select("cafe_id,facility_id,facilities(id,name)").returns<Array<{ cafe_id: string; facility_id: string; facilities: { id: string; name: string } | { id: string; name: string }[] | null }>>(),
  ]);

  if (usersError || cafesResult.error) {
    console.error("Gagal mengambil database mitra:", usersError ?? cafesResult.error?.message ?? profilesResult.error?.message ?? capacityResult.error?.message ?? hoursResult.error?.message ?? facilitiesResult.error?.message);
    return { partners: [], accounts: [], error: "Daftar kafe belum dapat dimuat. Pastikan policy admin Supabase sudah diterapkan." };
  }

  if (profilesResult.error || capacityResult.error || hoursResult.error || facilitiesResult.error) {
    console.error("Detail database mitra belum lengkap:", profilesResult.error?.message ?? capacityResult.error?.message ?? hoursResult.error?.message ?? facilitiesResult.error?.message);
  }

  const profiles = new Map((profilesResult.data ?? []).map((profile) => [profile.id, profile]));
  const authUsers = new Map((users ?? []).map((user) => [user.id, user]));
  const capacities = new Map((capacityResult.data ?? []).map((row) => [row.cafe_id, Number(row.total_seats) || 0]));
  const hours = new Map<string, { openTime: string; closeTime: string }>();
  for (const row of hoursResult.data ?? []) {
    if (!hours.has(row.cafe_id)) hours.set(row.cafe_id, { openTime: time(row.open_time, "08:00"), closeTime: time(row.close_time, "22:00") });
  }
  const facilities = new Map<string, string[]>();
  for (const row of facilitiesResult.data ?? []) {
    const relation = Array.isArray(row.facilities) ? row.facilities[0] : row.facilities;
    if (relation) facilities.set(row.cafe_id, [...(facilities.get(row.cafe_id) ?? []), relation.id]);
  }

  return {
    accounts: (profilesResult.data ?? []).map((profile) => ({ id: profile.id, name: profile.full_name ?? "Mitra", email: authUsers.get(profile.id)?.email ?? "" })),
    partners: ((cafesResult.data ?? []) as CafeRow[]).map((cafe) => {
      const profile = cafe.partner_id ? profiles.get(cafe.partner_id) : undefined;
      const opening = hours.get(cafe.id);
      return {
        id: cafe.id,
        accountId: cafe.partner_id ?? undefined,
        name: cafe.name,
        location: cafe.address,
        email: profile ? authUsers.get(profile.id)?.email ?? "" : "",
        managerName: profile?.full_name ?? "",
        description: cafe.description ?? "",
        openTime: opening?.openTime ?? "08:00",
        closeTime: opening?.closeTime ?? "22:00",
        capacity: capacities.get(cafe.id) ?? 0,
        facilities: facilities.get(cafe.id) ?? [],
        photoDataUrl: cafe.photo_url ?? "",
        status: status(cafe.listing_status),
        accountMode: "link",
      };
    }),
    error: null,
  };
}

function dayKey(date: Date) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

function startOfToday() {
  return new Date(`${dayKey(new Date())}T00:00:00+07:00`);
}

export async function getAdminDashboardData(): Promise<AdminDashboardData & { error: string | null }> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { source: "supabase", metrics: [], reservations: [], reports: [], error: "Koneksi Supabase belum dikonfigurasi." };
  const today = startOfToday();
  const tomorrow = new Date(today.getTime() + 86400000);
  const weekAgo = new Date(today.getTime() - 6 * 86400000);
  const [activePartners, users, todayReservations, weekReservations, openReports] = await Promise.all([
    supabase.from("cafes").select("id", { count: "exact", head: true }).eq("listing_status", "active"),
    supabase.from("profiles").select("id", { count: "exact", head: true }).eq("role", "pengguna"),
    supabase.from("reservations").select("id", { count: "exact", head: true }).gte("start_at", today.toISOString()).lt("start_at", tomorrow.toISOString()),
    supabase.from("reservations").select("start_at").gte("start_at", weekAgo.toISOString()).lt("start_at", tomorrow.toISOString()),
    supabase.from("reports").select("id", { count: "exact", head: true }).in("status", ["new", "in_progress", "baru", "ditindaklanjuti"]),
  ]);
  if (activePartners.error || users.error || todayReservations.error || weekReservations.error || openReports.error) {
    return { source: "supabase", metrics: [], reservations: [], reports: [], error: "Ringkasan dashboard belum dapat dimuat. Coba muat ulang halaman." };
  }
  const byDay = new Map<string, number>();
  for (const row of weekReservations.data ?? []) {
    const key = dayKey(new Date(row.start_at));
    byDay.set(key, (byDay.get(key) ?? 0) + 1);
  }
  const reservations = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(weekAgo.getTime() + index * 86400000);
    return { date: date.toISOString(), shortDate: new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", timeZone: "Asia/Jakarta" }).format(date), count: byDay.get(dayKey(date)) ?? 0 };
  });
  const { data: reports } = await supabase.from("reports").select("id,category,description,status,created_at,cafes(name)").in("status", ["new", "in_progress", "baru", "ditindaklanjuti"]).order("created_at", { ascending: false }).limit(5);
  const reportRows = (reports ?? []).map((report) => {
    const cafe = Array.isArray(report.cafes) ? report.cafes[0] : report.cafes;
    const normalized = String(report.status ?? "baru").toLowerCase();
    return { id: String(report.id), cafe: cafe?.name ?? "Kafe", category: String(report.category ?? "Laporan"), issue: String(report.description ?? ""), submittedAt: new Intl.DateTimeFormat("id-ID", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" }).format(new Date(report.created_at)), status: normalized.includes("progress") || normalized.includes("tindak") ? "Ditindaklanjuti" as const : "Baru" as const };
  });
  return { source: "supabase", error: null, metrics: [
    { label: "Mitra aktif", value: String(activePartners.count ?? 0), description: "Listing aktif di platform" },
    { label: "Akun pengguna", value: String(users.count ?? 0), description: "Akun role pengguna" },
    { label: "Reservasi hari ini", value: String(todayReservations.count ?? 0), description: "Di seluruh kafe" },
    { label: "Laporan terbuka", value: String(openReports.count ?? 0), description: "Perlu ditindaklanjuti" },
  ], reservations, reports: reportRows };
}
