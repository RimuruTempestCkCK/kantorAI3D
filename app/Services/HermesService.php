<?php
declare(strict_types=1);

/**
 * HermesService — Official CLI adapter for NousResearch/hermes-agent.
 *
 * Executes tasks via `hermes chat --query-file - -Q --format stream-json`,
 * passing the combined system + task prompt on stdin to avoid shell-quoting
 * and command-length limits on Windows.
 */
final class HermesService
{
    public static function resolveExecutable(): ?string
    {
        $configured = trim((string) Config::get('HERMES_BIN', ''));
        if ($configured !== '') {
            if (is_file($configured)) {
                return $configured;
            }
            // Allow bare command name if it resolves on PATH
            $resolved = self::which($configured);
            if ($resolved !== null) {
                return $resolved;
            }
            return null;
        }

        // Check standard Windows & POSIX install locations
        $candidates = [];
        $localAppData = getenv('LOCALAPPDATA') ?: '';
        $userProfile = getenv('USERPROFILE') ?: (getenv('HOME') ?: '');

        if (PHP_OS_FAMILY === 'Windows') {
            if ($localAppData !== '') {
                $candidates[] = $localAppData . DIRECTORY_SEPARATOR . 'hermes' . DIRECTORY_SEPARATOR . 'bin' . DIRECTORY_SEPARATOR . 'hermes.exe';
                $candidates[] = $localAppData . DIRECTORY_SEPARATOR . 'hermes' . DIRECTORY_SEPARATOR . 'hermes.exe';
            }
            if ($userProfile !== '') {
                $candidates[] = $userProfile . DIRECTORY_SEPARATOR . '.local' . DIRECTORY_SEPARATOR . 'bin' . DIRECTORY_SEPARATOR . 'hermes.exe';
                $candidates[] = $userProfile . DIRECTORY_SEPARATOR . '.hermes' . DIRECTORY_SEPARATOR . 'bin' . DIRECTORY_SEPARATOR . 'hermes.exe';
            }
        } else {
            if ($userProfile !== '') {
                $candidates[] = $userProfile . '/.local/bin/hermes';
                $candidates[] = $userProfile . '/.hermes/bin/hermes';
            }
        }

        foreach ($candidates as $path) {
            if (is_file($path)) {
                return $path;
            }
        }

        return self::which('hermes');
    }

    public static function isInstalled(): bool
    {
        if (Config::bool('HERMES_USE_WSL', false)) {
            return self::which('wsl') !== null;
        }
        return self::resolveExecutable() !== null;
    }

    public static function status(): array
    {
        $bin = self::resolveExecutable();
        $useWsl = Config::bool('HERMES_USE_WSL', false);
        $envDir = trim((string) Config::get('HERMES_WORKING_DIR', ''));
        $workingDir = ($envDir !== '' && is_dir($envDir)) ? $envDir : dirname(__DIR__, 2);
        return [
            'installed' => $useWsl ? (self::which('wsl') !== null) : ($bin !== null),
            'mode' => $useWsl ? 'wsl' : 'native',
            'binary' => $bin,
            'timeout' => max(15, Config::int('HERMES_TIMEOUT', 120)),
            'provider' => trim((string) Config::get('HERMES_PROVIDER', '')) ?: null,
            'model' => Config::get('HERMES_MODEL', '') ?: null,
            'toolsets' => trim((string) Config::get('HERMES_TOOLSETS', '')) ?: null,
            'max_turns' => Config::int('HERMES_MAX_TURNS', 0),
            'yolo' => Config::bool('HERMES_YOLO', false),
            'working_dir' => $workingDir,
        ];
    }

    /**
     * Execute a task prompt via Hermes Agent CLI (`hermes chat --query-file - -Q --format stream-json`).
     *
     * @param string      $userPrompt
     * @param string|null $systemInstruction
     * @param array       $options  user_id, employee_id, project_id, task_id, timeout, working_dir, executable
     * @return array{ok:bool, text:string, model_used:string, session_id:string|null,
     *               prompt_tokens:int, completion_tokens:int, total_tokens:int,
     *               latency_ms:int, exit_code:int, error:string|null}
     */
    public static function executeTask(
        string $userPrompt,
        ?string $systemInstruction = null,
        array $options = []
    ): array {
        $useWsl = Config::bool('HERMES_USE_WSL', false);
        $bin = isset($options['executable']) && is_string($options['executable'])
            ? $options['executable']
            : self::resolveExecutable();

        if (!$useWsl && $bin === null) {
            $msg = 'Hermes Agent CLI belum terpasang atau tidak ditemukan di PATH / %LOCALAPPDATA%\\hermes. '
                 . 'Pasang Hermes Agent terlebih dahulu (lihat HERMES_SETUP.md) atau atur HERMES_BIN di .env.';
            self::logUsage('hermes:unavailable', 0, 0, 0, 0, 'error', $msg, $options);
            return self::failResult($msg, 'hermes:unavailable', 0, 127);
        }

        $timeout = max(15, (int) ($options['timeout'] ?? Config::int('HERMES_TIMEOUT', 120)));
        @set_time_limit(max(60, $timeout + 30));

        $cmdArgs = self::buildCommandArgs($bin ?? 'hermes', $useWsl);
        $fullPrompt = self::composePrompt($userPrompt, $systemInstruction);
        $cwd = isset($options['working_dir']) && is_dir((string) $options['working_dir'])
            ? (string) $options['working_dir']
            : (function (): string {
                $envDir = trim((string) Config::get('HERMES_WORKING_DIR', ''));
                if ($envDir !== '' && is_dir($envDir)) {
                    return $envDir;
                }
                return dirname(__DIR__, 2);
            })();

        $start = microtime(true);
        $procResult = self::runProcess($cmdArgs, $fullPrompt, $cwd, $timeout);
        $latencyMs = (int) round((microtime(true) - $start) * 1000);

        $parsed = self::parseStreamJsonOutput($procResult['stdout']);

        if ($procResult['timed_out']) {
            $err = "Eksekusi Hermes melebihi batas waktu ({$timeout} detik).";
            self::logUsage('hermes:timeout', 0, 0, 0, $latencyMs, 'error', $err, $options);
            return self::failResult(
                $err,
                'hermes:timeout',
                $latencyMs,
                124,
                $parsed['session_id'],
                $parsed['terminal_runs'],
                $parsed['tool_calls']
            );
        }

        if ($procResult['spawn_error'] !== null) {
            $err = 'Gagal menjalankan proses Hermes: ' . $procResult['spawn_error'];
            self::logUsage('hermes:spawn_error', 0, 0, 0, $latencyMs, 'error', $err, $options);
            return self::failResult($err, 'hermes:spawn_error', $latencyMs, $procResult['exit_code']);
        }

        $modelUsed = $parsed['model'] !== '' ? $parsed['model'] : (Config::get('HERMES_MODEL', '') ?: 'hermes-default');
        $exitCode = $parsed['exit_code'] ?? $procResult['exit_code'];
        $text = trim($parsed['text']);

        if ($exitCode !== 0 || $parsed['error'] !== null || $text === '') {
            $parts = [];
            if ($parsed['error'] !== null && $parsed['error'] !== '') {
                $errText = $parsed['error'];
                if (stripos($errText, 'quick check in your browser') !== false) {
                    $errText = "Nous Portal memerlukan verifikasi browser: {$errText} Selesaikan verifikasi di browser lalu jalankan ulang task.";
                }
                $parts[] = $errText;
            }
            $stderr = trim($procResult['stderr']);
            if ($stderr !== '') {
                $parts[] = mb_substr($stderr, 0, 600);
            }
            if (empty($parts)) {
                $parts[] = $text === ''
                    ? "Hermes selesai (exit code {$exitCode}) tanpa output."
                    : "Hermes gagal dengan exit code {$exitCode}.";
            }
            $errMsg = implode(' | ', $parts);
            self::logUsage('hermes:' . $modelUsed, $parsed['prompt_tokens'], $parsed['completion_tokens'], $parsed['total_tokens'], $latencyMs, 'error', $errMsg, $options);
            return self::failResult(
                $errMsg,
                $modelUsed,
                $latencyMs,
                $exitCode,
                $parsed['session_id'],
                $parsed['terminal_runs'],
                $parsed['tool_calls']
            );
        }

        self::logUsage(
            'hermes:' . $modelUsed,
            $parsed['prompt_tokens'],
            $parsed['completion_tokens'],
            $parsed['total_tokens'],
            $parsed['duration_ms'] > 0 ? $parsed['duration_ms'] : $latencyMs,
            'success',
            null,
            $options
        );

        return [
            'ok' => true,
            'text' => $text,
            'model_used' => $modelUsed,
            'session_id' => $parsed['session_id'],
            'prompt_tokens' => $parsed['prompt_tokens'],
            'completion_tokens' => $parsed['completion_tokens'],
            'total_tokens' => $parsed['total_tokens'],
            'latency_ms' => $parsed['duration_ms'] > 0 ? $parsed['duration_ms'] : $latencyMs,
            'exit_code' => 0,
            'error' => null,
            'terminal_runs' => $parsed['terminal_runs'],
            'tool_calls' => $parsed['tool_calls'],
        ];
    }

    /**
     * Parse newline-delimited JSON events emitted by `hermes chat --format stream-json`,
     * falling back to plain text if stdout is not JSONL.
     *
     * @return array{text:string, model:string, session_id:?string, exit_code:?int,
     *               prompt_tokens:int, completion_tokens:int, total_tokens:int,
     *               duration_ms:int, error:?string}
     */
    public static function parseStreamJsonOutput(string $stdout): array
    {
        $lines = preg_split('/\r\n|\r|\n/', trim($stdout)) ?: [];
        $model = '';
        $sessionId = null;
        $deltas = [];
        $finalText = '';
        $exitCode = null;
        $promptTokens = 0;
        $completionTokens = 0;
        $totalTokens = 0;
        $durationMs = 0;
        $error = null;
        $sawJsonEvent = false;
        $pendingTools = [];
        $toolCalls = [];
        $terminalRuns = [];

        foreach ($lines as $line) {
            $trimmed = trim($line);
            if ($trimmed === '') {
                continue;
            }
            $obj = json_decode($trimmed, true);
            if (!is_array($obj) || !isset($obj['type'])) {
                continue;
            }
            $sawJsonEvent = true;
            $type = (string) $obj['type'];

            if ($type === 'system' && ($obj['subtype'] ?? '') === 'init') {
                if (!empty($obj['model'])) {
                    $model = (string) $obj['model'];
                }
                if (!empty($obj['session_id'])) {
                    $sessionId = (string) $obj['session_id'];
                }
            } elseif ($type === 'tool_use') {
                $callId = (string) ($obj['tool_call_id'] ?? ('call_' . count($pendingTools)));
                $pendingTools[$callId] = [
                    'name' => (string) ($obj['name'] ?? 'unknown'),
                    'tool_call_id' => $callId,
                    'input' => is_array($obj['input'] ?? null) ? $obj['input'] : [],
                ];
            } elseif ($type === 'tool_result') {
                $callId = (string) ($obj['tool_call_id'] ?? '');
                $toolName = (string) ($obj['name'] ?? ($pendingTools[$callId]['name'] ?? 'unknown'));
                $input = $pendingTools[$callId]['input'] ?? [];
                $duration = (int) ($obj['duration_ms'] ?? 0);
                $isError = (bool) ($obj['is_error'] ?? false);
                $rawOut = $obj['output'] ?? '';
                $decodedOut = is_string($rawOut) ? json_decode($rawOut, true) : (is_array($rawOut) ? $rawOut : null);

                $toolCalls[] = [
                    'name' => $toolName,
                    'tool_call_id' => $callId,
                    'input' => $input,
                    'is_error' => $isError,
                    'duration_ms' => $duration,
                ];

                if ($toolName === 'terminal') {
                    $cmd = (string) ($input['command'] ?? '');
                    $cmdOut = is_array($decodedOut) ? (string) ($decodedOut['output'] ?? '') : (is_string($rawOut) ? $rawOut : '');
                    $cmdExit = is_array($decodedOut) && isset($decodedOut['exit_code']) ? (int) $decodedOut['exit_code'] : ($isError ? 1 : 0);
                    $cmdErr = is_array($decodedOut) && !empty($decodedOut['error']) ? (string) $decodedOut['error'] : null;
                    $terminalRuns[] = [
                        'command' => $cmd,
                        'exit_code' => $cmdExit,
                        'output' => mb_substr(trim($cmdOut), 0, 2000),
                        'error' => $cmdErr,
                        'is_error' => $isError || $cmdExit !== 0,
                        'duration_ms' => $duration,
                    ];
                }
            } elseif ($type === 'text' && isset($obj['text'])) {
                $deltas[] = (string) $obj['text'];
            } elseif ($type === 'result') {
                if (!empty($obj['session_id'])) {
                    $sessionId = (string) $obj['session_id'];
                }
                if (isset($obj['exit_code'])) {
                    $exitCode = (int) $obj['exit_code'];
                }
                if (isset($obj['text']) && is_string($obj['text'])) {
                    $finalText = $obj['text'];
                }
                if (!empty($obj['error'])) {
                    $error = (string) $obj['error'];
                }
                if (isset($obj['duration_ms'])) {
                    $durationMs = (int) $obj['duration_ms'];
                }
                $tokens = $obj['tokens'] ?? [];
                if (is_array($tokens)) {
                    $promptTokens = (int) ($tokens['input'] ?? 0);
                    $completionTokens = (int) ($tokens['output'] ?? 0);
                    $totalTokens = (int) ($tokens['total'] ?? ($promptTokens + $completionTokens));
                }
            }
        }

        if (!$sawJsonEvent) {
            return [
                'text' => trim($stdout),
                'model' => '',
                'session_id' => null,
                'exit_code' => null,
                'prompt_tokens' => 0,
                'completion_tokens' => 0,
                'total_tokens' => 0,
                'duration_ms' => 0,
                'error' => null,
                'terminal_runs' => [],
                'tool_calls' => [],
            ];
        }

        $resolvedText = trim($finalText) !== '' ? $finalText : implode('', $deltas);

        return [
            'text' => $resolvedText,
            'model' => $model,
            'session_id' => $sessionId,
            'exit_code' => $exitCode,
            'prompt_tokens' => $promptTokens,
            'completion_tokens' => $completionTokens,
            'total_tokens' => $totalTokens,
            'duration_ms' => $durationMs,
            'error' => $error,
            'terminal_runs' => $terminalRuns,
            'tool_calls' => $toolCalls,
        ];
    }

    // ─── Internal helpers ──────────────────────────────────────────────────────

    private static function composePrompt(string $userPrompt, ?string $systemInstruction): string
    {
        $sys = trim((string) $systemInstruction);
        if ($sys === '') {
            return $userPrompt;
        }
        return "=== INSTRUKSI PERAN & KEAHLIAN AGENT ===\n{$sys}\n\n=== TASK ===\n{$userPrompt}";
    }

    /**
     * @return string[]
     */
    private static function buildCommandArgs(string $bin, bool $useWsl): array
    {
        $args = [];
        if ($useWsl) {
            $args[] = 'wsl';
            $distro = trim((string) Config::get('HERMES_WSL_DISTRO', ''));
            if ($distro !== '') {
                $args[] = '-d';
                $args[] = $distro;
            }
            $args[] = 'hermes';
        } else {
            $args[] = $bin;
        }

        $args[] = 'chat';
        $args[] = '--query-file';
        $args[] = '-';
        $args[] = '-Q';
        $args[] = '--format';
        $args[] = 'stream-json';

        $model = trim((string) Config::get('HERMES_MODEL', ''));
        if ($model !== '') {
            $args[] = '-m';
            $args[] = $model;
        }

        $provider = trim((string) Config::get('HERMES_PROVIDER', ''));
        if ($provider !== '') {
            $args[] = '--provider';
            $args[] = $provider;
        }

        $toolsets = trim((string) Config::get('HERMES_TOOLSETS', ''));
        if ($toolsets !== '') {
            $args[] = '-t';
            $args[] = $toolsets;
        }

        $maxTurns = Config::int('HERMES_MAX_TURNS', 0);
        if ($maxTurns > 0) {
            $args[] = '--max-turns';
            $args[] = (string) $maxTurns;
        }

        if (Config::bool('HERMES_YOLO', false)) {
            $args[] = '--yolo';
        }

        return $args;
    }

    /**
     * @param string[] $cmdArgs
     * @return array{stdout:string, stderr:string, exit_code:int, timed_out:bool, spawn_error:?string}
     */
    private static function runProcess(array $cmdArgs, string $stdinData, string $cwd, int $timeoutSec): array
    {
        $descriptors = [
            0 => ['pipe', 'r'],
            1 => ['pipe', 'w'],
            2 => ['pipe', 'w'],
        ];

        $proc = @proc_open($cmdArgs, $descriptors, $pipes, $cwd);
        if (!is_resource($proc)) {
            return [
                'stdout' => '',
                'stderr' => '',
                'exit_code' => 1,
                'timed_out' => false,
                'spawn_error' => 'proc_open gagal membuka proses Hermes.',
            ];
        }

        fwrite($pipes[0], $stdinData);
        fclose($pipes[0]);

        stream_set_blocking($pipes[1], false);
        stream_set_blocking($pipes[2], false);

        $stdout = '';
        $stderr = '';
        $deadline = microtime(true) + $timeoutSec;
        $timedOut = false;

        while (true) {
            $status = proc_get_status($proc);
            $read = [];
            if (!feof($pipes[1])) {
                $read[] = $pipes[1];
            }
            if (!feof($pipes[2])) {
                $read[] = $pipes[2];
            }

            if (!empty($read)) {
                $write = null;
                $except = null;
                $remaining = max(0.05, $deadline - microtime(true));
                $sec = (int) floor($remaining);
                $usec = (int) (($remaining - $sec) * 1_000_000);
                @stream_select($read, $write, $except, min($sec, 1), $sec > 0 ? 0 : $usec);

                foreach ($read as $stream) {
                    $chunk = stream_get_contents($stream);
                    if ($chunk !== false && $chunk !== '') {
                        if ($stream === $pipes[1]) {
                            $stdout .= $chunk;
                        } else {
                            $stderr .= $chunk;
                        }
                    }
                }
            }

            if (!$status['running']) {
                // Drain remaining buffered output after exit
                $remOut = stream_get_contents($pipes[1]);
                $remErr = stream_get_contents($pipes[2]);
                if ($remOut !== false) {
                    $stdout .= $remOut;
                }
                if ($remErr !== false) {
                    $stderr .= $remErr;
                }
                break;
            }

            if (microtime(true) >= $deadline) {
                $timedOut = true;
                self::terminateProcess($proc, (int) ($status['pid'] ?? 0));
                break;
            }

            if (empty($read)) {
                usleep(20_000);
            }
        }

        fclose($pipes[1]);
        fclose($pipes[2]);
        $exitCode = proc_close($proc);
        if (!$timedOut && isset($status['exitcode']) && $status['exitcode'] !== -1) {
            $exitCode = (int) $status['exitcode'];
        }

        return [
            'stdout' => $stdout,
            'stderr' => $stderr,
            'exit_code' => $exitCode,
            'timed_out' => $timedOut,
            'spawn_error' => null,
        ];
    }

    /**
     * @param resource $proc
     */
    private static function terminateProcess($proc, int $pid): void
    {
        if (PHP_OS_FAMILY === 'Windows' && $pid > 0) {
            @exec("taskkill /F /T /PID {$pid} >NUL 2>&1");
        }
        @proc_terminate($proc);
    }

    private static function which(string $bin): ?string
    {
        $cmd = PHP_OS_FAMILY === 'Windows'
            ? 'where.exe ' . escapeshellarg($bin) . ' 2>NUL'
            : 'command -v ' . escapeshellarg($bin) . ' 2>/dev/null';
        $output = [];
        $code = 1;
        @exec($cmd, $output, $code);
        if ($code === 0 && !empty($output[0])) {
            $first = trim($output[0]);
            if ($first !== '' && is_file($first)) {
                return $first;
            }
        }
        return null;
    }

    private static function failResult(
        string $error,
        string $modelUsed,
        int $latencyMs,
        int $exitCode = 1,
        ?string $sessionId = null,
        array $terminalRuns = [],
        array $toolCalls = []
    ): array {
        return [
            'ok' => false,
            'text' => '',
            'model_used' => $modelUsed,
            'session_id' => $sessionId,
            'prompt_tokens' => 0,
            'completion_tokens' => 0,
            'total_tokens' => 0,
            'latency_ms' => $latencyMs,
            'exit_code' => $exitCode,
            'error' => $error,
            'terminal_runs' => $terminalRuns,
            'tool_calls' => $toolCalls,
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
            // Non-fatal
        }
    }
}
