<?php
declare(strict_types=1);

final class ActivityController
{
    public static function index(): void
    {
        Auth::requireAuth();
        $pdo = Database::connection();
        $limit = max(10, min(200, (int) Request::query('limit', 80)));
        $type = Request::query('type');

        $sql = "SELECT a.*, u.name AS user_name, e.name AS employee_name, p.name AS project_name
                FROM activity_logs a
                LEFT JOIN users u ON u.id = a.user_id
                LEFT JOIN ai_employees e ON e.id = a.employee_id
                LEFT JOIN projects p ON p.id = a.project_id
                WHERE 1=1";
        $params = [];
        if ($type && $type !== 'all') {
            $sql .= ' AND a.activity_type = ?';
            $params[] = $type;
        }
        $sql .= " ORDER BY a.id DESC LIMIT {$limit}";

        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);
        Response::ok($stmt->fetchAll());
    }
}

final class SettingsController
{
    public static function index(): void
    {
        Auth::requireAuth();
        $pdo = Database::connection();
        $rows = $pdo->query('SELECT setting_key, setting_value, description FROM app_settings')->fetchAll();
        $map = [];
        foreach ($rows as $r) {
            $map[$r['setting_key']] = $r;
        }
        Response::ok([
            'settings' => $map,
            'gemini_configured' => GeminiService::isConfigured(),
            'gemini_model' => GeminiService::defaultModel(),
            'app_env' => Config::get('APP_ENV', 'development'),
        ]);
    }

    public static function update(): void
    {
        $user = Auth::requireAuth();
        $data = Request::json();
        $pdo = Database::connection();

        $allowed = ['office_name', 'default_gemini_model', 'max_chat_context_messages', 'allow_auto_workspace_save'];
        $stmt = $pdo->prepare('UPDATE app_settings SET setting_value = ? WHERE setting_key = ?');
        foreach ($allowed as $key) {
            if (array_key_exists($key, $data)) {
                $stmt->execute([(string) $data[$key], $key]);
            }
        }
        ActivityLogger::log('settings_updated', 'Pengaturan aplikasi diperbarui.', (int) $user['id']);
        Response::ok(null, 'Pengaturan disimpan.');
    }

    public static function testGemini(): void
    {
        Auth::requireAuth();
        $res = GeminiService::testConnection();
        if (!$res['ok']) {
            Response::error($res['error'] ?? 'Koneksi Gemini gagal.', 502);
        }
        Response::ok([
            'reply' => $res['text'],
            'model' => GeminiService::defaultModel(),
            'latency_ms' => $res['latency_ms'],
            'tokens' => $res['total_tokens'],
        ], 'Koneksi Gemini API berhasil!');
    }
}
