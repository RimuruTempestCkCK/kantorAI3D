<?php
declare(strict_types=1);

final class AuthController
{
    public static function login(): void
    {
        RateLimiter::check('login', 15, 60);
        $data = Request::json();
        $email = Validator::requireString($data, 'email', 3, 190);
        $password = Validator::requireString($data, 'password', 1, 255);

        $pdo = Database::connection();
        $stmt = $pdo->prepare('SELECT id, name, email, password_hash, role, avatar_color, is_active FROM users WHERE email = ? AND deleted_at IS NULL LIMIT 1');
        $stmt->execute([$email]);
        $user = $stmt->fetch();

        if (!$user || !password_verify($password, $user['password_hash'])) {
            ActivityLogger::log('login_failed', "Percobaan login gagal untuk email: {$email}");
            Response::error('Email atau password salah.', 401);
        }

        if (!(int) $user['is_active']) {
            Response::error('Akun dinonaktifkan.', 403);
        }

        Auth::loginUser($user);
        $pdo->prepare('UPDATE users SET last_login_at = CURRENT_TIMESTAMP WHERE id = ?')->execute([(int) $user['id']]);
        ActivityLogger::log('user_login', "User {$user['name']} login ke Kantor AI.", (int) $user['id']);

        unset($user['password_hash']);
        Response::ok([
            'user' => $user,
            'csrf_token' => Csrf::token(),
        ], 'Login berhasil.');
    }

    public static function logout(): void
    {
        $user = Auth::user();
        if ($user) {
            ActivityLogger::log('user_logout', "User {$user['name']} logout.", (int) $user['id']);
        }
        Auth::logout();
        Response::ok(null, 'Logout berhasil.');
    }

    public static function me(): void
    {
        $user = Auth::user();
        if (!$user) {
            Response::ok(['authenticated' => false, 'user' => null, 'csrf_token' => Csrf::token()]);
        }
        Response::ok([
            'authenticated' => true,
            'user' => $user,
            'csrf_token' => Csrf::token(),
        ]);
    }
}
