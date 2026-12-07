import type { Metadata } from "next";
import { BookingsPage } from "@/components/bookings-page";
import { requireRole } from "@/lib/auth/guards";
import { getUserBookings } from "@/lib/user/bookings-data";

export const metadata: Metadata = { title: "Pemesanan Saya | Tempat.In" };

export default async function UserAreaPage() {
  await requireRole("pengguna", "/pengguna");
  const result = await getUserBookings();
  return <BookingsPage bookings={result.bookings} error={result.error} />;
}
