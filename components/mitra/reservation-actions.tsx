"use client";

import { useRef, useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { mutatePartnerReservation } from "@/app/mitra/reservasi/[id]/actions";
import { reservationFinance, rupiah, validateDeposit, type PartnerReservationDetail, type ReservationMutationResult } from "@/lib/mitra/reservation-detail";
import shared from "./mitra-dashboard.module.css";
import styles from "./reservation-detail.module.css";

export function ReservationActions({ detail }: { detail: PartnerReservationDetail }) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [mode, setMode] = useState<"deposit" | "complete">("deposit");
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [requestKey, setRequestKey] = useState("");
  const [feedback, setFeedback] = useState<ReservationMutationResult | null>(null);
  const [pending, startTransition] = useTransition();
  const finance = reservationFinance(detail);
  const validation = validateDeposit(detail, amount, description);
  const remaining = finance.remaining;

  function open(next: "deposit" | "complete") {
    setMode(next); setFeedback(null); setAmount(""); setDescription(""); setRequestKey(crypto.randomUUID());
    dialog.current?.showModal();
  }
  function close() { if (!pending) dialog.current?.close(); }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    if (mode === "deposit" && !validation.allowed) {
      setFeedback({ ok: false, message: "Periksa data penggunaan deposit.", errors: validation.errors }); return;
    }
    startTransition(async () => {
      try {
        const result = await mutatePartnerReservation({ reservationId: detail.id, operation: mode, amount, description, idempotencyKey: requestKey });
        setFeedback(result);
        if (result.ok) { dialog.current?.close(); router.refresh(); }
      } catch { setFeedback({ ok: false, message: "Koneksi terputus. Coba Simpan lagi; kunci request yang sama tetap digunakan." }); }
    });
  }
  const amountError = feedback?.errors?.amount;
  const descriptionError = feedback?.errors?.description;
  return <div className={styles.actionStack}>
    <section className={styles.balance}><h2>Sisa deposit di kafe</h2><strong className={remaining !== null && remaining < 0 ? styles.invalid : ""}>{remaining === null ? "Belum tersedia" : rupiah(remaining)}</strong>
      <p>Dari deposit awal {detail.depositTotal === null ? "yang belum tersedia" : rupiah(detail.depositTotal)}</p>
      {detail.status === "checked_in" && <><button className={styles.primary} onClick={() => open("deposit")} disabled={!finance.canUseDeposit || pending}>Catat Penggunaan Deposit</button>
        {!finance.canUseDeposit && <p>Pencatatan memerlukan pembayaran lunas, saldo valid, dan sisa deposit positif.</p>}</>}
      {detail.status === "completed" && <p>Kunjungan selesai. Deposit hanya dapat dibaca.</p>}
    </section>
    <section className={`${shared.card} ${styles.visit}`}><h2>{detail.status === "checked_in" ? "Kunjungan masih berlangsung" : detail.status === "completed" ? "Kunjungan selesai" : detail.status === "confirmed" ? "Menunggu kedatangan" : "Kunjungan belum berlangsung"}</h2>
      {detail.status === "checked_in" && <button className={styles.primary} disabled={!finance.canComplete || pending} onClick={() => open("complete")}>Selesaikan Kunjungan</button>}
      {detail.completedAt && <p>Diselesaikan {new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" }).format(new Date(detail.completedAt))} WIB</p>}
    </section>
    {feedback?.ok && <p className={styles.success} role="status">{feedback.message}</p>}
    <dialog ref={dialog} className={styles.dialog} aria-labelledby="reservation-dialog-title" onCancel={(event) => { if (pending) event.preventDefault(); }}>
      <form onSubmit={submit} noValidate><h2 id="reservation-dialog-title">{mode === "deposit" ? "Catat Penggunaan Deposit" : "Selesaikan Kunjungan"}</h2><p>{detail.code}</p>
        {mode === "deposit" ? <>
          <label htmlFor="deposit-description">Keterangan pembelian<input id="deposit-description" name="description" value={description} maxLength={300} onChange={(event) => setDescription(event.target.value)} aria-invalid={Boolean(descriptionError)} aria-describedby={descriptionError ? "description-error" : undefined} disabled={pending} autoFocus /></label>
          {descriptionError && <p id="description-error" className={styles.invalid}>{descriptionError}</p>}
          <label htmlFor="deposit-amount">Nominal rupiah<input id="deposit-amount" name="amount" inputMode="numeric" placeholder="Contoh: 10.000" value={amount} maxLength={24} onChange={(event) => {
            const value = event.target.value;
            setAmount(/^[\d.]*$/.test(value) ? value.replaceAll(".", "").replace(/\B(?=(\d{3})+(?!\d))/g, ".") : value);
          }} aria-invalid={Boolean(amountError)} aria-describedby={amountError ? "amount-error" : undefined} disabled={pending} /></label>
          {amountError && <p id="amount-error" className={styles.invalid}>{amountError}</p>}
          <dl><div><dt>Sisa sebelum pencatatan</dt><dd>{remaining === null ? "Belum tersedia" : rupiah(remaining)}</dd></div>
            <div><dt>Sisa setelah pencatatan</dt><dd>{remaining !== null && validation.amount !== null ? rupiah(remaining - validation.amount) : "—"}</dd></div></dl>
        </> : <><p>Selesaikan kunjungan untuk pesanan ini?</p><p>Sisa deposit: <strong>{remaining === null ? "Belum tersedia" : rupiah(remaining)}</strong>.</p><p>Riwayat dan sisa deposit tetap tersimpan.</p></>}
        {feedback && !feedback.ok && <p className={styles.invalid} role="alert">{feedback.message}</p>}
        <div className={styles.dialogButtons}><button type="button" className={shared.button} onClick={close} disabled={pending}>Batal</button><button type="submit" className={styles.primary} disabled={pending}>{pending ? "Menyimpan…" : mode === "deposit" ? "Simpan" : "Ya, Selesaikan Kunjungan"}</button></div>
      </form>
    </dialog>
  </div>;
}
