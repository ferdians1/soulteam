# Panduan Deploy Docker — SOULL TEAM (Web Utama + Admin Console)

Project ini sekarang menggabungkan **Website SOULL TEAM** (Portfolio, Katalog Produk, Checkout, Login/Register, Akun Saya) dengan **SOULL Admin Panel** (`/admin`) dalam satu server **Node.js + Express + PostgreSQL** yang diperkuat dengan:

- **RBAC Server-Side** (`admin` / `super_admin` via HttpOnly session cookie)
- **CSRF Same-Origin Guard** & security headers pada seluruh API mutasi
- **PostgreSQL Schema Terpadu** (`users`, `user_sessions`, `activity_logs`, `app_categories`, `app_products`, `payment_channels`, `transactions`, `admin_audit_logs`)
- **Upload File Paket & Media di Server** dengan checksum **SHA-256** dan volume persisten (`soulteam_uploads`)
- **Live Store API** (`/api/store/apps` & `/api/store/orders`) sehingga perubahan katalog, harga, dan rekening di Admin Panel langsung tampil di `/projects`

## 1. Deploy di Homelab Server (Terhubung ke PostgreSQL yang Sudah Ada)

File [`docker-compose.yml`](./docker-compose.yml) sudah dikonfigurasi untuk bergabung ke network external `homelab` dan menggunakan container `postgres` Anda.

1. Pastikan network `homelab` dan container `postgres` sudah berjalan:
   ```bash
   docker network ls | grep homelab
   ```
2. Salin `.env.example` menjadi `.env` lalu atur akun admin awal (`ADMIN_EMAIL`, `ADMIN_USERNAME`, `ADMIN_PASSWORD`):
   ```bash
   cp .env.example .env
   ```
3. Jalankan build & start container (multi-stage build otomatis mengompilasi React Admin UI di `/admin`):
   ```bash
   docker compose up -d --build
   ```
4. Aplikasi otomatis akan:
   - Memeriksa/membuat database `soulteam` di PostgreSQL.
   - Menerapkan seluruh skema tabel dari `db/init.sql` (aman dijalankan berulang kali).
   - Membuat atau mempromosikan akun `ADMIN_EMAIL` menjadi `super_admin`.
   - Mengisi katalog awal (`Stock UMKM`, `POS Kasir`, `Financial App`) bila tabel aplikasi masih kosong.
5. Buka di browser:
   - Beranda: `http://192.168.25.105:3080`
   - Katalog Produk & Checkout: `http://192.168.25.105:3080/projects`
   - **Admin Panel SOULL**: `http://192.168.25.105:3080/admin`
   - Login / Register / Akun: `/login`, `/register`, `/account`
   - Health Check: `http://192.168.25.105:3080/api/health`

## 2. Mempromosikan Akun yang Sudah Ada Menjadi Admin (CLI)

Jika Anda sudah mendaftar lewat `/register` dan ingin menjadikannya `super_admin`:

```bash
docker compose exec soulteam node server/scripts/create-admin.js --promote email-atau-username-anda
```

Atau buat akun admin baru langsung lewat CLI:

```bash
docker compose exec soulteam node server/scripts/create-admin.js \
  --email admin@soull.id \
  --username admin \
  --password "PasswordKuat123" \
  --name "Admin SOULL"
```

## 3. Menjalankan Standalone (Dengan PostgreSQL Sendiri)

```bash
docker compose -f docker-compose.standalone.yml up -d --build
```

## 4. Environment Variables

| Variable | Default | Keterangan |
|---|---|---|
| `POSTGRES_HOST` | `postgres` | Hostname container PostgreSQL di network Docker |
| `POSTGRES_PORT` | `5432` | Port PostgreSQL |
| `POSTGRES_DB` | `soulteam` | Nama database untuk SOULL TEAM |
| `POSTGRES_USER` | `fadb` | Username PostgreSQL |
| `POSTGRES_PASSWORD` | `wokeh123` | Password PostgreSQL |
| `SOULTEAM_PORT` | `3080` | Port host yang diekspos ke luar |
| `COOKIE_SECURE` | `false` | Ubah ke `true` jika diakses melalui **HTTPS** |
| `ADMIN_EMAIL` | *(kosong)* | Email akun super_admin awal saat server start |
| `ADMIN_USERNAME` | `admin` | Username akun super_admin awal |
| `ADMIN_PASSWORD` | *(kosong)* | Kata sandi minimal 8 karakter untuk admin awal |
| `ADMIN_ROLES` | `admin,super_admin` | Daftar role yang diizinkan mengakses `/admin` & `/api/admin` |
| `MAX_PACKAGE_MB` | `100` | Batas ukuran upload paket aplikasi (MB) |

## 5. Perintah Berguna

```bash
# Lihat log aplikasi & status koneksi database
docker compose logs -f soulteam

# Rebuild setelah update kode frontend admin atau backend
docker compose up -d --build

# Hentikan container (data database & file upload tetap aman di volume)
docker compose down
```
