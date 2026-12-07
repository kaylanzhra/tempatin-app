"use client";

export default function BookingDetailError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <main className="booking-detail-main"><section className="detail-card"><h1>Detail pemesanan belum dapat dimuat</h1><p>Terjadi kendala saat membuka informasi reservasi ini.</p><button className="button button-detail" onClick={reset}>Coba lagi</button></section></main>;
}
