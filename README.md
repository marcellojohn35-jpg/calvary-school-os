# Calvary School OS

**Let Teachers Teach.** Calvary Works Tech membangun ruang kerja sekolah ini untuk membantu guru seluruh Indonesia. Setiap sekolah memiliki ruang kerja sendiri untuk administrator, guru, dan siswa.

## Menjalankan demo lokal

Gunakan Node.js 24.15 atau lebih baru dalam seri 24 dan npm. Jalankan dari direktori repositori.

```bash
npm ci
cp .env.example .env
npm run db:migrate
ALLOW_DEMO_SEED=yes npm run db:seed
npm run dev
```

Buka `http://localhost:3000`. Data demo bersifat sintetis. Kata sandi semua akun demo adalah `BelajarBersama2026!`.

| Peran | Akun |
| --- | --- |
| Administrator | `admin@demo.example` |
| Guru | `guru@demo.example` |
| Siswa kelas 7A | `siswa1@demo.example` |
| Siswa kedua kelas 7A | `siswa2@demo.example` |
| Siswa sekolah kedua | `siswa3@demo.example` |

Masuk sebagai guru, buka **Pembelajaran → Buat kuis**, lengkapi detail, dan simpan soal. Pilih kelas **7A** dan buka ruang. Gunakan profil browser atau perangkat terpisah untuk dua siswa. Siswa dapat memasukkan kode ruang atau membuka tautan QR, lalu masuk dengan akun sekolah. Guru menekan **Mulai kuis**, siswa mengirim jawaban, lalu guru menekan **Akhiri sesi**. Guru dapat membuka ulang hasil dari riwayat sesi dan siswa dapat membuka skor sendiri dari **Hasil Saya**.

Administrator dapat membuat kelas, menetapkan kelas siswa, mengubah status anggota, dan membuat atau mencabut undangan. Tautan undangan tampil saat diterbitkan dan harus dibagikan hanya kepada penerima. Penerima dapat membuat akun dengan email yang diundang, lalu masuk dan mengonfirmasi undangan. Masa berlaku 24 jam dan satu undangan hanya dapat digunakan sekali. Email undangan dikirim secara manual.

## Arsitektur

- Satu aplikasi Next.js menggunakan TypeScript, React Server Components, dan Tailwind CSS. JavaScript interaktif diperlukan untuk editor, pengelolaan undangan, dan pembaruan ruang kuis.
- SQLite menggunakan driver Node, transaksi sinkron, WAL, dan foreign key. Jalankan migrasi SQL sebelum rilis. Sesi kuis menggunakan revisi soal yang dipilih saat ruang dibuka. Penyelesaian sesi menyimpan hasil semua peserta dalam satu transaksi.
- Sesi login berlaku tujuh hari dan disimpan sebagai hash token. Kata sandi menggunakan scrypt dengan salt acak. Server memeriksa peran dan keanggotaan sekolah pada setiap permintaan yang dilindungi. Referensi database gabungan menegakkan ruang sekolah untuk data yang saling terhubung.
- Siswa bergabung di ruang kelas menggunakan kode enam karakter. Satu soal menerima satu jawaban per siswa. Pengulangan permintaan identik aman. Skor akhir tampil saat guru mengakhiri sesi. Siswa hanya dapat melihat hasilnya sendiri, dan respons soal siswa tidak berisi kunci jawaban.
- Pembaruan ruang menggunakan polling tiga detik selama ruang terbuka dan tab terlihat. Riwayat kuis dan hasil disimpan di disk. Modul Administrasi, bank soal, serta evaluasi di Studio ditandai *Dalam pengembangan*. Draf Studio disimpan sebagai teks biasa.

## Hermes AI

Konfigurasi awal menonaktifkan generasi. Kuis dan dokumen Studio dapat dibuat secara manual. Penyedia teks menggunakan kontrak TypeScript di server, batas waktu permintaan, rate limit, dan validasi bentuk soal. Guru meninjau draf sebelum memanggil tindakan simpan. UI menampilkan kegagalan penyedia dan jalur manual.

Untuk mengaktifkan adapter yang tersedia, atur `SCHOOL_AI_PROVIDER=openai`, `SCHOOL_AI_MODEL`, dan `SCHOOL_AI_API_KEY` di lingkungan server. Pilih model yang mendukung keluaran JSON melalui Chat Completions. Setelah konfigurasi, uji satu generasi kuis dan satu draf bahan ajar dengan data sintetis. Batasi konteks pada kebutuhan pengajaran dan hindari informasi pribadi siswa. Kredensial penyedia hanya dibaca oleh server.

[Audit Hermes Agent](https://hermes-agent.nousresearch.com/docs/user-guide/features/api-server) menemukan bahwa antarmuka standar dapat mengeksekusi perangkat seperti terminal, berkas, dan penelusuran situs, serta menyimpan riwayat percakapan. Integrasi Hermes Agent dinonaktifkan pada v0.1. Untuk mempertimbangkannya kembali, gunakan instance terisolasi dengan perangkat eksekusi dan memori bersama dinonaktifkan, verifikasi pemisahan sesi, dan pertahankan semua mutasi aplikasi di layanan berotorisasi.

## Pengujian

```bash
npm run db:migrate
npm run typecheck
npm run lint
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

Untuk Chromium yang sudah terpasang, atur `PLAYWRIGHT_CHROMIUM_EXECUTABLE` ke lokasi binarinya. Tes browser menjalankan build produksi dengan database sementara, termasuk satu restart untuk memeriksa persistensi. Hasil tangkapan layar dan pengukuran transfer ditulis ke `test-results/screenshots`, atau ke direktori yang ditetapkan melalui `CALVARY_SCREENSHOTS`.

## Deploy ke school-os.calvaryworks.tech

1. Verifikasi identitas dan izin server tujuan. Arahkan DNS domain ke reverse proxy yang terverifikasi, terbitkan sertifikat TLS, dan alihkan HTTP ke HTTPS.
2. Siapkan Node.js 24, akun layanan terbatas, dan direktori data lokal yang persisten serta hanya dapat diakses akun layanan. Gunakan satu proses aplikasi. Lindungi direktori data dan simpan cadangan di lokasi terpisah.
3. Set `SCHOOL_APP_ORIGIN=https://school-os.calvaryworks.tech` dan `SCHOOL_DB_PATH` ke path absolut file database. Biarkan `ALLOW_DEMO_SEED=no`. Konfigurasi server sesuai [templat environment](.env.example) dan simpan rahasia di luar Git.
4. Jalankan `npm ci`, `npm run build`, lalu `npm run db:migrate`. Pada database baru, berikan variabel `BOOTSTRAP_*` yang dicontohkan, jalankan `npm run db:bootstrap` sekali untuk sekolah tersebut, lalu hapus variabel kredensial dari lingkungan. Kata sandi admin memerlukan minimal 15 karakter. Gunakan invite dari panel admin untuk menyiapkan akun lainnya.
5. Jalankan `npm start -- -H 127.0.0.1 -p 3000` di bawah supervisor layanan. Reverse proxy meneruskan `Host`, `X-Forwarded-Host`, dan `X-Forwarded-Proto` sesuai domain publik. Jika menggunakan `SCHOOL_TRUSTED_IP_HEADER`, proxy harus menimpa header itu dengan alamat klien tepercaya. Atur batas permintaan dan waktu tunggu yang memadai untuk generasi opsional. Untuk jalur onboarding, hilangkan parameter token dari log reverse proxy.
6. Verifikasi HTTPS dan cookie Secure, login ketiga peran, QR, serta penyimpanan dan pembacaan hasil setelah restart. Gunakan akun sintetis untuk pemeriksaan sebelum mengundang sekolah. Jadwalkan cadangan konsisten memakai SQLite Backup API dan latih pemulihan pada file berbeda. Cadangkan sebelum setiap migrasi.

### Batas v0.1

Satu instance SQLite dengan penyimpanan lokal digunakan untuk prototipe. Autoscaling dan replikasi database berada di luar v0.1. Ruang berjalan dengan polling, proses mulai dan akhir dipandu guru, dan nilai berupa satu poin per soal benar. Studio menggunakan draf teks. Pemulihan akun, pengiriman email otomatis, mode permainan tambahan, dan mesin ekspor dokumen belum tersedia. Administrator menonaktifkan keanggotaan melalui ruang sekolah untuk mencabut akses. Sesi yang masih terbuka perlu diakhiri sebelum guru pemilik sesi dinonaktifkan.

Preview Cloud memakai data sintetis dan akses melalui akun pemilik lingkungan. Domain produksi memerlukan akses infrastruktur yang terverifikasi.
