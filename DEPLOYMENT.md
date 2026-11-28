# Panduan Deployment ke Shared Hosting (cPanel)

Aplikasi **AI Office** berada dalam satu folder terpadu dan kompatibel penuh dengan shared hosting cPanel (Apache + PHP 8.x + MySQL).

## Langkah Deployment

1. **Build Frontend**
   ```powershell
   npm install
   npm run build
   ```
   Perintah ini menghasilkan `index.html` dan `assets/` di folder utama.

2. **Siapkan Database di cPanel**
   - Buat database & user MySQL di **MySQL Databases** (berikan **All Privileges**).
   - Import `database/schema.sql` melalui **phpMyAdmin**.

3. **Upload File ke `public_html/`**
   Upload file & folder berikut ke `public_html/`:
   - `index.html`, `index.php`, `.htaccess`, `assets/`
   - `app/`, `storage/`
   *(Folder `src/`, `node_modules/`, dan `database/` tidak perlu di-upload ke server produksi.)*

4. **Konfigurasi `.env`**
   - Salin `.env.example` menjadi `.env` di `public_html/.env`.
   - Atur `APP_ENV=production`, `APP_DEBUG=false`, `FRONTEND_ORIGIN=https://domainanda.com`, kredensial MySQL, dan `GEMINI_API_KEY`.

5. **Verifikasi**
   - Pastikan `storage/` memiliki `.htaccess` (`Deny from all`) dan permission `0750`/`0755`.
   - Uji `https://domainanda.com/api/health`.
