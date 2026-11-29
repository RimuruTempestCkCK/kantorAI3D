<?php
declare(strict_types=1);

final class EmployeeController
{
    public static function index(): void
    {
        Auth::requireAuth();
        $pdo = Database::connection();

        $rows = $pdo->query(
            "SELECT e.*,
                    (SELECT COUNT(*) FROM tasks t WHERE t.assigned_employee_id = e.id AND t.deleted_at IS NULL AND t.status IN ('Pending','Planning','In Progress')) AS active_tasks_count,
                    (SELECT COUNT(*) FROM ai_usage_logs u WHERE u.employee_id = e.id) AS ai_calls_count
             FROM ai_employees e
             WHERE e.deleted_at IS NULL
             ORDER BY e.is_manager DESC, e.id ASC"
        )->fetchAll();

        foreach ($rows as &$r) {
            $r['avatar_config'] = $r['avatar_config'] ? json_decode($r['avatar_config'], true) : [];
            $r['skills'] = $r['skills'] ? json_decode($r['skills'], true) : [];
            $toolStmt = $pdo->prepare('SELECT tool_name, tool_description, is_enabled, requires_approval FROM ai_employee_tools WHERE employee_id = ?');
            $toolStmt->execute([(int) $r['id']]);
            $r['tools'] = $toolStmt->fetchAll();
        }

        Response::ok($rows);
    }

    public static function create(): void
    {
        $user = Auth::requireAuth();
        $data = Request::json();

        $name = Validator::requireString($data, 'name', 2, 100);
        $roleTitle = Validator::requireString($data, 'role_title', 2, 100);
        $department = Validator::optionalString($data, 'department', 80) ?? 'Operations';
        $description = Validator::optionalString($data, 'description', 2000) ?? "AI Employee spesialis {$roleTitle}.";
        $systemInstruction = Validator::optionalString($data, 'system_instruction', 8000)
            ?? "Anda adalah {$name} ({$roleTitle}) di Kantor AI. Kerjakan tugas sesuai spesialisasi Anda dengan rapi, akurat, dan terstruktur dalam Bahasa Indonesia.";
        $geminiModel = Validator::optionalString($data, 'gemini_model', 80) ?? GeminiService::defaultModel();

        $pdo = Database::connection();
        $usedSlots = $pdo->query('SELECT desk_slot FROM ai_employees WHERE deleted_at IS NULL')->fetchAll(PDO::FETCH_COLUMN);
        $availableSlot = null;
        foreach ([0, 1, 2, 3, 4, 5, 6, 8, 9] as $slot) {
            if (!in_array($slot, array_map('intval', $usedSlots), true)) {
                $availableSlot = $slot;
                break;
            }
        }
        if ($availableSlot === null) {
            Response::error('Semua meja kantor sudah terisi (maksimal 10 meja).', 422);
        }

        $slug = strtolower(preg_replace('/[^a-zA-Z0-9]+/', '-', $name)) . '-' . substr((string) time(), -4);
        $skins = ['#f0b27a', '#8d5a3b', '#e0a47c', '#f6d3b0'];
        $shirts = ['#e8527a', '#2ecc8f', '#4aa8e8', '#8e5be8'];
        $idx = count($usedSlots);
        $avatar = json_encode([
            'skin' => $data['avatar_config']['skin'] ?? $skins[$idx % 4],
            'hair' => $data['avatar_config']['hair'] ?? '#222222',
            'shirt' => $data['avatar_config']['shirt'] ?? $shirts[$idx % 4],
        ]);
        $skills = json_encode(is_array($data['skills'] ?? null) ? $data['skills'] : [$roleTitle]);

        $stmt = $pdo->prepare(
            'INSERT INTO ai_employees (slug, name, role_title, department, avatar_config, desk_slot, description, system_instruction, skills, gemini_model, is_manager, is_active, status, current_task_label)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 1, ?, ?)'
        );
        $stmt->execute([$slug, $name, $roleTitle, $department, $avatar, $availableSlot, $description, $systemInstruction, $skills, $geminiModel, 'idle', 'Siap bekerja']);
        $id = (int) $pdo->lastInsertId();

        ActivityLogger::log('employee_created', "AI Employee {$name} ({$roleTitle}) bergabung ke kantor.", (int) $user['id'], $id);
        Response::created(['id' => $id], 'AI Employee berhasil ditambahkan.');
    }

    public static function update(array $params): void
    {
        $user = Auth::requireAuth();
        $id = (int) ($params['id'] ?? 0);
        $data = Request::json();

        $pdo = Database::connection();
        $stmt = $pdo->prepare('SELECT * FROM ai_employees WHERE id = ? AND deleted_at IS NULL LIMIT 1');
        $stmt->execute([$id]);
        $emp = $stmt->fetch();
        if (!$emp) {
            Response::error('AI Employee tidak ditemukan.', 404);
        }

        $name = isset($data['name']) ? Validator::requireString($data, 'name', 2, 100) : $emp['name'];
        $roleTitle = isset($data['role_title']) ? Validator::requireString($data, 'role_title', 2, 100) : $emp['role_title'];
        $status = isset($data['status'])
            ? Validator::enum((string) $data['status'], ['idle', 'working', 'waiting', 'resting', 'error'], 'status')
            : $emp['status'];
        $model = isset($data['gemini_model']) ? Validator::requireString($data, 'gemini_model', 2, 80) : $emp['gemini_model'];
        $taskLabel = array_key_exists('current_task_label', $data) ? Validator::optionalString($data, 'current_task_label', 255) : $emp['current_task_label'];
        $systemInstruction = isset($data['system_instruction']) ? Validator::requireString($data, 'system_instruction', 5, 10000) : $emp['system_instruction'];
        $isActive = isset($data['is_active']) ? ((int) (bool) $data['is_active']) : (int) $emp['is_active'];

        // Skills — array of non-empty strings, max 20 items, each max 80 chars
        if (array_key_exists('skills', $data)) {
            $rawSkills = is_array($data['skills']) ? $data['skills'] : [];
            $cleanSkills = array_values(array_filter(
                array_map(fn($s) => mb_substr(trim((string) $s), 0, 80), $rawSkills),
                fn($s) => $s !== ''
            ));
            $skills = json_encode(array_slice($cleanSkills, 0, 20));
        } else {
            $skills = $emp['skills'];
        }

        $upd = $pdo->prepare(
            'UPDATE ai_employees SET name = ?, role_title = ?, status = ?, gemini_model = ?, current_task_label = ?, system_instruction = ?, is_active = ?, skills = ? WHERE id = ?'
        );
        $upd->execute([$name, $roleTitle, $status, $model, $taskLabel, $systemInstruction, $isActive, $skills, $id]);

        ActivityLogger::log('employee_updated', "Konfigurasi AI Employee {$name} diperbarui.", (int) $user['id'], $id);
        Response::ok(['id' => $id], 'AI Employee diperbarui.');
    }

    public static function delete(array $params): void
    {
        $user = Auth::requireAuth();
        $id = (int) ($params['id'] ?? 0);

        $pdo = Database::connection();
        $stmt = $pdo->prepare('SELECT id, name, is_manager FROM ai_employees WHERE id = ? AND deleted_at IS NULL LIMIT 1');
        $stmt->execute([$id]);
        $emp = $stmt->fetch();
        if (!$emp) {
            Response::error('AI Employee tidak ditemukan.', 404);
        }
        if ((int) $emp['is_manager'] === 1) {
            Response::error('AI Manager tidak dapat dihapus.', 422);
        }

        $pdo->prepare('UPDATE ai_employees SET deleted_at = CURRENT_TIMESTAMP, is_active = 0 WHERE id = ?')->execute([$id]);
        ActivityLogger::log('employee_deleted', "AI Employee {$emp['name']} dinonaktifkan dari kantor.", (int) $user['id'], $id);
        Response::ok(null, 'AI Employee dihapus.');
    }

    /**
     * Let an individual AI Employee participate in a human-like team discussion,
     * ask clarifying questions about requirements, and respond to Boss/teammates.
     */
    public static function think(array $params): void
    {
        $user = Auth::requireAuth();
        RateLimiter::check('ai_exec', 120, 60);
        $id = (int) ($params['id'] ?? 0);
        $data = Request::json();
        $instruction = Validator::requireString($data, 'instruction', 2, 5000);
        $mode = (string) ($data['mode'] ?? 'initial');
        $history = is_array($data['history'] ?? null) ? $data['history'] : [];

        $pdo = Database::connection();
        $stmt = $pdo->prepare('SELECT * FROM ai_employees WHERE id = ? AND deleted_at IS NULL LIMIT 1');
        $stmt->execute([$id]);
        $emp = $stmt->fetch();
        if (!$emp) {
            Response::error('AI Employee tidak ditemukan.', 404);
        }

        $pdo->prepare("UPDATE ai_employees SET status = 'working', current_task_label = ? WHERE id = ?")
            ->execute(['Berdiskusi...', $id]);

        // Format recent team discussion so this employee can react like a human colleague
        $threadLines = [];
        foreach (array_slice($history, -14) as $msg) {
            if (!is_array($msg) || empty($msg['text'])) {
                continue;
            }
            $sender = (string) ($msg['sender'] ?? 'Rekan');
            $role = (string) ($msg['role'] ?? '');
            $label = $role !== '' ? "{$sender} ({$role})" : $sender;
            $threadLines[] = "- {$label}: " . mb_substr((string) $msg['text'], 0, 500);
        }
        $threadBlock = $threadLines ? ("Percakapan tim sejauh ini:\n" . implode("\n", $threadLines) . "\n\n") : '';

        $sysPrompt = ContextService::buildSystemPrompt($emp,
            "GAYA BICARA: Berbicaralah seperti rekan kerja manusia di ruang meeting kantor (hangat, natural, santai tapi profesional, Bahasa Indonesia sehari-hari). Jangan kaku seperti laporan robot."
            . "\nPERAN ANDA: {$emp['name']} — {$emp['role_title']}."
            . "\nTUGAS DISKUSI:"
            . ($mode === 'initial'
                ? "\n1. Tanggapi instruksi singkat dari Bos sesuai keahlian Anda.\n2. Tanyakan 1-2 pertanyaan konkret tentang kebutuhan/kejelasan yang Anda perlukan dari Bos atau rekan tim lain agar bisa bekerja dengan tepat."
                : "\n1. Tanggapi jawaban Bos atau pendapat rekan tim lain (sebut nama mereka jika relevan).\n2. Diskusikan kebutuhan teknis/desain/bisnis dari sudut pandang peran Anda dan tanyakan jika masih ada yang perlu disepakati.")
            . "\nATURAN PANJANG: Maksimal 3-4 kalimat singkat atau 2-3 poin ringkas."
        );

        $prompt = "Topik / Instruksi Bos:\n\"{$instruction}\"\n\n{$threadBlock}"
            . "Sekarang giliran Anda ({$emp['name']} - {$emp['role_title']}) berbicara di diskusi tim:";

        $result = GeminiService::generate(
            [['role' => 'user', 'parts' => [['text' => $prompt]]]],
            $sysPrompt,
            $emp['gemini_model'] ?? null,
            [
                'user_id' => (int) $user['id'],
                'employee_id' => $id,
                'temperature' => 0.85,
            ]
        );

        if (!$result['ok']) {
            $pdo->prepare("UPDATE ai_employees SET status = 'error', current_task_label = 'Gagal merespons' WHERE id = ?")
                ->execute([$id]);
            Response::error($result['error'] ?? 'AI Employee gagal merespons.', 502);
        }

        $pdo->prepare("UPDATE ai_employees SET status = 'idle', current_task_label = 'Aktif berdiskusi', tasks_completed = tasks_completed + 1 WHERE id = ?")
            ->execute([$id]);

        ActivityLogger::log('employee_thought', "{$emp['name']} ({$emp['role_title']}) menyampaikan pendapat di diskusi tim.", (int) $user['id'], $id);

        Response::ok([
            'employee_id' => $id,
            'name' => $emp['name'],
            'role_title' => $emp['role_title'],
            'output' => $result['text'],
            'total_tokens' => $result['total_tokens'],
            'latency_ms' => $result['latency_ms'],
        ]);
    }
}
