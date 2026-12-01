<?php
declare(strict_types=1);

final class ApprovalController
{
    public static function index(): void
    {
        Auth::requireAuth();
        $pdo = Database::connection();
        $status = Request::query('status');

        $sql = 'SELECT ar.*, u.name AS requester_name, e.name AS employee_name, r.name AS reviewer_name
                FROM approval_requests ar
                LEFT JOIN users u ON u.id = ar.requested_by_user_id
                LEFT JOIN ai_employees e ON e.id = ar.requested_by_employee_id
                LEFT JOIN users r ON r.id = ar.reviewed_by
                WHERE 1=1';
        $params = [];
        if ($status && $status !== 'All') {
            $sql .= ' AND ar.status = ?';
            $params[] = $status;
        }
        $sql .= ' ORDER BY ar.id DESC';

        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);
        Response::ok($stmt->fetchAll());
    }

    public static function create(): void
    {
        $user = Auth::requireAuth();
        $data = Request::json();

        $actionType = Validator::requireString($data, 'action_type', 2, 80);
        $targetType = Validator::requireString($data, 'target_type', 2, 60);
        $targetId = Validator::requireString($data, 'target_id', 1, 120);
        $title = Validator::requireString($data, 'title', 2, 200);
        $description = Validator::optionalString($data, 'description', 5000);
        $projectId = !empty($data['project_id']) ? (int) $data['project_id'] : null;

        $pdo = Database::connection();
        $stmt = $pdo->prepare(
            'INSERT INTO approval_requests (requested_by_user_id, project_id, action_type, target_type, target_id, title, description, payload_json, status)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
        );
        $stmt->execute([
            (int) $user['id'],
            $projectId,
            $actionType,
            $targetType,
            $targetId,
            $title,
            $description,
            isset($data['payload']) ? json_encode($data['payload']) : null,
            'Pending',
        ]);
        $id = (int) $pdo->lastInsertId();

        ActivityLogger::log('approval_requested', "Permintaan approval diajukan: {$title}", (int) $user['id'], null, $projectId);
        Response::created(['id' => $id], 'Permintaan approval dibuat dan menunggu persetujuan.');
    }

    public static function decide(array $params): void
    {
        $user = Auth::requireAuth();
        $id = (int) ($params['id'] ?? 0);
        $data = Request::json();
        $decision = Validator::enum((string) ($data['decision'] ?? ''), ['Approved', 'Rejected'], 'decision');
        $note = Validator::optionalString($data, 'review_note', 2000);

        $pdo = Database::connection();
        $stmt = $pdo->prepare('SELECT * FROM approval_requests WHERE id = ? LIMIT 1');
        $stmt->execute([$id]);
        $req = $stmt->fetch();
        if (!$req) {
            Response::error('Permintaan approval tidak ditemukan.', 404);
        }
        if ($req['status'] !== 'Pending') {
            Response::error('Permintaan ini sudah diproses sebelumnya.', 422);
        }

        $pdo->prepare('UPDATE approval_requests SET status = ?, reviewed_by = ?, review_note = ?, reviewed_at = CURRENT_TIMESTAMP WHERE id = ?')
            ->execute([$decision, (int) $user['id'], $note, $id]);

        // Execute approved safe action if applicable
        if ($decision === 'Approved') {
            if ($req['action_type'] === 'delete_project' && $req['target_type'] === 'project') {
                $pdo->prepare('UPDATE projects SET deleted_at = CURRENT_TIMESTAMP WHERE id = ?')->execute([(int) $req['target_id']]);
            } elseif ($req['action_type'] === 'delete_workspace_file' && $req['target_type'] === 'workspace_file') {
                $pdo->prepare('UPDATE workspace_files SET deleted_at = CURRENT_TIMESTAMP WHERE id = ?')->execute([(int) $req['target_id']]);
            } elseif ($req['action_type'] === 'task_execution' && $req['target_type'] === 'task') {
                TaskRunnerService::enqueueOrStart((int) $req['target_id'], (int) $user['id'], true);
            }
            ActivityLogger::log('approval_accepted', "Approval #{$id} ({$req['title']}) DISETUJUI.", (int) $user['id'], null, $req['project_id'] ? (int) $req['project_id'] : null, $req['task_id'] ? (int) $req['task_id'] : null);
        } else {
            if ($req['action_type'] === 'task_execution' && $req['target_type'] === 'task') {
                $pdo->prepare("UPDATE tasks SET status = 'Cancelled' WHERE id = ? AND status = 'Pending'")->execute([(int) $req['target_id']]);
            }
            ActivityLogger::log('approval_rejected', "Approval #{$id} ({$req['title']}) DITOLAK.", (int) $user['id'], null, $req['project_id'] ? (int) $req['project_id'] : null, $req['task_id'] ? (int) $req['task_id'] : null);
        }

        Response::ok(['id' => $id, 'status' => $decision], "Permintaan approval {$decision}.");
    }
}
