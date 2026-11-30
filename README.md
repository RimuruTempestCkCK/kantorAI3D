# Kantor AI 3D — Panduan Setup & Menjalankan Project

Aplikasi **Kantor AI 3D** menggabungkan frontend **React + TypeScript + Three.js (Vite)** dengan backend **PHP 8.x REST API** (`index.php` + `app/`) dan **SQLite** (`storage/ai_office.sqlite`).

---

## 1. Kebutuhan Sistem (Prerequisites)

Pastikan PC target sudah terpasang:

1. **PHP 8.0+** (disarankan PHP 8.1 atau lebih baru) dengan ekstensi aktif:
   - `pdo_sqlite` (untuk koneksi database SQLite di `app/Core/Database.php`)
   - `curl` (untuk request ke Gemini API di `app/Services/GeminiService.php`)
   - `json` & `mbstring` (standar di PHP 8)
2. **Node.js & npm** (disarankan Node.js LTS v18/v20+) — diperlukan untuk `npm install`, `npm run build`, atau `npm run dev`.
3. **Git** — untuk clone repository.
4. **Hermes Agent CLI** *(opsional, jika memakai eksekutor task Hermes)*:
   - Terpasang di `PATH` atau `%LOCALAPPDATA%\hermes\bin\hermes.exe`, atau tentukan path-nya di `.env` (`HERMES_BIN`).
5. **Google Gemini API Key** *(opsional, jika memakai fitur AI Manager/Chat via Gemini)*.

---

## 2. Langkah Setup di PC Baru

### A. Clone Repository & Install Dependency Frontend

```bash
git clone https://github.com/RimuruTempestCkCK/kantorAI3D.git
cd kantorAI3D
npm install
```

### B. Siapkan File `.env`

Salin `.env.example` menjadi `.env`:

- **Windows (PowerShell / CMD):**
  ```powershell
  copy .env.example .env
  ```
- **Linux / macOS:**
  ```bash
  cp .env.example .env
  ```

Lalu edit `.env` sesuai kebutuhan:

```env
APP_ENV=development
APP_DEBUG=true
APP_URL=http://localhost:8000
FRONTEND_ORIGIN=http://localhost:5173

DB_SQLITE_PATH=storage/ai_office.sqlite

GEMINI_API_KEY=isi_api_key_gemini_anda
GEMINI_MODEL=gemini-2.5-flash

# Jika pakai Hermes Agent CLI
HERMES_PROVIDER=nous
HERMES_BIN=
```

### C. Build Frontend (Jika Belum Ada / Setelah Mengubah `src/`)

```bash
npm run build
```

Perintah ini menjalankan `tsc -b && vite build` dan menghasilkan `index.html` serta folder `assets/` di root project agar bisa langsung dilayani oleh `index.php`.

---

## 3. Cara Menjalankan Project

### Mode Produksi / Lokal (1 Server via PHP)

Cocok untuk pemakaian langsung karena `index.php` melayani frontend sekaligus endpoint `/api/*`:

- **Cara cepat di Windows:** double-click `jalankan.bat`
- **Via terminal (Windows / Linux / macOS):**
  ```bash
  php -S 127.0.0.1:8000
  ```

Buka browser dan akses:
```text
http://127.0.0.1:8000
```

### Mode Development (Hot Reload Frontend)

Jalankan **2 terminal** secara bersamaan:

- **Terminal 1 (Backend PHP API):**
  ```bash
  php -S 127.0.0.1:8000
  ```
- **Terminal 2 (Frontend Vite Dev Server):**
  ```bash
  npm run dev
  ```

Buka browser di `http://localhost:5173` (request `/api/*` otomatis di-proxy ke `http://127.0.0.1:8000` sesuai `vite.config.ts`).

---

## 4. Verifikasi Cepat

- **Cek PHP & syntax:**
  ```bash
  php -v
  php -l index.php
  ```
- **Cek API Health:** buka `http://127.0.0.1:8000/api/health` di browser.
- **Cek Build Frontend:**
  ```bash
  npm run build
  ```

---

## 5. Arsitektur Singkat

```text
+----------------------------------+
|        Pengguna di Browser       |
+----------------------------------+
                 |
                 v
+----------------------------------+
|   Frontend 3D (React + Three.js) |
|   src/ -> build ke index.html    |
+----------------------------------+
                 |  (Request /api/*)
                 v
+----------------------------------+
|     Backend PHP (index.php)      |
|  Melayani SPA & API Controllers  |
+----------------------------------+
     |            |            |
     | Task       | Chat/Mgr   | Data
     v            v            v
+----------+ +----------+ +--------------------+
| Hermes   | | Gemini   | | SQLite Database    |
| Service  | | Service  | | storage/           |
+----------+ +----------+ | ai_office.sqlite   |
     |            |       +--------------------+
     v            v
+----------+ +----------+
| Hermes   | | Google   |
| Agent CLI| | Gemini   |
| (.env)   | | API      |
+----------+ +----------+
```
