import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Link from "next/link";
import { Navbar } from "@/components/navbar";
import { SimulatedPayment } from "@/components/reservation-checkout";
import { requireRole } from "@/lib/auth/guards";
import { getActiveCafeById } from "@/lib/cafe-search-data";
import { getDemoPlaceById } from "@/lib/demo-place-search";
import { CafeDetail } from "@/app/kafe/[id]/page";

export const metadata: Metadata = { title: "Pembayaran Simulasi | Tempat.In" };

export default async function SimulatedPaymentPage({ searchParams }: PageProps<"/reservasi/pembayaran">) {
  const profile = await requireRole("pengguna", "/reservasi/pembayaran");
  const query = await searchParams;
  const bookingCode = typeof query.booking === "string" ? query.booking : "";
  if (!bookingCode) redirect("/pengguna");
  const requestedCafeId = typeof query.cafe === "string" ? query.cafe : bookingCode === "TI-261125-002" ? "demo-ruang-teduh" : "";
  const cafeResult = requestedCafeId ? await getActiveCafeById(requestedCafeId) : { status: "ok" as const, data: null };
  const cafe = cafeResult.status === "ok" ? cafeResult.data ?? getDemoPlaceById(requestedCafeId) : getDemoPlaceById(requestedCafeId);
  if (!cafe) redirect("/pengguna");
  return <div className="payment-overlay-page"><Navbar activeHref="/pengguna" /><main className="place-detail shell"><CafeDetail cafe={cafe} /></main><footer className="place-footer"><div className="shell"><span>© 2026 Tempat.In · Data simulasi</span><span>Find. Book. Chill.</span><span><Link href="/privasi">Privasi</Link> · <Link href="/ketentuan">Ketentuan</Link></span></div></footer><SimulatedPayment bookingCode={bookingCode} userId={profile.userId} /></div>;
}
