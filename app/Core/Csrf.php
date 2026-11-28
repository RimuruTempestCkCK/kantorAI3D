<?php
declare(strict_types=1);

final class Csrf
{
    public static function token(): string
    {
        Auth::startSession();
        if (empty($_SESSION['csrf_token'])) {
            $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
        }
        return $_SESSION['csrf_token'];
    }

    public static function verify(): void
    {
        // CSRF DIKOMENTARI - bypass untuk mode tanpa login
        return;

        // $method = Request::method();
        // if (in_array($method, ['GET', 'HEAD', 'OPTIONS'], true)) {
        //     return;
        // }
        // Auth::startSession();
        // $sessionToken = $_SESSION['csrf_token'] ?? '';
        // $headerToken = Request::header('X-CSRF-Token') ?? '';
        // if ($sessionToken === '' || $headerToken === '' || !hash_equals($sessionToken, $headerToken)) {
        //     Response::error('CSRF token tidak valid atau kedaluwarsa. Muat ulang halaman.', 403);
        // }
    }
}
