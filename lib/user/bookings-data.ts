import "server-only";

import { createServerSupabaseClient } from "@/lib/supabase/server";

export type UserBooking = {
  cafeId: string;
  cafe: string;
  location: string;
  photoUrl: string | null;
  code: string;
  status: "Dikonfirmasi" | "Menunggu Pembayaran" | "Selesai" | "Dibatalkan";
  date: string;
  time: string;
  guests: number;
  area: string;
  deposit: number;
  total: number;
  startAt: string;
  endAt: string | null;
  notes: string;
  deadline?: string;
};

type ReservationRow = {
  id: string;
  booking_code: string | null;
  cafe_id: string;
  start_at: string;
  end_at: string | null;
  party_size: number;
  area_preference: string | null;
  notes: string | null;
  deposit_total: number | null;
  platform_fee_snapshot: number | null;
  total_amount: number | null;
  status: string | null;
};

type CafeRow = { id: string; name: string; address: string; photo_url: string | null };

function statusLabel(value: string | null): UserBooking["status"] {
  switch (value?.toLowerCase()) {
    case "pending_payment":
    case "menunggu_pembayaran":
      return "Menunggu Pembayaran";
    case "completed":
    case "selesai":
      return "Selesai";
    case "cancelled":
    case "dibatalkan":
    case "no_show":
      return "Dibatalkan";
    default:
      return "Dikonfirmasi";
  }
}

function dateLabel(value: string) {
  return new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Jakarta" }).format(new Date(value));
}

function timeLabel(start: string, end: string | null) {
  const format = new Intl.DateTimeFormat("id-ID", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Jakarta" });
  return `${format.format(new Date(start)).replace(":", ".")}–${end ? `${format.format(new Date(end)).replace(":", ".")} ` : ""}WIB`;
}

export async function getUserBookings() {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { bookings: [] as UserBooking[], error: "Koneksi database belum tersedia." };
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { bookings: [] as UserBooking[], error: "Sesi pengguna tidak ditemukan." };

  const { data: reservations, error: reservationsError } = await supabase
    .from("reservations")
    .select("id,booking_code,cafe_id,start_at,end_at,party_size,area_preference,notes,deposit_per_person_snapshot,deposit_total,platform_fee_snapshot,total_amount,status")
    .eq("user_id", user.id)
    .order("start_at", { ascending: false })
    .returns<ReservationRow[]>();
  if (reservationsError) {
    console.error("Gagal mengambil reservasi pengguna:", reservationsError.message);
    return { bookings: [], error: "Reservasi belum dapat dimuat. Coba muat ulang halaman." };
  }

  const cafeIds = [...new Set((reservations ?? []).map((reservation) => reservation.cafe_id))];
  if (!cafeIds.length) return { bookings: [], error: null };
  const { data: cafes, error: cafesError } = await supabase.from("cafes").select("id,name,address,photo_url").in("id", cafeIds).returns<CafeRow[]>();
  if (cafesError) {
    console.error("Gagal mengambil nama kafe reservasi:", cafesError.message);
    return { bookings: [], error: "Informasi kafe pada reservasi belum dapat dimuat." };
  }
  const cafesById = new Map((cafes ?? []).map((cafe) => [cafe.id, cafe]));
  return {
    error: null,
    bookings: (reservations ?? []).flatMap((reservation) => {
      const cafe = cafesById.get(reservation.cafe_id);
      if (!cafe) return [];
      const status = statusLabel(reservation.status);
      return [{
        cafeId: cafe.id,
        cafe: cafe.name,
        location: cafe.address,
        photoUrl: cafe.photo_url,
        code: reservation.booking_code ?? reservation.id,
        status,
        date: dateLabel(reservation.start_at),
        time: timeLabel(reservation.start_at, reservation.end_at),
        guests: Number(reservation.party_size) || 0,
        area: reservation.area_preference || "Bebas",
        deposit: Number(reservation.deposit_total) || 0,
        total: Number(reservation.total_amount) || 0,
        startAt: reservation.start_at,
        endAt: reservation.end_at,
        notes: reservation.notes || "Tidak ada catatan",
      } satisfies UserBooking];
    }),
  };
}

export async function getUserBookingByCode(code: string) {
  const result = await getUserBookings();
  return {
    ...result,
    booking: result.bookings.find((booking) => booking.code === code) ?? null,
  };
}
