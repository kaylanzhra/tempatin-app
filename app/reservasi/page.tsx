import { Suspense } from "react";
import { redirect } from "next/navigation";
import Link from "next/link";
import { Navbar } from "@/components/navbar";
import { ReservationForm } from "@/components/reservation-form";
import { CheckoutSteps, ReservationFooter } from "@/components/checkout-ui";
import { getActiveCafeById } from "@/lib/cafe-search-data";
import { getDemoPlaceById } from "@/lib/demo-place-search";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getAccountProfile, roleDestinations } from "@/lib/auth/roles";

export default function ReservationFormPage({ searchParams }: PageProps<"/reservasi">) {
  return <Suspense fallback={<main className="shell reservation-page"><p role="status">Memuat rencana kunjungan…</p></main>}><ReservationFormRoute searchParams={searchParams} /></Suspense>;
}

async function ReservationFormRoute({ searchParams }: Pick<PageProps<"/reservasi">, "searchParams">) {
  const query = await searchParams;
  const cafeId = typeof query.cafe === "string" ? query.cafe : "";
  const existingBooking = typeof query.booking === "string" ? query.booking : "";
  if (existingBooking) redirect(`/reservasi/pembayaran?booking=${encodeURIComponent(existingBooking)}`);
  const returnPath = `/reservasi?${new URLSearchParams({ cafe: cafeId }).toString()}`;
  const supabase = await createServerSupabaseClient();
  const { data: auth } = supabase ? await supabase.auth.getUser() : { data: { user: null } };
  if (!auth.user) redirect(`/login?next=${encodeURIComponent(returnPath)}`);
  const profile = await getAccountProfile(supabase!, auth.user.id);
  if (!profile || !profile.isActive || profile.role !== "pengguna") redirect(roleDestinations[profile?.role ?? "pengguna"]);

  const result = await getActiveCafeById(cafeId);
  const cafe = result.status === "ok" ? result.data ?? getDemoPlaceById(cafeId) : getDemoPlaceById(cafeId);
  if (!cafe) return <><Navbar /><main className="shell reservation-error"><h1>Kafe belum dapat dipilih</h1><p>Informasi kafe tidak tersedia. Silakan kembali ke Jelajah Tempat.</p><Link href="/jelajah-tempat" className="button button-primary">Jelajahi kafe</Link></main></>;

  return <><Navbar activeHref="/pengguna" /><main className="shell reservation-page"><Link href={`/kafe/${cafe.id}`} className="cafe-back-link">← Kembali ke detail kafe</Link><CheckoutSteps active={1} /><h1>Atur kunjungan</h1><p className="reservation-intro">Pilih jadwal dan jumlah orang untuk {cafe.name}.</p><ReservationForm cafe={cafe} userId={auth.user.id} /></main><ReservationFooter /></>;
}
