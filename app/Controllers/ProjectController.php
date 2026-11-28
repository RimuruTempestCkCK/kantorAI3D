<?php
declare(strict_types=1);

final class ProjectController
{
    public static function index(): void
    {
        Auth::requireAuth();
        $pdo = Database::connection();
        $status = Request::query('status');
        $search = Request::query('q');

        $sql = "SELECT p.*, u.name AS creator_name,
                    (SELECT COUNT(*) FROM tasks t WHERE t.project_id = p.id AND t.deleted_at IS NULL) AS total_tasks,
                    (SELECT COUNT(*) FROM tasks t WHERE t.project_id = p.id AND t.deleted_at IS NULL AND t.status = 'Completed') AS completed_tasks
                FROM projects p
                LEFT JOIN users u ON u.id = p.created_by
                WHERE p.deleted_at IS NULL";
        $params = [];

        if ($status && $status !== 'All') {
            $sql .= ' AND p.status = ?';
            $params[] = $status;
        }
        if ($search) {
            $sql .= ' AND (p.name LIKE ? OR p.description LIKE ?)';
            $params[] = '%' . $search . '%';
            $params[] = '%' . $search . '%';
        }
        $sql .= ' ORDER BY p.updated_at DESC';

        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);
        $projects = $stmt->fetchAll();

        foreach ($projects as &$proj) {
            $mStmt = $pdo->prepare(
                'SELECT e.id, e.name, e.role_title, e.slug FROM project_members pm JOIN ai_employees e ON e.id = pm.employee_id WHERE pm.project_id = ? AND e.deleted_at IS NULL'
            );
            $mStmt->execute([(int) $proj['id']]);
            $proj['members'] = $mStmt->fetchAll();
        }

        Response::ok($projects);
    }

    public static function show(array $params): void
    {
        Auth::requireAuth();
        $id = (int) ($params['id'] ?? 0);
        $pdo = Database::connection();

        $stmt = $pdo->prepare('SELECT p.*, u.name AS creator_name FROM projects p LEFT JOIN users u ON u.id = p.created_by WHERE p.id = ? AND p.deleted_at IS NULL LIMIT 1');
        $stmt->execute([$id]);
        $project = $stmt->fetch();
        if (!$project) {
            Response::error('Proyek tidak ditemukan.', 404);
        }

        $mStmt = $pdo->prepare('SELECT e.id, e.name, e.role_title, e.slug, e.status FROM project_members pm JOIN ai_employees e ON e.id = pm.employee_id WHERE pm.project_id = ? AND e.deleted_at IS NULL');
        $mStmt->execute([$id]);
        $project['members'] = $mStmt->fetchAll();

        $tStmt = $pdo->prepare(
            'SELECT t.*, e.name AS employee_name, e.role_title AS employee_role
             FROM tasks t
             LEFT JOIN ai_employees e ON e.id = t.assigned_employee_id
             WHERE t.project_id = ? AND t.deleted_at IS NULL
             ORDER BY t.step_order ASC, t.id ASC'
        );
        $tStmt->execute([$id]);
        $project['tasks'] = $tStmt->fetchAll();

        $aStmt = $pdo->prepare('SELECT * FROM activity_logs WHERE project_id = ? ORDER BY id DESC LIMIT 20');
        $aStmt->execute([$id]);
        $project['activities'] = $aStmt->fetchAll();

        Response::ok($project);
    }

    public static function create(): void
    {
        $user = Auth::requireAuth();
        $data = Request::json();

        $name = Validator::requireString($data, 'name', 2, 180);
        $description = Validator::optionalString($data, 'description', 10000);
        $status = Validator::enum((string) ($data['status'] ?? 'Planning'), ['Planning', 'In Progress', 'On Hold', 'Completed', 'Cancelled'], 'status');
        $priority = Validator::enum((string) ($data['priority'] ?? 'Medium'), ['Low', 'Medium', 'High', 'Critical'], 'priority');
        $startDate = Validator::optionalString($data, 'start_date', 20);
        $dueDate = Validator::optionalString($data, 'due_date', 20);
        $memberIds = is_array($data['member_ids'] ?? null) ? $data['member_ids'] : [];

        $pdo = Database::connection();
        $stmt = $pdo->prepare(
            'INSERT INTO projects (name, description, status, priority, start_date, due_date, progress, created_by)
             VALUES (?, ?, ?, ?, ?, ?, 0, ?)'
        );
        $stmt->execute([$name, $description, $status, $priority, $startDate, $dueDate, (int) $user['id']]);
        $projectId = (int) $pdo->lastInsertId();

        self::syncMembers($pdo, $projectId, $memberIds);
        ActivityLogger::log('project_created', "Proyek '{$name}' dibuat.", (int) $user['id'], null, $projectId);

        Response::created(['id' => $projectId], 'Proyek berhasil dibuat.');
    }

    public static function update(array $params): void
    {
        $user = Auth::requireAuth();
        $id = (int) ($params['id'] ?? 0);
        $data = Request::json();

        $pdo = Database::connection();
        $stmt = $pdo->prepare('SELECT * FROM projects WHERE id = ? AND deleted_at IS NULL LIMIT 1');
        $stmt->execute([$id]);
        $proj = $stmt->fetch();
        if (!$proj) {
            Response::error('Proyek tidak ditemukan.', 404);
        }

        $name = isset($data['name']) ? Validator::requireString($data, 'name', 2, 180) : $proj['name'];
        $description = array_key_exists('description', $data) ? Validator::optionalString($data, 'description', 10000) : $proj['description'];
        $status = isset($data['status']) ? Validator::enum((string) $data['status'], ['Planning', 'In Progress', 'On Hold', 'Completed', 'Cancelled'], 'status') : $proj['status'];
        $priority = isset($data['priority']) ? Validator::enum((string) $data['priority'], ['Low', 'Medium', 'High', 'Critical'], 'priority') : $proj['priority'];
        $startDate = array_key_exists('start_date', $data) ? Validator::optionalString($data, 'start_date', 20) : $proj['start_date'];
        $dueDate = array_key_exists('due_date', $data) ? Validator::optionalString($data, 'due_date', 20) : $proj['due_date'];
        $progress = isset($data['progress']) ? max(0, min(100, (int) $data['progress'])) : (int) $proj['progress'];

        $upd = $pdo->prepare('UPDATE projects SET name = ?, description = ?, status = ?, priority = ?, start_date = ?, due_date = ?, progress = ? WHERE id = ?');
        $upd->execute([$name, $description, $status, $priority, $startDate, $dueDate, $progress, $id]);

        if (isset($data['member_ids']) && is_array($data['member_ids'])) {
            self::syncMembers($pdo, $id, $data['member_ids']);
        }

        ActivityLogger::log('project_updated', "Proyek '{$name}' diperbarui.", (int) $user['id'], null, $id);
        Response::ok(['id' => $id], 'Proyek diperbarui.');
    }

    public static function delete(array $params): void
    {
        $user = Auth::requireAuth();
        $id = (int) ($params['id'] ?? 0);

        $pdo = Database::connection();
        $stmt = $pdo->prepare('SELECT id, name FROM projects WHERE id = ? AND deleted_at IS NULL LIMIT 1');
        $stmt->execute([$id]);
        $proj = $stmt->fetch();
        if (!$proj) {
            Response::error('Proyek tidak ditemukan.', 404);
        }

        $pdo->prepare('UPDATE projects SET deleted_at = NOW() WHERE id = ?')->execute([$id]);
        ActivityLogger::log('project_deleted', "Proyek '{$proj['name']}' dihapus.", (int) $user['id'], null, $id);
        Response::ok(null, 'Proyek berhasil dihapus.');
    }

    public static function recalculateProgress(PDO $pdo, int $projectId): void
    {
        $stmt = $pdo->prepare(
            "SELECT COUNT(*) AS total, SUM(CASE WHEN status = 'Completed' THEN 1 ELSE 0 END) AS done
             FROM tasks WHERE project_id = ? AND deleted_at IS NULL AND status != 'Cancelled'"
        );
        $stmt->execute([$projectId]);
        $row = $stmt->fetch();
        $total = (int) ($row['total'] ?? 0);
        $done = (int) ($row['done'] ?? 0);
        $progress = $total > 0 ? (int) round(($done / $total) * 100) : 0;

        $statusUpdate = $progress === 100 && $total > 0 ? 'Completed' : ($done > 0 ? 'In Progress' : null);
        if ($statusUpdate !== null) {
            $pdo->prepare('UPDATE projects SET progress = ?, status = ? WHERE id = ?')->execute([$progress, $statusUpdate, $projectId]);
        } else {
            $pdo->prepare('UPDATE projects SET progress = ? WHERE id = ?')->execute([$progress, $projectId]);
        }
    }

    private static function syncMembers(PDO $pdo, int $projectId, array $memberIds): void
    {
        $pdo->prepare('DELETE FROM project_members WHERE project_id = ?')->execute([$projectId]);
        $sql = Database::driver() === 'sqlite'
            ? 'INSERT OR IGNORE INTO project_members (project_id, employee_id) VALUES (?, ?)'
            : 'INSERT IGNORE INTO project_members (project_id, employee_id) VALUES (?, ?)';
        $ins = $pdo->prepare($sql);
        foreach ($memberIds as $eid) {
            $eidInt = (int) $eid;
            if ($eidInt > 0) {
                $ins->execute([$projectId, $eidInt]);
            }
        }
    }
}
