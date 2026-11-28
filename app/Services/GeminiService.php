<?php
declare(strict_types=1);

final class GeminiService
{
    private const BASE_URL = 'https://generativelanguage.googleapis.com/v1beta';

    public static function isConfigured(): bool
    {
        $key = Config::get('GEMINI_API_KEY', '');
        return $key !== null && $key !== '' && $key !== 'your_gemini_api_key_here';
    }

    public static function defaultModel(): string
    {
        return Config::get('GEMINI_MODEL', 'gemini-2.5-flash') ?: 'gemini-2.5-flash';
    }

    /**
     * Call Google Gemini generateContent API.
     *
     * @param array $contents Gemini contents array: [['role' => 'user'|'model', 'parts' => [['text' => '...']]]]
     * @param string|null $systemInstruction
     * @param string|null $model
     * @param array $options ['json' => bool, 'temperature' => float, 'user_id' => int|null, 'employee_id' => int|null, 'project_id' => int|null, 'task_id' => int|null]
     * @return array{ok:bool, text:string, raw:array|null, prompt_tokens:int, completion_tokens:int, total_tokens:int, latency_ms:int, error:string|null}
     */
    public static function generate(
        array $contents,
        ?string $systemInstruction = null,
        ?string $model = null,
        array $options = []
    ): array {
        if (!self::isConfigured()) {
            return [
                'ok' => false,
                'text' => '',
                'raw' => null,
                'prompt_tokens' => 0,
                'completion_tokens' => 0,
                'total_tokens' => 0,
                'latency_ms' => 0,
                'error' => 'GEMINI_API_KEY belum dikonfigurasi di backend/.env.',
            ];
        }

        $apiKey = (string) Config::get('GEMINI_API_KEY', '');
        $targetModel = $model ?: self::defaultModel();
        $timeout = max(10, Config::int('GEMINI_TIMEOUT', 45));
        @set_time_limit(max(60, $timeout + 20));

        $payload = [
            'contents' => $contents,
            'generationConfig' => [
                'temperature' => $options['temperature'] ?? 0.7,
            ],
        ];

        if (!empty($options['json'])) {
            $payload['generationConfig']['responseMimeType'] = 'application/json';
        }

        if ($systemInstruction !== null && trim($systemInstruction) !== '') {
            $payload['systemInstruction'] = [
                'parts' => [['text' => $systemInstruction]],
            ];
        }

        $url = self::BASE_URL . '/models/' . rawurlencode($targetModel) . ':generateContent';
        $jsonBody = json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);

        $attempts = 0;
        $maxAttempts = 1;
        $lastError = 'Unknown Gemini API error';
        $start = microtime(true);

        while ($attempts < $maxAttempts) {
            $attempts++;
            $ch = curl_init($url);
            $curlOpts = [
                CURLOPT_POST => true,
                CURLOPT_RETURNTRANSFER => true,
                CURLOPT_HTTPHEADER => [
                    'Content-Type: application/json',
                    'x-goog-api-key: ' . $apiKey,
                ],
                CURLOPT_POSTFIELDS => $jsonBody,
                CURLOPT_TIMEOUT => $timeout,
                CURLOPT_CONNECTTIMEOUT => 10,
                CURLOPT_IPRESOLVE => CURL_IPRESOLVE_V4,
            ];

            if (!ini_get('curl.cainfo')) {
                foreach ([
                    Config::get('CURL_CAINFO', ''),
                    'C:/xampp/apache/bin/curl-ca-bundle.crt',
                    'C:/xampp/perl/vendor/lib/Mozilla/CA/cacert.pem',
                ] as $caCandidate) {
                    if ($caCandidate !== '' && is_file($caCandidate)) {
                        $curlOpts[CURLOPT_CAINFO] = $caCandidate;
                        break;
                    }
                }
            }

            curl_setopt_array($ch, $curlOpts);

            $responseBody = curl_exec($ch);
            $curlErr = curl_error($ch);
            $httpCode = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
            curl_close($ch);

            $latencyMs = (int) round((microtime(true) - $start) * 1000);

            if ($responseBody === false || $curlErr !== '') {
                $lastError = 'Koneksi ke Gemini gagal: ' . $curlErr;
                if ($attempts < $maxAttempts) {
                    usleep(400000);
                    continue;
                }
                self::logUsage($targetModel, 0, 0, 0, $latencyMs, 'error', $lastError, $options);
                return self::failResult($lastError, $latencyMs);
            }

            $decoded = json_decode($responseBody, true);
            if ($httpCode >= 200 && $httpCode < 300 && is_array($decoded)) {
                $text = self::extractText($decoded);
                if ($text === '') {
                    $lastError = 'Gemini mengembalikan respons kosong atau terblokir filter keamanan.';
                    self::logUsage($targetModel, 0, 0, 0, $latencyMs, 'error', $lastError, $options);
                    return self::failResult($lastError, $latencyMs);
                }

                $usage = $decoded['usageMetadata'] ?? [];
                $promptTokens = (int) ($usage['promptTokenCount'] ?? 0);
                $completionTokens = (int) ($usage['candidatesTokenCount'] ?? 0);
                $totalTokens = (int) ($usage['totalTokenCount'] ?? ($promptTokens + $completionTokens));

                self::logUsage($targetModel, $promptTokens, $completionTokens, $totalTokens, $latencyMs, 'success', null, $options);

                return [
                    'ok' => true,
                    'text' => $text,
                    'raw' => $decoded,
                    'prompt_tokens' => $promptTokens,
                    'completion_tokens' => $completionTokens,
                    'total_tokens' => $totalTokens,
                    'latency_ms' => $latencyMs,
                    'error' => null,
                ];
            }

            $apiMsg = $decoded['error']['message'] ?? ('HTTP ' . $httpCode);
            $lastError = 'Gemini API Error (' . $httpCode . '): ' . $apiMsg;

            // Retry only on transient 429 / 5xx
            if (($httpCode === 429 || $httpCode >= 500) && $attempts < $maxAttempts) {
                usleep(500000);
                continue;
            }

            self::logUsage($targetModel, 0, 0, 0, $latencyMs, 'error', $lastError, $options);
            return self::failResult($lastError, $latencyMs);
        }

        return self::failResult($lastError, 0);
    }

    /**
     * Generate structured JSON from Gemini and validate it, with fallback extraction.
     */
    public static function generateJsonPlan(
        string $prompt,
        string $systemInstruction,
        ?string $model = null,
        array $options = []
    ): array {
        $options['json'] = true;
        $options['temperature'] = $options['temperature'] ?? 0.3;

        $res = self::generate([
            ['role' => 'user', 'parts' => [['text' => $prompt]]],
        ], $systemInstruction, $model, $options);

        if (!$res['ok']) {
            return ['ok' => false, 'plan' => null, 'error' => $res['error'], 'raw_text' => ''];
        }

        $text = trim($res['text']);
        $parsed = json_decode($text, true);

        // Fallback: strip markdown code fences if model wrapped JSON
        if (!is_array($parsed)) {
            if (preg_match('/```(?:json)?\s*(\{[\s\S]*\})\s*```/i', $text, $m)) {
                $parsed = json_decode($m[1], true);
            } elseif (preg_match('/(\{[\s\S]*\})/', $text, $m)) {
                $parsed = json_decode($m[1], true);
            }
        }

        if (!is_array($parsed) || empty($parsed['tasks']) || !is_array($parsed['tasks'])) {
            return [
                'ok' => false,
                'plan' => null,
                'error' => 'Format JSON rencana AI Manager tidak valid.',
                'raw_text' => $text,
            ];
        }

        return [
            'ok' => true,
            'plan' => $parsed,
            'error' => null,
            'raw_text' => $text,
        ];
    }

    public static function testConnection(?string $model = null): array
    {
        return self::generate([
            ['role' => 'user', 'parts' => [['text' => 'Balas singkat: Koneksi Gemini AI Office aktif.']]],
        ], 'Anda adalah asisten tes koneksi.', $model, ['temperature' => 0.1]);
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

    private static function failResult(string $error, int $latencyMs): array
    {
        return [
            'ok' => false,
            'text' => '',
            'raw' => null,
            'prompt_tokens' => 0,
            'completion_tokens' => 0,
            'total_tokens' => 0,
            'latency_ms' => $latencyMs,
            'error' => $error,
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
            $stmt = $pdo->prepare(
                'INSERT INTO ai_usage_logs (user_id, employee_id, project_id, task_id, model, prompt_tokens, completion_tokens, total_tokens, latency_ms, status, error_message)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
            );
            $stmt->execute([
                $options['user_id'] ?? null,
                $options['employee_id'] ?? null,
                $options['project_id'] ?? null,
                $options['task_id'] ?? null,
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
