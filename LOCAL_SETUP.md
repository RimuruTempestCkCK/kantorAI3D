# Panduan Setup Lokal (Windows) — AI Office

Semua file frontend, backend PHP, dan database SQLite berada dalam satu folder utama.

## 1. Install Dependency
```powershell
npm install
```

## 2. Database SQLite (Otomatis)
Aplikasi menggunakan **SQLite** (`storage/ai_office.sqlite`) yang otomatis dibuat dari `database/schema_sqlite.sql` saat aplikasi pertama kali dijalankan. Tidak perlu MySQL atau XAMPP database server.

## 3. Mengatur Gemini API Key & Environment
Salin `.env.example` menjadi `.env`:
```powershell
Copy-Item .env.example .env
```
Edit `.env` dan isi `GEMINI_API_KEY` Anda:
```env
APP_ENV=development
APP_DEBUG=true
FRONTEND_ORIGIN=http://127.0.0.1:8000

DB_SQLITE_PATH=storage/ai_office.sqlite

GEMINI_API_KEY=isi_api_key_gemini_anda_di_sini
GEMINI_MODEL=gemini-2.5-flash
```
> **Penting**: Jangan pernah menaruh `GEMINI_API_KEY` di `src/`, `index.html`, atau `localStorage`.

## 4. Build & Jalankan Aplikasi (Satu Server)
```powershell
npm run build
php -S 127.0.0.1:8000
```
Atau jalankan `jalankan.bat`, lalu buka browser ke `http://127.0.0.1:8000`.

## 5. Mode Development UI (Opsional Hot-Reload)
Jika sedang mengedit UI React di `src/`:
```powershell
npm run dev
```
Vite di `http://localhost:5173` otomatis mem-proxy `/api` ke `http://127.0.0.1:8000`. Setelah selesai, jalankan `npm run build` agar `index.html` dan `assets/` diperbarui.

## 6. Login Pertama Kali
- **Email**: `admin@aioffice.local`
- **Password**: `admin123`

Buka tab **Settings** → klik **Tes Koneksi Gemini API** untuk memastikan API key aktif.

## 7. Menjalankan Task (Manual & AI Manager)
- **AI Manager**: Ketik instruksi di **Perintah Bos → AI Manager** lalu klik **Buat Rencana & Task (Gemini)**.
- **Eksekusi Task**: Buka tab **Tasks** → klik **Jalankan AI**. Hasil disimpan ke SQLite dan folder `storage/workspace/`.
