<?php
declare(strict_types=1);

/**
 * TaskRunnerService — Menjalankan task Hermes secara asynchronous di background
 * (tanpa memblokir single-threaded PHP dev server) dengan antrean sekuensial
 * agar tidak terjadi konflik file antar proses Hermes.
 */
final class TaskRunnerService
{
    /**
     * Masukkan task ke antrean atau langsung jalankan di background worker.
     *
     * @return array{task_id:int, status:string, queued:bool}
     */
    public static function enqueueOrStart(int $taskId, int $userId, bool $autoQa = true): array
    {
        $pdo = Database::connection();

        $tStmt = $pdo->prepare('SELECT * FROM tasks WHERE id = ? AND deleted_at IS NULL LIMIT 1');
        $tStmt->execute([$taskId]);
        $task = $tStmt->fetch();
        if (!$task) {
            throw new RuntimeException('Task tidak ditemukan.');
        }

        // Cek apakah ada worker background lain yang benar-benar aktif berjalan
        $otherRunningId = self::findActiveWorkerTaskId($pdo, $taskId);

        StudioService::updateRunMeta($taskId, [
            'task_id' => $taskId,
            'user_id' => $userId,
            'auto_qa' => $autoQa,
            'queued_at' => date('c'),
            'state' => $otherRunningId ? 'queued' : 'starting',
            'error' => null,
        ]);

        $pdo->prepare("UPDATE tasks SET status = 'Queued', completed_at = NULL, error_message = NULL WHERE id = ?")
            ->execute([$taskId]);

        $empId = $task['assigned_employee_id'] ? (int) $task['assigned_employee_id'] : null;
        $projId = $task['project_id'] ? (int) $task['project_id'] : null;
        ActivityLogger::log('task_queued', "Task '{$task['title']}' masuk antrean eksekusi.", $userId, $empId, $projId, $taskId);

        if ($otherRunningId) {
            return ['task_id' => $taskId, 'status' => 'Queued', 'queued' => true];
        }

        self::spawnWorker($taskId, $userId);
        return ['task_id' => $taskId, 'status' => 'Queued', 'queued' => false];
    }

    /**
     * Jalankan worker PHP CLI di background tanpa memblokir HTTP response.
     */
    public static function spawnWorker(int $taskId, int $userId): void
    {
        $root = StudioService::projectRoot();
        $worker = $root . DIRECTORY_SEPARATOR . 'app' . DIRECTORY_SEPARATOR . 'scripts' . DIRECTORY_SEPARATOR . 'run_task_worker.php';
        $logFile = StudioService::runsDir() . DIRECTORY_SEPARATOR . "worker_{$taskId}.log";

        if (PHP_OS_FAMILY === 'Windows') {
            $phpBin = self::resolvePhpCli();
            $cmd = 'start /B "" "' . $phpBin . '" ' . escapeshellarg($worker) . ' ' . $taskId . ' ' . $userId
                 . ' > ' . escapeshellarg($logFile) . ' 2>&1';
            $handle = @popen($cmd, 'r');
            if (is_resource($handle)) {
                @pclose($handle);
            }
        } else {
            $cmd = escapeshellarg(PHP_BINARY) . ' ' . escapeshellarg($worker) . ' ' . $taskId . ' ' . $userId
                 . ' > ' . escapeshellarg($logFile) . ' 2>&1 &';
            @exec($cmd);
        }
    }

    /**
     * Eksekusi aktual di dalam worker CLI background.
     */
    public static function runInWorker(int $taskId, int $userId): void
    {
        $pdo = Database::connection();
        $pid = function_exists('getmypid') ? (int) getmypid() : 0;

        $stmt = $pdo->prepare('SELECT * FROM tasks WHERE id = ? AND deleted_at IS NULL LIMIT 1');
        $stmt->execute([$taskId]);
        $task = $stmt->fetch();
        if (!$task || $task['status'] === 'Cancelled') {
            self::triggerNextQueued($userId);
            return;
        }

        $empId = $task['assigned_employee_id'] ? (int) $task['assigned_employee_id'] : null;
        if ($empId === null) {
            $pdo->prepare("UPDATE tasks SET status = 'Failed', error_message = ? WHERE id = ?")
                ->execute(['Task belum memiliki AI Employee yang ditugaskan.', $taskId]);
            self::triggerNextQueued($userId);
            return;
        }

        $eStmt = $pdo->prepare('SELECT * FROM ai_employees WHERE id = ? AND deleted_at IS NULL LIMIT 1');
        $eStmt->execute([$empId]);
        $emp = $eStmt->fetch();
        if (!$emp) {
            $pdo->prepare("UPDATE tasks SET status = 'Failed', error_message = ? WHERE id = ?")
                ->execute(['AI Employee tidak ditemukan.', $taskId]);
            self::triggerNextQueued($userId);
            return;
        }

        $projectId = $task['project_id'] ? (int) $task['project_id'] : null;
        $meta = StudioService::loadRunMeta($taskId) ?? [];
        $autoQa = array_key_exists('auto_qa', $meta) ? (bool) $meta['auto_qa'] : true;

        // Tandai In Progress + agent working
        $pdo->prepare("UPDATE tasks SET status = 'In Progress', started_at = CURRENT_TIMESTAMP, completed_at = NULL, error_message = NULL WHERE id = ?")
            ->execute([$taskId]);
        $pdo->prepare("UPDATE ai_employees SET status = 'working', current_task_label = ? WHERE id = ?")
            ->execute([mb_substr($task['title'], 0, 200), $empId]);
        ActivityLogger::log('ai_execution_started', "{$emp['name']} mulai mengerjakan task '{$task['title']}'.", $userId, $empId, $projectId, $taskId);

        StudioService::updateRunMeta($taskId, [
            'pid' => $pid,
            'state' => 'running',
            'started_at' => date('c'),
            'employee_id' => $empId,
            'employee_name' => $emp['name'],
        ]);

        // Bangun prompt & batasan keamanan
        $contextBlock = ContextService::buildContext($task['title'] . ' ' . ($task['description'] ?? ''), $projectId);
        $prevOutputsBlock = '';
        if ($projectId !== null) {
            $prevStmt = $pdo->prepare(
                "SELECT title, output_result FROM tasks
                 WHERE project_id = ? AND id != ? AND status = 'Completed' AND output_result IS NOT NULL
                 ORDER BY step_order ASC, id ASC LIMIT 4"
            );
            $prevStmt->execute([$projectId, $taskId]);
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

        $projectRoot = StudioService::projectRoot();
        $boundaryPrompt = "BATASAN WORKSPACE & KEAMANAN:\n"
            . "- Root project Anda adalah: {$projectRoot}\n"
            . "- Gunakan tool file dan terminal hanya di dalam direktori project di atas.\n"
            . "- Jangan membaca, menulis, atau mengubah file di luar direktori project.\n"
            . "- Jangan menjalankan perintah destruktif (mis. rm -rf, del /f /s, format, git push, git reset --hard, DROP TABLE) tanpa persetujuan eksplisit.\n"
            . "- Jangan mengklaim file dibuat atau diubah kecuali Anda benar-benar menulisnya ke disk.";
        $systemPrompt = ContextService::buildSystemPrompt($emp, $boundaryPrompt);

        // Snapshot sebelum Hermes berjalan (metadata + isi file yang sudah ada untuk Diff Viewer)
        $snapshotBefore = TaskController::snapshotProjectFiles($projectRoot);
        $beforeContents = StudioService::captureFileContents($projectRoot, array_keys($snapshotBefore));

        $res = HermesService::executeTask(
            $userPrompt,
            $systemPrompt,
            [
                'user_id' => $userId,
                'employee_id' => $empId,
                'project_id' => $projectId,
                'task_id' => $taskId,
                'working_dir' => $projectRoot,
            ]
        );

        // Cek apakah task dibatalkan saat berjalan
        $chkStmt = $pdo->prepare('SELECT status FROM tasks WHERE id = ? LIMIT 1');
        $chkStmt->execute([$taskId]);
        if ($chkStmt->fetchColumn() === 'Cancelled') {
            $pdo->prepare("UPDATE ai_employees SET status = 'idle', current_task_label = 'Dibatalkan' WHERE id = ?")->execute([$empId]);
            StudioService::updateRunMeta($taskId, ['state' => 'cancelled', 'finished_at' => date('c')]);
            self::triggerNextQueued($userId);
            return;
        }

        $snapshotAfter = TaskController::snapshotProjectFiles($projectRoot);
        $fileChanges = TaskController::diffSnapshots($snapshotBefore, $snapshotAfter);
        $changedRelPaths = array_values(array_unique(array_merge($fileChanges['created'], $fileChanges['modified'])));
        $afterContents = StudioService::captureFileContents($projectRoot, $changedRelPaths);
        $readFiles = StudioService::extractReadFiles($res['tool_calls'] ?? [], $projectRoot);
        $terminalRuns = $res['terminal_runs'] ?? [];

        // Catat aktivitas file & terminal aktual
        foreach ($readFiles as $rf) {
            ActivityLogger::log('hermes_file_read', "{$emp['name']} membaca file `{$rf}`.", $userId, $empId, $projectId, $taskId);
        }
        foreach ($terminalRuns as $tr) {
            $cmdLabel = mb_substr((string) ($tr['command'] ?? ''), 0, 120);
            ActivityLogger::log('hermes_terminal_run', "{$emp['name']} menjalankan `{$cmdLabel}` (exit {$tr['exit_code']}).", $userId, $empId, $projectId, $taskId);
        }
        foreach ($fileChanges['created'] as $cf) {
            ActivityLogger::log('file_created', "File baru dibuat: `{$cf}`.", $userId, $empId, $projectId, $taskId);
        }
        foreach ($fileChanges['modified'] as $mf) {
            ActivityLogger::log('file_modified', "File dimodifikasi: `{$mf}`.", $userId, $empId, $projectId, $taskId);
        }

        // Simpan before_contents hanya untuk file yang berubah/dibaca agar JSON tetap ringkas
        $relevantBefore = [];
        foreach (array_unique(array_merge($changedRelPaths, $fileChanges['deleted'], $readFiles)) as $rp) {
            if (isset($beforeContents[$rp])) {
                $relevantBefore[$rp] = $beforeContents[$rp];
            }
        }

        $terminalSummary = TaskController::buildTerminalSummary($terminalRuns);
        $changeSummary = TaskController::buildChangeSummary($fileChanges);

        if (!$res['ok']) {
            $errDetail = (string) ($res['error'] ?? 'Eksekusi Hermes gagal.');
            if ($terminalSummary !== '') {
                $errDetail .= "\n\n" . $terminalSummary;
            }
            if ($changeSummary !== '') {
                $errDetail .= "\n\n" . $changeSummary;
            }
            self::runInTransaction($pdo, static function () use ($pdo, $errDetail, $taskId, $res, $empId): void {
                $pdo->prepare("UPDATE tasks SET status = 'Failed', error_message = ? WHERE id = ?")
                    ->execute([mb_substr($errDetail, 0, 4000), $taskId]);
                $pdo->prepare("UPDATE ai_employees SET status = 'error', current_task_label = ? WHERE id = ?")
                    ->execute(['Gagal: ' . mb_substr((string) $res['error'], 0, 120), $empId]);
            });
            ActivityLogger::log('ai_execution_failed', "Task '{$task['title']}' gagal (Hermes): {$res['error']}", $userId, $empId, $projectId, $taskId);

            StudioService::updateRunMeta($taskId, [
                'state' => 'failed',
                'finished_at' => date('c'),
                'error' => $res['error'],
                'read_files' => $readFiles,
                'file_changes' => $fileChanges,
                'before_contents' => $relevantBefore,
                'after_contents' => $afterContents,
                'terminal_runs' => $terminalRuns,
                'session_id' => $res['session_id'] ?? null,
                'model_used' => $res['model_used'] ?? null,
                'latency_ms' => $res['latency_ms'] ?? 0,
            ]);

            self::triggerNextQueued($userId);
            return;
        }

        // Auto QA oleh Bima (jika ada file PHP/frontend berubah dan auto_qa aktif)
        $qaResult = ['ran' => false, 'ok' => true, 'checks' => [], 'summary_md' => ''];
        if ($autoQa && (!empty($fileChanges['created']) || !empty($fileChanges['modified']))) {
            $bimaStmt = $pdo->query("SELECT id, name FROM ai_employees WHERE slug = 'ai-qa-engineer' AND deleted_at IS NULL LIMIT 1");
            $bima = $bimaStmt ? $bimaStmt->fetch() : null;
            $bimaId = $bima ? (int) $bima['id'] : null;

            if ($bimaId !== null) {
                $pdo->prepare("UPDATE ai_employees SET status = 'reviewing', current_task_label = ? WHERE id = ?")
                    ->execute(['QA: ' . mb_substr($task['title'], 0, 140), $bimaId]);
            }
            ActivityLogger::log('qa_started', "Auto QA dimulai untuk task '{$task['title']}'.", $userId, $bimaId ?? $empId, $projectId, $taskId);

            $qaResult = StudioService::runAutoQa($projectRoot, $fileChanges);

            if ($qaResult['ran']) {
                $qaEvent = $qaResult['ok'] ? 'qa_passed' : 'qa_failed';
                $qaDesc = $qaResult['ok']
                    ? "Auto QA lulus untuk task '{$task['title']}'."
                    : "Auto QA gagal untuk task '{$task['title']}'.";
                ActivityLogger::log($qaEvent, $qaDesc, $userId, $bimaId ?? $empId, $projectId, $taskId);
            }

            if ($bimaId !== null && $bimaId !== $empId) {
                $pdo->prepare("UPDATE ai_employees SET status = 'idle', current_task_label = 'Selesai QA' WHERE id = ?")
                    ->execute([$bimaId]);
            }
        }

        $outputText = $res['text'];
        if ($terminalSummary !== '') {
            $outputText .= "\n\n---\n\n" . $terminalSummary;
        }
        if ($changeSummary !== '') {
            $outputText .= "\n\n---\n\n" . $changeSummary;
        }
        if (!empty($qaResult['summary_md'])) {
            $outputText .= "\n\n---\n\n" . $qaResult['summary_md'];
        }

        // Jika Auto QA gagal, task tidak boleh diklaim Completed
        if ($qaResult['ran'] && !$qaResult['ok']) {
            $qaErr = "Pemeriksaan Auto QA gagal:\n\n" . $qaResult['summary_md'];
            self::runInTransaction($pdo, static function () use ($pdo, $outputText, $qaErr, $taskId, $empId): void {
                $pdo->prepare("UPDATE tasks SET status = 'Failed', output_result = ?, error_message = ? WHERE id = ?")
                    ->execute([$outputText, mb_substr($qaErr, 0, 4000), $taskId]);
                $pdo->prepare("UPDATE ai_employees SET status = 'error', current_task_label = 'QA Gagal' WHERE id = ?")
                    ->execute([$empId]);
            });
            ActivityLogger::log('ai_execution_failed', "Task '{$task['title']}' gagal pada tahap Auto QA.", $userId, $empId, $projectId, $taskId);

            StudioService::updateRunMeta($taskId, [
                'state' => 'failed',
                'finished_at' => date('c'),
                'error' => 'Auto QA gagal.',
                'read_files' => $readFiles,
                'file_changes' => $fileChanges,
                'before_contents' => $relevantBefore,
                'after_contents' => $afterContents,
                'terminal_runs' => $terminalRuns,
                'qa_result' => $qaResult,
                'session_id' => $res['session_id'] ?? null,
                'model_used' => $res['model_used'] ?? null,
                'latency_ms' => $res['latency_ms'] ?? 0,
            ]);

            // Auto-Fix Feedback Loop terbatas (maks 1x percobaan perbaikan otomatis)
            $fixAttempt = (int) ($meta['qa_fix_attempt'] ?? 0);
            if ($fixAttempt < 1) {
                $fixTitle = mb_substr('[Auto-Fix QA] ' . $task['title'], 0, 220);
                $fixDesc = "Task sebelumnya (#{$taskId}) gagal pada pemeriksaan Auto QA.\n\n"
                    . "Perbaiki error berikut tanpa merusak fitur yang sudah ada:\n\n"
                    . mb_substr($qaResult['summary_md'], 0, 2500);
                $insFix = $pdo->prepare(
                    'INSERT INTO tasks (project_id, parent_task_id, title, description, assigned_employee_id, created_by_user_id, created_by_manager, step_order, priority, status, input_data)
                     VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?)'
                );
                $insFix->execute([
                    $projectId,
                    $taskId,
                    $fixTitle,
                    $fixDesc,
                    $empId,
                    $userId,
                    ((int) ($task['step_order'] ?? 1)) + 1,
                    $task['priority'] ?? 'High',
                    'Pending',
                    $task['input_data'] ?? null,
                ]);
                $fixTaskId = (int) $pdo->lastInsertId();
                StudioService::saveRunMeta($fixTaskId, [
                    'task_id' => $fixTaskId,
                    'user_id' => $userId,
                    'auto_qa' => true,
                    'qa_fix_attempt' => $fixAttempt + 1,
                    'parent_task_id' => $taskId,
                    'state' => 'queued',
                ]);
                ActivityLogger::log('qa_auto_fix_triggered', "Auto-fix QA dibuat (#{$fixTaskId}) untuk memperbaiki task #{$taskId}.", $userId, $empId, $projectId, $fixTaskId);
                self::enqueueOrStart($fixTaskId, $userId, true);
                return;
            }

            self::triggerNextQueued($userId);
            return;
        }

        // Berhasil Completed
        self::runInTransaction($pdo, static function () use ($pdo, $outputText, $taskId, $empId): void {
            $pdo->prepare("UPDATE tasks SET status = 'Completed', output_result = ?, completed_at = CURRENT_TIMESTAMP WHERE id = ?")
                ->execute([$outputText, $taskId]);
            $pdo->prepare("UPDATE ai_employees SET status = 'idle', current_task_label = 'Selesai mengerjakan task', tasks_completed = tasks_completed + 1 WHERE id = ?")
                ->execute([$empId]);
        });

        $verStmt = $pdo->prepare('SELECT COALESCE(MAX(version), 0) + 1 FROM task_outputs WHERE task_id = ?');
        $verStmt->execute([$taskId]);
        $nextVer = (int) $verStmt->fetchColumn();
        $pdo->prepare('INSERT INTO task_outputs (task_id, employee_id, output_type, title, content, version) VALUES (?, ?, ?, ?, ?, ?)')
            ->execute([$taskId, $empId, 'markdown', $task['title'], $outputText, $nextVer]);

        if ($projectId !== null) {
            ProjectController::recalculateProgress($pdo, $projectId);
            try {
                $slugName = preg_replace('/[^a-zA-Z0-9_-]+/', '_', strtolower($task['title']));
                WorkspaceService::writeProjectFile(
                    $projectId,
                    "task_{$taskId}_{$slugName}.md",
                    "# {$task['title']}\n\nDikerjakan oleh: {$emp['name']} ({$emp['role_title']})\n\n---\n\n{$outputText}",
                    $taskId,
                    $empId,
                    $userId
                );
            } catch (Throwable) {
                // Non-fatal
            }
        }

        ActivityLogger::log('ai_execution_completed', "{$emp['name']} menyelesaikan task '{$task['title']}' via Hermes.", $userId, $empId, $projectId, $taskId);

        // Buka semua file yang dibuat/diubah sekaligus di VS Code jika tersedia
        $vscodeOpened = [];
        if (!empty($changedRelPaths)) {
            $codePath = TaskController::resolveVsCodeCli();
            if ($codePath !== null) {
                $absPaths = [];
                $relOpened = [];
                foreach ($changedRelPaths as $relPath) {
                    $absPath = $projectRoot . DIRECTORY_SEPARATOR . $relPath;
                    if (is_file($absPath)) {
                        $absPaths[] = $absPath;
                        $relOpened[] = $relPath;
                    }
                }
                if (!empty($absPaths)) {
                    $launch = TaskController::launchVsCodeFiles($codePath, $absPaths);
                    if ($launch['ok']) {
                        $vscodeOpened = $relOpened;
                    }
                }
            }
        }

        StudioService::updateRunMeta($taskId, [
            'state' => 'completed',
            'finished_at' => date('c'),
            'read_files' => $readFiles,
            'file_changes' => $fileChanges,
            'before_contents' => $relevantBefore,
            'after_contents' => $afterContents,
            'terminal_runs' => $terminalRuns,
            'qa_result' => $qaResult,
            'vscode_opened' => $vscodeOpened,
            'session_id' => $res['session_id'] ?? null,
            'model_used' => $res['model_used'] ?? null,
            'tokens' => $res['total_tokens'] ?? 0,
            'latency_ms' => $res['latency_ms'] ?? 0,
        ]);

        self::triggerNextQueued($userId);
    }

    private static function triggerNextQueued(int $userId): void
    {
        $pdo = Database::connection();
        $nextId = $pdo->query("SELECT id FROM tasks WHERE status = 'Queued' AND deleted_at IS NULL ORDER BY step_order ASC, id ASC LIMIT 1")->fetchColumn();
        if ($nextId) {
            self::spawnWorker((int) $nextId, $userId);
        }
    }

    private static function findActiveWorkerTaskId(\PDO $pdo, int $excludeTaskId): ?int
    {
        $stmt = $pdo->prepare("SELECT id FROM tasks WHERE status = 'In Progress' AND id != ? AND deleted_at IS NULL ORDER BY id DESC");
        $stmt->execute([$excludeTaskId]);
        foreach ($stmt->fetchAll(\PDO::FETCH_COLUMN) as $tid) {
            $id = (int) $tid;
            $meta = StudioService::loadRunMeta($id);
            if ($meta === null || ($meta['state'] ?? '') !== 'running') {
                continue;
            }
            $pid = (int) ($meta['pid'] ?? 0);
            if ($pid > 0 && self::isProcessAlive($pid)) {
                return $id;
            }
        }
        return null;
    }

    private static function isProcessAlive(int $pid): bool
    {
        if ($pid <= 0) {
            return false;
        }
        if (PHP_OS_FAMILY === 'Windows') {
            $out = [];
            @exec('tasklist /FI "PID eq ' . $pid . '" /NH 2>NUL', $out);
            foreach ($out as $line) {
                if (preg_match('/\b' . $pid . '\b/', $line)) {
                    return true;
                }
            }
            return false;
        }
        return @file_exists('/proc/' . $pid);
    }

    private static function runInTransaction(\PDO $pdo, callable $fn): void
    {
        $started = !$pdo->inTransaction();
        if ($started) {
            $pdo->beginTransaction();
        }
        try {
            $fn();
            if ($started && $pdo->inTransaction()) {
                $pdo->commit();
            }
        } catch (Throwable $e) {
            if ($started && $pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }
    }

    private static function resolvePhpCli(): string
    {
        if (defined('PHP_BINARY') && is_file(PHP_BINARY)) {
            return PHP_BINARY;
        }
        return 'php';
    }
}
