import type { Metadata } from "next";
import { Suspense } from "react";
import { BookingsPage } from "@/components/bookings-page";
import { requireRole } from "@/lib/auth/guards";
import { getUserBookings } from "@/lib/user/bookings-data";

export const metadata: Metadata = { title: "Pemesanan Saya | Tempat.In" };

export default function UserAreaPage() {
  return (
    <Suspense fallback={<UserAreaLoading />}>
      <UserAreaContent />
    </Suspense>
  );
}

async function UserAreaContent() {
  await requireRole("pengguna", "/pengguna");
  const result = await getUserBookings();
  return <BookingsPage bookings={result.bookings} error={result.error} />;
}

function UserAreaLoading() {
  return (
    <main className="bookings-main" aria-busy="true">
      <p className="booking-empty" role="status">Memuat pemesanan...</p>
    </main>
  );
}
