<?php
declare(strict_types=1);

final class ActivityLogger
{
    public static function log(
        string $activityType,
        string $description,
        ?int $userId = null,
        ?int $employeeId = null,
        ?int $projectId = null,
        ?int $taskId = null
    ): void {
        try {
            $pdo = Database::connection();
            $stmt = $pdo->prepare(
                'INSERT INTO activity_logs (user_id, employee_id, project_id, task_id, activity_type, description, ip_address)
                 VALUES (?, ?, ?, ?, ?, ?, ?)'
            );
            $stmt->execute([
                $userId,
                $employeeId,
                $projectId,
                $taskId,
                $activityType,
                $description,
                Request::ip(),
            ]);
        } catch (Throwable) {
            // Keep main operation resilient
        }
    }
}
