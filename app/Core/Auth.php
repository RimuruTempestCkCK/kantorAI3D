<?php
declare(strict_types=1);

final class Auth
{
    public static function startSession(): void
    {
        if (session_status() === PHP_SESSION_ACTIVE) {
            return;
        }

        $name = Config::get('SESSION_NAME', 'aioffice_sid');
        $lifetime = Config::int('SESSION_LIFETIME', 86400);
        $isHttps = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
            || (($_SERVER['SERVER_PORT'] ?? '') === '443');

        session_name($name);
        session_set_cookie_params([
            'lifetime' => $lifetime,
            'path' => '/',
            'secure' => $isHttps,
            'httponly' => true,
            'samesite' => 'Lax',
        ]);
        session_start();
    }

    public static function loginUser(array $user): void
    {
        self::startSession();
        session_regenerate_id(true);
        $_SESSION['user_id'] = (int) $user['id'];
        $_SESSION['user_role'] = $user['role'];
        $_SESSION['user_name'] = $user['name'];
        $_SESSION['user_email'] = $user['email'];
        Csrf::token();
    }

    public static function logout(): void
    {
        self::startSession();
        $_SESSION = [];
        if (ini_get('session.use_cookies')) {
            $params = session_get_cookie_params();
            setcookie(
                session_name(),
                '',
                time() - 42000,
                $params['path'],
                $params['domain'],
                $params['secure'],
                $params['httponly']
            );
        }
        session_destroy();
    }

    public static function userId(): ?int
    {
        self::startSession();
        return isset($_SESSION['user_id']) ? (int) $_SESSION['user_id'] : null;
    }

    public static function user(): ?array
    {
        $id = self::userId();
        if ($id === null) {
            return null;
        }

        $pdo = Database::connection();
        $stmt = $pdo->prepare('SELECT id, name, email, role, avatar_color, is_active, last_login_at FROM users WHERE id = ? AND deleted_at IS NULL LIMIT 1');
        $stmt->execute([$id]);
        $row = $stmt->fetch();
        if (!$row || !(int) $row['is_active']) {
            return null;
        }
        return $row;
    }

    public static function requireAuth(): array
    {
        // LOGIN DIKOMENTARI - langsung pakai user default
        // $user = self::user();
        // if ($user === null) {
        //     Response::error('Sesi berakhir atau belum login. Silakan login terlebih dahulu.', 401);
        // }
        // return $user;

        return [
            'id'           => 1,
            'name'         => 'Roni (Owner)',
            'email'        => 'admin@aioffice.local',
            'role'         => 'owner',
            'avatar_color' => '#f5b94a',
            'is_active'    => 1,
        ];
    }
}
