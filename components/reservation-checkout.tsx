"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Navbar } from "@/components/navbar";
import { Icon } from "@/components/icon";
import { clearDemoDraft, getOrCreatePaymentExpiry, readDemoBooking, readDemoDraft, secondsUntilExpiry, writeDemoBooking, type DemoBooking } from "@/lib/demo-bookings";
import { CheckoutSteps } from "@/components/checkout-ui";
import { confirmSimulatedPayment } from "@/app/reservasi/actions";

const rupiah = (amount: number) => `Rp${new Intl.NumberFormat("id-ID").format(amount)}`;
const dateId = (value: string) => new Intl.DateTimeFormat("id-ID", { dateStyle: "long", timeZone: "Asia/Jakarta" }).format(new Date(`${value}T12:00:00+07:00`));

export function BookingConfirmation({ bookingCode, userId }: { bookingCode: string; userId: string }) {
  const router = useRouter();
  const [booking, setBooking] = useState<DemoBooking | null>(null);
  const [loading, setLoading] = useState(true);
  const [method, setMethod] = useState("QRIS simulasi");
  const [accepted, setAccepted] = useState(false);
  const [error, setError] = useState("");
  // Load the browser-only draft after hydration so server markup stays deterministic.
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => { setBooking(readDemoDraft(userId, bookingCode) ?? readDemoBooking(userId, bookingCode)); setLoading(false); }, [bookingCode, userId]);
  /* eslint-enable react-hooks/set-state-in-effect */
  if (loading) return <CheckoutLayout><CheckoutState title="Memuat ringkasan…" text="Menyiapkan detail kunjungan dan biaya." /></CheckoutLayout>;
  if (!booking) return <CheckoutLayout><CheckoutState title="Ringkasan tidak ditemukan" text="Rencana kunjungan ini tidak tersedia di browser. Silakan ulangi pilihan jadwal dari halaman kafe." action={<Link className="button button-primary" href="/jelajah-tempat">Jelajahi kafe</Link>} /></CheckoutLayout>;
  const reservationId = booking.reservationId;
  const cafeIdForPayment = booking.cafeId;
  const selectedMethod = { ...booking, paymentMethod: method };
  function continueToPayment() {
    if (!accepted) { setError("Setujui ringkasan biaya dan ketentuan simulasi untuk melanjutkan."); return; }
    try { writeDemoBooking(userId, selectedMethod); clearDemoDraft(userId); }
    catch { setError("Ringkasan belum tersimpan di browser. Coba lagi."); return; }
    router.push(`/reservasi/pembayaran?booking=${encodeURIComponent(reservationId)}&cafe=${encodeURIComponent(cafeIdForPayment)}`);
  }
  return <CheckoutLayout><main className="checkout-main">
    <CheckoutSteps active={2} />
    <header className="checkout-heading"><p className="detail-breadcrumb"><Link href={`/reservasi?cafe=${encodeURIComponent(booking.cafeId)}`}>Atur kunjungan</Link><span>/</span><span>Konfirmasi</span></p><h1>Periksa pesananmu</h1><p>Pastikan detail kunjungan dan biaya sudah sesuai sebelum bayar.</p></header>
    <div className="checkout-grid">
      <section className="checkout-card checkout-visit-card"><div className="checkout-title-row"><div><span className="checkout-eyebrow">RESERVASI</span><h2>{booking.cafeName}</h2><p>{booking.location}</p></div><span className="checkout-demo-badge">Data simulasi</span></div>
        <dl className="checkout-details"><div><dt>Tanggal</dt><dd>{dateId(booking.reservationDate)}</dd></div><div><dt>Waktu</dt><dd>{booking.startTime}–{booking.endTime} WIB · {booking.durationHours} jam</dd></div><div><dt>Jumlah orang</dt><dd>{booking.guestCount} orang · {booking.seatingArea}</dd></div>{booking.customerNote && <div><dt>Catatan</dt><dd>{booking.customerNote}</dd></div>}</dl>
        <Link href={`/kafe/${booking.cafeId}`} className="checkout-text-link">Lihat detail kafe <span aria-hidden="true">→</span></Link>
      </section>
      <aside className="checkout-card checkout-payment-card"><h2>Rincian pembayaran</h2><div className="checkout-line-items"><div><span>Deposit {rupiah(booking.depositPerGuest)} × {booking.guestCount} orang</span><strong>{rupiah(booking.initialDeposit)}</strong></div><div><span>Biaya platform · 1 booking</span><strong>{rupiah(booking.platformFee)}</strong></div></div><div className="checkout-total"><strong>Total pembayaran</strong><b>{rupiah(booking.totalPayment)}</b></div>
        <fieldset className="checkout-methods"><legend>Metode simulasi</legend>{["QRIS simulasi", "Transfer bank simulasi", "Dompet digital simulasi"].map((item) => <label key={item}><input type="radio" name="metode" value={item} checked={method === item} onChange={() => setMethod(item)} /><span>{item}</span></label>)}</fieldset>
        <p className="checkout-deposit-info">Deposit {rupiah(booking.initialDeposit)} dapat dipakai untuk membeli menu di {booking.cafeName}. Biaya platform tidak menambah saldo deposit.</p>
        <label className="checkout-consent"><input type="checkbox" checked={accepted} onChange={(event) => { setAccepted(event.target.checked); setError(""); }} /><span>Saya menyetujui ringkasan biaya dan memahami pembayaran ini hanya simulasi.</span></label>
        {error && <p className="checkout-inline-error" role="alert">{error}</p>}
        <button type="button" className="button button-primary checkout-submit" onClick={continueToPayment}>Lanjut Bayar <span aria-hidden="true">→</span></button>
        <Link href={`/reservasi?cafe=${encodeURIComponent(booking.cafeId)}`} className="checkout-back-link">Ubah rencana kunjungan</Link>
      </aside>
    </div>
    <p className="checkout-disclaimer">Tidak ada dana sungguhan yang ditagihkan. Status pembayaran ini hanya untuk demonstrasi.</p>
  </main></CheckoutLayout>;
}

export function SimulatedPayment({ bookingCode, userId }: { bookingCode: string; userId: string }) {
  const router = useRouter();
  const [booking, setBooking] = useState<DemoBooking | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [secondsRemaining, setSecondsRemaining] = useState<number | null>(null);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") router.push(`/reservasi/konfirmasi?booking=${encodeURIComponent(bookingCode)}`);
    };
    document.addEventListener("keydown", handleEscape);
    return () => { document.body.style.overflow = previousOverflow; document.removeEventListener("keydown", handleEscape); };
  }, [bookingCode, router]);

  // Dummy payment data and expiration are only read from localStorage after client hydration.
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    const local = readDemoBooking(userId, bookingCode);
    if (local) {
      const session = getOrCreatePaymentExpiry(userId, local);
      if (session.expiresAt !== local.expiresAt || local.paymentDeadline) writeDemoBooking(userId, session);
      setBooking(session);
      setLoading(false);
      return;
    }
    if (bookingCode !== "TI-261125-002") { setLoading(false); return; }
    const now = new Date();
    const tomorrow = new Date(now.getTime() + 86_400_000);
    const date = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit" }).format(tomorrow);
    const legacy: DemoBooking = { reservationId: bookingCode, cafeId: "demo-ruang-teduh", cafeName: "Ruang Teduh", location: "Ciseke, Jatinangor", reservationStatus: "Menunggu Pembayaran", paymentStatus: "pending", reservationDate: date, startTime: "09:00", endTime: "11:00", durationHours: 2, guestCount: 1, seatingArea: "Indoor", customerNote: "", depositPerGuest: 20_000, initialDeposit: 20_000, platformFee: 1_000, totalPayment: 21_000, depositUsed: 0, remainingDeposit: 20_000, paymentTimestamp: null, expiresAt: "", paymentMethod: "QRIS simulasi" };
    const session = getOrCreatePaymentExpiry(userId, legacy);
    writeDemoBooking(userId, session);
    setBooking(session);
    setLoading(false);
  }, [bookingCode, userId]);
  /* eslint-enable react-hooks/set-state-in-effect */

  // Recalculate from the absolute expiry time to remain correct after tab suspension or refresh.
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (!booking) return;
    if (booking.paymentStatus === "paid") { setSecondsRemaining(null); return; }
    if (booking.paymentStatus === "expired") { setSecondsRemaining(0); return; }
    let markedExpired = false;
    const tick = () => {
      const remaining = secondsUntilExpiry(booking.expiresAt);
      setSecondsRemaining(remaining);
      if (remaining === 0 && !markedExpired) {
        markedExpired = true;
        const expiredBooking: DemoBooking = { ...booking, reservationStatus: "Kedaluwarsa", paymentStatus: "expired" };
        try { writeDemoBooking(userId, expiredBooking); } catch { /* Keep the expired state visible if storage is unavailable. */ }
        setBooking(expiredBooking);
      }
    };
    tick();
    const intervalId = window.setInterval(tick, 1000);
    const handleVisibility = () => { if (document.visibilityState === "visible") tick(); };
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [booking, userId]);
  /* eslint-enable react-hooks/set-state-in-effect */

  async function settle(success: boolean) {
    if (!booking || busy || booking.paymentStatus === "paid" || booking.paymentStatus === "expired") return;
    const remaining = secondsUntilExpiry(booking.expiresAt);
    if (remaining <= 0) {
      setSecondsRemaining(0);
      setError("Waktu pembayaran habis. Silakan buat ulang pembayaran.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      if (success) {
        const result = await confirmSimulatedPayment({ bookingCode: booking.reservationId, amount: booking.totalPayment });
        if (!result.ok) { setBusy(false); setError(result.error ?? "Pembayaran belum tersimpan."); return; }
      }
      const updated: DemoBooking = success
        ? { ...booking, reservationStatus: "Dikonfirmasi", paymentStatus: "paid", paymentTimestamp: new Date().toISOString() }
        : { ...booking, reservationStatus: "Menunggu Pembayaran", paymentStatus: "failed", paymentTimestamp: null };
      writeDemoBooking(userId, updated);
      setBooking(updated);
      router.push(`/pengguna?status=${success ? "simulasi-berhasil" : "simulasi-gagal"}&booking=${encodeURIComponent(booking.reservationId)}`);
    } catch {
      setBusy(false);
      setError("Status pembayaran belum tersimpan di browser. Coba lagi.");
    }
  }

  if (loading) return <CheckoutState title="Menyiapkan pembayaran…" text="Memuat sesi pembayaran simulasi." />;
  if (!booking) return <CheckoutState title="Pembayaran tidak ditemukan" text="Sesi pembayaran tidak tersedia. Kembali ke daftar pesanan atau buat reservasi baru." action={<Link href="/pengguna" className="button button-detail">Kembali ke Pesanan</Link>} />;

  const isPaid = booking.paymentStatus === "paid";
  const isExpired = booking.paymentStatus === "expired" || booking.reservationStatus === "Kedaluwarsa" || secondsRemaining === 0;
  const deadline = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta", hourCycle: "h23" }).format(new Date(booking.expiresAt));
  const countdownText = secondsRemaining === null ? "15:00" : `${String(Math.floor(secondsRemaining / 60)).padStart(2, "0")}:${String(secondsRemaining % 60).padStart(2, "0")}`;
  const remainingDeposit = Math.max(0, booking.initialDeposit - booking.depositUsed);
  const backToConfirmation = () => router.push(`/reservasi/konfirmasi?booking=${encodeURIComponent(booking.reservationId)}`);

  return <div className="payment-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) backToConfirmation(); }}>
    <section className="payment-modal" role="dialog" aria-modal="true" aria-labelledby="payment-modal-title">
      <header className="payment-modal-header"><div><h1 id="payment-modal-title">Pembayaran</h1><p>Selesaikan pembayaran untuk mengonfirmasi reservasi kamu.</p></div><button className="payment-close" type="button" aria-label="Tutup pembayaran" onClick={backToConfirmation}>×</button></header>
      <CheckoutSteps active={3} />
      <div className="payment-modal-grid">
        <div className="payment-modal-left">
          <h2>Bayar dengan QRIS</h2>
          <div className={`payment-countdown-banner ${isExpired ? "is-expired" : secondsRemaining !== null && secondsRemaining < 60 ? "is-urgent" : ""} ${isPaid ? "is-paid" : ""}`} role="status" aria-live="polite">
            <Icon name={isPaid ? "info" : "clock"} /><div><strong>{isPaid ? "Pembayaran berhasil" : isExpired ? "Pembayaran kedaluwarsa" : "Menunggu pembayaran"}</strong><span>{isPaid ? "Reservasi kamu sudah dikonfirmasi." : isExpired ? "Waktu pembayaran habis. Silakan buat ulang pembayaran." : <>Selesaikan sebelum {deadline} WIB</>}</span></div>{!isPaid && <b className="payment-countdown-number">{isExpired ? "00:00" : countdownText}</b>}
          </div>
          <section className="payment-qr-card" aria-label="QR pembayaran simulasi"><span className="qris-wordmark">QRIS</span><div className="sim-qr-art" aria-hidden="true"><i /><i /><i /><i /><i /><i /><i /><i /><i /></div><strong>TEMPAT.IN</strong><b>{rupiah(booking.totalPayment)}</b><span>Simulasi pembayaran</span></section>
          <section className="payment-instructions"><h3>Cara membayar</h3><ol><li><span>1</span>Buka aplikasi bank atau e-wallet kamu.</li><li><span>2</span>Pindai QR dan pastikan nominal {rupiah(booking.totalPayment)}.</li><li><span>3</span>Selesaikan pembayaran di aplikasi.</li></ol><p><Icon name="info" />Status akan diperbarui setelah pembayaran terkonfirmasi.</p></section>
          {error && <p className="checkout-inline-error" role="alert">{error}</p>}
          {isPaid ? <Link className="button button-primary checkout-submit payment-success-action" href={`/pengguna/${encodeURIComponent(booking.reservationId)}`}>Lihat detail reservasi</Link> : <button type="button" className="button button-primary checkout-submit payment-success-action" disabled={busy || isExpired} onClick={() => void settle(true)}>{busy ? "Memproses…" : isExpired ? "Pembayaran kedaluwarsa" : "Simulasikan pembayaran berhasil"}</button>}
          <p className="payment-mode-note">Mode demo · Tidak ada transaksi uang asli</p>
        </div>
        <aside className="payment-modal-right">
          <section className="payment-summary-panel"><h2>Rincian pembayaran</h2><div className="payment-cafe-name"><span className="payment-cafe-icon"><Icon name="cup" /></span><strong>{booking.cafeName} · Jatinangor</strong></div>
            <dl className="payment-reservation-details"><div><dt>Tanggal</dt><dd>{dateId(booking.reservationDate)}</dd></div><div><dt>Waktu</dt><dd>{booking.startTime.replace(":", ".")}–{booking.endTime.replace(":", ".")} WIB</dd></div><div><dt>Jumlah orang</dt><dd>{booking.guestCount} orang</dd></div><div><dt>Preferensi area</dt><dd>{booking.seatingArea}</dd></div></dl>
            <div className="payment-cost-lines"><div><span><strong>Deposit {booking.guestCount} orang</strong><small>{booking.guestCount} × {rupiah(booking.depositPerGuest)}</small></span><b>{rupiah(booking.initialDeposit)}</b></div><div><span><strong>Biaya platform</strong><small>Dikenakan 1 kali per booking.</small></span><b>{rupiah(booking.platformFee)}</b></div></div>
            <div className="payment-modal-total"><strong>Total dibayar</strong><b>{rupiah(booking.totalPayment)}</b></div>
            <div className="payment-redeem-box"><span>Yang bisa dipakai untuk menu</span><strong>{rupiah(remainingDeposit)}</strong><p>Biaya platform tidak masuk deposit.</p></div>
          </section>
          <div className="payment-deposit-hint"><Icon name="info" /><p><strong>Depositmu bisa dipakai beli menu.</strong><span>Tunjukkan kode reservasi ke staf setelah pembayaran berhasil.</span></p></div>
          <button className="payment-back-button" type="button" onClick={backToConfirmation}>? <span>Kembali ke konfirmasi</span></button>
        </aside>
      </div>
    </section>
  </div>;
}
function CheckoutState({ title, text, action }: { title: string; text: string; action?: import("react").ReactNode }) {
  return <main className="checkout-main"><section className="checkout-card checkout-empty-state"><h1>{title}</h1><p>{text}</p>{action}</section></main>;
}

function CheckoutLayout({ children }: { children: import("react").ReactNode }) {
  return <div className="checkout-page"><Navbar activeHref="/pengguna" />{children}<footer className="place-footer"><div className="shell"><span>© 2026 Tempat.In · Data simulasi</span><span>Find. Book. Chill.</span><span><Link href="/privasi">Privasi</Link> · <Link href="/ketentuan">Ketentuan</Link></span></div></footer></div>;
}
