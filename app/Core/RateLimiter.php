<?php
declare(strict_types=1);

/**
 * Lightweight file-based rate limiter compatible with shared hosting.
 */
final class RateLimiter
{
    public static function check(string $bucket, int $maxRequests = 60, int $windowSeconds = 60): void
    {
        $dir = dirname(__DIR__, 2) . '/storage/logs/ratelimit';
        if (!is_dir($dir)) {
            @mkdir($dir, 0750, true);
        }

        $key = hash('sha256', $bucket . '|' . Request::ip());
        $file = $dir . '/' . $key . '.json';
        $now = time();

        $hits = [];
        if (is_file($file)) {
            $raw = @file_get_contents($file);
            if ($raw !== false) {
                $decoded = json_decode($raw, true);
                if (is_array($decoded)) {
                    $hits = array_values(array_filter($decoded, fn($ts) => is_int($ts) && ($now - $ts) < $windowSeconds));
                }
            }
        }

        if (count($hits) >= $maxRequests) {
            Response::error('Terlalu banyak permintaan. Coba lagi beberapa saat.', 429);
        }

        $hits[] = $now;
        @file_put_contents($file, json_encode($hits), LOCK_EX);
    }
}
