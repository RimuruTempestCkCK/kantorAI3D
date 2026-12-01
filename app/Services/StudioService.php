<?php
declare(strict_types=1);

/**
 * StudioService — Helper terpadu untuk metadata run task, proteksi path/secret,
 * ekstraksi file yang dibaca Hermes, diff (Git read-only + snapshot fallback),
 * dan Auto QA (php -l & npm run build).
 */
final class StudioService
{
    private const MAX_SNAPSHOT_BYTES = 200_000;
    private const RUNS_DIR = 'storage' . DIRECTORY_SEPARATOR . 'task_runs';

    public static function projectRoot(): string
    {
        return realpath(dirname(__DIR__, 2)) ?: dirname(__DIR__, 2);
    }

    public static function runsDir(): string
    {
        $dir = self::projectRoot() . DIRECTORY_SEPARATOR . self::RUNS_DIR;
        if (!is_dir($dir)) {
            @mkdir($dir, 0775, true);
        }
        return $dir;
    }

    public static function runMetaPath(int $taskId): string
    {
        return self::runsDir() . DIRECTORY_SEPARATOR . "task_{$taskId}.json";
    }

    public static function loadRunMeta(int $taskId): ?array
    {
        $path = self::runMetaPath($taskId);
        if (!is_file($path)) {
            return null;
        }
        $raw = @file_get_contents($path);
        if ($raw === false || $raw === '') {
            return null;
        }
        $decoded = json_decode($raw, true);
        return is_array($decoded) ? $decoded : null;
    }

    public static function saveRunMeta(int $taskId, array $meta): void
    {
        $path = self::runMetaPath($taskId);
        @file_put_contents($path, json_encode($meta, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
    }

    public static function updateRunMeta(int $taskId, array $patch): array
    {
        $current = self::loadRunMeta($taskId) ?? ['task_id' => $taskId];
        $merged = array_merge($current, $patch);
        self::saveRunMeta($taskId, $merged);
        return $merged;
    }

    /**
     * Validasi path relatif berada di dalam root project dan bukan file sensitif.
     */
    public static function normalizeRelPath(string $path): string
    {
        $clean = str_replace(['\\', "\0"], ['/', ''], trim($path));
        return ltrim($clean, '/');
    }

    public static function isSensitivePath(string $relPath): bool
    {
        $norm = strtolower(self::normalizeRelPath($relPath));
        if ($norm === '' || str_contains($norm, '..')) {
            return true;
        }
        $base = basename($norm);
        if ($base === '.env' || str_starts_with($base, '.env.')) {
            // .env.example masih aman untuk preview
            if ($base !== '.env.example') {
                return true;
            }
        }
        if (str_ends_with($base, '.key') || str_ends_with($base, '.pem') || str_ends_with($base, '.p12')) {
            return true;
        }
        if (str_contains($norm, 'storage/ai_office.sqlite') || str_starts_with($norm, '.git/') || $norm === '.git') {
            return true;
        }
        if (str_contains($norm, 'secrets') || str_contains($norm, 'credentials')) {
            return true;
        }
        return false;
    }

    public static function resolveProjectFile(string $relPath, bool $mustExist = true): ?string
    {
        $norm = self::normalizeRelPath($relPath);
        if ($norm === '' || str_contains($norm, '..') || self::isSensitivePath($norm)) {
            return null;
        }
        $root = self::projectRoot();
        $candidate = $root . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, $norm);
        if ($mustExist) {
            $real = realpath($candidate);
            if ($real === false || !str_starts_with($real, $root) || !is_file($real)) {
                return null;
            }
            return $real;
        }
        $parent = realpath(dirname($candidate));
        if ($parent === false || !str_starts_with($parent, $root)) {
            return null;
        }
        return $candidate;
    }

    /**
     * Tangkap isi file teks untuk snapshot Diff Viewer (maks 200KB per file).
     *
     * @param string[] $relPaths
     * @return array<string, string>
     */
    public static function captureFileContents(string $root, array $relPaths): array
    {
        $contents = [];
        foreach ($relPaths as $rel) {
            if (self::isSensitivePath($rel)) {
                continue;
            }
            $abs = $root . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, $rel);
            if (!is_file($abs)) {
                continue;
            }
            $size = @filesize($abs);
            if ($size === false || $size > self::MAX_SNAPSHOT_BYTES) {
                continue;
            }
            $raw = @file_get_contents($abs);
            if ($raw === false || self::looksBinary($raw)) {
                continue;
            }
            $contents[$rel] = $raw;
        }
        return $contents;
    }

    private static function looksBinary(string $raw): bool
    {
        return str_contains($raw, "\0");
    }

    /**
     * Ekstrak daftar file project yang dibaca oleh Hermes dari event tool_calls.
     *
     * @param array<int, array<string, mixed>> $toolCalls
     * @return string[]
     */
    public static function extractReadFiles(array $toolCalls, string $root): array
    {
        $read = [];
        $rootNorm = rtrim(str_replace('\\', '/', $root), '/') . '/';

        foreach ($toolCalls as $tc) {
            $name = strtolower((string) ($tc['name'] ?? ''));
            if (!in_array($name, ['read_file', 'file', 'view_file', 'search_files', 'grep_search'], true)) {
                continue;
            }
            $input = is_array($tc['input'] ?? null) ? $tc['input'] : [];
            $candidates = [];
            foreach (['path', 'file_path', 'target', 'filename'] as $k) {
                if (!empty($input[$k]) && is_string($input[$k])) {
                    $candidates[] = $input[$k];
                }
            }
            foreach ($candidates as $c) {
                $norm = str_replace('\\', '/', trim($c));
                if (stripos($norm, $rootNorm) === 0) {
                    $norm = substr($norm, strlen($rootNorm));
                }
                $norm = self::normalizeRelPath($norm);
                if ($norm !== '' && !self::isSensitivePath($norm)) {
                    $abs = $root . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, $norm);
                    if (is_file($abs)) {
                        $read[] = $norm;
                    }
                }
            }
        }
        return array_values(array_unique($read));
    }

    /**
     * Bangun diff read-only untuk sebuah file pada task tertentu.
     */
    public static function buildDiffForTaskFile(int $taskId, string $relPath): array
    {
        $norm = self::normalizeRelPath($relPath);
        if (self::isSensitivePath($norm)) {
            return ['ok' => false, 'error' => 'Akses file sensitif ditolak.'];
        }

        $root = self::projectRoot();
        $meta = self::loadRunMeta($taskId) ?? [];
        $beforeMap = is_array($meta['before_contents'] ?? null) ? $meta['before_contents'] : [];
        $afterMap = is_array($meta['after_contents'] ?? null) ? $meta['after_contents'] : [];
        $changes = is_array($meta['file_changes'] ?? null) ? $meta['file_changes'] : ['created' => [], 'modified' => [], 'deleted' => []];

        $changeType = 'modified';
        if (in_array($norm, $changes['created'] ?? [], true)) {
            $changeType = 'created';
        } elseif (in_array($norm, $changes['deleted'] ?? [], true)) {
            $changeType = 'deleted';
        } elseif (in_array($norm, $meta['read_files'] ?? [], true) && !in_array($norm, $changes['modified'] ?? [], true)) {
            $changeType = 'read';
        }

        $original = $beforeMap[$norm] ?? null;
        $modified = $afterMap[$norm] ?? null;

        // Fallback baca disk saat ini jika belum ada di afterMap
        $abs = self::resolveProjectFile($norm, true);
        if ($modified === null && $abs !== null && (@filesize($abs) ?: 0) <= self::MAX_SNAPSHOT_BYTES) {
            $raw = @file_get_contents($abs);
            if ($raw !== false && !self::looksBinary($raw)) {
                $modified = $raw;
            }
        }

        // Read-only git diff jika tersedia & file tracked
        $gitDiff = self::runReadOnlyGitDiff($root, $norm);
        $unifiedDiff = $gitDiff !== ''
            ? $gitDiff
            : self::computeUnifiedDiff($norm, (string) ($original ?? ''), (string) ($modified ?? ''));

        return [
            'ok' => true,
            'path' => $norm,
            'change_type' => $changeType,
            'original_content' => $original ?? '',
            'modified_content' => $modified ?? '',
            'unified_diff' => $unifiedDiff,
            'source' => $gitDiff !== '' ? 'git' : 'snapshot',
            'exists_on_disk' => $abs !== null,
        ];
    }

    private static function runReadOnlyGitDiff(string $root, string $relPath): string
    {
        $proc = @proc_open(
            ['git', '-C', $root, 'diff', '--no-color', '--', $relPath],
            [0 => ['pipe', 'r'], 1 => ['pipe', 'w'], 2 => ['pipe', 'w']],
            $pipes
        );
        if (!is_resource($proc)) {
            return '';
        }
        fclose($pipes[0]);
        $out = stream_get_contents($pipes[1]);
        fclose($pipes[1]);
        fclose($pipes[2]);
        $code = proc_close($proc);
        if ($code === 0 && is_string($out) && trim($out) !== '') {
            return trim($out);
        }
        return '';
    }

    /**
     * Pure-PHP unified diff generator untuk file baru atau snapshot non-git.
     */
    public static function computeUnifiedDiff(string $label, string $before, string $after): string
    {
        if ($before === $after) {
            return '';
        }
        $a = $before === '' ? [] : preg_split('/\r\n|\r|\n/', $before);
        $b = $after === '' ? [] : preg_split('/\r\n|\r|\n/', $after);
        $a = is_array($a) ? $a : [];
        $b = is_array($b) ? $b : [];

        $lines = [
            "--- a/{$label}",
            "+++ b/{$label}",
            sprintf('@@ -1,%d +1,%d @@', count($a), count($b)),
        ];

        $maxA = count($a);
        $maxB = count($b);
        if ($maxA === 0) {
            foreach ($b as $line) {
                $lines[] = '+' . $line;
            }
            return implode("\n", $lines);
        }
        if ($maxB === 0) {
            foreach ($a as $line) {
                $lines[] = '-' . $line;
            }
            return implode("\n", $lines);
        }

        // LCS diff untuk ukuran file wajar (<= 600 baris per sisi)
        if ($maxA <= 600 && $maxB <= 600) {
            $dp = array_fill(0, $maxA + 1, array_fill(0, $maxB + 1, 0));
            for ($i = $maxA - 1; $i >= 0; $i--) {
                for ($j = $maxB - 1; $j >= 0; $j--) {
                    $dp[$i][$j] = ($a[$i] === $b[$j])
                        ? ($dp[$i + 1][$j + 1] + 1)
                        : max($dp[$i + 1][$j], $dp[$i][$j + 1]);
                }
            }
            $i = 0;
            $j = 0;
            while ($i < $maxA && $j < $maxB) {
                if ($a[$i] === $b[$j]) {
                    $lines[] = ' ' . $a[$i];
                    $i++;
                    $j++;
                } elseif ($dp[$i + 1][$j] >= $dp[$i][$j + 1]) {
                    $lines[] = '-' . $a[$i];
                    $i++;
                } else {
                    $lines[] = '+' . $b[$j];
                    $j++;
                }
            }
            while ($i < $maxA) {
                $lines[] = '-' . $a[$i++];
            }
            while ($j < $maxB) {
                $lines[] = '+' . $b[$j++];
            }
            return implode("\n", $lines);
        }

        foreach ($a as $line) {
            $lines[] = '-' . $line;
        }
        foreach ($b as $line) {
            $lines[] = '+' . $line;
        }
        return implode("\n", $lines);
    }

    /**
     * Auto QA: jalankan `php -l` pada file PHP yang berubah & `npm run build` jika file frontend berubah.
     *
     * @param array{created:string[], modified:string[], deleted:string[]} $fileChanges
     * @return array{ran:bool, ok:bool, checks:array<int, array<string, mixed>>, summary_md:string}
     */
    public static function runAutoQa(string $root, array $fileChanges): array
    {
        $changed = array_values(array_unique(array_merge($fileChanges['created'] ?? [], $fileChanges['modified'] ?? [])));
        if (empty($changed)) {
            return ['ran' => false, 'ok' => true, 'checks' => [], 'summary_md' => ''];
        }

        $phpFiles = [];
        $needsFrontendBuild = false;

        foreach ($changed as $rel) {
            $norm = self::normalizeRelPath($rel);
            if (str_ends_with(strtolower($norm), '.php')) {
                $phpFiles[] = $norm;
            }
            if (str_starts_with($norm, 'src/') || $norm === 'package.json' || $norm === 'tsconfig.json' || $norm === 'vite.config.ts') {
                $needsFrontendBuild = true;
            }
        }

        if (empty($phpFiles) && !$needsFrontendBuild) {
            return ['ran' => false, 'ok' => true, 'checks' => [], 'summary_md' => ''];
        }

        $checks = [];
        $allOk = true;

        foreach ($phpFiles as $phpRel) {
            $abs = $root . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, $phpRel);
            if (!is_file($abs)) {
                continue;
            }
            $res = self::execProcess([PHP_BINARY, '-l', $abs], $root, 30);
            if ($res['exit_code'] !== 0) {
                $allOk = false;
            }
            $checks[] = [
                'command' => "php -l {$phpRel}",
                'exit_code' => $res['exit_code'],
                'output' => trim($res['stdout'] . "\n" . $res['stderr']),
                'duration_ms' => $res['duration_ms'],
                'ok' => $res['exit_code'] === 0,
            ];
        }

        if (!empty($phpFiles)) {
            $smokeCode = "require 'app/config/config.php'; Config::load('.env'); require 'app/Core/Database.php'; require 'app/Services/HermesService.php'; Database::connection(); echo json_encode(HermesService::status());";
            $smoke = self::execProcess([PHP_BINARY, '-r', $smokeCode], $root, 20);
            if ($smoke['exit_code'] !== 0) {
                $allOk = false;
            }
            $checks[] = [
                'command' => 'php -r (bootstrap & DB smoke check)',
                'exit_code' => $smoke['exit_code'],
                'output' => mb_substr(trim($smoke['stdout'] . "\n" . $smoke['stderr']), 0, 800),
                'duration_ms' => $smoke['duration_ms'],
                'ok' => $smoke['exit_code'] === 0,
            ];
        }

        if ($needsFrontendBuild) {
            $npmCmd = PHP_OS_FAMILY === 'Windows' ? ['cmd', '/c', 'npm', 'run', 'build'] : ['npm', 'run', 'build'];
            $res = self::execProcess($npmCmd, $root, 120);
            if ($res['exit_code'] !== 0) {
                $allOk = false;
            }
            $checks[] = [
                'command' => 'npm run build',
                'exit_code' => $res['exit_code'],
                'output' => mb_substr(trim($res['stdout'] . "\n" . $res['stderr']), 0, 2000),
                'duration_ms' => $res['duration_ms'],
                'ok' => $res['exit_code'] === 0,
            ];
        }

        if (empty($checks)) {
            return ['ran' => false, 'ok' => true, 'checks' => [], 'summary_md' => ''];
        }

        $lines = ['## 🧪 Hasil Auto QA', ''];
        foreach ($checks as $i => $c) {
            $badge = $c['ok'] ? '✅ Lulus' : '❌ Gagal';
            $lines[] = ($i + 1) . ". `{$c['command']}` — {$badge} (exit {$c['exit_code']}, {$c['duration_ms']} ms)";
            if ($c['output'] !== '') {
                $lines[] = "```text\n" . mb_substr($c['output'], 0, 800) . "\n```";
            }
        }

        return [
            'ran' => true,
            'ok' => $allOk,
            'checks' => $checks,
            'summary_md' => implode("\n", $lines),
        ];
    }

    /**
     * @param string[] $cmd
     * @return array{stdout:string, stderr:string, exit_code:int, duration_ms:int}
     */
    private static function execProcess(array $cmd, string $cwd, int $timeoutSec): array
    {
        $start = microtime(true);
        $proc = @proc_open($cmd, [0 => ['pipe', 'r'], 1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes, $cwd);
        if (!is_resource($proc)) {
            return ['stdout' => '', 'stderr' => 'Gagal membuka proses QA.', 'exit_code' => 1, 'duration_ms' => 0];
        }
        fclose($pipes[0]);
        $stdout = stream_get_contents($pipes[1]);
        $stderr = stream_get_contents($pipes[2]);
        fclose($pipes[1]);
        fclose($pipes[2]);
        $exit = proc_close($proc);
        $dur = (int) round((microtime(true) - $start) * 1000);
        return [
            'stdout' => is_string($stdout) ? $stdout : '',
            'stderr' => is_string($stderr) ? $stderr : '',
            'exit_code' => (int) $exit,
            'duration_ms' => $dur,
        ];
    }
}
