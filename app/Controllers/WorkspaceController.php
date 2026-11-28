<?php
declare(strict_types=1);

final class WorkspaceController
{
    public static function listByProject(array $params): void
    {
        Auth::requireAuth();
        $projectId = (int) ($params['id'] ?? 0);
        $pdo = Database::connection();

        $stmt = $pdo->prepare(
            'SELECT wf.*, e.name AS employee_name, t.title AS task_title
             FROM workspace_files wf
             LEFT JOIN ai_employees e ON e.id = wf.employee_id
             LEFT JOIN tasks t ON t.id = wf.task_id
             WHERE wf.project_id = ? AND wf.deleted_at IS NULL
             ORDER BY wf.id DESC'
        );
        $stmt->execute([$projectId]);
        Response::ok($stmt->fetchAll());
    }

    public static function createFile(array $params): void
    {
        $user = Auth::requireAuth();
        $projectId = (int) ($params['id'] ?? 0);
        $data = Request::json();

        $filename = Validator::requireString($data, 'filename', 1, 180);
        $content = Validator::requireString($data, 'content', 1, 500000);

        $file = WorkspaceService::writeProjectFile($projectId, $filename, $content, null, null, (int) $user['id']);
        ActivityLogger::log('file_uploaded', "File workspace '{$file['filename']}' disimpan di proyek #{$projectId}.", (int) $user['id'], null, $projectId);
        Response::created($file, 'File workspace disimpan.');
    }

    public static function readFile(array $params): void
    {
        Auth::requireAuth();
        $fileId = (int) ($params['fileId'] ?? 0);
        $pdo = Database::connection();

        $stmt = $pdo->prepare('SELECT * FROM workspace_files WHERE id = ? AND deleted_at IS NULL LIMIT 1');
        $stmt->execute([$fileId]);
        $wf = $stmt->fetch();
        if (!$wf) {
            Response::error('File workspace tidak ditemukan.', 404);
        }

        $path = WorkspaceService::resolveSafePath($wf['relative_path']);
        if ($path === null) {
            Response::error('File fisik tidak ditemukan atau akses ditolak.', 404);
        }

        $content = file_get_contents($path);
        Response::ok([
            'file' => $wf,
            'content' => $content !== false ? $content : '',
        ]);
    }

    public static function downloadFile(array $params): void
    {
        Auth::requireAuth();
        $fileId = (int) ($params['fileId'] ?? 0);
        $pdo = Database::connection();

        $stmt = $pdo->prepare('SELECT * FROM workspace_files WHERE id = ? AND deleted_at IS NULL LIMIT 1');
        $stmt->execute([$fileId]);
        $wf = $stmt->fetch();
        if (!$wf) {
            Response::error('File tidak ditemukan.', 404);
        }

        $path = WorkspaceService::resolveSafePath($wf['relative_path']);
        if ($path === null) {
            Response::error('File fisik tidak ditemukan.', 404);
        }

        header('Content-Type: application/octet-stream');
        header('Content-Disposition: attachment; filename="' . basename($wf['filename']) . '"');
        header('Content-Length: ' . filesize($path));
        readfile($path);
        exit;
    }
}
