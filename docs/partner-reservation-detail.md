# Detail Reservasi — Mitra

Route existing `/mitra/reservasi/[id]` diperluas; daftar dan tautan kembali tetap menggunakan `q`, `date`, `status`, `page`. Tidak ada flow reservasi pengguna, payment gateway, refund, check-in baru, atau penghapusan riwayat.

## Data aktual dan kontrak schema

Repository tidak menyertakan schema/migration awal atau koneksi Supabase lokal. Migration baru adalah **rancangan untuk ditinjau**, bukan bukti bahwa nama/tipe kolom database live telah diverifikasi. Periksa schema existing sebelum menerapkannya.

Detail membaca reservasi dengan ID **dan cafe_id pemilik sesi**, lalu membaca `payments` dan `deposit_usages` milik reservasi tersebut. Tidak ada join profil pelanggan atau pembacaan harga terbaru pada `cafe_booking_settings`.

Kontrak kolom:

| Tabel | Kolom yang digunakan |
| --- | --- |
| reservations | id, cafe_id, booking_code, customer_name_snapshot, start_at, end_at, party_size, status, area_preference, notes, checked_in_at, completed_at, deposit_total |
| reservations (snapshot biaya) | platform_fee_total, atau platform_fee_snapshot, atau platform_fee; total_amount atau total_payment |
| payments | id, reservation_id, status, amount, is_simulation, created_at |
| deposit_usages | id, reservation_id, amount, description, recorded_by, idempotency_key, created_at |

Detail mengambil satu row reservasi yang telah dibatasi kepemilikannya agar variasi nama kolom snapshot tidak menyebabkan fallback ke harga terbaru. Bila total snapshot tidak memiliki kolom tersendiri, total dihitung dari **deposit_total + snapshot biaya platform pada reservasi yang sama**. Snapshot hilang, pecahan rupiah, nominal tidak cocok, pembayaran succeeded lebih dari satu, dan saldo negatif ditampilkan sebagai anomali serta menonaktifkan mutasi. Nama kolom snapshot perlu disesuaikan jika schema aktual menggunakan kontrak lain.

Pembayaran efektif: succeeded mendapat prioritas, tidak menjumlahkan percobaan. Jika belum succeeded, kartu berlabel **Total tagihan**, bukan Total dibayar. `is_simulation` pembayaran ditampilkan terpisah dari status reservasi.

## SQL yang harus ditinjau dan diterapkan manual

File: [202612030001_partner_reservation_mutations.sql](../supabase/migrations/202612030001_partner_reservation_mutations.sql).

Tidak ada SQL yang dijalankan otomatis. Sebelum mutasi aktual diuji, pengelola database perlu:

1. Cocokkan kolom/tipe pada tabel existing dengan kontrak di atas. `id` reservasi dan actor diasumsikan UUID; `amount` berupa nominal numerik rupiah bulat. `idempotency_key` dapat berupa UUID atau teks yang menyimpan UUID.
2. Periksa duplicate `(reservation_id, idempotency_key)` pada data existing. Unique index akan gagal bila ada duplikat; migration tidak menghapus atau menggabungkannya otomatis.
3. Tinjau hak akses. Migration mencabut INSERT/UPDATE/DELETE langsung pada `deposit_usages` dari PUBLIC/anon/authenticated; akses tulis harus melalui RPC. SELECT dan kebijakan RLS existing tidak diubah. Pastikan tidak ada jalur tulis lama atau grant per kolom yang melewati RPC ini.
4. Terapkan migration secara manual pada lingkungan pengujian terlebih dahulu. RPC `partner_reservation_mutate` adalah SECURITY DEFINER dengan search_path kosong, auth.uid(), pemeriksaan role aktif, dan kepemilikan di dalam database.
5. Uji akun dua mitra dan request paralel sebelum menerapkan pada production.

Kedua operasi memakai lock `FOR UPDATE` pada row reservasi yang sama. Deposit: periksa key replay dan payload, status checked_in, tepat satu pembayaran succeeded dengan nominal benar, saldo terkini, lalu INSERT. Penyelesaian: status checked_in → completed, completed_at dari waktu server; repeat completed tidak mengubah waktu. Riwayat dan sisa deposit tetap tersimpan. Tidak ada actor_id, saldo, cafe_id atau status yang diterima sebagai otoritas dari browser.

Tidak ditemukan pola audit mutasi `activity_logs` yang dapat dipakai ulang di codebase saat implementasi. Migration tidak menebak kontrak audit atau membuat tabel transaksi pengganti.

## Simulasi

Gunakan `PARTNER_RESERVATIONS_DEMO=true` pada development atau Vercel Preview. Sesi mitra aktif dan kafe miliknya tetap wajib. Production tidak mengaktifkan fixture. Tidak ada INSERT/RPC database pada jalur simulasi.

Untuk Preview, tambahkan secret server **PARTNER_RESERVATIONS_DEMO_SECRET** minimal 32 karakter. Development menghasilkan secret sementara per proses jika tidak diisi. Jangan commit nilainya atau memakai awalan NEXT_PUBLIC.

Perubahan demo disimpan melalui cookie HttpOnly, SameSite=Lax, bertanda tangan HMAC, dibatasi identitas pemilik/kafe/record dan berlaku satu hari. Secret Preview harus sama di semua instance agar cookie tetap terbaca. Cache proses membantu serialisasi request demo lokal; cookie menjaga pembacaan berurutan saat kembali ke daftar. Simulasi bukan pengganti uji konkurensi PostgreSQL, terutama untuk request serentak lintas instance Preview. Pergantian secret development/reset cookie mengembalikan fixture awal setelah proses baru.

Fixture pertama: deposit 40.000, biaya 1.000, succeeded 41.000, penggunaan 20.000 + 10.000; saldo dihitung menjadi 10.000. Penyelesaian demo tercermin pada daftar dan ringkasannya.

## Validasi lokal dan uji database

```sh
node --test tests/cafe-search-filter.test.mjs tests/partner-reservations.test.mjs tests/partner-reservations-render.test.mjs tests/partner-reservation-detail.test.mjs
npm run lint
npm run build
```

Tes lokal mencakup perhitungan, status, validasi, retry Server Action melalui RPC mock, cookie demo, serialisasi demo satu proses, dan kontrak struktur SQL. Tes tersebut **tidak mengeksekusi SQL** dan tidak membuktikan konkurensi/RLS database live.

Uji manual wajib pada database pengujian yang telah dimigrasikan, dengan JWT mitra valid:

- Dua request deposit berbeda masing-masing 7.000 terhadap saldo 10.000: tepat satu berhasil; sisa 3.000, satu row baru.
- Dua request dengan idempotency key/payload sama: satu row baru, kedua respons menunjuk row yang sama. Key sama dengan payload berbeda harus ditolak.
- Paralel deposit dan complete: deposit boleh berhasil sebelum completion; setelah completed, deposit baru ditolak. Tidak boleh ada INSERT setelah status completed.
- Ulangi complete: completed_at tidak berubah. Saldo bukan nol tetap tersimpan.
- Akun nonaktif/role lain/mitra lain dan direct INSERT deposit_usages harus ditolak.
- Error RPC/query tidak boleh berubah menjadi sukses atau data kosong.
