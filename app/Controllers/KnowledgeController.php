<?php
declare(strict_types=1);

final class KnowledgeController
{
    private const ALLOWED_EXT = ['txt', 'md', 'json', 'csv', 'html', 'xml', 'log', 'pdf'];
    private const MAX_BYTES = 5 * 1024 * 1024; // 5MB shared hosting safe limit

    public static function index(): void
    {
        Auth::requireAuth();
        $pdo = Database::connection();
        $q = Request::query('q');
        $category = Request::query('category');

        $sql = 'SELECT id, uploaded_by, project_id, title, category, description, original_filename, mime_type, file_size, created_at, updated_at
                FROM knowledge_documents WHERE deleted_at IS NULL';
        $params = [];
        if ($category && $category !== 'All') {
            $sql .= ' AND category = ?';
            $params[] = $category;
        }
        if ($q) {
            $sql .= ' AND (title LIKE ? OR description LIKE ? OR extracted_text LIKE ?)';
            $pat = '%' . $q . '%';
            $params[] = $pat;
            $params[] = $pat;
            $params[] = $pat;
        }
        $sql .= ' ORDER BY id DESC';

        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);
        Response::ok($stmt->fetchAll());
    }

    public static function show(array $params): void
    {
        Auth::requireAuth();
        $id = (int) ($params['id'] ?? 0);
        $pdo = Database::connection();
        $stmt = $pdo->prepare('SELECT * FROM knowledge_documents WHERE id = ? AND deleted_at IS NULL LIMIT 1');
        $stmt->execute([$id]);
        $doc = $stmt->fetch();
        if (!$doc) {
            Response::error('Dokumen tidak ditemukan.', 404);
        }
        Response::ok($doc);
    }

    public static function upload(): void
    {
        $user = Auth::requireAuth();
        if (empty($_FILES['file']) || $_FILES['file']['error'] !== UPLOAD_ERR_OK) {
            Response::error('File gagal diunggah atau tidak ditemukan.', 422);
        }

        $file = $_FILES['file'];
        if ($file['size'] > self::MAX_BYTES) {
            Response::error('Ukuran file maksimal 5MB.', 422);
        }

        $origName = basename((string) $file['name']);
        $ext = strtolower(pathinfo($origName, PATHINFO_EXTENSION));
        if (!in_array($ext, self::ALLOWED_EXT, true)) {
            Response::error('Tipe file tidak diizinkan. Gunakan: ' . implode(', ', self::ALLOWED_EXT), 422);
        }

        $storageDir = dirname(__DIR__, 2) . DIRECTORY_SEPARATOR . 'storage' . DIRECTORY_SEPARATOR . 'knowledge';
        if (!is_dir($storageDir)) {
            @mkdir($storageDir, 0750, true);
        }

        $storedName = date('Ymd_His') . '_' . bin2hex(random_bytes(6)) . '.' . $ext;
        $destPath = $storageDir . DIRECTORY_SEPARATOR . $storedName;

        if (!move_uploaded_file($file['tmp_name'], $destPath)) {
            Response::error('Gagal menyimpan file ke storage.', 500);
        }

        $finfo = finfo_open(FILEINFO_MIME_TYPE);
        $mime = $finfo ? (finfo_file($finfo, $destPath) ?: 'application/octet-stream') : 'application/octet-stream';
        if ($finfo) {
            finfo_close($finfo);
        }

        // Extract text for plain-text formats
        $extractedText = null;
        if (in_array($ext, ['txt', 'md', 'json', 'csv', 'html', 'xml', 'log'], true)) {
            $rawText = @file_get_contents($destPath);
            if ($rawText !== false) {
                if ($ext === 'html' || $ext === 'xml') {
                    $rawText = strip_tags($rawText);
                }
                $extractedText = mb_substr(trim($rawText), 0, 100000);
            }
        }

        $title = trim((string) ($_POST['title'] ?? '')) ?: pathinfo($origName, PATHINFO_FILENAME);
        $category = trim((string) ($_POST['category'] ?? '')) ?: 'General';
        $description = trim((string) ($_POST['description'] ?? '')) ?: null;
        $projectId = !empty($_POST['project_id']) ? (int) $_POST['project_id'] : null;

        $pdo = Database::connection();
        $stmt = $pdo->prepare(
            'INSERT INTO knowledge_documents (uploaded_by, project_id, title, category, description, original_filename, stored_filename, mime_type, file_size, extracted_text)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
        );
        $stmt->execute([
            (int) $user['id'],
            $projectId,
            mb_substr($title, 0, 200),
            mb_substr($category, 0, 80),
            $description,
            $origName,
            $storedName,
            $mime,
            (int) $file['size'],
            $extractedText,
        ]);
        $docId = (int) $pdo->lastInsertId();

        ActivityLogger::log('file_uploaded', "Dokumen Knowledge Base '{$title}' diunggah.", (int) $user['id'], null, $projectId);
        Response::created(['id' => $docId, 'title' => $title], 'Dokumen berhasil diunggah.');
    }

    public static function delete(array $params): void
    {
        $user = Auth::requireAuth();
        $id = (int) ($params['id'] ?? 0);
        $pdo = Database::connection();

        $stmt = $pdo->prepare('SELECT id, title, stored_filename FROM knowledge_documents WHERE id = ? AND deleted_at IS NULL LIMIT 1');
        $stmt->execute([$id]);
        $doc = $stmt->fetch();
        if (!$doc) {
            Response::error('Dokumen tidak ditemukan.', 404);
        }

        $pdo->prepare('UPDATE knowledge_documents SET deleted_at = CURRENT_TIMESTAMP WHERE id = ?')->execute([$id]);
        ActivityLogger::log('file_deleted', "Dokumen Knowledge Base '{$doc['title']}' dihapus.", (int) $user['id']);
        Response::ok(null, 'Dokumen dihapus.');
    }
}
