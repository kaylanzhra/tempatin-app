"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Navbar } from "@/components/navbar";
import { CafeImage } from "@/components/cafe-image";
import { readDemoBooking, type DemoBooking } from "@/lib/demo-bookings";

type DetailBooking = {
  code: string; cafe: string; location: string; cafeId: string; date: string; start: string; end: string;
  duration: number; guests: number; area: string; note: string; depositPerGuest: number; fee: number;
  depositUsed: number; paidAt: string | null; status: "Dikonfirmasi" | "Menunggu Pembayaran" | "Kedaluwarsa";
};
const sampleBooking: DetailBooking = { code: "TI-261124-001", cafe: "Kafe Nusa", location: "Jatinangor, Sumedang", cafeId: "demo-kafe-nusa", date: "2026-11-24", start: "14.00", end: "16.00", duration: 2, guests: 2, area: "Indoor", note: "Dekat colokan", depositPerGuest: 20_000, fee: 1_000, depositUsed: 0, paidAt: "2026-11-20T14:58:00+07:00", status: "Dikonfirmasi" };
const money = (value: number) => `Rp${new Intl.NumberFormat("id-ID").format(value)}`;
const formatDate = (value: string) => new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Jakarta" }).format(new Date(`${value.slice(0, 10)}T12:00:00+07:00`));

export function BookingDetailPage({ bookingCode, userId }: { bookingCode: string; userId: string }) {
  const [copied, setCopied] = useState(false);
  const [booking, setBooking] = useState<DetailBooking | null>(bookingCode === sampleBooking.code ? sampleBooking : null);
  // localStorage is only available after hydration; load the selected demo record once mounted.
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (bookingCode === sampleBooking.code) return;
    const item = readDemoBooking(userId, bookingCode);
    setBooking(item ? fromDemoBooking(item) : null);
  }, [bookingCode, userId]);
  /* eslint-enable react-hooks/set-state-in-effect */
  if (!booking) return <div className="booking-detail-page"><Navbar activeHref="/pengguna"/><main className="booking-detail-main"><section className="detail-card"><h1>Detail pesanan tidak ditemukan</h1><p>Pesanan simulasi ini tidak tersedia di browser yang sedang digunakan.</p><Link href="/pengguna" className="button button-detail">Kembali ke Pesanan</Link></section></main></div>;
  const bookingCodeForCopy = booking.code;
  const initialDeposit = booking.depositPerGuest * booking.guests;
  const remainingDeposit = Math.max(0, initialDeposit - booking.depositUsed);
  async function copyCode() {
    try { await navigator.clipboard.writeText(bookingCodeForCopy); setCopied(true); window.setTimeout(() => setCopied(false), 1800); }
    catch { setCopied(false); }
  }
  const paidAt = booking.paidAt ? new Date(booking.paidAt) : null;
  return <div className="booking-detail-page">
    <Navbar activeHref="/pengguna" />
    <main className="booking-detail-main">
      <div className="detail-heading"><div><div className="detail-breadcrumb"><Link href="/pengguna">Pemesanan Saya</Link><span>/</span><span>{booking.code}</span></div><h1>Siap nugas di {booking.cafe}?</h1><p>{booking.status === "Dikonfirmasi" ? "Tunjukkan kode reservasi ini saat kamu tiba di kafe." : booking.status === "Kedaluwarsa" ? "Waktu pembayaran habis. Reservasi ini belum dikonfirmasi." : "Selesaikan pembayaran simulasi untuk mengonfirmasi kunjungan."}</p></div><span className={`booking-status ${booking.status === "Dikonfirmasi" ? "is-confirmed" : booking.status === "Kedaluwarsa" ? "is-quiet" : "is-pending"}`}><i />{booking.status}</span></div>
      <div className="booking-detail-layout">
        <div className="booking-detail-left">
          <section className="detail-card cafe-reservation-card"><CafeImage src="/images/cafe-interior.svg" name={booking.cafe} /><div className="detail-cafe-copy"><div><h2>{booking.cafe}</h2><p>{booking.location}</p></div><div className="reservation-code-panel"><div><span>Nomor reservasi</span><strong>{booking.code}</strong></div><button type="button" onClick={copyCode} aria-live="polite">{copied ? "Tersalin" : "Salin"}</button></div></div></section>
          <section className="detail-card visit-details"><h2>Detail kunjungan</h2><dl><div><dt>Tanggal</dt><dd>{formatDate(booking.date)}</dd></div><div><dt>Waktu</dt><dd>{booking.start}–{booking.end} WIB · {booking.duration} jam</dd></div><div><dt>Jumlah & area</dt><dd>{booking.guests} orang · {booking.area}</dd></div>{booking.note && <div><dt>Catatan untuk mitra</dt><dd>{booking.note}</dd></div>}</dl><p className="detail-note">Preferensi area dan catatan mengikuti ketersediaan di lokasi.</p></section>
          <aside className="previsit-panel"><h2>Sebelum berangkat</h2><p>Datang sesuai jadwal dan tunjukkan kode reservasi ke staf.</p><p>Untuk pakai deposit, staf akan mencatat pembelian menumu.</p></aside>
        </div>
        <div className="booking-detail-right">
          <section className="detail-card payment-detail-card"><div className="detail-card-title"><h2>Rincian pembayaran</h2><span className="paid-badge">{booking.status === "Dikonfirmasi" ? "Lunas" : booking.status === "Kedaluwarsa" ? "Kedaluwarsa" : "Menunggu"}</span></div><div className="detail-money-rows"><div><span>Deposit {money(booking.depositPerGuest)} × {booking.guests} orang</span><strong>{money(initialDeposit)}</strong></div><div><span>Biaya platform · 1 booking</span><strong>{money(booking.fee)}</strong></div></div><div className="detail-grand-total"><strong>Total {booking.status === "Dikonfirmasi" ? "dibayar" : "tagihan"}</strong><b>{money(initialDeposit + booking.fee)}</b></div>{booking.status === "Dikonfirmasi" && paidAt ? <div className="payment-success"><strong>Pembayaran simulasi berhasil</strong><span>{formatDate(paidAt.toISOString())} · {new Intl.DateTimeFormat("id-ID", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" }).format(paidAt)} WIB</span></div> : booking.status === "Kedaluwarsa" ? <p className="checkout-inline-error">Pembayaran kedaluwarsa. Buat reservasi baru untuk melanjutkan.</p> : <Link className="button button-pay detail-retry-payment" href={`/reservasi/pembayaran?booking=${encodeURIComponent(booking.code)}`}>Lanjut Bayar</Link>}<p className="detail-note">Biaya platform tidak menambah nilai deposit.</p></section>
          <section className="detail-card deposit-detail-card"><h2>Deposit di {booking.cafe}</h2><div className="detail-money-rows"><div><span>Deposit awal</span><strong>{money(initialDeposit)}</strong></div><div><span>Sudah dipakai</span><strong>{money(booking.depositUsed)}</strong></div></div><div className="detail-grand-total"><strong>Sisa deposit</strong><b>{money(remainingDeposit)}</b></div><p className="detail-note">Berlaku untuk pembelian menu di kafe ini.</p></section>
          <div className="detail-actions"><Link href="/pengguna">Kembali ke Pesanan</Link><Link href={`/kafe/${booking.cafeId}`}>Lihat Kafe</Link></div>
        </div>
      </div>
    </main>
    <footer className="booking-footer"><div><span>© 2026 Tempat.In · Data simulasi</span><span>Find. Book. Chill.</span><span><Link href="/privasi">Privasi</Link> · <Link href="/ketentuan">Ketentuan</Link></span></div></footer>
  </div>;
}

function fromDemoBooking(item: DemoBooking): DetailBooking {
  return { code: item.reservationId, cafe: item.cafeName, location: item.location, cafeId: item.cafeId, date: item.reservationDate, start: item.startTime.replace(":", "."), end: item.endTime.replace(":", "."), duration: item.durationHours, guests: item.guestCount, area: item.seatingArea, note: item.customerNote, depositPerGuest: item.depositPerGuest, fee: item.platformFee, depositUsed: item.depositUsed, paidAt: item.paymentTimestamp, status: item.reservationStatus };
}
