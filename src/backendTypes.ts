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

export interface Task {
  id: number;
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
}
