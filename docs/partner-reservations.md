# Daftar reservasi mitra

- Daftar: `/mitra/reservasi`; detail dan tindakan mitra: `/mitra/reservasi/[id]`. Lihat [panduan detail](./partner-reservation-detail.md).
- Kedua route memerlukan sesi aktif dengan role mitra melalui `requireRole`.
- Kafe dicari dengan `cafes.partner_id = auth.getUser().id`. Semua query reservasi dibatasi `cafe_id` tersebut; detail juga dibatasi `id`.
- Kolom daftar: `id`, `cafe_id`, `booking_code`, `customer_name_snapshot`, `start_at`, `end_at`, `party_size`, `status`. Tidak ada join profil pelanggan atau service role. Mutasi detail dilakukan melalui RPC atomik yang perlu diterapkan manual.
- Parameter URL: `q`, `date` (YYYY-MM-DD), `status`, `page`. Form GET menghapus halaman lama saat Terapkan/Enter. Link pagination/detail menyimpan filter.
- Ringkasan menghitung seluruh data tanggal WIB terpilih, sebelum pencarian/status/pagination. Pembacaan dilakukan dalam batch 500 agar ringkasan tidak terpotong batas default PostgREST.
- Sumber default adalah tabel `reservations` existing. Tidak ada fallback fixture untuk data kosong atau error.

## Mode simulasi

Atur **variabel server** `PARTNER_RESERVATIONS_DEMO=true`, lalu restart development server (`npm run dev`) atau buat Vercel Preview dengan variabel tersebut. Jangan gunakan awalan `NEXT_PUBLIC`.

Simulasi diizinkan hanya pada development atau Vercel Preview. Vercel Production selalu menolak flag, termasuk bila flag bernilai `true`. Akun mitra valid dan kafe miliknya tetap wajib tersedia dari Supabase.

Untuk mematikan, hapus variabel atau atur `PARTNER_RESERVATIONS_DEMO=false`, lalu restart/rebuild. Daftar dan detail akan membaca data aktual tanpa perubahan kode.

Fixture terpisah menghasilkan 12 reservasi pada hari ini (Asia/Jakarta), 2 pada hari sebelumnya dan 2 pada hari berikutnya. Untuk hari ini tersedia 5 confirmed, 3 checked_in, total 8 kursi checked_in. Semua fixture ditandai `isDemo`; tidak pernah dimasukkan ke database.

## Verifikasi

```sh
node --test tests/partner-reservations.test.mjs tests/partner-reservations-render.test.mjs
npm run lint
npm run build
```

Pengujian memakai fixture dan mock client yang terpisah dari produksi. Verifikasi integrasi Supabase langsung memerlukan konfigurasi publik Supabase dan sesi mitra aktif. Repository saat implementasi tidak menyertakan schema/migration SQL atau kredensial lokal; tipe kolom query mengikuti kontrak kolom yang diberikan pemilik proyek. Tidak ada perubahan schema/RLS otomatis.
