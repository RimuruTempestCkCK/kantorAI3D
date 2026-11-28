<?php
declare(strict_types=1);

final class DashboardController
{
    public static function index(): void
    {
        Auth::requireAuth();
        $pdo = Database::connection();

        $totalEmployees = (int) $pdo->query('SELECT COUNT(*) FROM ai_employees WHERE deleted_at IS NULL AND is_active = 1')->fetchColumn();
        $workingEmployees = (int) $pdo->query("SELECT COUNT(*) FROM ai_employees WHERE deleted_at IS NULL AND status = 'working'")->fetchColumn();
        $totalProjects = (int) $pdo->query('SELECT COUNT(*) FROM projects WHERE deleted_at IS NULL')->fetchColumn();

        $taskCounts = $pdo->query(
            "SELECT
                COUNT(*) AS total,
                SUM(CASE WHEN status IN ('Pending','Planning') THEN 1 ELSE 0 END) AS pending,
                SUM(CASE WHEN status = 'In Progress' THEN 1 ELSE 0 END) AS in_progress,
                SUM(CASE WHEN status = 'Waiting Approval' THEN 1 ELSE 0 END) AS waiting_approval,
                SUM(CASE WHEN status = 'Completed' THEN 1 ELSE 0 END) AS completed,
                SUM(CASE WHEN status = 'Failed' THEN 1 ELSE 0 END) AS failed
             FROM tasks WHERE deleted_at IS NULL"
        )->fetch();

        $pendingApprovals = (int) $pdo->query("SELECT COUNT(*) FROM approval_requests WHERE status = 'Pending'")->fetchColumn();

        $usageStats = $pdo->query(
            "SELECT
                COUNT(*) AS total_calls,
                COALESCE(SUM(total_tokens), 0) AS total_tokens,
                COALESCE(SUM(prompt_tokens), 0) AS prompt_tokens,
                COALESCE(SUM(completion_tokens), 0) AS completion_tokens,
                COALESCE(ROUND(AVG(latency_ms)), 0) AS avg_latency_ms
             FROM ai_usage_logs"
        )->fetch();

        $usageByEmployee = $pdo->query(
            "SELECT e.name, e.role_title, COUNT(u.id) AS calls, COALESCE(SUM(u.total_tokens), 0) AS tokens
             FROM ai_employees e
             LEFT JOIN ai_usage_logs u ON u.employee_id = e.id
             WHERE e.deleted_at IS NULL
             GROUP BY e.id, e.name, e.role_title
             ORDER BY tokens DESC, calls DESC"
        )->fetchAll();

        $recentProjects = $pdo->query(
            "SELECT p.id, p.name, p.status, p.priority, p.progress, p.due_date, p.updated_at,
                    (SELECT COUNT(*) FROM tasks t WHERE t.project_id = p.id AND t.deleted_at IS NULL) AS task_count
             FROM projects p
             WHERE p.deleted_at IS NULL
             ORDER BY p.updated_at DESC
             LIMIT 5"
        )->fetchAll();

        $recentActivities = $pdo->query(
            "SELECT a.id, a.activity_type, a.description, a.created_at, a.project_id, a.task_id,
                    u.name AS user_name, e.name AS employee_name
             FROM activity_logs a
             LEFT JOIN users u ON u.id = a.user_id
             LEFT JOIN ai_employees e ON e.id = a.employee_id
             ORDER BY a.id DESC
             LIMIT 12"
        )->fetchAll();

        Response::ok([
            'summary' => [
                'total_employees' => $totalEmployees,
                'working_employees' => $workingEmployees,
                'total_projects' => $totalProjects,
                'total_tasks' => (int) ($taskCounts['total'] ?? 0),
                'pending_tasks' => (int) ($taskCounts['pending'] ?? 0),
                'in_progress_tasks' => (int) ($taskCounts['in_progress'] ?? 0),
                'waiting_approval_tasks' => (int) ($taskCounts['waiting_approval'] ?? 0),
                'completed_tasks' => (int) ($taskCounts['completed'] ?? 0),
                'failed_tasks' => (int) ($taskCounts['failed'] ?? 0),
                'pending_approvals' => $pendingApprovals,
            ],
            'gemini_usage' => [
                'configured' => GeminiService::isConfigured(),
                'default_model' => GeminiService::defaultModel(),
                'total_calls' => (int) ($usageStats['total_calls'] ?? 0),
                'total_tokens' => (int) ($usageStats['total_tokens'] ?? 0),
                'prompt_tokens' => (int) ($usageStats['prompt_tokens'] ?? 0),
                'completion_tokens' => (int) ($usageStats['completion_tokens'] ?? 0),
                'avg_latency_ms' => (int) ($usageStats['avg_latency_ms'] ?? 0),
                'by_employee' => $usageByEmployee,
            ],
            'recent_projects' => $recentProjects,
            'recent_activities' => $recentActivities,
        ]);
    }
}
