<?php
declare(strict_types=1);

final class MemoryController
{
    public static function index(): void
    {
        Auth::requireAuth();
        $pdo = Database::connection();
        $category = Request::query('category');
        $sql = 'SELECT m.*, p.name AS project_name FROM memories m LEFT JOIN projects p ON p.id = m.project_id WHERE 1=1';
        $params = [];
        if ($category && $category !== 'all') {
            $sql .= ' AND m.category = ?';
            $params[] = $category;
        }
        $sql .= ' ORDER BY m.id DESC';
        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);
        Response::ok($stmt->fetchAll());
    }

    public static function create(): void
    {
        $user = Auth::requireAuth();
        $data = Request::json();
        $category = Validator::enum((string) ($data['category'] ?? 'company'), ['company', 'preference', 'project', 'instruction', 'summary'], 'category');
        $title = Validator::requireString($data, 'title', 2, 180);
        $content = Validator::requireString($data, 'content', 2, 10000);
        $projectId = !empty($data['project_id']) ? (int) $data['project_id'] : null;

        $pdo = Database::connection();
        $stmt = $pdo->prepare('INSERT INTO memories (user_id, project_id, category, title, content, is_active) VALUES (?, ?, ?, ?, ?, 1)');
        $stmt->execute([(int) $user['id'], $projectId, $category, $title, $content]);
        $id = (int) $pdo->lastInsertId();

        ActivityLogger::log('memory_created', "Memori '{$title}' ditambahkan.", (int) $user['id'], null, $projectId);
        Response::created(['id' => $id], 'Memori berhasil disimpan.');
    }

    public static function update(array $params): void
    {
        Auth::requireAuth();
        $id = (int) ($params['id'] ?? 0);
        $data = Request::json();
        $pdo = Database::connection();

        $stmt = $pdo->prepare('SELECT * FROM memories WHERE id = ? LIMIT 1');
        $stmt->execute([$id]);
        $mem = $stmt->fetch();
        if (!$mem) {
            Response::error('Memori tidak ditemukan.', 404);
        }

        $title = isset($data['title']) ? Validator::requireString($data, 'title', 2, 180) : $mem['title'];
        $content = isset($data['content']) ? Validator::requireString($data, 'content', 2, 10000) : $mem['content'];
        $isActive = isset($data['is_active']) ? (int) (bool) $data['is_active'] : (int) $mem['is_active'];

        $pdo->prepare('UPDATE memories SET title = ?, content = ?, is_active = ? WHERE id = ?')->execute([$title, $content, $isActive, $id]);
        Response::ok(['id' => $id], 'Memori diperbarui.');
    }

    public static function delete(array $params): void
    {
        Auth::requireAuth();
        $id = (int) ($params['id'] ?? 0);
        $pdo = Database::connection();
        $pdo->prepare('DELETE FROM memories WHERE id = ?')->execute([$id]);
        Response::ok(null, 'Memori dihapus.');
    }
}
