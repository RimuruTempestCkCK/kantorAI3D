<?php
declare(strict_types=1);

// Suppress PHP warnings/deprecated dari mencemari JSON output API
error_reporting(E_ALL & ~E_DEPRECATED & ~E_NOTICE);
ini_set('display_errors', '0');

// Unified AI Office Entry Point (React SPA + PHP 8.x REST API)
$uriPath = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';

// Serve built React SPA for non-API routes
if (!str_starts_with($uriPath, '/api')) {
    $publicPath = realpath(__DIR__ . $uriPath);
    $root = realpath(__DIR__);
    if ($publicPath && $root && str_starts_with($publicPath, $root) && is_file($publicPath)) {
        $ext = strtolower(pathinfo($publicPath, PATHINFO_EXTENSION));
        $mime = match ($ext) {
            'js', 'mjs' => 'application/javascript; charset=utf-8',
            'css' => 'text/css; charset=utf-8',
            'json', 'map' => 'application/json; charset=utf-8',
            'svg' => 'image/svg+xml',
            'png' => 'image/png',
            'jpg', 'jpeg' => 'image/jpeg',
            'gif' => 'image/gif',
            'webp' => 'image/webp',
            'ico' => 'image/x-icon',
            'woff' => 'font/woff',
            'woff2' => 'font/woff2',
            'ttf' => 'font/ttf',
            default => mime_content_type($publicPath) ?: 'application/octet-stream',
        };
        header('Content-Type: ' . $mime);
        if (str_contains($uriPath, '/assets/')) {
            header('Cache-Control: public, max-age=31536000, immutable');
        } else {
            header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
        }
        readfile($publicPath);
        exit;
    }

    $spaFile = __DIR__ . '/index.html';
    if (is_file($spaFile)) {
        header('Content-Type: text/html; charset=utf-8');
        header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
        readfile($spaFile);
        exit;
    }
    http_response_code(404);
    echo 'Frontend belum di-build. Jalankan: npm run build';
    exit;
}

$appRoot = __DIR__ . '/app';

require_once $appRoot . '/config/config.php';
Config::load(__DIR__ . '/.env');

// Core
require_once $appRoot . '/Core/Database.php';
require_once $appRoot . '/Core/Response.php';
require_once $appRoot . '/Core/Request.php';
require_once $appRoot . '/Core/Router.php';
require_once $appRoot . '/Core/Auth.php';
require_once $appRoot . '/Core/RateLimiter.php';
require_once $appRoot . '/Core/Validator.php';

// Services
require_once $appRoot . '/Services/GeminiService.php';
require_once $appRoot . '/Services/HermesService.php';
require_once $appRoot . '/Services/ActivityLogger.php';
require_once $appRoot . '/Services/ContextService.php';
require_once $appRoot . '/Services/WorkspaceService.php';
require_once $appRoot . '/Services/StudioService.php';
require_once $appRoot . '/Services/TaskRunnerService.php';

// Controllers
require_once $appRoot . '/Controllers/DashboardController.php';
require_once $appRoot . '/Controllers/EmployeeController.php';
require_once $appRoot . '/Controllers/ProjectController.php';
require_once $appRoot . '/Controllers/TaskController.php';
require_once $appRoot . '/Controllers/StudioController.php';
require_once $appRoot . '/Controllers/ManagerController.php';
require_once $appRoot . '/Controllers/ChatController.php';
require_once $appRoot . '/Controllers/MemoryController.php';
require_once $appRoot . '/Controllers/KnowledgeController.php';
require_once $appRoot . '/Controllers/WorkspaceController.php';
require_once $appRoot . '/Controllers/ApprovalController.php';
require_once $appRoot . '/Controllers/ActivityController.php';

Response::applyCors();

set_exception_handler(function (Throwable $e): void {
    $debug = Config::bool('APP_DEBUG', false);
    $msg = $debug ? $e->getMessage() : 'Terjadi kesalahan internal server.';
    Response::error($msg, 500);
});

$router = new Router();

// Health check
$router->get('/health', function (): void {
    Response::ok([
        'status' => 'ok',
        'php' => PHP_VERSION,
        'task_executor' => 'hermes',
        'hermes_installed' => HermesService::isInstalled(),
        'hermes' => HermesService::status(),
        'gemini_configured' => GeminiService::isConfigured(),
    ]);
});

// Dashboard
$router->get('/dashboard', [DashboardController::class, 'index']);

// AI Employees
$router->get('/employees', [EmployeeController::class, 'index']);
$router->post('/employees', [EmployeeController::class, 'create']);
$router->put('/employees/:id', [EmployeeController::class, 'update']);
$router->delete('/employees/:id', [EmployeeController::class, 'delete']);
$router->post('/employees/:id/think', [EmployeeController::class, 'think']);

// Projects
$router->get('/projects', [ProjectController::class, 'index']);
$router->get('/projects/:id', [ProjectController::class, 'show']);
$router->post('/projects', [ProjectController::class, 'create']);
$router->put('/projects/:id', [ProjectController::class, 'update']);
$router->delete('/projects/:id', [ProjectController::class, 'delete']);

// Tasks
$router->get('/tasks', [TaskController::class, 'index']);
$router->get('/tasks/:id', [TaskController::class, 'show']);
$router->post('/tasks', [TaskController::class, 'create']);
$router->post('/tasks/:id/execute', [TaskController::class, 'execute']);
$router->post('/tasks/:id/open-vscode', [TaskController::class, 'openVsCode']);
$router->post('/tasks/:id/cancel', [TaskController::class, 'cancel']);
$router->post('/tasks/:id/assign', [TaskController::class, 'assign']);

// AI Manager
$router->post('/manager/plan', [ManagerController::class, 'plan']);
$router->post('/manager/projects/:id/evaluate', [ManagerController::class, 'evaluateProject']);
$router->post('/manager/projects/:id/run-workflow', [ManagerController::class, 'runWorkflow']);

// Studio (Workspace Viewer & Diff Viewer)
$router->get('/studio/workspace', [StudioController::class, 'workspace']);
$router->get('/studio/file', [StudioController::class, 'previewFile']);
$router->get('/studio/diff', [StudioController::class, 'diff']);

// AI Chat
$router->get('/conversations', [ChatController::class, 'listConversations']);
$router->post('/conversations', [ChatController::class, 'createConversation']);
$router->get('/conversations/:id/messages', [ChatController::class, 'getMessages']);
$router->put('/conversations/:id', [ChatController::class, 'renameConversation']);
$router->delete('/conversations/:id', [ChatController::class, 'deleteConversation']);
$router->post('/conversations/:id/messages', [ChatController::class, 'sendMessage']);

// Memories
$router->get('/memories', [MemoryController::class, 'index']);
$router->post('/memories', [MemoryController::class, 'create']);
$router->put('/memories/:id', [MemoryController::class, 'update']);
$router->delete('/memories/:id', [MemoryController::class, 'delete']);

// Knowledge Base
$router->get('/knowledge', [KnowledgeController::class, 'index']);
$router->get('/knowledge/:id', [KnowledgeController::class, 'show']);
$router->post('/knowledge/upload', [KnowledgeController::class, 'upload']);
$router->delete('/knowledge/:id', [KnowledgeController::class, 'delete']);

// Workspace
$router->get('/projects/:id/workspace', [WorkspaceController::class, 'listByProject']);
$router->post('/projects/:id/workspace', [WorkspaceController::class, 'createFile']);
$router->get('/workspace/files/:fileId', [WorkspaceController::class, 'readFile']);
$router->get('/workspace/files/:fileId/download', [WorkspaceController::class, 'downloadFile']);

// Approvals
$router->get('/approvals', [ApprovalController::class, 'index']);
$router->post('/approvals', [ApprovalController::class, 'create']);
$router->post('/approvals/:id/decide', [ApprovalController::class, 'decide']);

// Activity & Settings
$router->get('/activities', [ActivityController::class, 'index']);
$router->get('/settings', [SettingsController::class, 'index']);
$router->get('/settings/models', [SettingsController::class, 'models']);
$router->put('/settings', [SettingsController::class, 'update']);
$router->post('/settings/test-gemini', [SettingsController::class, 'testGemini']);

$router->dispatch(Request::method(), Request::path());
