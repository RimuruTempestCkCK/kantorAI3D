<?php
declare(strict_types=1);

/**
 * GeminiService — Google Gemini API client with automatic model fallback.
 *
 * When a model returns HTTP 429 (quota exceeded), 503 (overload), or 404
 * (model unavailable), the service marks it on cooldown and retries with
 * the next available model in the fallback chain automatically.
 * No manual model switching required.
 */
final class GeminiService
{
    private const BASE_URL = 'https://generativelanguage.googleapis.com/v1beta';

    /**
     * Ordered fallback chain: first = most capable, last = lightest.
     * Automatically filtered against models currently on cooldown.
     */
    private const FALLBACK_CHAIN = [
        'gemini-2.5-pro',
        'gemini-2.5-flash',
        'gemini-2.5-flash-lite',
        'gemini-2.0-flash',
        'gemini-flash-latest',
        'gemini-1.5-flash',
        'gemini-1.5-flash-8b',
    ];

    // ─── Public API ────────────────────────────────────────────────────────────

    public static function isConfigured(): bool
    {
        $key = Config::get('GEMINI_API_KEY', '');
        return $key !== null && $key !== '' && $key !== 'your_gemini_api_key_here';
    }

    public static function defaultModel(): string
    {
        try {
            $pdo = Database::connection();
            $val = $pdo->query("SELECT setting_value FROM app_settings WHERE setting_key = 'default_gemini_model' LIMIT 1")->fetchColumn();
            if (is_string($val) && trim($val) !== '') {
                return trim($val);
            }
        } catch (Throwable) {
            // Fall back to .env when DB unavailable
        }
        return Config::get('GEMINI_MODEL', 'gemini-2.5-flash') ?: 'gemini-2.5-flash';
    }

    /**
     * Curated preset model list (shown in Settings when API listing fails).
     *
     * @return array<int, array{id:string, name:string}>
     */
    public static function presetModels(): array
    {
        return [
            ['id' => 'gemini-2.5-pro',        'name' => 'Gemini 2.5 Pro'],
            ['id' => 'gemini-2.5-flash',       'name' => 'Gemini 2.5 Flash'],
            ['id' => 'gemini-2.5-flash-lite',  'name' => 'Gemini 2.5 Flash Lite'],
            ['id' => 'gemini-2.0-flash',       'name' => 'Gemini 2.0 Flash'],
            ['id' => 'gemini-flash-latest',    'name' => 'Gemini Flash Latest'],
            ['id' => 'gemini-1.5-flash',       'name' => 'Gemini 1.5 Flash'],
            ['id' => 'gemini-1.5-flash-8b',    'name' => 'Gemini 1.5 Flash 8B'],
        ];
    }

    /**
     * Fetch available generateContent models from the Gemini API with preset fallback.
     *
     * @return array{source:string, models:array<int, array{id:string, name:string}>}
     */
    public static function listModels(): array
    {
        $presets = self::presetModels();
        if (!self::isConfigured()) {
            return ['source' => 'preset', 'models' => $presets];
        }

        $apiKey = (string) Config::get('GEMINI_API_KEY', '');
        $ch = curl_init(self::BASE_URL . '/models?pageSize=100');
        $curlOpts = [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_HTTPHEADER     => ['x-goog-api-key: ' . $apiKey],
            CURLOPT_TIMEOUT        => 12,
            CURLOPT_CONNECTTIMEOUT => 6,
            CURLOPT_IPRESOLVE      => CURL_IPRESOLVE_V4,
        ];
        $caInfo = self::resolveCaInfo();
        if ($caInfo !== null) {
            $curlOpts[CURLOPT_CAINFO] = $caInfo;
        }
        curl_setopt_array($ch, $curlOpts);

        $body     = curl_exec($ch);
        $httpCode = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);

        if ($body === false || $httpCode < 200 || $httpCode >= 300) {
            return ['source' => 'preset', 'models' => $presets];
        }

        $decoded   = json_decode($body, true);
        $rawModels = $decoded['models'] ?? null;
        if (!is_array($rawModels)) {
            return ['source' => 'preset', 'models' => $presets];
        }

        $models = [];
        foreach ($rawModels as $m) {
            $methods = $m['supportedGenerationMethods'] ?? [];
            if (!is_array($methods) || !in_array('generateContent', $methods, true)) {
                continue;
            }
            $rawName = (string) ($m['name'] ?? '');
            $id      = str_starts_with($rawName, 'models/') ? substr($rawName, 7) : $rawName;
            if ($id === '') {
                continue;
            }
            $models[] = [
                'id'   => $id,
                'name' => (string) ($m['displayName'] ?? $id),
            ];
        }

        return $models ? ['source' => 'api', 'models' => $models]
                       : ['source' => 'preset', 'models' => $presets];
    }

    /**
     * Call Gemini generateContent with automatic model fallback on 429/503/404.
     *
     * @param array       $contents         Gemini contents array
     * @param string|null $systemInstruction
     * @param string|null $model            Preferred model (falls back automatically)
     * @param array       $options          temperature, json, user_id, employee_id, project_id, task_id
     * @return array{ok:bool, text:string, model_used:string, raw:array|null,
     *               prompt_tokens:int, completion_tokens:int, total_tokens:int,
     *               latency_ms:int, error:string|null}
     */
    public static function generate(
        array $contents,
        ?string $systemInstruction = null,
        ?string $model = null,
        array $options = []
    ): array {
        if (!self::isConfigured()) {
            return self::failResult(
                'GEMINI_API_KEY belum dikonfigurasi di backend/.env.',
                'none',
                0
            );
        }

        $apiKey    = (string) Config::get('GEMINI_API_KEY', '');
        $preferred = $model ?: self::defaultModel();
        $timeout   = max(10, Config::int('GEMINI_TIMEOUT', 45));
        @set_time_limit(max(60, $timeout + 30));

        $payload = [
            'contents'         => $contents,
            'generationConfig' => ['temperature' => $options['temperature'] ?? 0.7],
        ];
        if (!empty($options['json'])) {
            $payload['generationConfig']['responseMimeType'] = 'application/json';
        }
        if ($systemInstruction !== null && trim($systemInstruction) !== '') {
            $payload['systemInstruction'] = ['parts' => [['text' => $systemInstruction]]];
        }

        $jsonBody    = json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        $candidates  = self::buildCandidateList($preferred);
        $lastError   = 'Tidak ada model Gemini yang tersedia.';
        $totalStart  = microtime(true);

        foreach ($candidates as $targetModel) {
            $url   = self::BASE_URL . '/models/' . rawurlencode($targetModel) . ':generateContent';
            $start = microtime(true);

            $ch = curl_init($url);
            $curlOpts = [
                CURLOPT_POST           => true,
                CURLOPT_RETURNTRANSFER => true,
                CURLOPT_HTTPHEADER     => [
                    'Content-Type: application/json',
                    'x-goog-api-key: ' . $apiKey,
                ],
                CURLOPT_POSTFIELDS     => $jsonBody,
                CURLOPT_TIMEOUT        => $timeout,
                CURLOPT_CONNECTTIMEOUT => 10,
                CURLOPT_IPRESOLVE      => CURL_IPRESOLVE_V4,
            ];
            $caInfo = self::resolveCaInfo();
            if ($caInfo !== null) {
                $curlOpts[CURLOPT_CAINFO] = $caInfo;
            }
            curl_setopt_array($ch, $curlOpts);

            $responseBody = curl_exec($ch);
            $curlErr      = curl_error($ch);
            $httpCode     = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
            curl_close($ch);

            $latencyMs = (int) round((microtime(true) - $start) * 1000);

            // Network error — do not try next model, it's a connectivity issue
            if ($responseBody === false || $curlErr !== '') {
                $lastError = 'Koneksi ke Gemini gagal: ' . $curlErr;
                self::logUsage($targetModel, 0, 0, 0, $latencyMs, 'error', $lastError, $options);
                return self::failResult($lastError, $targetModel, $latencyMs);
            }

            $decoded = json_decode($responseBody, true);

            // ── Success ──────────────────────────────────────────────────────
            if ($httpCode >= 200 && $httpCode < 300 && is_array($decoded)) {
                $text = self::extractText($decoded);
                if ($text === '') {
                    $lastError = 'Gemini mengembalikan respons kosong atau terblokir safety filter.';
                    self::logUsage($targetModel, 0, 0, 0, $latencyMs, 'error', $lastError, $options);
                    return self::failResult($lastError, $targetModel, $latencyMs);
                }

                $usage           = $decoded['usageMetadata'] ?? [];
                $promptTokens    = (int) ($usage['promptTokenCount']     ?? 0);
                $completionTokens= (int) ($usage['candidatesTokenCount'] ?? 0);
                $totalTokens     = (int) ($usage['totalTokenCount']      ?? ($promptTokens + $completionTokens));

                // Model berhasil — hapus cooldown jika ada, persist sebagai active model
                self::clearModelCooldown($targetModel);
                self::persistActiveModel($targetModel, $preferred);
                self::logUsage($targetModel, $promptTokens, $completionTokens, $totalTokens, $latencyMs, 'success', null, $options);

                return [
                    'ok'               => true,
                    'text'             => $text,
                    'model_used'       => $targetModel,
                    'raw'              => $decoded,
                    'prompt_tokens'    => $promptTokens,
                    'completion_tokens'=> $completionTokens,
                    'total_tokens'     => $totalTokens,
                    'latency_ms'       => $latencyMs,
                    'error'            => null,
                ];
            }

            // ── Error — decide whether to auto-switch ────────────────────────
            $apiMsg    = $decoded['error']['message'] ?? ('HTTP ' . $httpCode);
            $lastError = 'Gemini API Error (' . $httpCode . '): ' . $apiMsg;
            self::logUsage($targetModel, 0, 0, 0, $latencyMs, 'error', $lastError, $options);

            if ($httpCode === 429 || $httpCode === 503) {
                // Quota / overload: cooldown then try next model
                $cooldownSec = self::parseRetryAfterSeconds($apiMsg, 600);
                self::markModelCooldown($targetModel, $cooldownSec);
                continue; // ← auto-switch
            }

            if ($httpCode === 404) {
                // Model tidak ada: set cooldown panjang lalu coba berikutnya
                self::markModelCooldown($targetModel, 86400);
                continue; // ← auto-switch
            }

            // 4xx lainnya (401, 400, dll) — langsung kembalikan error, bukan salah model
            return self::failResult($lastError, $targetModel, $latencyMs);
        }

        // Semua kandidat gagal
        $totalLatency = (int) round((microtime(true) - $totalStart) * 1000);
        $finalError   = 'Semua model Gemini sedang habis kuota atau tidak tersedia. '
                      . 'Error terakhir: ' . $lastError;
        return self::failResult($finalError, 'none', $totalLatency);
    }

    /**
     * Generate structured JSON plan from Gemini with fallback.
     */
    public static function generateJsonPlan(
        string $prompt,
        string $systemInstruction,
        ?string $model = null,
        array $options = []
    ): array {
        $options['json']        = true;
        $options['temperature'] = $options['temperature'] ?? 0.3;

        $res = self::generate(
            [['role' => 'user', 'parts' => [['text' => $prompt]]]],
            $systemInstruction,
            $model,
            $options
        );

        if (!$res['ok']) {
            return ['ok' => false, 'plan' => null, 'error' => $res['error'], 'raw_text' => ''];
        }

        $text   = trim($res['text']);
        $parsed = json_decode($text, true);

        if (!is_array($parsed)) {
            if (preg_match('/```(?:json)?\s*(\{[\s\S]*\})\s*```/i', $text, $m)) {
                $parsed = json_decode($m[1], true);
            } elseif (preg_match('/(\{[\s\S]*\})/', $text, $m)) {
                $parsed = json_decode($m[1], true);
            }
        }

        if (!is_array($parsed) || empty($parsed['tasks']) || !is_array($parsed['tasks'])) {
            return [
                'ok'       => false,
                'plan'     => null,
                'error'    => 'Format JSON rencana AI Manager tidak valid.',
                'raw_text' => $text,
            ];
        }

        return ['ok' => true, 'plan' => $parsed, 'error' => null, 'raw_text' => $text];
    }

    public static function testConnection(?string $model = null): array
    {
        return self::generate(
            [['role' => 'user', 'parts' => [['text' => 'Balas singkat: Koneksi Gemini AI Office aktif.']]]],
            'Anda adalah asisten tes koneksi.',
            $model,
            ['temperature' => 0.1]
        );
    }

    // ─── Auto-switch helpers ───────────────────────────────────────────────────

    /**
     * Build ordered list of candidate models starting from the preferred model.
     * Models currently on cooldown are skipped.
     *
     * @return string[]
     */
    private static function buildCandidateList(string $preferred): array
    {
        $chain   = self::FALLBACK_CHAIN;
        $ordered = [$preferred];
        foreach ($chain as $m) {
            if ($m !== $preferred) {
                $ordered[] = $m;
            }
        }

        $cooled = self::getCooldownModels();
        $result = [];
        foreach ($ordered as $m) {
            if (!in_array($m, $cooled, true)) {
                $result[] = $m;
            }
        }

        // If every model is on cooldown, try them anyway (cooldowns may be stale)
        return $result ?: $ordered;
    }

    /**
     * Mark a model as on cooldown for $seconds seconds (stored in SQLite app_settings).
     */
    private static function markModelCooldown(string $model, int $seconds): void
    {
        try {
            $until = time() + $seconds;
            $pdo   = Database::connection();
            $key   = 'model_cooldown_' . $model;
            $pdo->prepare(
                "INSERT INTO app_settings (setting_key, setting_value, description)
                 VALUES (?, ?, 'Auto cooldown — model quota/overload')
                 ON CONFLICT(setting_key) DO UPDATE SET setting_value = excluded.setting_value"
            )->execute([$key, (string) $until]);
        } catch (Throwable) {
            // Non-fatal
        }
    }

    /**
     * Remove a model from cooldown (call on successful response).
     */
    private static function clearModelCooldown(string $model): void
    {
        try {
            $pdo = Database::connection();
            $pdo->prepare("DELETE FROM app_settings WHERE setting_key = ?")->execute(['model_cooldown_' . $model]);
        } catch (Throwable) {
        }
    }

    /**
     * Return list of model IDs whose cooldown has not yet expired.
     *
     * @return string[]
     */
    private static function getCooldownModels(): array
    {
        try {
            $pdo  = Database::connection();
            $rows = $pdo->query("SELECT setting_key, setting_value FROM app_settings WHERE setting_key LIKE 'model_cooldown_%'")->fetchAll();
            $now  = time();
            $cooled = [];
            foreach ($rows as $row) {
                $until = (int) $row['setting_value'];
                if ($until > $now) {
                    $cooled[] = str_replace('model_cooldown_', '', $row['setting_key']);
                } else {
                    // Expired — clean up
                    $pdo->prepare("DELETE FROM app_settings WHERE setting_key = ?")->execute([$row['setting_key']]);
                }
            }
            return $cooled;
        } catch (Throwable) {
            return [];
        }
    }

    /**
     * When a different model is actually used due to auto-switch, persist it
     * as the AI employee's active model so the UI reflects the switch.
     */
    private static function persistActiveModel(string $usedModel, string $preferredModel): void
    {
        if ($usedModel === $preferredModel) {
            return;
        }
        try {
            $pdo = Database::connection();
            // Update the employee if one is driving this request (best-effort)
            // The caller may also read 'model_used' from the response to show in UI.
            $pdo->prepare(
                "INSERT INTO app_settings (setting_key, setting_value, description)
                 VALUES ('active_model_override', ?, 'Model yang sedang dipakai karena auto-switch kuota')
                 ON CONFLICT(setting_key) DO UPDATE SET setting_value = excluded.setting_value"
            )->execute([$usedModel]);
        } catch (Throwable) {
        }
    }

    /**
     * Parse the Gemini 429 error message for a "retry in Xs" hint.
     * Returns $default if the message does not contain a parseable duration.
     */
    private static function parseRetryAfterSeconds(string $msg, int $default): int
    {
        // "Please retry in 5m26.527384011s"
        if (preg_match('/retry in\s+(?:(\d+)m)?(?:([\d.]+)s)?/i', $msg, $m)) {
            $sec = (int) round(
                ((int) ($m[1] ?? 0)) * 60 + (float) ($m[2] ?? 0)
            );
            return max(30, $sec + 5); // small buffer
        }
        return $default;
    }

    // ─── Internal helpers ──────────────────────────────────────────────────────

    private static function resolveCaInfo(): ?string
    {
        if (ini_get('curl.cainfo')) {
            return null;
        }
        foreach ([
            Config::get('CURL_CAINFO', ''),
            'C:/xampp/apache/bin/curl-ca-bundle.crt',
            'C:/xampp/perl/vendor/lib/Mozilla/CA/cacert.pem',
        ] as $ca) {
            if ($ca !== '' && is_file($ca)) {
                return $ca;
            }
        }
        return null;
    }

    private static function extractText(array $decoded): string
    {
        $parts = $decoded['candidates'][0]['content']['parts'] ?? [];
        if (!is_array($parts)) {
            return '';
        }
        $out = [];
        foreach ($parts as $part) {
            if (isset($part['text']) && is_string($part['text'])) {
                $out[] = $part['text'];
            }
        }
        return trim(implode("\n", $out));
    }

    private static function failResult(string $error, string $modelUsed, int $latencyMs): array
    {
        return [
            'ok'               => false,
            'text'             => '',
            'model_used'       => $modelUsed,
            'raw'              => null,
            'prompt_tokens'    => 0,
            'completion_tokens'=> 0,
            'total_tokens'     => 0,
            'latency_ms'       => $latencyMs,
            'error'            => $error,
        ];
    }

    private static function logUsage(
        string $model,
        int $promptTokens,
        int $completionTokens,
        int $totalTokens,
        int $latencyMs,
        string $status,
        ?string $errorMessage,
        array $options
    ): void {
        try {
            $pdo = Database::connection();
            $pdo->prepare(
                'INSERT INTO ai_usage_logs
                 (user_id, employee_id, project_id, task_id, model,
                  prompt_tokens, completion_tokens, total_tokens, latency_ms, status, error_message)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
            )->execute([
                $options['user_id']     ?? null,
                $options['employee_id'] ?? null,
                $options['project_id']  ?? null,
                $options['task_id']     ?? null,
                $model,
                $promptTokens,
                $completionTokens,
                $totalTokens,
                $latencyMs,
                $status,
                $errorMessage ? mb_substr($errorMessage, 0, 1000) : null,
            ]);
        } catch (Throwable) {
            // Never break request flow if usage logging fails
        }
    }
}
