---
title: Endpoints Item Units
description: Daftar endpoint unit barang.
---

## Prefix

```txt
/api/v1/item-units
```

## Endpoint Read

| Method | Path               | Auth   | Keterangan                        |
| ------ | ------------------ | ------ | --------------------------------- |
| `GET`  | `/`                | Public | Ambil daftar unit barang.         |
| `GET`  | `/code/:unit_code` | Public | Cari unit berdasarkan kode unit.  |
| `GET`  | `/:id`             | Public | Ambil detail unit berdasarkan ID. |
| `GET`  | `/:id/history`     | Public | Ambil riwayat perpindahan unit.   |

## Endpoint Update

| Method | Path   | Role    | Keterangan                                |
| ------ | ------ | ------- | ----------------------------------------- |
| `PUT`  | `/:id` | `admin` | Update status, kondisi, atau lokasi unit. |

## Query daftar unit

- Filter: `status`, `condition`, `item_id`, `location_id`, dan `search` (mencari kode unit atau nama item).
- Pagination opsional: `page` (mulai dari 1) dan `limit` (1-100). Jika tidak dikirim, semua hasil dikembalikan untuk kompatibilitas dengan klien lama.
- Sorting: `sortBy` (`id`, `unit_code`, `status`, `condition`, `item_id`, `location_id`) dan `sortOrder` (`asc` atau `desc`). Default: `unit_code` ascending.
- Saat pagination digunakan, response menyertakan properti `pagination` di tingkat teratas; isi `data` tetap array unit.

Contoh: `/api/v1/item-units?status=available&location_id=2&page=1&limit=25&sortBy=unit_code&sortOrder=desc`
