"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { CafeImage } from "@/components/cafe-image";

type ReservationConfirmationProps = {
  cafe: {
    id: string;
    name: string;
    address: string;
    photoUrl: string | null;
    isDemo?: boolean;
    bookingSettings: { depositPerPerson: number; platformFeePerBooking: number } | null;
  };
};

const rupiah = (amount: number) => new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
}).format(amount);

function formatDate(value: string) {
  if (!value) return "Belum dipilih";
  return new Intl.DateTimeFormat("id-ID", { dateStyle: "long" }).format(new Date(`${value}T12:00:00`));
}

function addDuration(time: string, duration: number) {
  if (!time) return "Belum dipilih";
  const [hours, minutes] = time.split(":").map(Number);
  const end = hours * 60 + minutes + duration * 60;
  const clock = `${String(Math.floor(end % 1440 / 60)).padStart(2, "0")}.${String(end % 60).padStart(2, "0")}`;
  return end >= 1440 ? `${clock} WIB (+1 hari)` : `${clock} WIB`;
}

export function ReservationConfirmation({ cafe }: ReservationConfirmationProps) {
  const [date, setDate] = useState("");
  const [startTime, setStartTime] = useState("");
  const [duration, setDuration] = useState(2);
  const [partySize, setPartySize] = useState("2");
  const [area, setArea] = useState("");
  const [notes, setNotes] = useState("");
  const [open, setOpen] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [showMethods, setShowMethods] = useState(false);
  const [paymentMessage, setPaymentMessage] = useState("");
  const [method, setMethod] = useState("QRIS");
  const dialogRef = useRef<HTMLDialogElement>(null);

  const people = Math.max(1, Number(partySize) || 1);
  const settings = cafe.bookingSettings;
  const deposit = (settings?.depositPerPerson ?? 0) * people;
  const platformFee = settings?.platformFeePerBooking ?? 0;
  const total = deposit + platformFee;
  const hasPricing = settings !== null;
  const endTime = useMemo(() => addDuration(startTime, duration), [startTime, duration]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  function beginConfirmation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!event.currentTarget.reportValidity()) return;
    setAgreed(false);
    setShowMethods(false);
    setPaymentMessage("");
    setOpen(true);
  }

  return (
    <>
      <div className="reservation-layout">
        <section className="reservation-card">
          <h2>Rencana kunjungan</h2>
          <form className="visit-form" onSubmit={beginConfirmation}>
            <label>Tanggal<input name="tanggal" type="date" value={date} onChange={(event) => setDate(event.target.value)} required /></label>
            <label>Jam mulai<input name="jam" type="time" value={startTime} onChange={(event) => setStartTime(event.target.value)} required /></label>
            <label>Durasi<select name="durasi" value={duration} onChange={(event) => setDuration(Number(event.target.value))}><option value={1}>1 jam</option><option value={2}>2 jam</option><option value={3}>3 jam</option><option value={4}>4 jam</option></select></label>
            <label>Jumlah orang<input name="jumlah" type="number" min="1" value={partySize} onChange={(event) => setPartySize(event.target.value)} required /></label>
            <label>Preferensi area<select name="area" value={area} onChange={(event) => setArea(event.target.value)}><option value="">Pilih area (opsional)</option><option>Indoor</option><option>Outdoor</option><option>Bebas</option></select></label>
            <label className="visit-note-field">Catatan untuk kafe<textarea name="catatan" rows={3} maxLength={300} value={notes} onChange={(event) => setNotes(event.target.value)} /></label>
            <p className="reservation-capacity-note">Ketersediaan untuk jadwal pilihan perlu dikonfirmasi sebelum pembayaran.</p>
            <button type="submit" className="button button-primary visit-submit">Lanjutkan ke konfirmasi</button>
          </form>
        </section>
        <aside className="reservation-card reservation-cafe">
          <CafeImage src={cafe.photoUrl || "/images/cafe-interior.svg"} name={cafe.name} placeholder={!cafe.photoUrl} />
          <div className="reservation-cafe-title"><h2>{cafe.name}</h2>{cafe.isDemo && <span className="reservation-demo-label">Data demo</span>}</div>
          <p>{cafe.address}</p>
          <div className="place-pricing">
            <div className="place-price-row"><span>Deposit per orang</span><strong>{hasPricing ? rupiah(settings.depositPerPerson) : "Belum tersedia"}</strong></div>
            <p className="place-deposit-note">{hasPricing ? `Bisa dipakai beli menu di ${cafe.name}.` : "Informasi deposit belum tersedia."}</p>
            <p className="place-fee-note">Biaya platform {hasPricing ? rupiah(settings.platformFeePerBooking) : "belum tersedia"} per booking.</p>
          </div>
        </aside>
      </div>

      <dialog ref={dialogRef} className="reservation-confirm-dialog" aria-labelledby="reservation-confirm-title" onClose={() => setOpen(false)}>
        <div className="reservation-confirm-shell">
          <header className="reservation-confirm-header">
            <div><h2 id="reservation-confirm-title">Konfirmasi Pembayaran</h2><p>Cek lagi reservasimu sebelum lanjut bayar, ya.</p></div>
            <button className="reservation-dialog-close" type="button" aria-label="Tutup konfirmasi" onClick={() => setOpen(false)}>×</button>
          </header>

          <ol className="reservation-steps" aria-label="Tahap reservasi">
            <li className="is-complete"><span aria-hidden="true">✓</span><b>Atur kunjungan</b></li>
            <li className="is-current" aria-current="step"><span aria-hidden="true">2</span><b>Konfirmasi</b></li>
            <li><span aria-hidden="true">3</span><b>Pembayaran</b></li>
          </ol>

          <div className="reservation-confirm-content">
            <section className="reservation-plan" aria-labelledby="reservation-plan-title">
              <h3 id="reservation-plan-title">Rencana kunjunganmu</h3>
              <div className="reservation-cafe-summary"><span className="reservation-cup" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22" fill="none"><path d="M5 9h12v7a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4V9Z" stroke="currentColor" strokeWidth="1.7"/><path d="M17 11h2a2 2 0 0 1 0 4h-2M8 5c0-1 1-1 1-2M12 5c0-1 1-1 1-2" stroke="currentColor" strokeLinecap="round" strokeWidth="1.7"/></svg></span><div><strong>{cafe.name}</strong><span>{cafe.address}</span></div></div>
              <dl className="reservation-details">
                <div><dt>Tanggal</dt><dd>{formatDate(date)}</dd></div>
                <div><dt>Waktu</dt><dd>{startTime ? `${startTime.replace(":", ".")}–${endTime}` : "Belum dipilih"}</dd></div>
                <div><dt>Jumlah orang</dt><dd>{people} orang</dd></div>
                <div><dt>Preferensi area</dt><dd>{area || "Bebas"}</dd></div>
                <div><dt>Catatan</dt><dd>{notes.trim() || "Tidak ada"}</dd></div>
              </dl>
              <div className="reservation-deposit-notice"><span aria-hidden="true">✓</span><div><strong>Depositmu bisa dipakai beli menu.</strong><p>Tunjukkan kode reservasi ke staf {cafe.name} setelah reservasi terkonfirmasi.</p></div></div>
              <div className="reservation-method-heading"><h3>Metode pembayaran</h3>{showMethods && <span>Pilih metode</span>}</div>
              <div className="reservation-method-card">
                <span className="reservation-qris-icon" aria-hidden="true">QR</span>
                <strong>{method}</strong>
                <button type="button" className="reservation-text-button" onClick={() => setShowMethods((value) => !value)}>{showMethods ? "Tutup" : "Ubah"}</button>
              </div>
              {showMethods && <fieldset className="reservation-method-options"><legend>Metode yang tersedia</legend><label><input type="radio" name="metode-pembayaran" value="QRIS" checked={method === "QRIS"} onChange={() => setMethod("QRIS")} /> QRIS</label><p>Metode lain belum tersedia untuk reservasi ini.</p></fieldset>}
            </section>

            <aside className="reservation-payment-panel" aria-labelledby="reservation-payment-title">
              <h3 id="reservation-payment-title">Rincian pembayaran</h3>
              <div className="reservation-cost-row"><div><strong>Deposit {people} orang</strong><span>{hasPricing ? `${rupiah(settings.depositPerPerson)} × ${people}` : "Nominal deposit belum tersedia"}</span></div><b>{hasPricing ? rupiah(deposit) : "—"}</b></div>
              <div className="reservation-cost-row"><div><strong>Biaya platform</strong><span>Dikenakan 1 kali per booking.</span></div><b>{hasPricing ? rupiah(platformFee) : "—"}</b></div>
              <div className="reservation-total"><strong>Total dibayar</strong><b>{hasPricing ? rupiah(total) : "Belum tersedia"}</b></div>
              <div className="reservation-menu-credit"><span>Yang bisa dipakai untuk menu</span><strong>{hasPricing ? rupiah(deposit) : "Belum tersedia"}</strong><small>Berlaku di {cafe.name}.</small><small>Biaya platform tidak masuk deposit.</small></div>
            </aside>

            <label className="reservation-consent"><input type="checkbox" checked={agreed} onChange={(event) => setAgreed(event.target.checked)} /><span>Aku sudah cek detail reservasi dan memahami penggunaan deposit.</span></label>
          </div>

          {paymentMessage && <p className="reservation-payment-message" role="status">{paymentMessage}</p>}
          <footer className="reservation-confirm-footer"><p>Reservasi terkonfirmasi setelah pembayaran berhasil.</p><div><button type="button" className="reservation-back-button" onClick={() => setOpen(false)}>Kembali</button><button type="button" className="reservation-pay-button" disabled={!agreed || !hasPricing} onClick={() => setPaymentMessage("Alur pembayaran simulasi belum terhubung. Detail reservasi belum disimpan.")}>Lanjut Bayar · {hasPricing ? rupiah(total) : "—"}</button></div></footer>
        </div>
      </dialog>
    </>
  );
}
