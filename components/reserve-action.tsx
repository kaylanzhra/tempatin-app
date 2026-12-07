"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { getBrowserSupabaseClient } from "@/lib/supabase/browser";
import type { CafeListing } from "@/lib/cafe-search-data";

function reservationUrl(cafe: CafeListing) {
  const query = new URLSearchParams({
    cafe: cafe.id,
    nama: cafe.name,
    deposit_per_person: String(cafe.bookingSettings?.depositPerPerson ?? ""),
    platform_fee_per_booking: String(cafe.bookingSettings?.platformFeePerBooking ?? ""),
    total_kursi: String(cafe.capacity?.totalSeats ?? ""),
    kuota_reservasi: String(cafe.capacity?.reservationQuota ?? ""),
    kuota_walk_in: String(cafe.capacity?.walkInQuota ?? ""),
  });
  return `/reservasi?${query.toString()}`;
}

export function ReserveAction({ cafe }: { cafe: CafeListing }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  function continueReservation() {
    if (pending) return;
    startTransition(async () => {
      const supabase = getBrowserSupabaseClient();
      const { data } = supabase ? await supabase.auth.getSession() : { data: { session: null } };
      const path = reservationUrl(cafe);
      if (!data.session) {
        router.push(`/login?next=${encodeURIComponent(path)}`);
        return;
      }
      const { data: profile } = await supabase!.from("profiles").select("role,is_active").eq("id", data.session.user.id).maybeSingle();
      if (profile?.role !== "pengguna" || profile.is_active !== true) {
        router.push(`/login?next=${encodeURIComponent(path)}`);
        return;
      }
      router.push(path);
    });
  }
  return <button type="button" className="place-reserve-button" onClick={continueReservation} disabled={pending} aria-busy={pending}>{pending ? "Menyiapkan…" : "Reservasi"}</button>;
}
