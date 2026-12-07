import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth/guards";
import { BookingDetailPage } from "@/components/booking-detail-page";

export const metadata: Metadata = { title: "Detail Pemesanan | Tempat.In" };

export default async function BookingDetailRoute({ params }: PageProps<"/pengguna/[bookingCode]">) {
  await requireRole("pengguna", "/pengguna");
  const { bookingCode } = await params;
  if (bookingCode !== "TI-261124-001") notFound();
  return <BookingDetailPage />;
}
