"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { CafeImage } from "@/components/cafe-image";
import type { CafeListing } from "@/lib/cafe-search-data";
import { writeDemoDraft } from "@/lib/demo-bookings";
import { createReservation } from "@/app/reservasi/actions";

const rupiah = (amount: number) => `Rp${new Intl.NumberFormat("id-ID").format(amount)}`;

export function ReservationForm({ cafe, userId }: { cafe: CafeListing; userId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    const date = String(form.get("tanggal") ?? "");
    const startTime = String(form.get("jam") ?? "");
    const durationHours = Number(form.get("durasi"));
    const guestCount = Number(form.get("jumlah"));
    const seatingArea = String(form.get("area") ?? "") || "Bebas";
    const customerNote = String(form.get("catatan") ?? "").trim();
    if (!date || !startTime || !Number.isInteger(durationHours) || !Number.isInteger(guestCount) || guestCount < 1) {
      setMessage("Lengkapi tanggal, jam, durasi, dan jumlah orang dengan benar.");
      return;
    }
    if (date < todayInJakarta()) {
      setMessage("Tanggal kunjungan tidak boleh lewat.");
      return;
    }
    if (new Date(`${date}T${startTime}:00+07:00`).getTime() <= Date.now()) {
      setMessage("Pilih waktu kunjungan yang belum lewat.");
      return;
    }
    const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
    const hours = cafe.operatingHours.find((item) => item.dayOfWeek === weekday);
    if (hours && (hours.isClosed || !fitsHours(startTime, durationHours, hours.openTime, hours.closeTime))) {
      setMessage("Jadwal yang dipilih berada di luar jam operasional kafe.");
      return;
    }
    const depositPerGuest = cafe.bookingSettings?.depositPerPerson;
    const platformFee = cafe.bookingSettings?.platformFeePerBooking;
    if (depositPerGuest === undefined || platformFee === undefined) {
      setMessage("Informasi biaya kafe belum tersedia, jadi reservasi belum dapat dilanjutkan.");
      return;
    }
    if (guestCount > (cafe.capacity?.reservationQuota ?? 30)) {
      setMessage(`Jumlah orang melebihi batas demo kuota reservasi (${cafe.capacity?.reservationQuota ?? 30} orang).`);
      return;
    }
    const initialDeposit = depositPerGuest * guestCount;
    const now = new Date();
    const endTime = addHours(startTime, durationHours);
    const code = createBookingCode(now);
    const startAt = new Date(`${date}T${startTime}:00+07:00`);
    const endAt = new Date(startAt.getTime() + durationHours * 60 * 60 * 1000);
    const booking = {
      reservationId: code, cafeId: cafe.id, cafeName: cafe.name, location: cafe.address,
      reservationStatus: "Menunggu Pembayaran", paymentStatus: "pending", reservationDate: date,
      startTime, endTime, durationHours, guestCount, seatingArea, customerNote,
      depositPerGuest, initialDeposit, platformFee, totalPayment: initialDeposit + platformFee,
      depositUsed: 0, remainingDeposit: initialDeposit, paymentTimestamp: null,
      expiresAt: "", paymentMethod: "QRIS simulasi",
    } as const;
    const result = await createReservation({
      cafeId: cafe.id,
      bookingCode: code,
      startAt: startAt.toISOString(),
      endAt: endAt.toISOString(),
      partySize: guestCount,
      areaPreference: seatingArea,
      notes: customerNote,
      depositTotal: initialDeposit,
      platformFeeTotal: platformFee,
      totalAmount: initialDeposit + platformFee,
    });
    if (!result.ok) { setMessage(result.error ?? "Reservasi belum tersimpan. Coba lagi."); return; }
    try { writeDemoDraft(userId, booking); } catch { /* The database record is already durable. */ }
    setBusy(true);
    router.push(`/reservasi/konfirmasi?booking=${encodeURIComponent(code)}`);
  }

  return <>
    <div className="reservation-layout">
      <section className="reservation-card"><div><h2>Rencana kunjungan</h2><p className="checkout-muted">Tentukan jadwal dan kebutuhan tempatmu.</p></div>
        <form className="visit-form" onSubmit={submit}>
          <label>Tanggal<input name="tanggal" type="date" min={todayInJakarta()} required /></label>
          <label>Jam mulai<input name="jam" type="time" required /></label>
          <label>Durasi<select name="durasi" defaultValue="2"><option value="1">1 jam</option><option value="2">2 jam</option><option value="3">3 jam</option><option value="4">4 jam</option></select></label>
          <label>Jumlah orang<input name="jumlah" type="number" min="1" max={cafe.capacity?.reservationQuota || 30} defaultValue="2" required /></label>
          <label>Preferensi area<select name="area" defaultValue=""><option value="">Bebas</option>{cafe.facilities.some((item) => item.name.toLocaleLowerCase("id-ID").includes("indoor")) && <option>Indoor</option>}{cafe.facilities.some((item) => item.name.toLocaleLowerCase("id-ID").includes("outdoor")) && <option>Outdoor</option>}</select></label>
          <label className="visit-note-field">Catatan untuk kafe<textarea name="catatan" rows={3} maxLength={300} placeholder="Contoh: dekat colokan" /></label>
          <p className="reservation-capacity-note">Data kafe dan pembayaran pada alur ini adalah simulasi. Ketersediaan akhir tetap perlu dikonfirmasi.</p>
          {message && <p className="checkout-inline-error" role="alert">{message}</p>}
          <button type="submit" className="button button-primary checkout-submit" disabled={busy}>{busy ? "Menyiapkan ringkasan…" : "Lanjut Bayar"}</button>
        </form>
      </section>
      <aside className="reservation-card reservation-cafe"><CafeImage src={cafe.photoUrl || "/images/cafe-interior.svg"} name={cafe.name} placeholder={Boolean(cafe.isDemo || !cafe.photoUrl)} /><div><h2>{cafe.name}</h2><p>{cafe.address}</p></div><div className="place-pricing"><div className="place-price-row"><span>Deposit per orang</span><strong>{cafe.bookingSettings ? rupiah(cafe.bookingSettings.depositPerPerson) : "Belum tersedia"}</strong></div><p className="place-deposit-note">Deposit digunakan untuk pembelian menu di kafe.</p><p className="place-fee-note">Biaya platform {cafe.bookingSettings ? rupiah(cafe.bookingSettings.platformFeePerBooking) : "belum tersedia"} per booking.</p></div><Link href={`/kafe/${cafe.id}`} className="checkout-cafe-link">Lihat detail kafe</Link></aside>
    </div>
  </>;
}

function todayInJakarta() {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  return `${parts.find((part) => part.type === "year")?.value}-${parts.find((part) => part.type === "month")?.value}-${parts.find((part) => part.type === "day")?.value}`;
}
function minutes(value: string) { const [hour, minute] = value.split(":").map(Number); return hour * 60 + minute; }
function fitsHours(start: string, duration: number, open: string, close: string) {
  const startAt = minutes(start); const closeAt = minutes(close);
  if (closeAt <= minutes(open)) return startAt >= minutes(open) || startAt + duration * 60 <= closeAt;
  return startAt >= minutes(open) && startAt + duration * 60 <= closeAt;
}
function addHours(value: string, duration: number) {
  const total = (minutes(value) + duration * 60) % (24 * 60);
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}
function createBookingCode(now: Date) {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Jakarta", year: "2-digit", month: "2-digit", day: "2-digit" }).formatToParts(now);
  const codeDate = `${parts.find((part) => part.type === "year")?.value}${parts.find((part) => part.type === "month")?.value}${parts.find((part) => part.type === "day")?.value}`;
  return `TI-${codeDate}-${String(Math.floor(Math.random() * 900_000) + 100_000)}`;
}
