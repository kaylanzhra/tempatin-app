import type { Metadata } from "next";
import { Suspense } from "react";
import { requireRole } from "@/lib/auth/guards";
import { getPartnerReservationsContext, getPartnerReservations } from "@/lib/mitra/reservations-data";
import { parseReservationFilters, reservationListHref, selectReservations, type ReservationQuery } from "@/lib/mitra/reservation-filters";
import { ReservationListView, ReservationState, ReservationWorkspace } from "@/components/mitra/reservation-views";
import styles from "@/components/mitra/mitra-dashboard.module.css";

export const metadata: Metadata = { title: "Reservasi Mitra | Tempat.In" };

type ReservationsPageProps = { searchParams: Promise<ReservationQuery> };

async function ReservationsContent({ searchParams }: ReservationsPageProps) {
  const filters = parseReservationFilters(await searchParams);
  const profile = await requireRole("mitra", reservationListHref(filters));
  const context = await getPartnerReservationsContext();
  const result = context.status === "ready" ? await getPartnerReservations(context, filters) : null;
  return <ReservationWorkspace cafeName={context.cafe?.name ?? "Kafe Anda"} fullName={profile.fullName ?? "Akun mitra"} isDemo={context.isDemo}>
    {context.status !== "ready" ? <ReservationState kind={context.status} /> : result?.status === "ok"
      ? <ReservationListView filters={filters} data={selectReservations(result.rows, filters)} />
      : <ReservationState kind="error" backHref={reservationListHref(filters)} />}
  </ReservationWorkspace>;
}

export default function PartnerReservationsPage(props: ReservationsPageProps) {
  return <Suspense fallback={<main className={styles.main} aria-busy="true"><p role="status">Memuat reservasi…</p></main>}><ReservationsContent {...props} /></Suspense>;
}
