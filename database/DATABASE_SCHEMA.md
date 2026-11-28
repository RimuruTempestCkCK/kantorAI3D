# Database Schema Documentation — AI Office

Database: MySQL 5.7+ / 8.0+ / MariaDB 10.3+ (`utf8mb4_unicode_ci`)  
File SQL: [schema.sql](file:///C:/Users/Maxtop/Downloads/kantor/database/schema.sql)

## Daftar Tabel

1. **`users`**: Akun pemilik kantor / admin / anggota dengan `password_hash` (bcrypt), `role`, dan soft-delete (`deleted_at`).
2. **`ai_employees`**: Profil seluruh AI Agent (AI Manager + AI Employees), termasuk `slug`, `role_title`, `avatar_config` (JSON untuk tampilan isometrik), `desk_slot`, `system_instruction`, `skills`, `gemini_model`, `status`, dan statistik `tasks_completed`.
3. **`ai_employee_tools`**: Daftar kapabilitas/tool yang diizinkan per AI Employee serta flag `requires_approval`.
4. **`projects`**: Data proyek (`Planning`, `In Progress`, `On Hold`, `Completed`, `Cancelled`), prioritas, tanggal mulai/tenggat, progres (0-100), dan pembuat (`created_by`).
5. **`project_members`**: Relasi many-to-many antara `projects` dan `ai_employees`.
6. **`tasks`**: Unit pekerjaan yang terhubung ke `projects` dan `ai_employees`, mendukung `parent_task_id`, `step_order`, `input_data`, `output_result`, `error_message`, serta status (`Pending`, `Planning`, `In Progress`, `Waiting Approval`, `Completed`, `Failed`, `Cancelled`).
7. **`task_dependencies`**: Ketergantungan antar task (`task_id` menunggu `depends_on_task_id`).
8. **`task_outputs`**: Riwayat/versi output hasil eksekusi task oleh AI Employee.
9. **`conversations`**: Sesi percakapan antara user dan AI Employee tertentu (opsional terhubung ke proyek).
10. **`messages`**: Isi pesan `user`, `assistant`, dan `system` di dalam `conversations` beserta estimasi `token_count`.
11. **`memories`**: Memori persisten (informasi perusahaan, preferensi pemilik, konteks proyek, instruksi khusus, ringkasan) yang disuntikkan secara selektif ke prompt Gemini.
12. **`knowledge_documents`**: Metadata dokumen Knowledge Base yang file aslinya disimpan di folder aman di luar public webroot, disertai `extracted_text` untuk pencarian dan konteks AI.
13. **`activity_logs`**: Audit trail seluruh aktivitas penting (login, CRUD proyek/task, eksekusi AI, upload/hapus file, approval) tanpa menyimpan API key atau data rahasia.
14. **`approval_requests`**: Antrean persetujuan untuk tindakan berisiko (hapus proyek, hapus file workspace/knowledge, dll.).
15. **`ai_usage_logs`**: Catatan penggunaan Google Gemini API (model, `prompt_tokens`, `completion_tokens`, `total_tokens`, `latency_ms`, status).
16. **`app_settings`**: Konfigurasi aplikasi non-rahasia yang dapat diatur dari UI.
17. **`workspace_files`**: Metadata file hasil AI atau unggahan pengguna di dalam workspace terisolasi per proyek.

## Akun Default Seed
- **Email**: `admin@aioffice.local`
- **Password**: `admin123` *(segera ganti password setelah login pertama di produksi).*
