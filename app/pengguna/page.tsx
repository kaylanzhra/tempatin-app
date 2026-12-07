import type { Metadata } from "next";
import { BookingsPage } from "@/components/bookings-page";
import { requireRole } from "@/lib/auth/guards";

export const metadata: Metadata = { title: "Pemesanan Saya | Tempat.In" };

export default async function UserAreaPage() {
  const profile = await requireRole("pengguna", "/pengguna");
  return <BookingsPage userId={profile.userId} />;
}
