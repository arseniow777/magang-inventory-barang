---
title: Endpoints Items
description: Daftar endpoint item master dan foto item.
---

## Prefix

```txt
/api/v1/items
```

## Endpoint Public

| Method | Path                 | Auth   | Keterangan                     |
| ------ | -------------------- | ------ | ------------------------------ |
| `GET`  | `/`                  | Public | Ambil daftar item master; mendukung filter, pagination, dan sorting. |
| `GET`  | `/condition-summary` | Public | Ringkasan kondisi unit barang. |
| `GET`  | `/:id`               | Public | Ambil detail item master.      |

### Query daftar item

- Filter: `search`, `category`, dan `procurement_year`.
- Pagination opsional: `page` (mulai dari 1) dan `limit` (1-100). Jika tidak dikirim, semua hasil dikembalikan untuk kompatibilitas dengan klien lama.
- Sorting: `sortBy` (`id`, `name`, `model_code`, `category`, `procurement_year`, `created_at`) dan `sortOrder` (`asc` atau `desc`). Default: `name` ascending.
- Saat pagination digunakan, response menyertakan properti `pagination` di tingkat teratas, sementara `data` tetap berupa array.

Contoh: `/api/v1/items?search=laptop&category=Elektronik&page=1&limit=20&sortBy=name&sortOrder=asc`

## Endpoint Admin

| Method   | Path                   | Role    | Keterangan                             |
| -------- | ---------------------- | ------- | -------------------------------------- |
| `POST`   | `/`                    | `admin` | Buat item baru, mendukung upload foto. |
| `POST`   | `/:id/restock`         | `admin` | Tambah stok unit untuk item.           |
| `PUT`    | `/:id`                 | `admin` | Update item master.                    |
| `POST`   | `/:id/photos`          | `admin` | Tambah foto item.                      |
| `DELETE` | `/:id/photos/:photoId` | `admin` | Hapus foto item.                       |
