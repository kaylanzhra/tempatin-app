import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { io } from "next/cache";
import { Navbar } from "@/components/navbar";
import { CafeImage } from "@/components/cafe-image";
import { ReserveAction } from "@/components/reserve-action";
import { getActiveCafeById, type CafeListing, formatTime } from "@/lib/cafe-search-data";
import { getDemoPlaceById } from "@/lib/demo-place-search";

const hari = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];

export const metadata: Metadata = { title: "Detail Kafe | Tempat.In" };

function DetailLoading() {
  return <main className="place-detail shell" aria-busy="true"><p className="place-state" role="status">Memuat informasi kafe…</p></main>;
}

async function DetailContent({ params }: Pick<PageProps<"/kafe/[id]">, "params">) {
  await io();
  const { id } = await params;
  const result = await getActiveCafeById(id);
  const cafe = result.status === "ok" ? result.data ?? getDemoPlaceById(id) : getDemoPlaceById(id);
  if (!cafe) return <main className="place-detail shell"><section className="place-state" role={result.status === "ok" ? "status" : "alert"}><h1>{result.status === "ok" ? "Kafe tidak tersedia" : "Informasi kafe belum dapat dimuat"}</h1><p>{result.status === "ok" ? "Kafe ini tidak ditemukan atau listing-nya sedang tidak aktif." : "Kafe ini tidak tersedia dari Supabase maupun data simulasi."}</p><Link href="/jelajah-tempat" className="button button-primary">Jelajahi kafe</Link></section></main>;
  return <main className="place-detail shell"><CafeDetail cafe={cafe} /></main>;
}

export function CafeDetail({ cafe }: { cafe: CafeListing }) {
  const today = new Intl.DateTimeFormat("en-US", { weekday: "long", timeZone: "Asia/Jakarta" }).format(new Date());
  const dayNumber = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"].indexOf(today);
  const todayHours = cafe.operatingHours.find((hours) => hours.dayOfWeek === dayNumber);
  const isOpen = cafe.isOpen ?? (todayHours ? !todayHours.isClosed && inOpeningHours(todayHours.openTime, todayHours.closeTime) : null);
  const seats = cafe.capacity ? Math.max(0, cafe.capacity.walkInQuota - cafe.capacity.walkInOccupied) : null;
  const updatedAt = cafe.capacity?.updatedAt ?? cafe.updatedAt;
  const deposit = cafe.bookingSettings?.depositPerPerson;
  const fee = cafe.bookingSettings?.platformFeePerBooking;
  const photo = cafe.photoUrl || "/images/cafe-interior.svg";
  const scheduleDays = cafe.operatingHours;
  const openScheduleDays = scheduleDays.filter((hours) => !hours.isClosed);
  const firstOpenDay = openScheduleDays[0];
  const everyDayHasSameHours = scheduleDays.length === 7
    && new Set(scheduleDays.map((hours) => hours.dayOfWeek)).size === 7
    && openScheduleDays.length === 7
    && openScheduleDays.every((hours) => hours.openTime === firstOpenDay?.openTime && hours.closeTime === firstOpenDay?.closeTime);

  return <>
    <div className="place-detail-heading">
      <div className="place-detail-title"><p className="place-breadcrumb"><Link href="/jelajah-tempat">Jelajah Tempat</Link><span>/</span>{cafe.name}</p><div className="place-detail-name"><h1>{cafe.name}</h1>{cafe.isDemo && <span className="place-demo-pill">Data simulasi</span>}</div><p className="place-address">{cafe.address}</p></div>
      <span className={`place-open-badge ${isOpen === false ? "closed" : ""}`} aria-label={isOpen === null ? "Status jam buka belum tersedia" : isOpen ? "Kafe sedang buka" : "Kafe sedang tutup"}>{isOpen === null ? "Jam buka belum tersedia" : isOpen ? "Buka" : "Tutup"}{todayHours && !todayHours.isClosed ? ` · ${formatTime(todayHours.openTime)}–${formatTime(todayHours.closeTime)}` : ""}</span>
    </div>

    <div className="place-detail-layout">
      <div className="place-detail-main">
        <div className="place-gallery" aria-label={`Galeri foto ${cafe.name}`}>
          <CafeImage src={photo} name={cafe.name} hero placeholder={Boolean(cafe.isDemo) || !cafe.photoUrl} />
          <div className="place-gallery-thumbs" aria-hidden="true"><CafeImage src={photo} name={cafe.name} placeholder={Boolean(cafe.isDemo) || !cafe.photoUrl} /><CafeImage src={photo} name={cafe.name} placeholder={Boolean(cafe.isDemo) || !cafe.photoUrl} /></div>
        </div>
        <section className="place-description"><h2>{cafe.description ? "Tentang tempat ini" : "Informasi kafe"}</h2><p>{cafe.description || "Deskripsi kafe belum tersedia."}</p></section>
        <section className="place-facilities"><h2>Fasilitas yang bikin betah</h2><ul>{["Wi-Fi", "Colokan", "Musala", "Indoor", "Outdoor", "Smoking area"].map((name) => {
          const present = cafe.facilities.some((facility) => facilityLabel(facility.name) === name);
          return <li key={name} className={present ? "available" : "unavailable"}><span aria-hidden="true">{present ? "✓" : "–"}</span>{name}{!present && <span className="sr-only"> tidak tersedia</span>}</li>;
        })}</ul></section>
        <section className="place-location"><h2>Lokasi &amp; jam buka</h2><ul className="place-hours">{scheduleDays.length ? everyDayHasSameHours && firstOpenDay ? <li><span>Setiap hari</span><span>{formatTime(firstOpenDay.openTime)}–{formatTime(firstOpenDay.closeTime)} WIB</span></li> : scheduleDays.map((hours) => <li key={hours.dayOfWeek}><span>{hari[hours.dayOfWeek] ?? "Hari tidak diketahui"}</span><span>{hours.isClosed ? "Tutup" : `${formatTime(hours.openTime)}–${formatTime(hours.closeTime)} WIB`}</span></li>) : <li>Jadwal operasional belum tersedia.</li>}</ul>{cafe.mapsUrl ? <a href={cafe.mapsUrl} target="_blank" rel="noreferrer" className="place-maps-link">Buka lokasi di Maps <span aria-hidden="true">↗</span></a> : <p className="place-subtle">Tautan Maps belum tersedia.</p>}</section>
        <p className="place-capacity-note">Deposit berlaku di kafe ini. Ketersediaan jadwal dicek saat reservasi.</p>
      </div>

      <aside className="place-summary" aria-labelledby="place-summary-title">
        <h2 id="place-summary-title">Amankan tempatmu</h2>
        <span className={`place-capacity-badge ${seats === 0 ? "full" : ""}`}>{seats === null ? "Kapasitas belum diperbarui" : `${seats} kursi walk-in kosong sekarang`}</span>
        <p className="place-updated">Diperbarui {relativeTime(updatedAt)}{cafe.capacity?.isStale ? " · data mungkin sudah berubah" : ""}</p>
        <div className="place-pricing">
          <div className="place-price-row"><span>Deposit per orang</span><strong>{deposit === undefined ? "Belum tersedia" : rupiah(deposit)}</strong></div>
          <p className="place-deposit-note">{deposit === undefined ? "Informasi deposit belum tersedia." : `Bisa dipakai beli menu di ${cafe.name}.`}</p>
          <p className="place-fee-note">{fee === undefined ? "Biaya platform belum tersedia." : `Biaya platform ${rupiah(fee)} per booking.`}</p>
        </div>
        <ReserveAction cafe={cafe} />
        <p className="place-summary-helper">Pilih jadwal dan jumlah orang untuk lanjut.</p>
      </aside>
    </div>
  </>;
}

function inOpeningHours(open: string, close: string) {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date());
  const now = Number(parts.find((part) => part.type === "hour")?.value ?? 0) * 60 + Number(parts.find((part) => part.type === "minute")?.value ?? 0);
  const minutes = (value: string) => { const [hours, mins] = value.split(":").map(Number); return hours * 60 + mins; };
  const start = minutes(open); const end = minutes(close);
  return end < start ? now >= start || now < end : now >= start && now < end;
}

function relativeTime(value: string) {
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 60_000));
  if (!Number.isFinite(minutes)) return "waktu tidak diketahui";
  if (minutes < 1) return "baru saja";
  if (minutes < 60) return `${minutes} menit lalu`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} jam lalu`;
  const days = Math.floor(hours / 24);
  return `${days} hari lalu`;
}

function rupiah(amount: number) { return new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(amount); }
function facilityLabel(name: string) {
  const normalized = name.trim().toLocaleLowerCase("id-ID");
  if (["wi-fi", "wifi"].includes(normalized)) return "Wi-Fi";
  if (["stop kontak", "colokan"].includes(normalized)) return "Colokan";
  if (["musholla", "mushola", "musala"].includes(normalized)) return "Musala";
  if (normalized.includes("indoor")) return "Indoor";
  if (normalized.includes("outdoor")) return "Outdoor";
  if (["smoking area", "area merokok"].includes(normalized)) return "Smoking area";
  return name;
}

export default function CafeDetailPage({ params }: PageProps<"/kafe/[id]">) {
  return <><Navbar /><Suspense fallback={<DetailLoading />}><DetailContent params={params} /></Suspense><footer className="place-footer"><div className="shell"><span>© 2026 Tempat.In</span><span>Find. Book. Chill.</span><span><Link href="/privasi">Privasi</Link> · <Link href="/ketentuan">Ketentuan</Link></span></div></footer></>;
}
