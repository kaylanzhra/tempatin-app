"use client";

import { useState } from "react";
import Link from "next/link";
import { Navbar } from "@/components/navbar";
import { CafeImage } from "@/components/cafe-image";
import type { UserBooking } from "@/lib/user/bookings-data";

const money = (value: number) => `Rp${new Intl.NumberFormat("id-ID").format(value)}`;
const date = (value: Date) => new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Jakarta" }).format(value);

export function BookingDetailPage({ booking }: { booking: UserBooking }) {
  const [copied, setCopied] = useState(false);
  const initialDeposit = booking.deposit;
  async function copyCode() { try { await navigator.clipboard.writeText(booking.displayCode); setCopied(true); window.setTimeout(() => setCopied(false), 1800); } catch { setCopied(false); } }
  return <div className="booking-detail-page">
    <Navbar activeHref="/pengguna" /><main className="booking-detail-main">
      <div className="detail-heading"><div><div className="detail-breadcrumb"><Link href="/pengguna">Pemesanan Saya</Link><span>/</span><span>{booking.displayCode}</span></div><h1>Siap nugas di {booking.cafe}?</h1><p>Tunjukkan kode reservasi ini saat kamu tiba di kafe.</p></div><span className={`booking-status ${booking.status === "Dibatalkan" ? "is-cancelled" : booking.status === "Menunggu Pembayaran" ? "is-pending" : "is-confirmed"}`}><i />{booking.status}</span></div>
      <div className="booking-detail-layout"><div className="booking-detail-left">
        <section className="detail-card cafe-reservation-card"><CafeImage src={booking.photoUrl || "/images/cafe-interior.svg"} name={booking.cafe} placeholder={!booking.photoUrl} /><div className="detail-cafe-copy"><div><h2>{booking.cafe}</h2><p>{booking.location}</p></div><div className="reservation-code-panel"><div><span>Nomor reservasi</span><strong>{booking.displayCode}</strong></div><button type="button" onClick={copyCode} aria-live="polite">{copied ? "Tersalin" : "Salin"}</button></div></div></section>
        <section className="detail-card visit-details"><h2>Detail kunjungan</h2><dl><div><dt>Tanggal</dt><dd>{date(new Date(booking.startAt))}</dd></div><div><dt>Waktu</dt><dd>{booking.time}</dd></div><div><dt>Jumlah & area</dt><dd>{booking.guests} orang · {booking.area}</dd></div><div><dt>Catatan untuk mitra</dt><dd>{booking.notes}</dd></div></dl><p className="detail-note">Preferensi area dan catatan mengikuti ketersediaan di lokasi.</p></section>
        <aside className="previsit-panel"><h2>Sebelum berangkat</h2><p>Datang sesuai jadwal dan tunjukkan kode reservasi ke staf.</p><p>Untuk pakai deposit, staf akan mencatat pembelian menumu.</p></aside>
      </div><div className="booking-detail-right">
        <section className="detail-card payment-detail-card"><div className="detail-card-title"><h2>Rincian pembayaran</h2><span className={booking.status === "Dikonfirmasi" ? "paid-badge" : "booking-status is-pending"}>{booking.status === "Dikonfirmasi" ? "Lunas" : "Menunggu pembayaran"}</span></div><div className="detail-money-rows"><div><span>Deposit reservasi</span><strong>{initialDeposit ? money(initialDeposit) : "Belum tersedia"}</strong></div><div><span>Total transaksi</span><strong>{booking.total ? money(booking.total) : "Belum tersedia"}</strong></div></div><div className="detail-grand-total"><strong>{booking.status === "Dikonfirmasi" ? "Total dibayar" : "Total tagihan"}</strong><b>{booking.total ? money(booking.total) : "Belum tersedia"}</b></div><p className="detail-note">Rincian pembayaran mengikuti data transaksi yang tersimpan.</p></section>
        <section className="detail-card deposit-detail-card"><h2>Deposit di {booking.cafe}</h2><div className="detail-money-rows"><div><span>Deposit awal</span><strong>{initialDeposit ? money(initialDeposit) : "Belum tersedia"}</strong></div><div><span>Sudah dipakai</span><strong>Belum tersedia</strong></div></div><div className="detail-grand-total"><strong>Sisa deposit</strong><b>{initialDeposit ? money(initialDeposit) : "Belum tersedia"}</b></div><p className="detail-note">Berlaku untuk pembelian menu di kafe ini.</p></section>
        <div className="detail-actions"><Link href="/pengguna">Kembali ke Pesanan</Link><Link href={`/kafe/${booking.cafeId}`}>Lihat Kafe</Link></div>
      </div></div>
    </main><footer className="booking-footer"><div><span>© 2026 Tempat.In</span><span>Find. Book. Chill.</span><span><Link href="/privasi">Privasi</Link> · <Link href="/ketentuan">Ketentuan</Link></span></div></footer>
  </div>;
}
