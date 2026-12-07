import type { Metadata } from "next";
import { requireRole } from "@/lib/auth/guards";
import { BookingDetailPage } from "@/components/booking-detail-page";

export const metadata: Metadata = { title: "Detail Pemesanan | Tempat.In" };

export default async function BookingDetailRoute({ params }: PageProps<"/pengguna/[bookingCode]">) {
  const profile = await requireRole("pengguna", "/pengguna");
  const { bookingCode } = await params;
  if (!/^TI-\d{6}-\d{3,6}$/.test(bookingCode)) return <BookingDetailPage bookingCode="" userId={profile.userId} />;
  return <BookingDetailPage bookingCode={bookingCode} userId={profile.userId} />;
}
