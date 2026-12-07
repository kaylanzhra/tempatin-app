import Link from "next/link";

export function CheckoutSteps({ active }: { active: number }) {
  return <ol className="checkout-stepper" aria-label="Tahap pemesanan">{["Atur kunjungan", "Konfirmasi", "Pembayaran"].map((step, index) => <li className={active === index + 1 ? "is-current" : active > index + 1 ? "is-complete" : ""} key={step}><span>{active > index + 1 ? "✓" : index + 1}</span><b>{step}</b></li>)}</ol>;
}

export function ReservationFooter() {
  return <footer className="place-footer"><div className="shell"><span>© 2026 Tempat.In · Data simulasi</span><span>Find. Book. Chill.</span><span><Link href="/privasi">Privasi</Link> · <Link href="/ketentuan">Ketentuan</Link></span></div></footer>;
}
