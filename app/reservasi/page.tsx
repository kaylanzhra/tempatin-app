import { Suspense } from "react";
import { redirect } from "next/navigation";
import Link from "next/link";
import { Navbar } from "@/components/navbar";
import { ReservationConfirmation } from "@/components/reservation-confirmation";
import { getActiveCafeById } from "@/lib/cafe-search-data";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getAccountProfile, roleDestinations } from "@/lib/auth/roles";

export default function ReservationFormPage({ searchParams }: PageProps<"/reservasi">) {
  return (
    <Suspense fallback={<main className="shell reservation-page"><p role="status">Memuat rencana kunjungan…</p></main>}>
      <ReservationForm searchParams={searchParams} />
    </Suspense>
  );
}

async function ReservationForm({ searchParams }: Pick<PageProps<"/reservasi">, "searchParams">) {
  const query = await searchParams;
  const cafeId = typeof query.cafe === "string" ? query.cafe : "";
  const returnPath = `/reservasi?${new URLSearchParams({ cafe: cafeId }).toString()}`;
  const supabase = await createServerSupabaseClient();
  const { data: auth } = supabase ? await supabase.auth.getUser() : { data: { user: null } };
  if (!auth.user) redirect(`/login?next=${encodeURIComponent(returnPath)}`);
  const profile = await getAccountProfile(supabase!, auth.user.id);
  if (!profile || !profile.isActive || profile.role !== "pengguna") redirect(roleDestinations[profile?.role ?? "pengguna"]);

  const result = await getActiveCafeById(cafeId);
  if (result.status !== "ok" || !result.data) return <><Navbar /><main className="shell reservation-error"><h1>Kafe belum dapat dipilih</h1><p>Informasi kafe tidak tersedia. Silakan kembali ke Jelajah Tempat.</p><Link href="/jelajah-tempat" className="button button-primary">Jelajahi kafe</Link></main></>;

  const cafe = result.data;
  return <><Navbar /><main className="shell reservation-page"><Link href={`/kafe/${cafe.id}`} className="cafe-back-link">← Kembali ke detail kafe</Link><h1>Atur kunjungan</h1><p className="reservation-intro">Pilih jadwal dan jumlah orang untuk {cafe.name}.</p>
    <ReservationConfirmation cafe={{ id: cafe.id, name: cafe.name, address: cafe.address, photoUrl: cafe.photoUrl, isDemo: cafe.isDemo, bookingSettings: cafe.bookingSettings }} />
  </main></>;
}
