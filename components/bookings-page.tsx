"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Navbar } from "@/components/navbar";
import { CafeImage } from "@/components/cafe-image";
import { Icon } from "@/components/icon";
import { readDemoBookings, type DemoBooking } from "@/lib/demo-bookings";

type Booking = {
  cafe: string; code: string; status: "Dikonfirmasi" | "Menunggu Pembayaran" | "Selesai" | "Dibatalkan" | "Kedaluwarsa";
  date: string; time: string; guests: number; area: string; deposit: number; total: number;
  deadline?: string;
  location?: string; cafeId?: string; details?: DemoBooking; paymentStatus?: DemoBooking["paymentStatus"];
};

const bookings: Booking[] = [
  { cafe: "Kafe Nusa", code: "TI-261124-001", status: "Dikonfirmasi", date: "24 November 2026", time: "14.00–16.00 WIB", guests: 2, area: "Indoor", deposit: 40000, total: 41000 },
  { cafe: "Ruang Teduh", code: "TI-261125-002", status: "Menunggu Pembayaran", date: "25 November 2026", time: "09.00–11.00 WIB", guests: 1, area: "Indoor", deposit: 20000, total: 21000, deadline: "20 Nov, 15.15 WIB", cafeId: "demo-ruang-teduh" },
  { cafe: "Kopi Pagi", code: "TI-261118-003", status: "Selesai", date: "18 November 2026", time: "10.00–12.00 WIB", guests: 2, area: "Indoor", deposit: 30000, total: 31000 },
  { cafe: "Sudut Senja", code: "TI-261110-004", status: "Dibatalkan", date: "10 November 2026", time: "13.00–15.00 WIB", guests: 3, area: "Outdoor", deposit: 0, total: 1000 },
];

const categories = ["Aktif", "Selesai", "Dibatalkan"] as const;
type Category = (typeof categories)[number];
const money = (amount: number) => `Rp${new Intl.NumberFormat("id-ID").format(amount)}`;

function categoryFor(status: Booking["status"]): Category {
  return status === "Selesai" ? "Selesai" : status === "Dibatalkan" || status === "Kedaluwarsa" ? "Dibatalkan" : "Aktif";
}

export function BookingsPage({ userId }: { userId: string }) {
  const [category, setCategory] = useState<Category>("Aktif");
  const [query, setQuery] = useState("");
  const [allBookings, setAllBookings] = useState(bookings);
  const [notice, setNotice] = useState("");
  useEffect(() => {
    const sync = () => {
      const local = readDemoBookings(userId).map(toBooking);
      const localByCode = new Map(local.map((booking) => [booking.code, booking]));
      setAllBookings([...local, ...bookings.filter((booking) => !localByCode.has(booking.code))]);
    };
    sync();
    window.addEventListener("tempatin:bookings-updated", sync);
    const status = new URLSearchParams(window.location.search).get("status");
    const message = status === "simulasi-berhasil" ? "Pembayaran simulasi berhasil. Reservasi sudah masuk ke pesanan aktif." : status === "simulasi-gagal" ? "Pembayaran simulasi belum berhasil. Kamu bisa mencoba lagi dari pesanan ini." : "";
    if (message) window.setTimeout(() => setNotice(message), 0);
    return () => window.removeEventListener("tempatin:bookings-updated", sync);
  }, [userId]);
  const visible = useMemo(() => allBookings.filter((booking) => categoryFor(booking.status) === category && `${booking.cafe} ${booking.code}`.toLocaleLowerCase("id-ID").includes(query.trim().toLocaleLowerCase("id-ID"))), [allBookings, category, query]);

  return <div className="bookings-page">
    <Navbar activeHref="/pengguna" />
    <main className="bookings-main">
      <div className="bookings-heading"><h1>Pemesanan Saya</h1><p>Semua rencana ngafe kamu, rapi di satu tempat.</p></div>
      {notice && <p className="booking-flow-notice" role="status">{notice}</p>}
      <div className="bookings-toolbar">
        <div className="booking-tabs" role="tablist" aria-label="Kategori pemesanan">
          {categories.map((item) => <button key={item} type="button" role="tab" aria-selected={category === item} className={category === item ? "booking-tab is-selected" : "booking-tab"} onClick={() => setCategory(item)}>{item}</button>)}
        </div>
        <label className="booking-search"><span className="sr-only">Cari nama kafe atau kode reservasi</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Cari nama kafe atau kode reservasi" /></label>
      </div>
      <section className="booking-list" aria-label={`${category} pemesanan`} aria-live="polite">
        {visible.length ? visible.map((booking) => <article className="booking-card" key={booking.code}>
          <CafeImage src="/images/cafe-interior.svg" name={booking.cafe} />
          <div className="booking-info"><div><h2>{booking.cafe}</h2><p className="booking-code">Jatinangor · {booking.code}</p></div>
            <span className={`booking-status ${booking.status === "Menunggu Pembayaran" ? "is-pending" : booking.status === "Dikonfirmasi" ? "is-confirmed" : "is-quiet"}`}><i />{booking.status}</span>
            <p className="booking-date">{booking.date} · {booking.time}</p><p className="booking-guests">{booking.guests} orang · {booking.area}</p>
            <div className="booking-deposit"><span>Deposit untuk menu di kafe</span><strong>{money(booking.deposit)}</strong></div>
          </div>
          <aside className="booking-payment"><div className="booking-total"><span>Total pembayaran</span><strong>{money(booking.total)}</strong></div>
            {booking.status === "Menunggu Pembayaran" ? <div className="booking-actions"><Link className="button button-pay" href={`/reservasi/pembayaran?booking=${encodeURIComponent(booking.code)}&cafe=${encodeURIComponent(booking.cafeId ?? "demo-ruang-teduh")}`}>{booking.paymentStatus === "failed" ? "Coba Bayar Lagi" : "Bayar Sekarang"}</Link><small>{booking.paymentStatus === "failed" ? "Pembayaran sebelumnya gagal" : `Batas bayar ${booking.deadline ?? "15 menit"}`}</small></div> : <Link className="button button-detail" href={`/pengguna/${encodeURIComponent(booking.code)}`}>Lihat Detail</Link>}
          </aside>
        </article>) : <div className="booking-empty"><h2>Belum ada pemesanan yang cocok</h2><p>Coba kata kunci lain atau pilih kategori pemesanan yang berbeda.</p></div>}
      </section>
      <aside className="booking-explore"><Icon name="cup" /><div><h2>Punya rencana baru?</h2><p>Temukan tempat nyaman berikutnya di Jatinangor.</p></div><Link className="button button-detail" href="/jelajah-tempat">Jelajah Tempat</Link></aside>
    </main>
    <footer className="booking-footer"><div><span>© 2026 Tempat.In · Data simulasi</span><span>Find. Book. Chill.</span><span><Link href="/privasi">Privasi</Link> · <Link href="/ketentuan">Ketentuan</Link></span></div></footer>
  </div>;
}

function toBooking(item: DemoBooking): Booking {
  const visitDate = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Jakarta" }).format(new Date(`${item.reservationDate}T12:00:00+07:00`));
  const deadlineDate = item.expiresAt || item.paymentDeadline || "";
  const deadline = deadlineDate ? new Intl.DateTimeFormat("id-ID", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" }).format(new Date(deadlineDate)) : "15 menit";
  return {
    cafe: item.cafeName, code: item.reservationId, status: item.reservationStatus,
    date: visitDate, time: `${item.startTime.replace(":", ".")}–${item.endTime.replace(":", ".")} WIB`,
    guests: item.guestCount, area: item.seatingArea, deposit: item.initialDeposit,
    total: item.totalPayment, deadline: `${deadline} WIB`, location: item.location,
    cafeId: item.cafeId, details: item, paymentStatus: item.paymentStatus,
  };
}
