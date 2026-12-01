export interface Employee {
  id: number;
  name: string;
  role_title: string;
  department?: string;
  status: string;
  current_task_label?: string | null;
  is_active?: number | boolean;
  is_manager?: number | boolean;
  avatar_config?: { skin?: string; hair?: string; shirt?: string; boss?: boolean };
  skills?: string[];
}

export interface QaCheckItem {
  command: string;
  exit_code: number;
  output: string;
  duration_ms: number;
  ok: boolean;
}

export interface TaskRunMeta {
  task_id: number;
  pid?: number;
  state?: string;
  started_at?: string;
  finished_at?: string;
  read_files?: string[];
  file_changes?: { created: string[]; modified: string[]; deleted: string[] };
  terminal_runs?: Array<{ command: string; exit_code: number; output: string; error?: string | null; is_error: boolean; duration_ms: number }>;
  qa_result?: { ran: boolean; ok: boolean; checks: QaCheckItem[]; summary_md: string };
  vscode_opened?: string[];
  model_used?: string | null;
  tokens?: number;
  latency_ms?: number;
  error?: string | null;
}

export interface ActivityLogItem {
  id: number;
  user_id?: number | null;
  employee_id?: number | null;
  project_id?: number | null;
  task_id?: number | null;
  activity_type: string;
  description: string;
  created_at: string;
  employee_name?: string | null;
  project_name?: string | null;
}

export interface Task {
  id: number;
  project_id?: number | null;
  title: string;
  description?: string | null;
  status: string;
  priority?: string | null;
  assigned_employee_id?: number | null;
  employee_name?: string | null;
  employee_role?: string | null;
  input_data?: string | null;
  output_result?: string | null;
  error_message?: string | null;
  started_at?: string | null;
  completed_at?: string | null;
  project_name?: string | null;
  run_meta?: TaskRunMeta | null;
  activities?: ActivityLogItem[];
}

export interface WorkspaceItem {
  task_id: number;
  task_title: string;
  task_status: string;
  employee_id?: number | null;
  employee_name?: string | null;
  path: string;
  change_type: 'read' | 'created' | 'modified' | 'deleted';
  changed_at: string;
  exists: boolean;
  size: number;
}

export interface FilePreviewResult {
  path: string;
  size: number;
  extension: string;
  modified_at: string;
  previewable: boolean;
  is_binary: boolean;
  content: string;
}

export interface DiffResult {
  path: string;
  change_type: string;
  original_content: string;
  modified_content: string;
  unified_diff: string;
  source: 'git' | 'snapshot';
  exists_on_disk: boolean;
}

export interface ApprovalItem {
  id: number;
  project_id?: number | null;
  task_id?: number | null;
  action_type: string;
  target_type: string;
  target_id: string;
  title: string;
  description?: string | null;
  status: 'Pending' | 'Approved' | 'Rejected';
  created_at: string;
  employee_name?: string | null;
}

export interface MemoryItem {
  id: number;
  category: string;
  title: string;
  content: string;
  is_active: number | boolean;
  created_at: string;
  project_name?: string | null;
}
