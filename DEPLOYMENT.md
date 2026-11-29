# Panduan Deployment ke Shared Hosting (cPanel)

Aplikasi **AI Office** berada dalam satu folder terpadu dan kompatibel dengan shared hosting cPanel (Apache + PHP 8.x + SQLite PDO).

## Langkah Deployment

1. **Build Frontend**
   ```powershell
   npm install
   npm run build
   ```
   Perintah ini menghasilkan `index.html` dan `assets/` di folder utama.

2. **Upload File ke `public_html/`**
   Upload file & folder berikut ke `public_html/`:
   - `index.html`, `index.php`, `.htaccess`, `assets/`
   - `app/`, `database/schema_sqlite.sql`, `storage/`
   *(Folder `src/` dan `node_modules/` tidak perlu di-upload ke server produksi.)*

3. **Konfigurasi `.env`**
   - Salin `.env.example` menjadi `.env` di `public_html/.env`.
   - Atur `APP_ENV=production`, `APP_DEBUG=false`, `FRONTEND_ORIGIN=https://domainanda.com`, `DB_SQLITE_PATH=storage/ai_office.sqlite`, dan `GEMINI_API_KEY`.

4. **Verifikasi**
   - Pastikan `storage/` memiliki `.htaccess` (`Deny from all`) dan permission `0750`/`0755` agar file `storage/ai_office.sqlite` dapat ditulis PHP.
   - Uji `https://domainanda.com/api/health`.
