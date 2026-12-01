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

        // Snapshot file project sebelum Hermes berjalan (untuk deteksi perubahan)
        $projectRoot = realpath(dirname(__DIR__, 2)) ?: dirname(__DIR__, 2);
        $boundaryPrompt = "BATASAN WORKSPACE & KEAMANAN:\n"
            . "- Root project Anda adalah: {$projectRoot}\n"
            . "- Gunakan tool file dan terminal hanya di dalam direktori project di atas.\n"
            . "- Jangan membaca, menulis, atau mengubah file di luar direktori project.\n"
            . "- Jangan menjalankan perintah destruktif (mis. rm -rf, del /f /s, format, git push, git reset --hard, DROP TABLE) tanpa persetujuan eksplisit.\n"
            . "- Jangan mengklaim file dibuat atau diubah kecuali Anda benar-benar menulisnya ke disk.";
        $systemPrompt = ContextService::buildSystemPrompt($emp, $boundaryPrompt);
        $snapshotBefore = self::snapshotProjectFiles($projectRoot);

        // Execute exclusively via Hermes Agent CLI (separated from GeminiService so tasks never run twice)
        $res = HermesService::executeTask(
            $userPrompt,
            $systemPrompt,
            [
                'user_id'     => (int) $user['id'],
                'employee_id' => $empId,
                'project_id'  => $projectId,
                'task_id'     => $id,
                'working_dir' => $projectRoot,
            ]
        );

        // Snapshot sesudah — deteksi file yang dibuat/diubah/dihapus
        $snapshotAfter = self::snapshotProjectFiles($projectRoot);
        $fileChanges   = self::diffSnapshots($snapshotBefore, $snapshotAfter);
        $changeSummary = self::buildChangeSummary($fileChanges);
        $terminalRuns  = $res['terminal_runs'] ?? [];
        $terminalSummary = self::buildTerminalSummary($terminalRuns);

        if (!$res['ok']) {
            $errDetail = (string) ($res['error'] ?? 'Eksekusi Hermes gagal.');
            if ($terminalSummary !== '') {
                $errDetail .= "\n\n" . $terminalSummary;
            }
            if ($changeSummary !== '') {
                $errDetail .= "\n\n" . $changeSummary;
            }
            $pdo->prepare("UPDATE tasks SET status = 'Failed', error_message = ? WHERE id = ?")->execute([mb_substr($errDetail, 0, 4000), $id]);
            $pdo->prepare("UPDATE ai_employees SET status = 'error', current_task_label = ? WHERE id = ?")->execute(['Gagal: ' . mb_substr((string) $res['error'], 0, 120), $empId]);
            ActivityLogger::log('ai_execution_failed', "Task '{$task['title']}' gagal (Hermes): {$res['error']}", (int) $user['id'], $empId, $projectId, $id);
            Response::error($res['error'] ?? 'Eksekusi Hermes gagal.', 502);
        }

        $outputText = $res['text'];

        // Gabungkan ringkasan perintah terminal & perubahan file ke output jika ada
        if ($terminalSummary !== '') {
            $outputText .= "\n\n---\n\n" . $terminalSummary;
        }
        if ($changeSummary !== '') {
            $outputText .= "\n\n---\n\n" . $changeSummary;
        }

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

        // Buka semua file yang dibuat/diubah di VS Code sekaligus jika code CLI tersedia
        $vscodeOpened = [];
        if (!empty($fileChanges['created']) || !empty($fileChanges['modified'])) {
            $codePath = self::resolveVsCodeCli();
            if ($codePath !== null) {
                $filesToOpen = array_values(array_unique(array_merge($fileChanges['created'], $fileChanges['modified'])));
                $absPaths = [];
                $relOpened = [];
                foreach ($filesToOpen as $relPath) {
                    $absPath = $projectRoot . DIRECTORY_SEPARATOR . $relPath;
                    if (is_file($absPath)) {
                        $absPaths[] = $absPath;
                        $relOpened[] = $relPath;
                    }
                }
                if (!empty($absPaths)) {
                    $launch = self::launchVsCodeFiles($codePath, $absPaths);
                    if ($launch['ok']) {
                        $vscodeOpened = $relOpened;
                    }
                }
            }
        }

        Response::ok([
            'task_id'          => $id,
            'status'           => 'Completed',
            'output_result'    => $outputText,
            'executor'         => 'hermes',
            'model_used'       => $res['model_used'],
            'session_id'       => $res['session_id'],
            'tokens'           => $res['total_tokens'],
            'latency_ms'       => $res['latency_ms'],
            'file_changes'     => $fileChanges,
            'terminal_runs'    => $terminalRuns,
            'vscode_available' => self::resolveVsCodeCli() !== null,
            'vscode_opened'    => $vscodeOpened,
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

    // ─── File snapshot helpers ─────────────────────────────────────────────────

    /**
     * Snapshot relatif path => mtime|size untuk file project yang relevan.
     * Mengabaikan node_modules, .git, storage/logs, dan artefak build.
     * @return array<string, string>
     */
    private static function snapshotProjectFiles(string $root): array
    {
        $skip = ['node_modules', '.git', 'storage' . DIRECTORY_SEPARATOR . 'logs', 'storage' . DIRECTORY_SEPARATOR . 'ai_office.sqlite', '.playwright-mcp', 'tsconfig.tsbuildinfo'];
        $map  = [];
        try {
            $it = new RecursiveIteratorIterator(
                new RecursiveCallbackFilterIterator(
                    new RecursiveDirectoryIterator($root, FilesystemIterator::SKIP_DOTS | FilesystemIterator::UNIX_PATHS),
                    function (\SplFileInfo $f) use ($root, $skip): bool {
                        $rel = ltrim(str_replace(str_replace('\\', '/', $root), '', str_replace('\\', '/', $f->getPathname())), '/');
                        foreach ($skip as $s) {
                            if (str_starts_with($rel, str_replace('\\', '/', $s))) {
                                return false;
                            }
                        }
                        return true;
                    }
                ),
                RecursiveIteratorIterator::LEAVES_ONLY
            );
            foreach ($it as $f) {
                /** @var \SplFileInfo $f */
                $rel = ltrim(str_replace(str_replace('\\', '/', $root), '', str_replace('\\', '/', $f->getPathname())), '/');
                $map[$rel] = $f->getMTime() . '|' . $f->getSize();
            }
        } catch (Throwable) {}
        return $map;
    }

    /**
     * @param array<string,string> $before
     * @param array<string,string> $after
     * @return array{created:string[], modified:string[], deleted:string[]}
     */
    private static function diffSnapshots(array $before, array $after): array
    {
        $created  = [];
        $modified = [];
        $deleted  = [];
        foreach ($after as $path => $sig) {
            if (!isset($before[$path])) {
                $created[] = $path;
            } elseif ($before[$path] !== $sig) {
                $modified[] = $path;
            }
        }
        foreach (array_keys($before) as $path) {
            if (!isset($after[$path])) {
                $deleted[] = $path;
            }
        }
        return ['created' => $created, 'modified' => $modified, 'deleted' => $deleted];
    }

    public static function openVsCode(array $params): void
    {
        Auth::requireAuth();
        $data = Request::json();
        $relPath = ltrim(str_replace(['\\', "\0"], ['/', ''], trim((string) ($data['path'] ?? ''))), '/');
        if ($relPath === '' || str_contains($relPath, '..')) {
            Response::error('Path file tidak valid.', 422);
        }

        $projectRoot = realpath(dirname(__DIR__, 2)) ?: dirname(__DIR__, 2);
        $absPath = realpath($projectRoot . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, $relPath));
        if ($absPath === false || !str_starts_with($absPath, $projectRoot) || !is_file($absPath)) {
            Response::error('File tidak ditemukan di dalam direktori project.', 404);
        }

        $codePath = self::resolveVsCodeCli();
        if ($codePath === null) {
            Response::error('VS Code CLI (code) tidak tersedia di environment ini.', 503);
        }

        $launch = self::launchVsCodeFiles($codePath, [$absPath]);
        if (!$launch['ok']) {
            Response::error('Gagal membuka file di VS Code: ' . $launch['error'], 500);
        }

        Response::ok(['opened' => $relPath], "File {$relPath} dibuka di VS Code.");
    }

    /**
     * Jalankan `code -r <file1> <file2> ...` sekaligus secara aman meski path mengandung spasi (Windows).
     *
     * @param string[] $absPaths
     * @return array{ok:bool, error:string}
     */
    private static function launchVsCodeFiles(string $codePath, array $absPaths): array
    {
        if (empty($absPaths)) {
            return ['ok' => true, 'error' => ''];
        }
        $cmd = array_merge([$codePath, '-r'], array_values($absPaths));
        $proc = @proc_open(
            $cmd,
            [0 => ['pipe', 'r'], 1 => ['pipe', 'w'], 2 => ['pipe', 'w']],
            $pipes
        );
        if (!is_resource($proc)) {
            return ['ok' => false, 'error' => 'proc_open gagal menjalankan VS Code CLI.'];
        }
        fclose($pipes[0]);
        $stdout = stream_get_contents($pipes[1]);
        $stderr = stream_get_contents($pipes[2]);
        fclose($pipes[1]);
        fclose($pipes[2]);
        $exit = proc_close($proc);
        if ($exit !== 0) {
            $msg = trim((string) $stderr) ?: trim((string) $stdout) ?: "exit code {$exit}";
            return ['ok' => false, 'error' => $msg];
        }
        return ['ok' => true, 'error' => ''];
    }

    /** Bangun blok Markdown ringkasan perintah terminal yang dijalankan Hermes. */
    private static function buildTerminalSummary(array $terminalRuns): string
    {
        if (empty($terminalRuns)) {
            return '';
        }
        $lines = ['## 💻 Ringkasan Perintah Terminal', ''];
        foreach ($terminalRuns as $i => $run) {
            $cmd = trim((string) ($run['command'] ?? ''));
            $exit = (int) ($run['exit_code'] ?? 0);
            $dur = (int) ($run['duration_ms'] ?? 0);
            $status = ($run['is_error'] ?? false) ? "❌ Gagal (exit {$exit})" : "✅ Sukses (exit {$exit})";
            $lines[] = ($i + 1) . ". `{$cmd}` — {$status} ({$dur} ms)";
            $out = trim((string) ($run['output'] ?? ''));
            if ($out !== '') {
                $snippet = mb_substr($out, 0, 800);
                $lines[] = "```text\n{$snippet}\n```";
            }
            if (!empty($run['error'])) {
                $lines[] = "> Error: " . mb_substr((string) $run['error'], 0, 300);
            }
        }
        return implode("\n", $lines);
    }

    /** Bangun blok Markdown ringkasan perubahan file. */
    private static function buildChangeSummary(array $fileChanges): string
    {
        $lines = [];
        if (!empty($fileChanges['created'])) {
            $lines[] = '### 📄 File Dibuat';
            foreach ($fileChanges['created'] as $p) {
                $lines[] = "- `{$p}`";
            }
        }
        if (!empty($fileChanges['modified'])) {
            $lines[] = '### ✏️ File Diubah';
            foreach ($fileChanges['modified'] as $p) {
                $lines[] = "- `{$p}`";
            }
        }
        if (!empty($fileChanges['deleted'])) {
            $lines[] = '### 🗑️ File Dihapus';
            foreach ($fileChanges['deleted'] as $p) {
                $lines[] = "- `{$p}`";
            }
        }
        if (empty($lines)) {
            return '';
        }
        return "## 📂 Ringkasan Perubahan File\n\n" . implode("\n", $lines);
    }

    /**
     * Cari executable `code` VS Code CLI di lingkungan Windows.
     * Hanya mengizinkan path di instalasi resmi VS Code atau PATH system.
     */
    private static function resolveVsCodeCli(): ?string
    {
        $candidates = [];
        $local = getenv('LOCALAPPDATA') ?: '';
        if ($local !== '') {
            $candidates[] = $local . '\Programs\Microsoft VS Code\bin\code.cmd';
            $candidates[] = $local . '\Programs\Microsoft VS Code\bin\code';
        }
        foreach ($candidates as $c) {
            if (is_file($c)) {
                return $c;
            }
        }
        // Fallback: cek PATH
        $output = [];
        @exec('where.exe code 2>NUL', $output);
        if (!empty($output[0]) && is_file(trim($output[0]))) {
            return trim($output[0]);
        }
        return null;
    }
}
