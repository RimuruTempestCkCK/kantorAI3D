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

    public static function models(): void
    {
        Auth::requireAuth();
        $list = GeminiService::listModels();
        Response::ok([
            'default_model' => GeminiService::defaultModel(),
            'source' => $list['source'],
            'models' => $list['models'],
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
                $val = $key === 'default_gemini_model'
                    ? Validator::requireString($data, 'default_gemini_model', 2, 80)
                    : (string) $data[$key];
                $stmt->execute([$val, $key]);
            }
        }

        if (!empty($data['apply_to_all_employees']) && array_key_exists('default_gemini_model', $data)) {
            $newModel = Validator::requireString($data, 'default_gemini_model', 2, 80);
            $pdo->prepare('UPDATE ai_employees SET gemini_model = ? WHERE deleted_at IS NULL')->execute([$newModel]);
            ActivityLogger::log('settings_updated', "Model default diubah ke {$newModel} dan diterapkan ke semua AI Employee.", (int) $user['id']);
            Response::ok(['default_model' => $newModel, 'applied_to_all' => true], 'Model default disimpan & diterapkan ke semua agent.');
        }

        ActivityLogger::log('settings_updated', 'Pengaturan aplikasi diperbarui.', (int) $user['id']);
        Response::ok(['default_model' => GeminiService::defaultModel()], 'Pengaturan disimpan.');
    }

    public static function testGemini(): void
    {
        Auth::requireAuth();
        $data = Request::json();
        $model = Validator::optionalString($data, 'model', 80);
        $res = GeminiService::testConnection($model);
        if (!$res['ok']) {
            Response::error($res['error'] ?? 'Koneksi Gemini gagal.', 502);
        }
        Response::ok([
            'reply' => $res['text'],
            'model' => $model ?: GeminiService::defaultModel(),
            'latency_ms' => $res['latency_ms'],
            'tokens' => $res['total_tokens'],
        ], 'Koneksi Gemini API berhasil!');
    }
}
