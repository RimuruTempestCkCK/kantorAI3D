# Panduan Setup Lokal (Windows) — AI Office

Semua file frontend, backend PHP, dan database berada dalam satu folder utama.

## 1. Install Dependency
```powershell
npm install
```

## 2. Membuat Database MySQL
Pastikan layanan MySQL (mis. XAMPP Control Panel → Start MySQL) sedang berjalan, lalu buat database:
```sql
CREATE DATABASE IF NOT EXISTS ai_office CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

## 3. Import Schema Database
Import [database/schema.sql](file:///C:/Users/Maxtop/Downloads/kantor/database/schema.sql) via phpMyAdmin atau CLI:
```powershell
C:\xampp\mysql\bin\mysql.exe -u root ai_office < database\schema.sql
```

## 4. Mengatur Gemini API Key & Environment
Salin `.env.example` menjadi `.env`:
```powershell
Copy-Item .env.example .env
```
Edit `.env` dan isi kredensial database serta `GEMINI_API_KEY` Anda:
```env
APP_ENV=development
APP_DEBUG=true
FRONTEND_ORIGIN=http://127.0.0.1:8000

DB_HOST=127.0.0.1
DB_PORT=3306
DB_NAME=ai_office
DB_USER=root
DB_PASS=

GEMINI_API_KEY=isi_api_key_gemini_anda_di_sini
GEMINI_MODEL=gemini-2.5-flash
```
> **Penting**: Jangan pernah menaruh `GEMINI_API_KEY` di `src/`, `index.html`, atau `localStorage`.

## 5. Build & Jalankan Aplikasi (Satu Server)
```powershell
npm run build
php -S 127.0.0.1:8000
```
Buka browser ke `http://127.0.0.1:8000`.

## 6. Mode Development UI (Opsional Hot-Reload)
Jika sedang mengedit UI React di `src/`:
```powershell
npm run dev
```
Vite di `http://localhost:5173` otomatis mem-proxy `/api` ke `http://127.0.0.1:8000`. Setelah selesai, jalankan `npm run build` agar `index.html` dan `assets/` diperbarui.

## 7. Login Pertama Kali
- **Email**: `admin@aioffice.local`
- **Password**: `admin123`

Buka tab **Settings** → klik **Tes Koneksi Gemini API** untuk memastikan API key aktif.

## 8. Membuat AI Employee
Di halaman **Kantor AI**, gunakan kartu **Tambah AI Employee** di sidebar kanan, atau klik avatar agent di peta isometrik untuk mengubah peran, status, dan model Gemini.

## 9. Menjalankan Task (Manual & AI Manager)
- **AI Manager**: Ketik instruksi di **Perintah Bos → AI Manager** lalu klik **Buat Rencana & Task (Gemini)**.
- **Eksekusi Task**: Buka tab **Tasks** → klik **Jalankan AI**. Hasil disimpan ke MySQL dan folder `storage/workspace/`.

## 10. Build untuk Shared Hosting
Jalankan `npm run build`. File siap upload adalah `index.html`, `assets/`, `index.php`, `.htaccess`, `app/`, `storage/`, dan `.env`.
