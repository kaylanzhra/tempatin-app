import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth/guards";
import { getUserBookingByCode } from "@/lib/user/bookings-data";
import { BookingDetailPage } from "@/components/booking-detail-page";

export const metadata: Metadata = { title: "Detail Pemesanan | Tempat.In" };

export default async function BookingDetailRoute({ params }: PageProps<"/pengguna/[bookingCode]">) {
  await requireRole("pengguna", "/pengguna");
  const { bookingCode } = await params;
  const result = await getUserBookingByCode(bookingCode);
  if (!result.booking) notFound();
  return <BookingDetailPage booking={result.booking} />;
}
