import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { BookingConfirmation } from "@/components/reservation-checkout";
import { requireRole } from "@/lib/auth/guards";

export const metadata: Metadata = { title: "Konfirmasi Pemesanan | Tempat.In" };

export default async function BookingConfirmationPage({ searchParams }: PageProps<"/reservasi/konfirmasi">) {
  const profile = await requireRole("pengguna", "/reservasi/konfirmasi");
  const query = await searchParams;
  const bookingCode = typeof query.booking === "string" ? query.booking : "";
  if (!bookingCode) redirect("/jelajah-tempat");
  return <BookingConfirmation bookingCode={bookingCode} userId={profile.userId} />;
}
