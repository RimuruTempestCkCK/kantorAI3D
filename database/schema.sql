-- AI Office Fullstack Database Schema
-- Compatible with MySQL 5.7+ / MySQL 8.0+ / MariaDB 10.3+ (Shared Hosting cPanel)
-- Charset: utf8mb4

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

-- 1. users
CREATE TABLE IF NOT EXISTS `users` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(120) NOT NULL,
  `email` VARCHAR(190) NOT NULL,
  `password_hash` VARCHAR(255) NOT NULL,
  `role` ENUM('owner', 'admin', 'member') NOT NULL DEFAULT 'owner',
  `avatar_color` VARCHAR(20) NOT NULL DEFAULT '#f5b94a',
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `last_login_at` DATETIME NULL DEFAULT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `deleted_at` DATETIME NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_users_email` (`email`),
  KEY `idx_users_role` (`role`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. ai_employees
CREATE TABLE IF NOT EXISTS `ai_employees` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `slug` VARCHAR(60) NOT NULL,
  `name` VARCHAR(100) NOT NULL,
  `role_title` VARCHAR(100) NOT NULL,
  `department` VARCHAR(80) NOT NULL DEFAULT 'Operations',
  `avatar_config` JSON NULL,
  `desk_slot` TINYINT UNSIGNED NOT NULL DEFAULT 0,
  `description` TEXT NULL,
  `system_instruction` TEXT NOT NULL,
  `skills` JSON NULL,
  `gemini_model` VARCHAR(80) NOT NULL DEFAULT 'gemini-2.5-flash',
  `is_manager` TINYINT(1) NOT NULL DEFAULT 0,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `status` ENUM('idle', 'working', 'waiting', 'resting', 'error') NOT NULL DEFAULT 'idle',
  `current_task_label` VARCHAR(255) NULL DEFAULT NULL,
  `tasks_completed` INT UNSIGNED NOT NULL DEFAULT 0,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `deleted_at` DATETIME NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_ai_employees_slug` (`slug`),
  KEY `idx_ai_employees_active` (`is_active`, `deleted_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. ai_employee_tools
CREATE TABLE IF NOT EXISTS `ai_employee_tools` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `employee_id` INT UNSIGNED NOT NULL,
  `tool_name` VARCHAR(80) NOT NULL,
  `tool_description` VARCHAR(255) NULL DEFAULT NULL,
  `is_enabled` TINYINT(1) NOT NULL DEFAULT 1,
  `requires_approval` TINYINT(1) NOT NULL DEFAULT 0,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_emp_tool` (`employee_id`, `tool_name`),
  CONSTRAINT `fk_emp_tools_emp` FOREIGN KEY (`employee_id`) REFERENCES `ai_employees` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. projects
CREATE TABLE IF NOT EXISTS `projects` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(180) NOT NULL,
  `description` TEXT NULL,
  `status` ENUM('Planning', 'In Progress', 'On Hold', 'Completed', 'Cancelled') NOT NULL DEFAULT 'Planning',
  `priority` ENUM('Low', 'Medium', 'High', 'Critical') NOT NULL DEFAULT 'Medium',
  `start_date` DATE NULL DEFAULT NULL,
  `due_date` DATE NULL DEFAULT NULL,
  `progress` TINYINT UNSIGNED NOT NULL DEFAULT 0,
  `created_by` INT UNSIGNED NOT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `deleted_at` DATETIME NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_projects_status` (`status`, `deleted_at`),
  KEY `idx_projects_created_by` (`created_by`),
  CONSTRAINT `fk_projects_user` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. project_members
CREATE TABLE IF NOT EXISTS `project_members` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `project_id` INT UNSIGNED NOT NULL,
  `employee_id` INT UNSIGNED NOT NULL,
  `assigned_role` VARCHAR(100) NULL DEFAULT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_proj_emp` (`project_id`, `employee_id`),
  CONSTRAINT `fk_pm_project` FOREIGN KEY (`project_id`) REFERENCES `projects` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_pm_employee` FOREIGN KEY (`employee_id`) REFERENCES `ai_employees` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. tasks
CREATE TABLE IF NOT EXISTS `tasks` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `project_id` INT UNSIGNED NULL DEFAULT NULL,
  `parent_task_id` INT UNSIGNED NULL DEFAULT NULL,
  `title` VARCHAR(220) NOT NULL,
  `description` TEXT NULL,
  `assigned_employee_id` INT UNSIGNED NULL DEFAULT NULL,
  `created_by_user_id` INT UNSIGNED NULL DEFAULT NULL,
  `created_by_manager` TINYINT(1) NOT NULL DEFAULT 0,
  `step_order` INT UNSIGNED NOT NULL DEFAULT 1,
  `priority` ENUM('Low', 'Medium', 'High', 'Critical') NOT NULL DEFAULT 'Medium',
  `status` ENUM('Pending', 'Planning', 'In Progress', 'Waiting Approval', 'Completed', 'Failed', 'Cancelled') NOT NULL DEFAULT 'Pending',
  `input_data` LONGTEXT NULL,
  `output_result` LONGTEXT NULL,
  `error_message` TEXT NULL,
  `started_at` DATETIME NULL DEFAULT NULL,
  `completed_at` DATETIME NULL DEFAULT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `deleted_at` DATETIME NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_tasks_project` (`project_id`, `status`),
  KEY `idx_tasks_employee` (`assigned_employee_id`, `status`),
  KEY `idx_tasks_status` (`status`, `deleted_at`),
  CONSTRAINT `fk_tasks_project` FOREIGN KEY (`project_id`) REFERENCES `projects` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_tasks_employee` FOREIGN KEY (`assigned_employee_id`) REFERENCES `ai_employees` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_tasks_user` FOREIGN KEY (`created_by_user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7. task_dependencies
CREATE TABLE IF NOT EXISTS `task_dependencies` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `task_id` INT UNSIGNED NOT NULL,
  `depends_on_task_id` INT UNSIGNED NOT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_task_dep` (`task_id`, `depends_on_task_id`),
  CONSTRAINT `fk_td_task` FOREIGN KEY (`task_id`) REFERENCES `tasks` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_td_dep` FOREIGN KEY (`depends_on_task_id`) REFERENCES `tasks` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 8. task_outputs
CREATE TABLE IF NOT EXISTS `task_outputs` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `task_id` INT UNSIGNED NOT NULL,
  `employee_id` INT UNSIGNED NULL DEFAULT NULL,
  `output_type` ENUM('text', 'markdown', 'json', 'code', 'file') NOT NULL DEFAULT 'markdown',
  `title` VARCHAR(200) NULL DEFAULT NULL,
  `content` LONGTEXT NOT NULL,
  `file_path` VARCHAR(255) NULL DEFAULT NULL,
  `version` INT UNSIGNED NOT NULL DEFAULT 1,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_task_outputs_task` (`task_id`),
  CONSTRAINT `fk_to_task` FOREIGN KEY (`task_id`) REFERENCES `tasks` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_to_emp` FOREIGN KEY (`employee_id`) REFERENCES `ai_employees` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 9. conversations
CREATE TABLE IF NOT EXISTS `conversations` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` INT UNSIGNED NOT NULL,
  `employee_id` INT UNSIGNED NOT NULL,
  `project_id` INT UNSIGNED NULL DEFAULT NULL,
  `title` VARCHAR(200) NOT NULL DEFAULT 'Percakapan Baru',
  `summary` TEXT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `deleted_at` DATETIME NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_conv_user_emp` (`user_id`, `employee_id`, `deleted_at`),
  CONSTRAINT `fk_conv_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_conv_emp` FOREIGN KEY (`employee_id`) REFERENCES `ai_employees` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_conv_proj` FOREIGN KEY (`project_id`) REFERENCES `projects` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 10. messages
CREATE TABLE IF NOT EXISTS `messages` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `conversation_id` INT UNSIGNED NOT NULL,
  `sender_type` ENUM('user', 'assistant', 'system') NOT NULL,
  `content` LONGTEXT NOT NULL,
  `token_count` INT UNSIGNED NOT NULL DEFAULT 0,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_msg_conv` (`conversation_id`, `created_at`),
  CONSTRAINT `fk_msg_conv` FOREIGN KEY (`conversation_id`) REFERENCES `conversations` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 11. memories
CREATE TABLE IF NOT EXISTS `memories` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` INT UNSIGNED NULL DEFAULT NULL,
  `project_id` INT UNSIGNED NULL DEFAULT NULL,
  `category` ENUM('company', 'preference', 'project', 'instruction', 'summary') NOT NULL DEFAULT 'company',
  `title` VARCHAR(180) NOT NULL,
  `content` TEXT NOT NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_mem_cat` (`category`, `is_active`),
  KEY `idx_mem_proj` (`project_id`),
  CONSTRAINT `fk_mem_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_mem_proj` FOREIGN KEY (`project_id`) REFERENCES `projects` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 12. knowledge_documents
CREATE TABLE IF NOT EXISTS `knowledge_documents` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `uploaded_by` INT UNSIGNED NOT NULL,
  `project_id` INT UNSIGNED NULL DEFAULT NULL,
  `title` VARCHAR(200) NOT NULL,
  `category` VARCHAR(80) NOT NULL DEFAULT 'General',
  `description` TEXT NULL,
  `original_filename` VARCHAR(255) NOT NULL,
  `stored_filename` VARCHAR(255) NOT NULL,
  `mime_type` VARCHAR(120) NOT NULL,
  `file_size` INT UNSIGNED NOT NULL DEFAULT 0,
  `extracted_text` LONGTEXT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `deleted_at` DATETIME NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_kd_cat` (`category`, `deleted_at`),
  KEY `idx_kd_proj` (`project_id`),
  CONSTRAINT `fk_kd_user` FOREIGN KEY (`uploaded_by`) REFERENCES `users` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_kd_proj` FOREIGN KEY (`project_id`) REFERENCES `projects` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 13. activity_logs
CREATE TABLE IF NOT EXISTS `activity_logs` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` INT UNSIGNED NULL DEFAULT NULL,
  `employee_id` INT UNSIGNED NULL DEFAULT NULL,
  `project_id` INT UNSIGNED NULL DEFAULT NULL,
  `task_id` INT UNSIGNED NULL DEFAULT NULL,
  `activity_type` VARCHAR(80) NOT NULL,
  `description` TEXT NOT NULL,
  `ip_address` VARCHAR(45) NULL DEFAULT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_al_type` (`activity_type`),
  KEY `idx_al_proj` (`project_id`),
  KEY `idx_al_created` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 14. approval_requests
CREATE TABLE IF NOT EXISTS `approval_requests` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `requested_by_user_id` INT UNSIGNED NULL DEFAULT NULL,
  `requested_by_employee_id` INT UNSIGNED NULL DEFAULT NULL,
  `project_id` INT UNSIGNED NULL DEFAULT NULL,
  `task_id` INT UNSIGNED NULL DEFAULT NULL,
  `action_type` VARCHAR(80) NOT NULL,
  `target_type` VARCHAR(60) NOT NULL,
  `target_id` VARCHAR(120) NOT NULL,
  `title` VARCHAR(200) NOT NULL,
  `description` TEXT NULL,
  `payload_json` JSON NULL,
  `status` ENUM('Pending', 'Approved', 'Rejected') NOT NULL DEFAULT 'Pending',
  `reviewed_by` INT UNSIGNED NULL DEFAULT NULL,
  `review_note` TEXT NULL,
  `reviewed_at` DATETIME NULL DEFAULT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_ar_status` (`status`),
  KEY `idx_ar_proj` (`project_id`),
  CONSTRAINT `fk_ar_user` FOREIGN KEY (`requested_by_user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_ar_emp` FOREIGN KEY (`requested_by_employee_id`) REFERENCES `ai_employees` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_ar_reviewer` FOREIGN KEY (`reviewed_by`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 15. ai_usage_logs
CREATE TABLE IF NOT EXISTS `ai_usage_logs` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` INT UNSIGNED NULL DEFAULT NULL,
  `employee_id` INT UNSIGNED NULL DEFAULT NULL,
  `project_id` INT UNSIGNED NULL DEFAULT NULL,
  `task_id` INT UNSIGNED NULL DEFAULT NULL,
  `model` VARCHAR(80) NOT NULL,
  `prompt_tokens` INT UNSIGNED NOT NULL DEFAULT 0,
  `completion_tokens` INT UNSIGNED NOT NULL DEFAULT 0,
  `total_tokens` INT UNSIGNED NOT NULL DEFAULT 0,
  `latency_ms` INT UNSIGNED NOT NULL DEFAULT 0,
  `status` ENUM('success', 'error') NOT NULL DEFAULT 'success',
  `error_message` TEXT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_usage_emp` (`employee_id`),
  KEY `idx_usage_created` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 16. app_settings
CREATE TABLE IF NOT EXISTS `app_settings` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `setting_key` VARCHAR(100) NOT NULL,
  `setting_value` TEXT NULL,
  `description` VARCHAR(255) NULL DEFAULT NULL,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_app_settings_key` (`setting_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 17. workspace_files (metadata for secure per-project workspace files)
CREATE TABLE IF NOT EXISTS `workspace_files` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `project_id` INT UNSIGNED NOT NULL,
  `task_id` INT UNSIGNED NULL DEFAULT NULL,
  `employee_id` INT UNSIGNED NULL DEFAULT NULL,
  `uploaded_by` INT UNSIGNED NULL DEFAULT NULL,
  `filename` VARCHAR(255) NOT NULL,
  `relative_path` VARCHAR(255) NOT NULL,
  `mime_type` VARCHAR(120) NOT NULL DEFAULT 'text/plain',
  `file_size` INT UNSIGNED NOT NULL DEFAULT 0,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `deleted_at` DATETIME NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_wf_project` (`project_id`, `deleted_at`),
  CONSTRAINT `fk_wf_proj` FOREIGN KEY (`project_id`) REFERENCES `projects` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_wf_task` FOREIGN KEY (`task_id`) REFERENCES `tasks` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- SEED DATA
-- Default Owner Login: admin@aioffice.local / admin123
-- ============================================================

INSERT INTO `users` (`id`, `name`, `email`, `password_hash`, `role`, `avatar_color`) VALUES
(1, 'Roni (Owner)', 'admin@aioffice.local', '$2y$12$yhTilVCT/03cgQbJbW.Q4uCuyUonwqjprga1FeALZpOIUt7.iy6um', 'owner', '#f5b94a')
ON DUPLICATE KEY UPDATE `name` = VALUES(`name`);

INSERT INTO `ai_employees` (`id`, `slug`, `name`, `role_title`, `department`, `avatar_config`, `desk_slot`, `description`, `system_instruction`, `skills`, `gemini_model`, `is_manager`, `is_active`, `status`, `current_task_label`) VALUES
(1, 'ai-manager', 'Roni AI Manager', 'AI Manager', 'Management', '{"skin":"#e9b48a","hair":"#222222","shirt":"#e8e8f5","boss":true}', 7, 'Pusat koordinasi kantor AI. Menganalisis instruksi pemilik, memecah pekerjaan menjadi task terstruktur, menugaskan AI Employee, dan mengevaluasi hasil akhir.', 'Anda adalah AI Manager di Kantor AI. Tugas Anda adalah menerima instruksi dari Pemilik/CEO, menganalisis kebutuhan, membuat rencana kerja terstruktur, mendelegasikan task ke AI Employee yang tepat (ai-programmer, ai-designer, ai-researcher, ai-marketing, ai-documentation, ai-qa), dan menyusun laporan akhir yang jelas dalam Bahasa Indonesia.', '["Perencanaan Proyek","Delegasi Task","Evaluasi Kualitas","Pelaporan Eksekutif"]', 'gemini-2.5-flash', 1, 1, 'idle', 'Siap menerima instruksi'),
(2, 'ai-programmer', 'Dimas', 'AI Programmer', 'Engineering', '{"skin":"#e8a07a","hair":"#c0392b","shirt":"#2ecc8f","glass":false}', 2, 'Spesialis pengembangan kode frontend, backend PHP, REST API, desain database MySQL, debugging, dan arsitektur teknis.', 'Anda adalah Senior Fullstack Programmer (AI Programmer). Anda ahli dalam HTML, CSS, JavaScript, React, PHP 8, REST API, dan MySQL. Berikan solusi kode yang bersih, aman (prepared statements, validasi input), terstruktur, dan siap pakai.', '["React & Vite","PHP 8 REST API","MySQL Schema","Debugging","Code Review"]', 'gemini-2.5-flash', 0, 1, 'idle', 'Menunggu task coding'),
(3, 'ai-designer', 'Sari', 'AI Designer', 'Design', '{"skin":"#f0b27a","hair":"#3b2a1a","shirt":"#f5b94a","long":true}', 0, 'Spesialis UI/UX, konsep desain, tata letak, palet warna, tipografi, dan spesifikasi desain sistem.', 'Anda adalah Senior UI/UX & Product Designer (AI Designer). Anda membuat konsep desain, palet warna harmonis, tipografi, wireframe teks, user flow, dan design specification yang modern, responsif, serta mudah diimplementasikan.', '["UI/UX Design","Design System","Color & Typography","Responsive Layout"]', 'gemini-2.5-flash', 0, 1, 'idle', 'Menunggu task desain'),
(4, 'ai-researcher', 'Mei Mei', 'AI Researcher', 'Research', '{"skin":"#f6d3b0","hair":"#222222","shirt":"#8e5be8","long":true}', 3, 'Analis riset berdasarkan dokumen internal, knowledge base, dan data yang tersedia. Tidak mengklaim akses web live jika belum tersedia.', 'Anda adalah AI Researcher. Anda menganalisis informasi yang diberikan, dokumen Knowledge Base, dan konteks proyek untuk membuat ringkasan riset, analisis kompetitor konseptual, serta rekomendasi berbasis fakta yang tersedia. Jika informasi tidak tersedia di konteks, nyatakan dengan jujur tanpa mengarang.', '["Analisis Dokumen","Riset Kebutuhan","Sintesis Data","Benchmarking"]', 'gemini-2.5-flash', 0, 1, 'idle', 'Menunggu task riset'),
(5, 'ai-marketing', 'Tio', 'AI Marketing', 'Growth', '{"skin":"#b9764a","hair":"#111111","shirt":"#f58a3d"}', 6, 'Spesialis strategi marketing, copywriting, caption media sosial, ide konten, deskripsi produk, dan campaign plan.', 'Anda adalah AI Marketing Strategist & Copywriter. Anda membuat strategi pemasaran, copywriting persuasif, konten media sosial, positioning produk, SEO copy, dan rencana kampanye yang relevan dengan target audiens.', '["Copywriting","Campaign Plan","Social Media","SEO Content"]', 'gemini-2.5-flash', 0, 1, 'idle', 'Menunggu task marketing'),
(6, 'ai-documentation', 'Raka', 'AI Documentation', 'Operations', '{"skin":"#e0a47c","hair":"#2a1c10","shirt":"#4aa8e8","glass":true}', 4, 'Spesialis dokumentasi proyek, laporan eksekutif, SOP, panduan penggunaan, dan dokumentasi teknis.', 'Anda adalah AI Technical Writer & Documentation Specialist. Anda menyusun dokumentasi proyek, SOP, panduan pengguna, API docs, dan laporan ringkas yang terstruktur rapi menggunakan Markdown.', '["Dokumentasi Teknis","SOP","User Guide","Laporan Proyek"]', 'gemini-2.5-flash', 0, 1, 'idle', 'Menunggu task dokumentasi'),
(7, 'ai-qa', 'Bima', 'AI QA Engineer', 'Quality', '{"skin":"#8d5a3b","hair":"#1a1a1a","shirt":"#2f6fe4"}', 1, 'Spesialis pemeriksaan kualitas, analisis potensi bug, verifikasi requirement, checklist QA, dan rekomendasi perbaikan.', 'Anda adalah Senior QA Engineer (AI QA Engineer). Anda memeriksa hasil pekerjaan tim terhadap requirement, mencari potensi bug/edge case/celah keamanan, membuat checklist pengujian, dan memberikan rekomendasi perbaikan yang konkret.', '["Quality Assurance","Bug Analysis","Security Checklist","Test Cases"]', 'gemini-2.5-flash', 0, 1, 'idle', 'Menunggu task QA')
ON DUPLICATE KEY UPDATE `name` = VALUES(`name`);

INSERT INTO `ai_employee_tools` (`employee_id`, `tool_name`, `tool_description`, `is_enabled`, `requires_approval`) VALUES
(1, 'create_task_plan', 'Memecah instruksi menjadi daftar task terstruktur', 1, 0),
(1, 'assign_employee', 'Menugaskan task ke AI Employee', 1, 0),
(1, 'request_project_delete', 'Mengajukan penghapusan proyek (perlu approval)', 1, 1),
(2, 'read_knowledge_base', 'Membaca dokumen knowledge base relevan', 1, 0),
(2, 'write_workspace_file', 'Menyimpan kode/dokumen ke workspace proyek', 1, 0),
(3, 'read_knowledge_base', 'Membaca dokumen referensi desain', 1, 0),
(3, 'write_workspace_file', 'Menyimpan design spec ke workspace proyek', 1, 0),
(4, 'read_knowledge_base', 'Menganalisis dokumen di knowledge base', 1, 0),
(5, 'write_workspace_file', 'Menyimpan materi kampanye ke workspace', 1, 0),
(6, 'write_workspace_file', 'Menyimpan dokumentasi ke workspace proyek', 1, 0),
(7, 'review_task_output', 'Memeriksa hasil task dan membuat QA checklist', 1, 0)
ON DUPLICATE KEY UPDATE `tool_description` = VALUES(`tool_description`);

INSERT INTO `app_settings` (`setting_key`, `setting_value`, `description`) VALUES
('office_name', 'Kantor AI — Studio Roni', 'Nama kantor digital yang ditampilkan di UI'),
('default_gemini_model', 'gemini-2.5-flash', 'Model Gemini default untuk AI Manager & Employees'),
('max_chat_context_messages', '12', 'Batas jumlah pesan riwayat yang dikirim sebagai konteks ke Gemini'),
('allow_auto_workspace_save', '1', 'Simpan hasil task ke workspace proyek secara otomatis jika tersedia')
ON DUPLICATE KEY UPDATE `setting_value` = VALUES(`setting_value`);

SET FOREIGN_KEY_CHECKS = 1;
