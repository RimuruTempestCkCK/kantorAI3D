<?php
declare(strict_types=1);

/**
 * StudioController — Endpoint untuk Workspace Viewer & Diff Viewer (read-only).
 */
final class StudioController
{
    /**
     * GET /api/studio/workspace?task_id=...
     * Mengembalikan daftar file yang dibaca, dibuat, diubah, atau dihapus oleh Hermes.
     */
    public static function workspace(): void
    {
        Auth::requireAuth();
        $taskIdFilter = Request::query('task_id');
        $pdo = Database::connection();

        $sql = "SELECT t.id, t.title, t.status, t.assigned_employee_id, t.completed_at, t.updated_at, e.name AS employee_name
                FROM tasks t
                LEFT JOIN ai_employees e ON e.id = t.assigned_employee_id
                WHERE t.deleted_at IS NULL";
        $params = [];
        if ($taskIdFilter) {
            $sql .= ' AND t.id = ?';
            $params[] = (int) $taskIdFilter;
        }
        $sql .= ' ORDER BY t.id DESC LIMIT 30';

        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);
        $tasks = $stmt->fetchAll();

        $items = [];
        $root = StudioService::projectRoot();

        foreach ($tasks as $t) {
            $tid = (int) $t['id'];
            $meta = StudioService::loadRunMeta($tid);
            if ($meta === null) {
                continue;
            }
            $ts = $meta['finished_at'] ?? $meta['started_at'] ?? $t['completed_at'] ?? $t['updated_at'];
            $changes = is_array($meta['file_changes'] ?? null) ? $meta['file_changes'] : ['created' => [], 'modified' => [], 'deleted' => []];
            $readFiles = is_array($meta['read_files'] ?? null) ? $meta['read_files'] : [];

            $pushItem = static function (string $rel, string $type) use (&$items, $tid, $t, $ts, $root): void {
                $norm = StudioService::normalizeRelPath($rel);
                if (StudioService::isSensitivePath($norm)) {
                    return;
                }
                $abs = $root . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, $norm);
                $exists = is_file($abs);
                $items[] = [
                    'task_id' => $tid,
                    'task_title' => $t['title'],
                    'task_status' => $t['status'],
                    'employee_id' => $t['assigned_employee_id'] ? (int) $t['assigned_employee_id'] : null,
                    'employee_name' => $t['employee_name'] ?? null,
                    'path' => $norm,
                    'change_type' => $type,
                    'changed_at' => $exists ? date('c', (int) @filemtime($abs)) : $ts,
                    'exists' => $exists,
                    'size' => $exists ? (int) (@filesize($abs) ?: 0) : 0,
                ];
            };

            foreach ($changes['created'] ?? [] as $p) {
                $pushItem((string) $p, 'created');
            }
            foreach ($changes['modified'] ?? [] as $p) {
                $pushItem((string) $p, 'modified');
            }
            foreach ($changes['deleted'] ?? [] as $p) {
                $pushItem((string) $p, 'deleted');
            }
            foreach ($readFiles as $p) {
                $norm = StudioService::normalizeRelPath((string) $p);
                if (!in_array($norm, $changes['created'] ?? [], true) && !in_array($norm, $changes['modified'] ?? [], true)) {
                    $pushItem($norm, 'read');
                }
            }
        }

        Response::ok($items);
    }

    /**
     * GET /api/studio/file?path=...
     * Preview aman isi file project (menolak .env, secret, binary, dan path traversal).
     */
    public static function previewFile(): void
    {
        Auth::requireAuth();
        $rawPath = (string) (Request::query('path') ?? '');
        $norm = StudioService::normalizeRelPath($rawPath);
        if ($norm === '' || str_contains($norm, '..') || StudioService::isSensitivePath($norm)) {
            Response::error('Akses file ditolak atau path tidak valid.', 403);
        }

        $abs = StudioService::resolveProjectFile($norm, true);
        if ($abs === null) {
            Response::error('File tidak ditemukan di dalam direktori project.', 404);
        }

        $size = (int) (@filesize($abs) ?: 0);
        $ext = strtolower(pathinfo($abs, PATHINFO_EXTENSION));
        $previewable = $size <= 200_000;
        $content = '';
        $isBinary = false;

        if ($previewable) {
            $raw = @file_get_contents($abs);
            if ($raw === false || str_contains($raw, "\0")) {
                $isBinary = true;
            } else {
                $content = $raw;
            }
        }

        Response::ok([
            'path' => $norm,
            'size' => $size,
            'extension' => $ext,
            'modified_at' => date('c', (int) @filemtime($abs)),
            'previewable' => $previewable && !$isBinary,
            'is_binary' => $isBinary,
            'content' => $content,
        ]);
    }

    /**
     * GET /api/studio/diff?task_id=...&path=...
     * Mengembalikan original_content, modified_content, dan unified_diff (read-only).
     */
    public static function diff(): void
    {
        Auth::requireAuth();
        $taskId = (int) (Request::query('task_id') ?? 0);
        $rawPath = (string) (Request::query('path') ?? '');
        if ($taskId <= 0 || trim($rawPath) === '') {
            Response::error('Parameter task_id dan path wajib diisi.', 422);
        }

        $res = StudioService::buildDiffForTaskFile($taskId, $rawPath);
        if (!$res['ok']) {
            Response::error($res['error'] ?? 'Gagal memuat diff.', 403);
        }

        Response::ok($res);
    }
}
