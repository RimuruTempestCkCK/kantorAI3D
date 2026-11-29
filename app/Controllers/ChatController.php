<?php
declare(strict_types=1);

final class ChatController
{
    public static function listConversations(): void
    {
        $user = Auth::requireAuth();
        $employeeId = Request::query('employee_id');
        $pdo = Database::connection();

        $sql = "SELECT c.*, e.name AS employee_name, e.role_title AS employee_role, e.slug AS employee_slug,
                       (SELECT COUNT(*) FROM messages m WHERE m.conversation_id = c.id) AS message_count
                FROM conversations c
                JOIN ai_employees e ON e.id = c.employee_id
                WHERE c.user_id = ? AND c.deleted_at IS NULL";
        $params = [(int) $user['id']];

        if ($employeeId) {
            $sql .= ' AND c.employee_id = ?';
            $params[] = (int) $employeeId;
        }
        $sql .= ' ORDER BY c.updated_at DESC';

        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);
        Response::ok($stmt->fetchAll());
    }

    public static function createConversation(): void
    {
        $user = Auth::requireAuth();
        $data = Request::json();
        $employeeId = (int) ($data['employee_id'] ?? 0);
        $projectId = !empty($data['project_id']) ? (int) $data['project_id'] : null;
        $title = Validator::optionalString($data, 'title', 200) ?? 'Percakapan Baru';

        $pdo = Database::connection();
        $eStmt = $pdo->prepare('SELECT id, name FROM ai_employees WHERE id = ? AND deleted_at IS NULL LIMIT 1');
        $eStmt->execute([$employeeId]);
        $emp = $eStmt->fetch();
        if (!$emp) {
            Response::error('AI Employee tidak ditemukan.', 404);
        }

        $stmt = $pdo->prepare('INSERT INTO conversations (user_id, employee_id, project_id, title) VALUES (?, ?, ?, ?)');
        $stmt->execute([(int) $user['id'], $employeeId, $projectId, $title]);
        $convId = (int) $pdo->lastInsertId();

        Response::created(['id' => $convId, 'title' => $title, 'employee_id' => $employeeId]);
    }

    public static function getMessages(array $params): void
    {
        $user = Auth::requireAuth();
        $convId = (int) ($params['id'] ?? 0);
        $pdo = Database::connection();

        $cStmt = $pdo->prepare('SELECT * FROM conversations WHERE id = ? AND user_id = ? AND deleted_at IS NULL LIMIT 1');
        $cStmt->execute([$convId, (int) $user['id']]);
        $conv = $cStmt->fetch();
        if (!$conv) {
            Response::error('Percakapan tidak ditemukan.', 404);
        }

        $mStmt = $pdo->prepare('SELECT * FROM messages WHERE conversation_id = ? ORDER BY id ASC');
        $mStmt->execute([$convId]);
        Response::ok(['conversation' => $conv, 'messages' => $mStmt->fetchAll()]);
    }

    public static function renameConversation(array $params): void
    {
        $user = Auth::requireAuth();
        $convId = (int) ($params['id'] ?? 0);
        $data = Request::json();
        $title = Validator::requireString($data, 'title', 1, 200);

        $pdo = Database::connection();
        $stmt = $pdo->prepare('UPDATE conversations SET title = ? WHERE id = ? AND user_id = ? AND deleted_at IS NULL');
        $stmt->execute([$title, $convId, (int) $user['id']]);
        Response::ok(['id' => $convId, 'title' => $title], 'Judul percakapan diperbarui.');
    }

    public static function deleteConversation(array $params): void
    {
        $user = Auth::requireAuth();
        $convId = (int) ($params['id'] ?? 0);
        $pdo = Database::connection();
        $pdo->prepare('UPDATE conversations SET deleted_at = CURRENT_TIMESTAMP WHERE id = ? AND user_id = ?')->execute([$convId, (int) $user['id']]);
        Response::ok(null, 'Percakapan dihapus.');
    }

    public static function sendMessage(array $params): void
    {
        $user = Auth::requireAuth();
        RateLimiter::check('ai_chat', 40, 60);
        $convId = (int) ($params['id'] ?? 0);
        $data = Request::json();
        $content = Validator::requireString($data, 'content', 1, 15000);

        $pdo = Database::connection();
        $cStmt = $pdo->prepare('SELECT * FROM conversations WHERE id = ? AND user_id = ? AND deleted_at IS NULL LIMIT 1');
        $cStmt->execute([$convId, (int) $user['id']]);
        $conv = $cStmt->fetch();
        if (!$conv) {
            Response::error('Percakapan tidak ditemukan.', 404);
        }

        $eStmt = $pdo->prepare('SELECT * FROM ai_employees WHERE id = ? AND deleted_at IS NULL LIMIT 1');
        $eStmt->execute([(int) $conv['employee_id']]);
        $emp = $eStmt->fetch();
        if (!$emp) {
            Response::error('AI Employee tidak ditemukan.', 404);
        }

        // Save user message
        $pdo->prepare('INSERT INTO messages (conversation_id, sender_type, content) VALUES (?, ?, ?)')
            ->execute([$convId, 'user', $content]);
        $userMsgId = (int) $pdo->lastInsertId();

        // Auto-title first message if still default
        if ($conv['title'] === 'Percakapan Baru') {
            $autoTitle = mb_substr($content, 0, 60);
            $pdo->prepare('UPDATE conversations SET title = ? WHERE id = ?')->execute([$autoTitle, $convId]);
        }

        // Bounded context management (last N messages from SQLite)
        $maxLimit = 12;
        $settingVal = $pdo->query("SELECT setting_value FROM app_settings WHERE setting_key = 'max_chat_context_messages' LIMIT 1")->fetchColumn();
        if ($settingVal !== false && is_numeric($settingVal)) {
            $maxLimit = max(4, min(30, (int) $settingVal));
        }

        $histStmt = $pdo->prepare("SELECT sender_type, content FROM messages WHERE conversation_id = ? ORDER BY id DESC LIMIT {$maxLimit}");
        $histStmt->execute([$convId]);
        $history = array_reverse($histStmt->fetchAll());

        $contents = [];
        foreach ($history as $msg) {
            if ($msg['sender_type'] === 'system') {
                continue;
            }
            $role = $msg['sender_type'] === 'assistant' ? 'model' : 'user';
            $contents[] = ['role' => $role, 'parts' => [['text' => $msg['content']]]];
        }

        $projectId = $conv['project_id'] ? (int) $conv['project_id'] : null;
        $extraContext = ContextService::buildContext($content, $projectId);
        $systemInstruction = $emp['system_instruction'];
        if ($extraContext !== '') {
            $systemInstruction .= "\n\n" . $extraContext;
        }

        $pdo->prepare("UPDATE ai_employees SET status = 'working', current_task_label = 'Membalas chat...' WHERE id = ?")
            ->execute([(int) $emp['id']]);

        $res = GeminiService::generate($contents, $systemInstruction, $emp['gemini_model'], [
            'user_id' => (int) $user['id'],
            'employee_id' => (int) $emp['id'],
            'project_id' => $projectId,
        ]);

        $pdo->prepare("UPDATE ai_employees SET status = 'idle', current_task_label = 'Siap membantu' WHERE id = ?")
            ->execute([(int) $emp['id']]);

        if (!$res['ok']) {
            Response::error($res['error'] ?? 'Gemini gagal merespons.', 502);
        }

        $pdo->prepare('INSERT INTO messages (conversation_id, sender_type, content, token_count) VALUES (?, ?, ?, ?)')
            ->execute([$convId, 'assistant', $res['text'], $res['completion_tokens']]);
        $aiMsgId = (int) $pdo->lastInsertId();

        $pdo->prepare('UPDATE conversations SET updated_at = CURRENT_TIMESTAMP WHERE id = ?')->execute([$convId]);

        Response::ok([
            'user_message' => ['id' => $userMsgId, 'sender_type' => 'user', 'content' => $content],
            'assistant_message' => [
                'id' => $aiMsgId,
                'sender_type' => 'assistant',
                'content' => $res['text'],
                'token_count' => $res['completion_tokens'],
            ],
            'latency_ms' => $res['latency_ms'],
        ]);
    }
}
