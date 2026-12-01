<?php
declare(strict_types=1);

final class ManagerController
{
    /**
     * AI Manager receives an instruction from Owner/CEO, generates a structured JSON plan via Gemini,
     * validates it (with fallback), creates Project (if needed) + Tasks in MySQL, and assigns AI Employees.
     */
    public static function plan(): void
    {
        $user = Auth::requireAuth();
        RateLimiter::check('ai_manager_plan', 20, 60);
        $data = Request::json();

        $instruction = Validator::requireString($data, 'instruction', 5, 5000);
        $projectId = !empty($data['project_id']) ? (int) $data['project_id'] : null;

        $pdo = Database::connection();
        $manager = $pdo->query('SELECT * FROM ai_employees WHERE is_manager = 1 AND deleted_at IS NULL LIMIT 1')->fetch();
        $employees = $pdo->query('SELECT id, slug, name, role_title, description FROM ai_employees WHERE deleted_at IS NULL AND is_active = 1 AND is_manager = 0')->fetchAll();

        $empListText = implode("\n", array_map(
            fn($e) => "- slug: \"{$e['slug']}\" | name: {$e['name']} | role: {$e['role_title']} | tugas: {$e['description']}",
            $employees
        ));

        $contextBlock = ContextService::buildContext($instruction, $projectId);

        $sysPrompt = ($manager['system_instruction'] ?? 'Anda adalah AI Manager.') . "\n\n"
            . "Daftar AI Employee yang tersedia:\n{$empListText}\n\n"
            . "ATURAN OUTPUT: Anda HARUS membalas HANYA dengan JSON valid sesuai skema berikut:\n"
            . "{\n"
            . "  \"project_title\": \"Judul proyek singkat\",\n"
            . "  \"project_summary\": \"Ringkasan analisis kebutuhan\",\n"
            . "  \"tasks\": [\n"
            . "    {\n"
            . "      \"step_order\": 1,\n"
            . "      \"title\": \"Judul task singkat\",\n"
            . "      \"description\": \"Instruksi detail untuk AI Employee\",\n"
            . "      \"employee_slug\": \"ai-researcher\",\n"
            . "      \"reason\": \"Alasan singkat memilih agent ini\",\n"
            . "      \"requires_approval\": false,\n"
            . "      \"priority\": \"High\"\n"
            . "    }\n"
            . "  ]\n"
            . "}\n"
            . "Gunakan hanya employee_slug dari daftar di atas. Set requires_approval=true hanya jika task berisiko tinggi/destruktif. Priority harus salah satu dari: Low, Medium, High, Critical.";

        $prompt = "Instruksi Pemilik Kantor:\n\"{$instruction}\"";
        if ($contextBlock !== '') {
            $prompt .= "\n\n{$contextBlock}";
        }

        if ($manager) {
            $pdo->prepare("UPDATE ai_employees SET status = 'thinking', current_task_label = 'Menyusun rencana kerja...' WHERE id = ?")
                ->execute([(int) $manager['id']]);
        }

        $result = GeminiService::generateJsonPlan(
            $prompt,
            $sysPrompt,
            $manager['gemini_model'] ?? null,
            [
                'user_id' => (int) $user['id'],
                'employee_id' => $manager ? (int) $manager['id'] : null,
                'project_id' => $projectId,
            ]
        );

        if ($manager) {
            $pdo->prepare("UPDATE ai_employees SET status = 'idle', current_task_label = 'Rencana siap' WHERE id = ?")
                ->execute([(int) $manager['id']]);
        }

        if (!$result['ok']) {
            Response::error($result['error'] ?? 'AI Manager gagal membuat rencana.', 502);
        }

        $plan = $result['plan'];

        // Create project automatically if none was specified
        if ($projectId === null) {
            $projTitle = mb_substr((string) ($plan['project_title'] ?? $instruction), 0, 180);
            $projDesc = (string) ($plan['project_summary'] ?? $instruction);
            $pStmt = $pdo->prepare('INSERT INTO projects (name, description, status, priority, progress, created_by) VALUES (?, ?, ?, ?, 0, ?)');
            $pStmt->execute([$projTitle, $projDesc, 'Planning', 'High', (int) $user['id']]);
            $projectId = (int) $pdo->lastInsertId();
            ActivityLogger::log('project_created', "AI Manager membuat proyek '{$projTitle}'.", (int) $user['id'], $manager ? (int) $manager['id'] : null, $projectId);
        }

        // Map slug -> employee id
        $slugMap = [];
        foreach ($employees as $e) {
            $slugMap[$e['slug']] = (int) $e['id'];
        }
        $fallbackEmpId = $employees[0]['id'] ?? null;

        $createdTasks = [];
        $assignedMemberIds = [];
        $insTask = $pdo->prepare(
            'INSERT INTO tasks (project_id, title, description, assigned_employee_id, created_by_user_id, created_by_manager, step_order, priority, status, input_data)
             VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?, ?)'
        );

        foreach ($plan['tasks'] as $idx => $t) {
            if (!is_array($t) || empty($t['title'])) {
                continue;
            }
            $slug = (string) ($t['employee_slug'] ?? '');
            $empId = $slugMap[$slug] ?? ($fallbackEmpId ? (int) $fallbackEmpId : null);
            $prio = in_array($t['priority'] ?? '', ['Low', 'Medium', 'High', 'Critical'], true) ? $t['priority'] : 'Medium';
            $step = isset($t['step_order']) ? (int) $t['step_order'] : ($idx + 1);
            $title = mb_substr((string) $t['title'], 0, 220);
            $desc = (string) ($t['description'] ?? '');
            $reason = trim((string) ($t['reason'] ?? ''));
            $requiresApproval = !empty($t['requires_approval']);
            $fullDesc = $reason !== '' ? ($desc . "\n\n[Alasan Penugasan Andre]: " . $reason) : $desc;

            $insTask->execute([$projectId, $title, $fullDesc, $empId, (int) $user['id'], $step, $prio, 'Pending', $instruction]);
            $tid = (int) $pdo->lastInsertId();
            if ($empId) {
                $assignedMemberIds[$empId] = true;
            }
            if ($requiresApproval) {
                $pdo->prepare(
                    'INSERT INTO approval_requests (requested_by_user_id, requested_by_employee_id, project_id, task_id, action_type, target_type, target_id, title, description, status)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
                )->execute([
                    (int) $user['id'],
                    $manager ? (int) $manager['id'] : null,
                    $projectId,
                    $tid,
                    'task_execution',
                    'task',
                    (string) $tid,
                    "Persetujuan Task: {$title}",
                    $reason !== '' ? $reason : $desc,
                    'Pending',
                ]);
            }
            $createdTasks[] = [
                'id' => $tid,
                'step_order' => $step,
                'title' => $title,
                'description' => $desc,
                'reason' => $reason,
                'requires_approval' => $requiresApproval,
                'assigned_employee_id' => $empId,
                'employee_slug' => $slug,
                'priority' => $prio,
                'status' => 'Pending',
            ];
        }

        // Attach assigned employees to project_members
        $pmStmt = $pdo->prepare('INSERT OR IGNORE INTO project_members (project_id, employee_id) VALUES (?, ?)');
        foreach (array_keys($assignedMemberIds) as $eid) {
            $pmStmt->execute([$projectId, $eid]);
        }

        ActivityLogger::log(
            'manager_plan_created',
            "AI Manager memecah instruksi menjadi " . count($createdTasks) . " task terstruktur.",
            (int) $user['id'],
            $manager ? (int) $manager['id'] : null,
            $projectId
        );

        Response::created([
            'project_id' => $projectId,
            'project_title' => $plan['project_title'] ?? null,
            'project_summary' => $plan['project_summary'] ?? null,
            'tasks' => $createdTasks,
        ], 'AI Manager berhasil membuat rencana kerja.');
    }

    /**
     * AI Manager evaluates all completed tasks in a project and writes an executive final report.
     */
    public static function evaluateProject(array $params): void
    {
        $user = Auth::requireAuth();
        RateLimiter::check('ai_manager_eval', 15, 60);
        $projectId = (int) ($params['id'] ?? 0);

        $pdo = Database::connection();
        $projStmt = $pdo->prepare('SELECT * FROM projects WHERE id = ? AND deleted_at IS NULL LIMIT 1');
        $projStmt->execute([$projectId]);
        $project = $projStmt->fetch();
        if (!$project) {
            Response::error('Proyek tidak ditemukan.', 404);
        }

        $tasksStmt = $pdo->prepare(
            "SELECT t.title, t.status, t.output_result, e.name AS employee_name, e.role_title
             FROM tasks t
             LEFT JOIN ai_employees e ON e.id = t.assigned_employee_id
             WHERE t.project_id = ? AND t.deleted_at IS NULL
             ORDER BY t.step_order ASC, t.id ASC"
        );
        $tasksStmt->execute([$projectId]);
        $tasks = $tasksStmt->fetchAll();

        $summaryParts = [];
        foreach ($tasks as $t) {
            $out = mb_substr((string) ($t['output_result'] ?? '(belum ada output)'), 0, 1200);
            $summaryParts[] = "### {$t['title']} ({$t['status']}) — {$t['employee_name']} ({$t['role_title']})\n{$out}";
        }

        $manager = $pdo->query('SELECT * FROM ai_employees WHERE is_manager = 1 AND deleted_at IS NULL LIMIT 1')->fetch();
        $prompt = "Evaluasi proyek berikut dan buat Laporan Akhir Eksekutif untuk Pemilik Kantor:\n\n"
            . "Proyek: {$project['name']}\nDeskripsi: {$project['description']}\n\n"
            . "Hasil Task:\n" . implode("\n\n", $summaryParts);

        $res = GeminiService::generate(
            [['role' => 'user', 'parts' => [['text' => $prompt]]]],
            $manager['system_instruction'] ?? 'Anda adalah AI Manager.',
            $manager['gemini_model'] ?? null,
            ['user_id' => (int) $user['id'], 'employee_id' => $manager ? (int) $manager['id'] : null, 'project_id' => $projectId]
        );

        if (!$res['ok']) {
            Response::error($res['error'] ?? 'Gagal mengevaluasi proyek.', 502);
        }

        WorkspaceService::writeProjectFile(
            $projectId,
            'executive_report.md',
            "# Laporan Akhir Proyek: {$project['name']}\n\n" . $res['text'],
            null,
            $manager ? (int) $manager['id'] : null,
            (int) $user['id']
        );

        ActivityLogger::log('manager_report_generated', "AI Manager membuat laporan akhir untuk proyek '{$project['name']}'.", (int) $user['id'], $manager ? (int) $manager['id'] : null, $projectId);
        Response::ok(['report' => $res['text']], 'Laporan akhir AI Manager selesai.');
    }

    /**
     * POST /api/manager/projects/:id/run-workflow
     * Memasukkan semua task Pending dalam proyek ke antrean eksekusi sekuensial,
     * melewati task yang masih menunggu approval.
     */
    public static function runWorkflow(array $params): void
    {
        $user = Auth::requireAuth();
        $projectId = (int) ($params['id'] ?? 0);
        $pdo = Database::connection();

        $pStmt = $pdo->prepare('SELECT id, name FROM projects WHERE id = ? AND deleted_at IS NULL LIMIT 1');
        $pStmt->execute([$projectId]);
        $project = $pStmt->fetch();
        if (!$project) {
            Response::error('Proyek tidak ditemukan.', 404);
        }

        $tStmt = $pdo->prepare(
            "SELECT t.id, t.title, t.assigned_employee_id
             FROM tasks t
             WHERE t.project_id = ? AND t.status = 'Pending' AND t.deleted_at IS NULL
             ORDER BY t.step_order ASC, t.id ASC"
        );
        $tStmt->execute([$projectId]);
        $pendingTasks = $tStmt->fetchAll();

        $queuedIds = [];
        $skippedApproval = [];

        foreach ($pendingTasks as $t) {
            $tid = (int) $t['id'];
            if (empty($t['assigned_employee_id'])) {
                continue;
            }
            $appStmt = $pdo->prepare("SELECT id FROM approval_requests WHERE task_id = ? AND status = 'Pending' LIMIT 1");
            $appStmt->execute([$tid]);
            if ($appStmt->fetchColumn()) {
                $skippedApproval[] = $tid;
                continue;
            }
            TaskRunnerService::enqueueOrStart($tid, (int) $user['id'], true);
            $queuedIds[] = $tid;
        }

        ActivityLogger::log('workflow_started', "Workflow proyek '{$project['name']}' dijalankan (" . count($queuedIds) . " task masuk antrean).", (int) $user['id'], null, $projectId);

        Response::ok([
            'project_id' => $projectId,
            'queued_task_ids' => $queuedIds,
            'skipped_approval_ids' => $skippedApproval,
        ], count($queuedIds) > 0
            ? count($queuedIds) . ' task masuk antrean eksekusi sekuensial.'
            : 'Tidak ada task Pending yang siap dijalankan.');
    }
}
