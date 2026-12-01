<?php
declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    exit(1);
}

$taskId = isset($argv[1]) ? (int) $argv[1] : 0;
$userId = isset($argv[2]) ? (int) $argv[2] : 1;
if ($taskId <= 0) {
    fwrite(STDERR, "Usage: php run_task_worker.php <taskId> [userId]\n");
    exit(1);
}

$root = dirname(__DIR__, 2);
$appRoot = $root . '/app';

require_once $appRoot . '/config/config.php';
Config::load($root . '/.env');

require_once $appRoot . '/Core/Database.php';
require_once $appRoot . '/Core/Request.php';
require_once $appRoot . '/Core/Response.php';
require_once $appRoot . '/Core/Validator.php';
require_once $appRoot . '/Core/Auth.php';
require_once $appRoot . '/Core/RateLimiter.php';

require_once $appRoot . '/Services/HermesService.php';
require_once $appRoot . '/Services/ActivityLogger.php';
require_once $appRoot . '/Services/ContextService.php';
require_once $appRoot . '/Services/WorkspaceService.php';
require_once $appRoot . '/Services/StudioService.php';
require_once $appRoot . '/Services/TaskRunnerService.php';

require_once $appRoot . '/Controllers/ProjectController.php';
require_once $appRoot . '/Controllers/TaskController.php';

@set_time_limit(0);
TaskRunnerService::runInWorker($taskId, $userId);
