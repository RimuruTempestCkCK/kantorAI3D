<?php
declare(strict_types=1);

/**
 * Safe per-project workspace storage. Prevents path traversal and restricts access
 * strictly to backend/storage/workspace/project_<id>/.
 */
final class WorkspaceService
{
    public static function baseDir(): string
    {
        $dir = dirname(__DIR__, 2) . DIRECTORY_SEPARATOR . 'storage' . DIRECTORY_SEPARATOR . 'workspace';
        if (!is_dir($dir)) {
            @mkdir($dir, 0750, true);
        }
        return $dir;
    }

    public static function projectDir(int $projectId): string
    {
        $dir = self::baseDir() . DIRECTORY_SEPARATOR . 'project_' . $projectId;
        if (!is_dir($dir)) {
            @mkdir($dir, 0750, true);
        }
        return $dir;
    }

    public static function sanitizeFilename(string $filename): string
    {
        $base = basename(str_replace(['\\', '/'], DIRECTORY_SEPARATOR, $filename));
        $safe = preg_replace('/[^a-zA-Z0-9._-]/', '_', $base);
        $safe = ltrim((string) $safe, '.');
        return $safe !== '' ? $safe : ('file_' . time() . '.txt');
    }

    public static function writeProjectFile(
        int $projectId,
        string $filename,
        string $content,
        ?int $taskId = null,
        ?int $employeeId = null,
        ?int $userId = null,
        string $mimeType = 'text/markdown'
    ): array {
        $safeName = self::sanitizeFilename($filename);
        $dir = self::projectDir($projectId);
        $uniqueName = date('Ymd_His') . '_' . $safeName;
        $fullPath = $dir . DIRECTORY_SEPARATOR . $uniqueName;

        // Verify realpath boundary
        $realDir = realpath($dir);
        if ($realDir === false) {
            throw new RuntimeException('Gagal mengakses direktori workspace.');
        }

        if (file_put_contents($fullPath, $content, LOCK_EX) === false) {
            throw new RuntimeException('Gagal menulis file ke workspace.');
        }

        $size = filesize($fullPath) ?: strlen($content);
        $relativePath = 'project_' . $projectId . '/' . $uniqueName;

        $pdo = Database::connection();
        $stmt = $pdo->prepare(
            'INSERT INTO workspace_files (project_id, task_id, employee_id, uploaded_by, filename, relative_path, mime_type, file_size)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
        );
        $stmt->execute([
            $projectId,
            $taskId,
            $employeeId,
            $userId,
            $safeName,
            $relativePath,
            $mimeType,
            $size,
        ]);

        return [
            'id' => (int) $pdo->lastInsertId(),
            'filename' => $safeName,
            'relative_path' => $relativePath,
            'file_size' => $size,
        ];
    }

    public static function resolveSafePath(string $relativePath): ?string
    {
        $base = realpath(self::baseDir());
        if ($base === false) {
            return null;
        }
        $cleanRel = ltrim(str_replace(['..', '\\'], ['', '/'], $relativePath), '/');
        $candidate = realpath($base . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, $cleanRel));
        if ($candidate === false || !str_starts_with($candidate, $base . DIRECTORY_SEPARATOR)) {
            return null;
        }
        return is_file($candidate) ? $candidate : null;
    }
}
