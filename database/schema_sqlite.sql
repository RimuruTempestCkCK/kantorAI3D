-- AI Office SQLite Schema (for local quick-start without MySQL password)
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'owner',
  avatar_color TEXT NOT NULL DEFAULT '#f5b94a',
  is_active INTEGER NOT NULL DEFAULT 1,
  last_login_at TEXT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  deleted_at TEXT NULL
);

CREATE TABLE IF NOT EXISTS ai_employees (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  role_title TEXT NOT NULL,
  department TEXT NOT NULL DEFAULT 'Operations',
  avatar_config TEXT NULL,
  desk_slot INTEGER NOT NULL DEFAULT 0,
  description TEXT NULL,
  system_instruction TEXT NOT NULL,
  skills TEXT NULL,
  gemini_model TEXT NOT NULL DEFAULT 'gemini-flash-latest',
  is_manager INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'idle',
  current_task_label TEXT NULL,
  tasks_completed INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  deleted_at TEXT NULL
);

CREATE TABLE IF NOT EXISTS ai_employee_tools (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  employee_id INTEGER NOT NULL,
  tool_name TEXT NOT NULL,
  tool_description TEXT NULL,
  is_enabled INTEGER NOT NULL DEFAULT 1,
  requires_approval INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(employee_id, tool_name),
  FOREIGN KEY (employee_id) REFERENCES ai_employees(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS projects (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  description TEXT NULL,
  status TEXT NOT NULL DEFAULT 'Planning',
  priority TEXT NOT NULL DEFAULT 'Medium',
  start_date TEXT NULL,
  due_date TEXT NULL,
  progress INTEGER NOT NULL DEFAULT 0,
  created_by INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  deleted_at TEXT NULL,
  FOREIGN KEY (created_by) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS project_members (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL,
  employee_id INTEGER NOT NULL,
  assigned_role TEXT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(project_id, employee_id),
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
  FOREIGN KEY (employee_id) REFERENCES ai_employees(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS tasks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NULL,
  parent_task_id INTEGER NULL,
  title TEXT NOT NULL,
  description TEXT NULL,
  assigned_employee_id INTEGER NULL,
  created_by_user_id INTEGER NULL,
  created_by_manager INTEGER NOT NULL DEFAULT 0,
  step_order INTEGER NOT NULL DEFAULT 1,
  priority TEXT NOT NULL DEFAULT 'Medium',
  status TEXT NOT NULL DEFAULT 'Pending',
  input_data TEXT NULL,
  output_result TEXT NULL,
  error_message TEXT NULL,
  started_at TEXT NULL,
  completed_at TEXT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  deleted_at TEXT NULL,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE SET NULL,
  FOREIGN KEY (assigned_employee_id) REFERENCES ai_employees(id) ON DELETE SET NULL,
  FOREIGN KEY (created_by_user_id) REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS task_dependencies (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  task_id INTEGER NOT NULL,
  depends_on_task_id INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(task_id, depends_on_task_id)
);

CREATE TABLE IF NOT EXISTS task_outputs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  task_id INTEGER NOT NULL,
  employee_id INTEGER NULL,
  output_type TEXT NOT NULL DEFAULT 'markdown',
  title TEXT NULL,
  content TEXT NOT NULL,
  file_path TEXT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS conversations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  employee_id INTEGER NOT NULL,
  project_id INTEGER NULL,
  title TEXT NOT NULL DEFAULT 'Percakapan Baru',
  summary TEXT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  deleted_at TEXT NULL
);

CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  conversation_id INTEGER NOT NULL,
  sender_type TEXT NOT NULL,
  content TEXT NOT NULL,
  token_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS memories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NULL,
  project_id INTEGER NULL,
  category TEXT NOT NULL DEFAULT 'company',
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS knowledge_documents (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  uploaded_by INTEGER NOT NULL,
  project_id INTEGER NULL,
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'General',
  description TEXT NULL,
  original_filename TEXT NOT NULL,
  stored_filename TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  file_size INTEGER NOT NULL DEFAULT 0,
  extracted_text TEXT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  deleted_at TEXT NULL
);

CREATE TABLE IF NOT EXISTS activity_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NULL,
  employee_id INTEGER NULL,
  project_id INTEGER NULL,
  task_id INTEGER NULL,
  activity_type TEXT NOT NULL,
  description TEXT NOT NULL,
  ip_address TEXT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS approval_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  requested_by_user_id INTEGER NULL,
  requested_by_employee_id INTEGER NULL,
  project_id INTEGER NULL,
  task_id INTEGER NULL,
  action_type TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT NULL,
  payload_json TEXT NULL,
  status TEXT NOT NULL DEFAULT 'Pending',
  reviewed_by INTEGER NULL,
  review_note TEXT NULL,
  reviewed_at TEXT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS ai_usage_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NULL,
  employee_id INTEGER NULL,
  project_id INTEGER NULL,
  task_id INTEGER NULL,
  model TEXT NOT NULL,
  prompt_tokens INTEGER NOT NULL DEFAULT 0,
  completion_tokens INTEGER NOT NULL DEFAULT 0,
  total_tokens INTEGER NOT NULL DEFAULT 0,
  latency_ms INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'success',
  error_message TEXT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS app_settings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  setting_key TEXT NOT NULL UNIQUE,
  setting_value TEXT NULL,
  description TEXT NULL,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS workspace_files (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL,
  task_id INTEGER NULL,
  employee_id INTEGER NULL,
  uploaded_by INTEGER NULL,
  filename TEXT NOT NULL,
  relative_path TEXT NOT NULL,
  mime_type TEXT NOT NULL DEFAULT 'text/plain',
  file_size INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  deleted_at TEXT NULL
);

-- Seed User: admin@aioffice.local / admin123
INSERT OR IGNORE INTO users (id, name, email, password_hash, role, avatar_color) VALUES
(1, 'Roni (Owner)', 'admin@aioffice.local', '$2y$12$yhTilVCT/03cgQbJbW.Q4uCuyUonwqjprga1FeALZpOIUt7.iy6um', 'owner', '#f5b94a');

-- Seed AI Employees
INSERT OR IGNORE INTO ai_employees (id, slug, name, role_title, department, avatar_config, desk_slot, description, system_instruction, skills, gemini_model, is_manager, is_active, status, current_task_label) VALUES
(1, 'ai-manager', 'Roni AI Manager', 'AI Manager', 'Management', '{"skin":"#e9b48a","hair":"#222222","shirt":"#e8e8f5","boss":true}', 7, 'Pusat koordinasi kantor AI. Menganalisis instruksi pemilik, memecah pekerjaan menjadi task terstruktur, dan mengevaluasi hasil akhir.', 'Anda adalah AI Manager di Kantor AI. Tugas Anda adalah menerima instruksi dari Pemilik/CEO, menganalisis kebutuhan, membuat rencana kerja terstruktur, mendelegasikan task ke AI Employee yang tepat (ai-programmer, ai-designer, ai-researcher, ai-marketing, ai-documentation, ai-qa), dan menyusun laporan akhir dalam Bahasa Indonesia.', '["Perencanaan Proyek","Delegasi Task","Evaluasi Kualitas","Pelaporan Eksekutif"]', 'gemini-flash-latest', 1, 1, 'idle', 'Siap menerima instruksi'),
(2, 'ai-programmer', 'Dimas', 'AI Programmer', 'Engineering', '{"skin":"#e8a07a","hair":"#c0392b","shirt":"#2ecc8f","glass":false}', 2, 'Spesialis pengembangan kode frontend, backend PHP, REST API, desain database, dan debugging.', 'Anda adalah Senior Fullstack Programmer (AI Programmer). Berikan solusi kode yang bersih, aman, terstruktur, dan siap pakai.', '["React & Vite","PHP 8 REST API","MySQL Schema","Debugging"]', 'gemini-flash-latest', 0, 1, 'idle', 'Menunggu task coding'),
(3, 'ai-designer', 'Sari', 'AI Designer', 'Design', '{"skin":"#f0b27a","hair":"#3b2a1a","shirt":"#f5b94a","long":true}', 0, 'Spesialis UI/UX, konsep desain, tata letak, palet warna, tipografi, dan design specification.', 'Anda adalah Senior UI/UX & Product Designer (AI Designer). Buat konsep desain, palet warna, tipografi, dan design specification yang modern dan responsif.', '["UI/UX Design","Design System","Responsive Layout"]', 'gemini-flash-latest', 0, 1, 'idle', 'Menunggu task desain'),
(4, 'ai-researcher', 'Mei Mei', 'AI Researcher', 'Research', '{"skin":"#f6d3b0","hair":"#222222","shirt":"#8e5be8","long":true}', 3, 'Analis riset berdasarkan dokumen internal, knowledge base, dan data yang tersedia.', 'Anda adalah AI Researcher. Analisis informasi dan dokumen yang tersedia secara objektif tanpa mengarang fakta di luar konteks.', '["Analisis Dokumen","Riset Kebutuhan","Sintesis Data"]', 'gemini-flash-latest', 0, 1, 'idle', 'Menunggu task riset'),
(5, 'ai-marketing', 'Tio', 'AI Marketing', 'Growth', '{"skin":"#b9764a","hair":"#111111","shirt":"#f58a3d"}', 6, 'Spesialis strategi marketing, copywriting, caption media sosial, ide konten, dan campaign plan.', 'Anda adalah AI Marketing Strategist & Copywriter. Buat strategi pemasaran, copywriting persuasif, dan rencana kampanye.', '["Copywriting","Campaign Plan","Social Media","SEO Content"]', 'gemini-flash-latest', 0, 1, 'idle', 'Menunggu task marketing'),
(6, 'ai-documentation', 'Raka', 'AI Documentation', 'Operations', '{"skin":"#e0a47c","hair":"#2a1c10","shirt":"#4aa8e8","glass":true}', 4, 'Spesialis dokumentasi proyek, laporan eksekutif, SOP, panduan penggunaan, dan dokumentasi teknis.', 'Anda adalah AI Technical Writer. Susun dokumentasi proyek, SOP, dan laporan rapi menggunakan Markdown.', '["Dokumentasi Teknis","SOP","User Guide","Laporan Proyek"]', 'gemini-flash-latest', 0, 1, 'idle', 'Menunggu task dokumentasi'),
(7, 'ai-qa', 'Bima', 'AI QA Engineer', 'Quality', '{"skin":"#8d5a3b","hair":"#1a1a1a","shirt":"#2f6fe4"}', 1, 'Spesialis pemeriksaan kualitas, analisis potensi bug, checklist QA, dan rekomendasi perbaikan.', 'Anda adalah Senior QA Engineer. Periksa hasil pekerjaan terhadap requirement, cari potensi bug, dan buat checklist pengujian.', '["Quality Assurance","Bug Analysis","Security Checklist"]', 'gemini-flash-latest', 0, 1, 'idle', 'Menunggu task QA');

INSERT OR IGNORE INTO app_settings (setting_key, setting_value, description) VALUES
('office_name', 'Kantor AI — Studio Roni', 'Nama kantor digital yang ditampilkan di UI'),
('default_gemini_model', 'gemini-flash-latest', 'Model Gemini default untuk AI Manager & Employees'),
('max_chat_context_messages', '12', 'Batas jumlah pesan riwayat yang dikirim sebagai konteks ke Gemini'),
('allow_auto_workspace_save', '1', 'Simpan hasil task ke workspace proyek secara otomatis jika tersedia');
