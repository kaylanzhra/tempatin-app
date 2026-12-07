"use client";

import { useState } from "react";
import Link from "next/link";
import { Navbar } from "@/components/navbar";
import { CafeImage } from "@/components/cafe-image";

const booking = {
  code: "TI-261124-001", cafe: "Kafe Nusa", location: "Jatinangor, Sumedang", cafeId: "demo-kafe-nusa",
  date: new Date("2026-11-24T12:00:00+07:00"), start: "14.00", end: "16.00", duration: 2,
  guests: 2, area: "Indoor", note: "Dekat colokan", depositPerGuest: 20000, fee: 1000,
  depositUsed: 0, paidAt: new Date("2026-11-20T14:58:00+07:00"),
};
const money = (value: number) => `Rp${new Intl.NumberFormat("id-ID").format(value)}`;
const date = (value: Date) => new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Jakarta" }).format(value);

export function BookingDetailPage() {
  const [copied, setCopied] = useState(false);
  const initialDeposit = booking.depositPerGuest * booking.guests;
  const remainingDeposit = Math.max(0, initialDeposit - booking.depositUsed);
  async function copyCode() {
    try {
      await navigator.clipboard.writeText(booking.code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch { setCopied(false); }
  }
  return <div className="booking-detail-page">
    <Navbar activeHref="/pengguna" />
    <main className="booking-detail-main">
      <div className="detail-heading">
        <div><div className="detail-breadcrumb"><Link href="/pengguna">Pemesanan Saya</Link><span>/</span><span>{booking.code}</span></div><h1>Siap nugas di {booking.cafe}?</h1><p>Tunjukkan kode reservasi ini saat kamu tiba di kafe.</p></div>
        <span className="booking-status is-confirmed"><i />Dikonfirmasi</span>
      </div>
      <div className="booking-detail-layout">
        <div className="booking-detail-left">
          <section className="detail-card cafe-reservation-card">
            <CafeImage src="/images/cafe-interior.svg" name={booking.cafe} />
            <div className="detail-cafe-copy"><div><h2>{booking.cafe}</h2><p>{booking.location}</p></div>
              <div className="reservation-code-panel"><div><span>Nomor reservasi</span><strong>{booking.code}</strong></div><button type="button" onClick={copyCode} aria-live="polite">{copied ? "Tersalin" : "Salin"}</button></div>
            </div>
          </section>
          <section className="detail-card visit-details"><h2>Detail kunjungan</h2><dl>
            <div><dt>Tanggal</dt><dd>{date(booking.date)}</dd></div><div><dt>Waktu</dt><dd>{booking.start}–{booking.end} WIB · {booking.duration} jam</dd></div><div><dt>Jumlah & area</dt><dd>{booking.guests} orang · {booking.area}</dd></div><div><dt>Catatan untuk mitra</dt><dd>{booking.note}</dd></div>
          </dl><p className="detail-note">Preferensi area dan catatan mengikuti ketersediaan di lokasi.</p></section>
          <aside className="previsit-panel"><h2>Sebelum berangkat</h2><p>Datang sesuai jadwal dan tunjukkan kode reservasi ke staf.</p><p>Untuk pakai deposit, staf akan mencatat pembelian menumu.</p></aside>
        </div>
        <div className="booking-detail-right">
          <section className="detail-card payment-detail-card"><div className="detail-card-title"><h2>Rincian pembayaran</h2><span className="paid-badge">Lunas</span></div>
            <div className="detail-money-rows"><div><span>Deposit {money(booking.depositPerGuest)} × {booking.guests} orang</span><strong>{money(initialDeposit)}</strong></div><div><span>Biaya platform · 1 booking</span><strong>{money(booking.fee)}</strong></div></div>
            <div className="detail-grand-total"><strong>Total dibayar</strong><b>{money(initialDeposit + booking.fee)}</b></div>
            <div className="payment-success"><strong>Pembayaran berhasil</strong><span>{date(booking.paidAt)} · 14.58 WIB</span></div><p className="detail-note">Biaya platform tidak menambah nilai deposit.</p>
          </section>
          <section className="detail-card deposit-detail-card"><h2>Deposit di {booking.cafe}</h2><div className="detail-money-rows"><div><span>Deposit awal</span><strong>{money(initialDeposit)}</strong></div><div><span>Sudah dipakai</span><strong>{money(booking.depositUsed)}</strong></div></div><div className="detail-grand-total"><strong>Sisa deposit</strong><b>{money(remainingDeposit)}</b></div><p className="detail-note">Berlaku untuk pembelian menu di kafe ini.</p></section>
          <div className="detail-actions"><Link href="/pengguna">Kembali ke Pesanan</Link><Link href={`/kafe/${booking.cafeId}`}>Lihat Kafe</Link></div>
        </div>
      </div>
    </main>
    <footer className="booking-footer"><div><span>© 2026 Tempat.In · Data simulasi</span><span>Find. Book. Chill.</span><span><Link href="/privasi">Privasi</Link> · <Link href="/ketentuan">Ketentuan</Link></span></div></footer>
  </div>;
}
