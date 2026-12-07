import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth/guards";
import { getPartnerReservationsContext, getPartnerReservationDetail } from "@/lib/mitra/reservations-data";
import { parseReservationFilters, reservationDetailHref, reservationListHref, type ReservationQuery } from "@/lib/mitra/reservation-filters";
import { ReservationDetailView, ReservationState, ReservationWorkspace } from "@/components/mitra/reservation-views";
import styles from "@/components/mitra/mitra-dashboard.module.css";

export const metadata: Metadata = { title: "Detail Reservasi Mitra | Tempat.In" };

type ReservationDetailProps = { params: Promise<{ id: string }>; searchParams: Promise<ReservationQuery> };

async function ReservationDetailContent({ params, searchParams }: ReservationDetailProps) {
  const { id } = await params;
  const filters = parseReservationFilters(await searchParams);
  const profile = await requireRole("mitra", reservationDetailHref(id, filters));
  const context = await getPartnerReservationsContext();
  const result = context.status === "ready" ? await getPartnerReservationDetail(context, id) : null;
  if (result?.status === "ok" && !result.reservation) notFound();
  const backHref = reservationListHref(filters);
  return <ReservationWorkspace cafeName={context.cafe?.name ?? "Kafe Anda"} fullName={profile.fullName ?? "Akun mitra"} isDemo={context.isDemo}>
    {context.status !== "ready" ? <ReservationState kind={context.status} /> : result?.status === "ok" && result.reservation
      ? <ReservationDetailView reservation={result.reservation} backHref={backHref} cafeName={context.cafe.name} />
      : <ReservationState kind="error" backHref={backHref} />}
  </ReservationWorkspace>;
}

export default function PartnerReservationDetailPage(props: ReservationDetailProps) {
  return <Suspense fallback={<main className={styles.main} aria-busy="true"><p role="status">Memuat detail reservasi…</p></main>}><ReservationDetailContent {...props} /></Suspense>;
}
