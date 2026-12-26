# Panduan Deploy Docker — SOULL TEAM

Project ini sudah dilengkapi backend **Node.js + Express + PostgreSQL**, halaman **Login**, **Register**, dan **Akun Saya** yang disesuaikan dengan tema SOULL TEAM.

## 1. Deploy di Homelab Server (Terhubung ke PostgreSQL yang Sudah Ada)

File [`docker-compose.yml`](./docker-compose.yml) sudah dikonfigurasi untuk bergabung ke network external `homelab` dan langsung menggunakan container database `postgres` Anda (pola yang sama seperti Nextcloud).

1. Pastikan network `homelab` dan container `postgres` sudah berjalan:
   ```bash
   docker network ls | grep homelab
   ```
2. (Opsional) Salin `.env.example` menjadi `.env` jika ingin mengubah port atau kredensial:
   ```bash
   cp .env.example .env
   ```
3. Jalankan build & start container:
   ```bash
   docker compose up -d --build
   ```
4. Aplikasi otomatis akan:
   - Memeriksa apakah database `soulteam` sudah ada di `postgres` (jika belum ada, server akan mencoba membuatnya otomatis).
   - Membuat tabel `users`, `user_sessions`, dan `activity_logs` secara otomatis dari `db/init.sql`.
5. Buka di browser:
   - Beranda: `http://192.168.25.105:3080` atau `http://100.78.113.53:3080`
   - Login: `http://192.168.25.105:3080/login`
   - Register: `http://192.168.25.105:3080/register`
   - Akun Saya: `http://192.168.25.105:3080/account`
   - Health Check: `http://192.168.25.105:3080/api/health`

## 2. Jika Ingin Menjalankan Standalone (Dengan PostgreSQL Sendiri)

Untuk server/komputer baru yang belum memiliki container PostgreSQL:

```bash
docker compose -f docker-compose.standalone.yml up -d --build
```

## 3. Environment Variables

| Variable | Default | Keterangan |
|---|---|---|
| `POSTGRES_HOST` | `postgres` | Hostname container PostgreSQL di network Docker |
| `POSTGRES_PORT` | `5432` | Port PostgreSQL |
| `POSTGRES_DB` | `soulteam` | Nama database untuk SOULL TEAM |
| `POSTGRES_USER` | `fadb` | Username PostgreSQL |
| `POSTGRES_PASSWORD` | `wokeh123` | Password PostgreSQL |
| `SOULTEAM_PORT` | `3080` | Port host yang diekspos ke luar |
| `COOKIE_SECURE` | `false` | Ubah ke `true` jika diakses melalui **HTTPS** |

> **Catatan HTTPS Reverse Proxy**: Jika nanti di-expose ke domain publik menggunakan Nginx Proxy Manager / Caddy / Traefik / Cloudflare Tunnel dengan HTTPS, set `COOKIE_SECURE=true` di `.env` lalu jalankan `docker compose up -d`.

## 4. Perintah Berguna

```bash
# Lihat log aplikasi & status koneksi database
docker compose logs -f soulteam

# Restart setelah perubahan .env
docker compose up -d

# Hentikan container
docker compose down
```
