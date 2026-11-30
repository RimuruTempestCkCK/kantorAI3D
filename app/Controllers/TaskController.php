<?php
declare(strict_types=1);

final class TaskController
{
    public static function index(): void
    {
        Auth::requireAuth();
        $pdo = Database::connection();

        $projectId = Request::query('project_id');
        $status = Request::query('status');
        $employeeId = Request::query('employee_id');

        $sql = "SELECT t.*, p.name AS project_name, e.name AS employee_name, e.role_title AS employee_role
                FROM tasks t
                LEFT JOIN projects p ON p.id = t.project_id
                LEFT JOIN ai_employees e ON e.id = t.assigned_employee_id
                WHERE t.deleted_at IS NULL";
        $params = [];

        if ($projectId) {
            $sql .= ' AND t.project_id = ?';
            $params[] = (int) $projectId;
        }
        if ($status && $status !== 'All') {
            $sql .= ' AND t.status = ?';
            $params[] = $status;
        }
        if ($employeeId) {
            $sql .= ' AND t.assigned_employee_id = ?';
            $params[] = (int) $employeeId;
        }
        $sql .= ' ORDER BY t.id DESC';

        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);
        Response::ok($stmt->fetchAll());
    }

    public static function show(array $params): void
    {
        Auth::requireAuth();
        $id = (int) ($params['id'] ?? 0);
        $pdo = Database::connection();

        $stmt = $pdo->prepare(
            "SELECT t.*, p.name AS project_name, e.name AS employee_name, e.role_title AS employee_role
             FROM tasks t
             LEFT JOIN projects p ON p.id = t.project_id
             LEFT JOIN ai_employees e ON e.id = t.assigned_employee_id
             WHERE t.id = ? AND t.deleted_at IS NULL LIMIT 1"
        );
        $stmt->execute([$id]);
        $task = $stmt->fetch();
        if (!$task) {
            Response::error('Task tidak ditemukan.', 404);
        }

        $outStmt = $pdo->prepare('SELECT * FROM task_outputs WHERE task_id = ? ORDER BY version DESC, id DESC');
        $outStmt->execute([$id]);
        $task['outputs'] = $outStmt->fetchAll();

        Response::ok($task);
    }

    public static function create(): void
    {
        $user = Auth::requireAuth();
        $data = Request::json();

        $title = Validator::requireString($data, 'title', 2, 220);
        $description = Validator::optionalString($data, 'description', 10000);
        $projectId = !empty($data['project_id']) ? (int) $data['project_id'] : null;
        $employeeId = !empty($data['assigned_employee_id']) ? (int) $data['assigned_employee_id'] : null;
        $priority = Validator::enum((string) ($data['priority'] ?? 'Medium'), ['Low', 'Medium', 'High', 'Critical'], 'priority');
        $inputData = Validator::optionalString($data, 'input_data', 20000);

        $pdo = Database::connection();
        $stmt = $pdo->prepare(
            'INSERT INTO tasks (project_id, title, description, assigned_employee_id, created_by_user_id, created_by_manager, priority, status, input_data)
             VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?)'
        );
        $stmt->execute([$projectId, $title, $description, $employeeId, (int) $user['id'], $priority, 'Pending', $inputData]);
        $taskId = (int) $pdo->lastInsertId();

        ActivityLogger::log('task_created', "Task '{$title}' dibuat.", (int) $user['id'], $employeeId, $projectId, $taskId);
        if ($employeeId) {
            ActivityLogger::log('task_assigned', "Task '{$title}' ditugaskan ke AI Employee #{$employeeId}.", (int) $user['id'], $employeeId, $projectId, $taskId);
        }

        Response::created(['id' => $taskId], 'Task berhasil dibuat.');
    }

    public static function execute(array $params): void
    {
        $user = Auth::requireAuth();
        RateLimiter::check('ai_exec', 30, 60);
        $id = (int) ($params['id'] ?? 0);

        $pdo = Database::connection();
        $stmt = $pdo->prepare('SELECT * FROM tasks WHERE id = ? AND deleted_at IS NULL LIMIT 1');
        $stmt->execute([$id]);
        $task = $stmt->fetch();
        if (!$task) {
            Response::error('Task tidak ditemukan.', 404);
        }

        if ($task['status'] === 'Cancelled') {
            Response::error('Task yang dibatalkan tidak dapat dijalankan.', 422);
        }

        $empId = $task['assigned_employee_id'] ? (int) $task['assigned_employee_id'] : null;
        if ($empId === null) {
            Response::error('Task belum memiliki AI Employee yang ditugaskan.', 422);
        }

        $eStmt = $pdo->prepare('SELECT * FROM ai_employees WHERE id = ? AND deleted_at IS NULL LIMIT 1');
        $eStmt->execute([$empId]);
        $emp = $eStmt->fetch();
        if (!$emp) {
            Response::error('AI Employee tidak ditemukan.', 404);
        }

        $projectId = $task['project_id'] ? (int) $task['project_id'] : null;

        // Mark In Progress
        $pdo->prepare("UPDATE tasks SET status = 'In Progress', started_at = CURRENT_TIMESTAMP, completed_at = NULL, error_message = NULL WHERE id = ?")->execute([$id]);
        $pdo->prepare("UPDATE ai_employees SET status = 'working', current_task_label = ? WHERE id = ?")->execute([mb_substr($task['title'], 0, 200), $empId]);
        ActivityLogger::log('ai_execution_started', "{$emp['name']} mulai mengerjakan task '{$task['title']}'.", (int) $user['id'], $empId, $projectId, $id);

        // Build bounded context
        $contextBlock = ContextService::buildContext($task['title'] . ' ' . ($task['description'] ?? ''), $projectId);
        $prevOutputsBlock = '';
        if ($projectId !== null) {
            $prevStmt = $pdo->prepare(
                "SELECT title, output_result FROM tasks
                 WHERE project_id = ? AND id != ? AND status = 'Completed' AND output_result IS NOT NULL
                 ORDER BY step_order ASC, id ASC LIMIT 4"
            );
            $prevStmt->execute([$projectId, $id]);
            $prevRows = $prevStmt->fetchAll();
            if (!empty($prevRows)) {
                $parts = array_map(fn($r) => "- {$r['title']}:\n" . mb_substr((string) $r['output_result'], 0, 1200), $prevRows);
                $prevOutputsBlock = "\n\n=== HASIL TASK SEBELUMNYA DI PROYEK INI ===\n" . implode("\n\n", $parts);
            }
        }

        $userPrompt = "Tugas Anda: {$task['title']}\n";
        if (!empty($task['description'])) {
            $userPrompt .= "Deskripsi: {$task['description']}\n";
        }
        if (!empty($task['input_data'])) {
            $userPrompt .= "Input Tambahan: {$task['input_data']}\n";
        }
        if ($contextBlock !== '') {
            $userPrompt .= "\n{$contextBlock}\n";
        }
        if ($prevOutputsBlock !== '') {
            $userPrompt .= $prevOutputsBlock . "\n";
        }
        $userPrompt .= "\nBerikan hasil kerja yang lengkap, terstruktur (Markdown), dan siap digunakan.";

        $systemPrompt = ContextService::buildSystemPrompt($emp);

        // Execute exclusively via Hermes Agent CLI (separated from GeminiService so tasks never run twice)
        $res = HermesService::executeTask(
            $userPrompt,
            $systemPrompt,
            [
                'user_id' => (int) $user['id'],
                'employee_id' => $empId,
                'project_id' => $projectId,
                'task_id' => $id,
            ]
        );

        if (!$res['ok']) {
            $pdo->prepare("UPDATE tasks SET status = 'Failed', error_message = ? WHERE id = ?")->execute([$res['error'], $id]);
            $pdo->prepare("UPDATE ai_employees SET status = 'error', current_task_label = ? WHERE id = ?")->execute(['Gagal: ' . mb_substr((string) $res['error'], 0, 120), $empId]);
            ActivityLogger::log('ai_execution_failed', "Task '{$task['title']}' gagal (Hermes): {$res['error']}", (int) $user['id'], $empId, $projectId, $id);
            Response::error($res['error'] ?? 'Eksekusi Hermes gagal.', 502);
        }

        $outputText = $res['text'];
        $pdo->prepare("UPDATE tasks SET status = 'Completed', output_result = ?, completed_at = CURRENT_TIMESTAMP WHERE id = ?")->execute([$outputText, $id]);
        $pdo->prepare("UPDATE ai_employees SET status = 'idle', current_task_label = 'Selesai mengerjakan task', tasks_completed = tasks_completed + 1 WHERE id = ?")->execute([$empId]);

        $verStmt = $pdo->prepare('SELECT COALESCE(MAX(version), 0) + 1 FROM task_outputs WHERE task_id = ?');
        $verStmt->execute([$id]);
        $nextVer = (int) $verStmt->fetchColumn();

        $pdo->prepare('INSERT INTO task_outputs (task_id, employee_id, output_type, title, content, version) VALUES (?, ?, ?, ?, ?, ?)')
            ->execute([$id, $empId, 'markdown', $task['title'], $outputText, $nextVer]);

        if ($projectId !== null) {
            ProjectController::recalculateProgress($pdo, $projectId);
            // Save output to project workspace if enabled
            try {
                $slugName = preg_replace('/[^a-zA-Z0-9_-]+/', '_', strtolower($task['title']));
                WorkspaceService::writeProjectFile(
                    $projectId,
                    "task_{$id}_{$slugName}.md",
                    "# {$task['title']}\n\nDikerjakan oleh: {$emp['name']} ({$emp['role_title']})\n\n---\n\n{$outputText}",
                    $id,
                    $empId,
                    (int) $user['id']
                );
            } catch (Throwable) {
                // Non-fatal
            }
        }

        ActivityLogger::log('ai_execution_completed', "{$emp['name']} menyelesaikan task '{$task['title']}' via Hermes.", (int) $user['id'], $empId, $projectId, $id);

        Response::ok([
            'task_id' => $id,
            'status' => 'Completed',
            'output_result' => $outputText,
            'executor' => 'hermes',
            'model_used' => $res['model_used'],
            'session_id' => $res['session_id'],
            'tokens' => $res['total_tokens'],
            'latency_ms' => $res['latency_ms'],
        ], 'Task berhasil dijalankan oleh ' . $emp['name'] . ' (Hermes)');
    }

    public static function cancel(array $params): void
    {
        $user = Auth::requireAuth();
        $id = (int) ($params['id'] ?? 0);
        $pdo = Database::connection();

        $stmt = $pdo->prepare('SELECT id, title, project_id FROM tasks WHERE id = ? AND deleted_at IS NULL LIMIT 1');
        $stmt->execute([$id]);
        $task = $stmt->fetch();
        if (!$task) {
            Response::error('Task tidak ditemukan.', 404);
        }

        $pdo->prepare("UPDATE tasks SET status = 'Cancelled' WHERE id = ?")->execute([$id]);
        if ($task['project_id']) {
            ProjectController::recalculateProgress($pdo, (int) $task['project_id']);
        }
        ActivityLogger::log('task_cancelled', "Task '{$task['title']}' dibatalkan.", (int) $user['id'], null, $task['project_id'] ? (int) $task['project_id'] : null, $id);
        Response::ok(null, 'Task dibatalkan.');
    }

    public static function assign(array $params): void
    {
        $user = Auth::requireAuth();
        $id = (int) ($params['id'] ?? 0);
        $data = Request::json();
        $empId = (int) ($data['assigned_employee_id'] ?? 0);

        $pdo = Database::connection();
        $pdo->prepare('UPDATE tasks SET assigned_employee_id = ? WHERE id = ? AND deleted_at IS NULL')->execute([$empId ?: null, $id]);
        ActivityLogger::log('task_assigned', "Task #{$id} ditugaskan ulang ke AI Employee #{$empId}.", (int) $user['id'], $empId ?: null, null, $id);
        Response::ok(null, 'Penugasan task diperbarui.');
    }
}
