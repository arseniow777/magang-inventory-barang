# Laporan Analisis dan Implementasi Sistem Inventory Barang

## 2.1 Analisa Kebutuhan

Sistem inventory dibutuhkan untuk menyimpan data induk barang dan setiap unit fisiknya secara terpisah. Pemisahan tersebut memungkinkan sistem menampilkan informasi umum barang, jumlah unit, kode unik tiap unit, kondisi, status pemakaian, serta posisi unit di lokasi tertentu. Admin membutuhkan fitur pengelolaan barang, stok, pengguna, lokasi, laporan dan persetujuan; PIC membutuhkan fitur pencarian barang, pengajuan permintaan, pemantauan status, notifikasi, serta pengunduhan berita acara.

Alur operasional utama dimulai ketika PIC mengajukan permintaan peminjaman, transfer, penjualan, atau pemusnahan. Admin meninjau dan memproses permintaan; sistem memperbarui status unit, menyimpan waktu/pelaku tindakan, menambahkan audit log, dan mengirim notifikasi. Untuk transfer dan peminjaman, proses dapat mencakup konfirmasi kedatangan atau pengembalian. Riwayat perubahan lokasi disimpan agar posisi dan perpindahan barang dapat ditelusuri.

Kebutuhan nonfungsional meliputi integritas relasi dan kode unik, pembatasan akses berdasarkan role, password yang disimpan dalam bentuk hash, validasi masukan, format response API yang konsisten, dan pencatatan aktivitas penting. Sistem juga bergantung pada konfigurasi database serta kredensial layanan eksternal melalui environment variables. Kebutuhan kapasitas dan ketersediaan produksi perlu ditentukan setelah jumlah pengguna dan volume data diketahui.

## 2.2 Analisa Kebutuhan Hardware dan Software

Kebutuhan hardware berikut merupakan rekomendasi awal untuk lingkungan pengembangan/demo, bukan hasil benchmark produksi: prosesor minimal 2 core, RAM minimal 4 GB (disarankan 8 GB jika database, backend, dan frontend dijalankan bersamaan), serta ruang kosong minimal 10 GB untuk source code, dependency, database, dan berkas kerja. PostgreSQL dapat dijalankan lokal untuk pengembangan atau ditempatkan pada server database tersendiri. Untuk produksi, kapasitas CPU/RAM, penyimpanan, backup, dan monitoring harus disesuaikan dengan beban nyata.

Software yang digunakan meliputi Node.js 18 atau lebih baru, npm 8 atau lebih baru, PostgreSQL 14 atau lebih baru, dan Git. Backend menggunakan Express 5, Prisma 6, JavaScript ES modules, JWT, bcrypt, Multer, PDFKit, dan ExcelJS; frontend menggunakan React 19, Vite 7, Tailwind CSS 4, serta TanStack Query 5. Browser modern dan editor seperti Visual Studio Code direkomendasikan. Database, JWT, CORS, Cloudinary, Telegram, dan URL layanan lain dikonfigurasi melalui environment variables; file `.env` lokal tidak boleh dimasukkan ke repository.

## 2.3 Skema Diagram Relasi Tabel

Database menggunakan PostgreSQL dan skemanya didefinisikan melalui Prisma di `backend/prisma/schema.prisma`. Diagram relasi yang telah tersedia pada dokumentasi proyek dapat dilihat berikut. Kunci utama berupa integer auto-increment, sedangkan foreign key menghubungkan data operasional dan memastikan referensi menuju entitas yang benar.

![Diagram relasi tabel sistem inventory](docs/public/erd.svg)

Relasi inventaris utama adalah satu `ItemMasters` memiliki banyak `ItemUnits` dan `ItemPhotos`; setiap `ItemUnit` menunjuk satu item master dan satu lokasi saat ini. `Requests` dan `ItemUnits` dihubungkan melalui `RequestItems`, sehingga satu permintaan dapat berisi beberapa unit dan satu unit dapat tercatat di beberapa permintaan sepanjang waktu. `ItemLogHistory` menyimpan unit, lokasi asal, lokasi tujuan, pengguna pemindah, dan—bila terkait—permintaannya. `Locations` mempunyai relasi terpisah ke unit, lokasi tujuan/retur permintaan, serta lokasi asal/tujuan riwayat.

`Users` terhubung dengan item sebagai PIC, permintaan sebagai pemohon/admin/pengembali, laporan sebagai penerbit/penyetuju, notifikasi, permintaan reset password, riwayat perpindahan, dan audit log. `OfficialReports.request_id` bersifat unik sehingga satu permintaan dipasangkan dengan paling banyak satu record berita acara. `AuditLogs.entity_type` dan `entity_id` menyimpan identitas entitas yang diaudit sebagai pasangan nilai, bukan foreign key langsung ke setiap tabel domain.

## 2.4 Model

Model Prisma terdiri atas 12 entitas:

| Model | Fungsi utama |
| --- | --- |
| `Users` | Akun, role, status aktif, dan identitas karyawan. |
| `ItemMasters` | Data umum barang, kategori, kode model, tahun pengadaan, dan PIC. |
| `ItemUnits` | Unit fisik dengan kode unit, kondisi, status, item, dan lokasi. |
| `Locations` | Gedung, lantai, kode lokasi, dan alamat. |
| `Requests` | Permintaan peminjaman, transfer, penjualan, atau pemusnahan beserta status dan pihak terkait. |
| `RequestItems` | Relasi antara permintaan dan unit yang diminta. |
| `ItemPhotos` | Referensi file foto milik item master. |
| `OfficialReports` | Nomor berita acara, jenis laporan, penerbit, status persetujuan, dan relasi permintaan. |
| `ItemLogHistory` | Riwayat perpindahan unit antar lokasi. |
| `Notifications` | Pesan notifikasi untuk pengguna. |
| `PasswordResets` | Permintaan perubahan password dan status persetujuannya. |
| `AuditLogs` | Jejak aktor, role, aksi, entitas, waktu, dan metadata aktivitas. |

Model menggunakan enum untuk membatasi nilai role, status permintaan, tipe laporan, kondisi dan status unit, tipe notifikasi, status reset password, serta aksi audit. Kolom penting seperti `employee_id`, `username`, `model_code`, `unit_code`, `request_code`, `report_number`, dan `OfficialReports.request_id` memiliki constraint unik. Kolom waktu memakai default waktu pembuatan atau waktu persetujuan sesuai proses. Perubahan skema dikelola melalui migration Prisma agar struktur database dapat ditinjau dan direproduksi.

## 2.5 Query

Backend menjalankan operasi CRUD melalui Prisma Client, termasuk `findMany`, `findUnique`, `create`, `update`, `delete`, `count`, dan `groupBy`. Contohnya, daftar barang dapat dicari pada nama, kode model, dan kategori; daftar unit dapat disaring berdasarkan status, kondisi, item, lokasi, atau kata kunci. Data detail juga dapat dimuat bersama relasi seperti foto, lokasi, unit, dan riwayat.

Contoh pola query yang digunakan untuk membangun filter daftar barang:

```js
const where = {
  ...(category ? { category } : {}),
  ...(search
    ? {
        OR: [
          { name: { contains: search, mode: "insensitive" } },
          { model_code: { contains: search, mode: "insensitive" } },
          { category: { contains: search, mode: "insensitive" } },
        ],
      }
    : {}),
};
```

Nilai filter diproses sebagai parameter Prisma, bukan dirangkai menjadi SQL mentah. Untuk endpoint daftar barang dan unit, query juga dapat menerapkan pagination dan sorting seperti pada bagian 2.9. Validasi nilai enumerasi dan angka tetap penting agar query yang tidak valid menghasilkan respons kesalahan yang jelas.

### Seeding Data Awal

Script `backend/prisma/seed.js` membuat akun admin awal menggunakan `upsert`, sehingga menjalankan seed berulang kali tidak membuat akun admin duplikat. Password awal di-hash memakai bcrypt sebelum disimpan. Perintah yang disediakan di `backend/package.json` adalah:

```bash
cd backend
npm run prisma:seed
```

Nilai seed saat ini membuat username `admin` dengan employee ID `EMP001` dan password awal `admin123`. Kredensial tersebut hanya untuk inisialisasi lokal; segera ganti password setelah login dan jangan gunakan kredensial default pada lingkungan produksi. Pastikan database dan `DATABASE_URL` telah disiapkan sebelum menjalankan perintah.

## 2.6 Export Berita Acara

Berita acara dibuat sebagai dokumen PDF menggunakan PDFKit melalui fungsi `generateOfficialReport`. Dokumen berisi nomor berita acara, jenis transaksi, informasi PIC dan admin, nomor serta tanggal permintaan/persetujuan, lokasi tujuan bila tersedia, daftar barang dan unit beserta kode/kondisi/lokasi asal, alasan permintaan, serta bagian tanda tangan. Nomor berita acara dan metadata penerbit/persetujuan disimpan pada model `OfficialReports`.

Proses persetujuan request membuat record berita acara sesuai jenis alurnya; peminjaman dan penjualan/pemusnahan diproses saat persetujuan, sedangkan transfer juga memiliki tahap konfirmasi kedatangan. Endpoint `GET /api/v1/reports/:id/download` memeriksa record dan status approval, lalu mengirim PDF dengan `Content-Type: application/pdf`; PIC tidak dapat mengunduh berita acara yang belum disetujui, sedangkan admin dapat mengaksesnya. PDF dibentuk ulang dari data request saat diunduh, bukan diambil dari file PDF permanen; kolom `file_path` diisi dengan nomor berita acara.

Catatan hasil peninjauan: jalur transfer membuat record `OfficialReports` saat persetujuan dan controller konfirmasi kedatangan juga mencoba membuat record untuk `request_id` yang sama. Karena `OfficialReports.request_id` memiliki constraint unik, proses konfirmasi transfer berisiko gagal pada insert kedua; alur ini perlu diperbaiki dan diuji sebelum dipakai di produksi.

Contoh permintaan unduh dengan token:

```http
GET /api/v1/reports/12/download
Authorization: Bearer <JWT>
```

## 2.7 API

Backend menyediakan REST API dengan prefix `/api/v1`. Base URL lokal mengikuti `PORT` pada environment (nilai contoh `.env.example` adalah `5000`), sehingga contohnya `http://localhost:5000/api/v1`. Endpoint menggunakan JSON untuk request/response data; upload foto menggunakan multipart form-data dan unduh berita acara mengembalikan PDF.

| Modul | Endpoint utama | Akses |
| --- | --- | --- |
| Auth | `POST /auth/login`, `POST /auth/forgot-password`, `GET /auth/me`, `POST /auth/logout` | Login/reset terbuka; `me` dan logout perlu JWT. |
| Users | `GET/POST /users`, `GET/PUT/DELETE /users/:id`, `GET/PUT /users/me`, endpoint Telegram | Semua perlu JWT; pengelolaan pengguna selain profil sendiri hanya admin. |
| Items | `GET /items`, `GET /items/:id`, `GET /items/condition-summary`; `POST/PUT /items`, `POST /items/:id/restock`, upload/hapus foto | Baca daftar/detail publik; perubahan data admin. |
| Item units | `GET /item-units`, pencarian berdasarkan kode/ID, `GET /item-units/:id/history`, `PUT /item-units/:id` | Baca publik; update admin. |
| Locations | `GET /locations`, `GET /locations/:id`, `POST/PUT/DELETE /locations` | Perlu JWT; perubahan admin. |
| Requests | `POST /requests`, daftar request milik sendiri, `GET /requests/:id`, daftar admin, approve/reject/arrival/return/cancel | Perlu JWT; antrean dan tindakan persetujuan admin. |
| Reports | `GET /reports`, `/reports/my-reports`, `/reports/:id`, `/reports/request/:request_id`, `GET /reports/:id/download`, approve/reject | Perlu JWT; persetujuan hanya admin. |
| Audit logs | Daftar/detail, filter berdasarkan entitas/aktor, dan `GET /audit-logs/export` | Perlu JWT; sebagian besar admin-only, pencarian log entitas untuk pengguna terautentikasi. |
| Notifications | Daftar/detail, hubungi admin dari web, hapus notifikasi | Perlu JWT; hapus admin-only. |
| Password resets | Daftar, approve, reject | Perlu JWT dan role admin. |
| Bot | Pencarian user/request/report Telegram, unduh report, dan kontak admin | Endpoint integrasi bot didefinisikan pada route `/bot`. |

Response sukses memakai bentuk `{ "success": true, "message": "...", "data": ... }`; error memakai `{ "success": false, "message": "..." }`. Sebagian endpoint daftar seperti `/items` dan `/item-units` juga mengirim `pagination` tingkat teratas bila parameter paging dipakai. Contoh autentikasi menggunakan header `Authorization: Bearer <JWT>`. Respons umum meliputi HTTP 200 untuk sukses, 201 untuk pembuatan, 400 untuk input tidak valid, 401 untuk autentikasi gagal, 403 untuk role/approval tidak memenuhi, 404 untuk data yang tidak ditemukan, dan 429 untuk login yang terkena rate limit.

Detail request, response, dan permission tersedia di dokumentasi backend dalam `docs/src/content/docs/backend/endpoints/`. Spesifikasi OpenAPI/Swagger otomatis belum ditemukan dalam repository; dokumentasi endpoint yang tersedia saat ini berbentuk Markdown/Astro.

## 2.8 AUTH

Login mencari user berdasarkan username, menolak akun yang tidak ditemukan/tidak aktif, lalu membandingkan password dengan `password_hash` melalui `bcrypt.compare`. Jika benar, server menandatangani JWT yang memuat `id`, `username`, dan `role`; masa berlaku diambil dari `JWT_EXPIRES_IN` dan default-nya `7d`. Rahasia penandatanganan harus tersedia pada `JWT_SECRET`. Contoh pemanggilan endpoint:

```http
POST /api/v1/auth/login
Content-Type: application/json

{ "username": "admin", "password": "<password>" }
```

Token dikirim pada request berikutnya dengan header `Authorization: Bearer <JWT>`. Middleware `verifyToken` memverifikasi tanda tangan dan masa berlaku, lalu meletakkan claim pada `req.user`; token hilang atau tidak valid menghasilkan 401. Setelah itu `checkRole("admin")` dapat menolak user tanpa role yang sesuai dengan 403. Role yang tersedia pada model adalah `admin` dan `pic`; beberapa endpoint baca memang sengaja didefinisikan tanpa middleware autentikasi, sehingga aturan akses mengikuti route masing-masing.

Endpoint `POST /auth/forgot-password` mencari user aktif, membuat hash password baru, lalu menyimpan request berstatus pending dan memberi notifikasi kepada admin. Admin memprosesnya melalui endpoint approve/reject pada `/password-resets`. Password tidak disimpan dalam bentuk teks biasa. Endpoint logout mencatat audit log, tetapi implementasi tidak mencabut atau memasukkan JWT ke daftar revoke; token yang telah diterbitkan tetap berlaku sampai kedaluwarsa. Jangan mengekspos `JWT_SECRET` atau kredensial environment, dan ganti password admin seed sebelum sistem digunakan bersama.

## 2.9 Throtling, Pagination, Filtering, Sorting

Rate limit login memakai `express-rate-limit`: maksimal 10 request login per IP dalam 15 menit, menyertakan header standar, dan menghasilkan HTTP 429 setelah batas tercapai. Pembatasan ini hanya dipasang pada `POST /auth/login`, bukan global untuk seluruh API. Berikut bentuk konfigurasi yang digunakan:

```js
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Terlalu banyak percobaan login. Coba lagi dalam 15 menit.",
  },
});

router.post("/login", loginLimiter, login);
```

Endpoint daftar barang menerima filter `search`, `category`, dan `procurement_year`; daftar unit menerima `status`, `condition`, `item_id`, `location_id`, dan `search`. Pagination bersifat opsional untuk menjaga kompatibilitas klien yang sudah mengandalkan daftar lengkap. Jika `page` atau `limit` dikirim, `page` dimulai dari 1 dan `limit` berada pada rentang 1-100. Kolom `sortBy` dibatasi pada daftar kolom yang didukung oleh resource, `sortOrder` hanya `asc` atau `desc`, dan ID digunakan sebagai pemecah nilai ketika nilai sort utama sama.

Contoh request:

```http
GET /api/v1/items?search=laptop&category=Elektronik&page=2&limit=20&sortBy=name&sortOrder=asc
```

Contoh implementasi pagination/sorting yang dipakai controller daftar unit:

```js
const listQuery = parsePaginationAndSort(req.query, {
  sortFields: ["id", "unit_code", "status", "condition", "item_id", "location_id"],
  defaultSortBy: "unit_code",
});

if (listQuery.error) {
  return sendError(res, listQuery.error, 400);
}

const units = await prisma.itemUnits.findMany({
  where,
  orderBy: listQuery.orderBy,
  ...(listQuery.paginationRequested
    ? { skip: listQuery.skip, take: listQuery.take }
    : {}),
});
```

Ketika paging diminta, controller menghitung jumlah data dengan filter yang sama dan menambahkan metadata tanpa mengubah bentuk array pada `data`:

```json
{
  "success": true,
  "message": "Data item units berhasil diambil",
  "data": [],
  "pagination": {
    "total": 42,
    "page": 2,
    "limit": 20,
    "totalPages": 3
  }
}
```

Input `page`, `limit`, `sortBy`, atau `sortOrder` yang tidak valid ditolak dengan HTTP 400. Tanpa `page`/`limit`, controller tidak menambahkan `skip`/`take` dan tidak meminta count tambahan, sehingga frontend yang lama tetap menerima seluruh array.

## 2.10 DOCS

Dokumentasi teknis tersedia pada `docs/src/content/docs/`, termasuk gambaran sistem, skema database, standar response API, setup backend, dan dokumentasi endpoint per modul. Diagram ERD juga tersedia di `docs/public/erd.svg` dan ditampilkan pada bagian 2.3 laporan ini.

Dokumentasi route membantu frontend dan pengembang memahami prefix API, autentikasi, role, dan endpoint. Berdasarkan konfigurasi yang diperiksa, belum ditemukan spesifikasi OpenAPI/Swagger yang digenerasikan; jika diperlukan untuk integrasi eksternal, definisi OpenAPI dapat ditambahkan sebagai peningkatan terpisah.

## 2.11 Unit Testing

Pengujian backend menggunakan test runner bawaan Node.js (`node:test`) dan assertion dari `node:assert/strict`, tanpa framework test tambahan. File `backend/tests/controllers.test.js` menguji controller secara langsung dengan response mock sederhana. Operasi Prisma yang menjadi dependency diganti sementara dengan fungsi mock lewat helper `withMockedMethods`, kemudian fungsi aslinya dipulihkan pada blok `finally`; pendekatan ini menguji query dan response tanpa menulis atau membaca data produksi.

Kasus yang ada memeriksa filter pencarian pada item dan unit, filter tambahan unit, query `where`, offset/limit, urutan sort, total dan total halaman, penolakan kolom sorting yang tidak diizinkan, serta pagination dan filtering audit log. Contoh pola pengujian:

```js
let listQuery;
const units = [{ id: 2, unit_code: "CAM-002" }];
const res = createResponse();

await withMockedMethods(
  [
    [
      prisma.itemUnits,
      "findMany",
      async (options) => {
        listQuery = options;
        return units;
      },
    ],
    [prisma.itemUnits, "count", async () => 31],
  ],
  async () => {
    await getItemUnits(
      { query: { condition: "damaged", page: "2", limit: "10" } },
      res,
      (error) => {
        throw error;
      },
    );
  },
);

assert.deepEqual(listQuery.where, { condition: "damaged" });
assert.equal(listQuery.skip, 10);
assert.equal(listQuery.take, 10);
assert.equal(res.body.pagination.totalPages, 4);
```

Jalankan dengan `npm test` dari direktori `backend`. Unit test saat ini berfokus pada kontrak controller, bukan integrasi PostgreSQL, autentikasi melalui HTTP, pembuatan PDF, atau alur browser. Pengujian integrasi terpisah dapat menambahkan database test dan menguji route/middleware secara end-to-end sebelum rilis.
